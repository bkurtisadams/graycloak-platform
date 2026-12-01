// The character sheet's data rows and its contract with the play screen. Not a browser test.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as gw from '../index.js';
import { gearRows, gearWeightLabel, mutationRows, acSource } from '../../../gamma-world/sheet.js';

const read = f => readFileSync(new URL(`../../../gamma-world/${f}`, import.meta.url), 'utf8');

test('the Gear tab lists owned weapons and armour, counts alike items and keeps each device apart', () => {
    const entry = { record: { equipment: { weaponId: 'long-sword', armorId: 'hide' } }, inventory: [{ id: 'antidote-12', name: 'Antidote, poison intensity 12', antidote: 12 }, { id: 'antidote-12', name: 'Antidote, poison intensity 12', antidote: 12 }, { id: 'supplies', name: 'Travel supplies' }, { id: 'outpost-device', name: 'Device', artifact: { identified: false } }] };
    const rows = gearRows(entry, { weapon: ['long-sword', 'dagger', 'arrow'], armor: ['none', 'hide'] });
    assert.deepEqual(rows.map(r => r.kind), ['weapon', 'weapon', 'weapon', 'armor', 'armor', 'item', 'item', 'artifact']);
    assert.deepEqual(rows.filter(r => r.equipped).map(r => r.name), ['Long sword', gw.getArmor('hide').name]);
    assert.equal(rows[1].detail, 'Weapon class 2 · 1d4 · thrown 20 m');
    assert.equal(rows[2].detail, 'Weapon class 9 · 1d6 · 100 m');
    assert.deepEqual([rows[5].count, rows[5].detail, rows[6].count], [2, '2 carried', 1]);
    assert.deepEqual([rows[7].name, rows[7].detail], ['Unidentified Ancient device', 'Purpose unknown']);
});

test('armour class says where it comes from and stays quiet when nothing is worn', () => {
    const c = (armorId, mutations = [], natural = 10) => ({ equipment: { armorId }, mutations, naturalArmorClass: natural });
    assert.equal(acSource(c('none')), '');
    assert.equal(acSource(c('hide')), gw.getArmor('hide').name);
    assert.match(acSource(c('none', ['physical-45'], 4)), /^Natural armour 4 from .+/);
    assert.match(acSource(c('hide', ['physical-45'], 4)), /better than the/);
});

test('the Mutations tab shows only the survivor\'s own mutations, read from the mutation definitions', () => {
    const rows = mutationRows({ mutations: ['physical-10', 'physical-38', 'mental-24', 'mental-47'] });
    assert.deepEqual(rows.map(r => r.name), ['Heat Generation', 'Regeneration', 'Mental Blast', 'Total Healing']);
    assert.deepEqual(rows.map(r => r.use), ['attack', 'passive', 'attack', 'utility']);
    assert.deepEqual(rows.map(r => r.kind), ['physical', 'physical', 'mental', 'mental']);
    for (const r of rows) { const c = gw.mutationCoverage(r.id); assert.deepEqual([r.level, r.summary, r.gaps], [c.level, c.detail, c.gaps]); }
    assert.deepEqual(rows[0].action, gw.MUTATION_RULES['physical-10'].action);
});

test('creatures and companions use the heat, radiation, sonic and mental attacks, and the definitions say so', () => {
    for (const id of ['physical-10', 'physical-37', 'physical-42', 'mental-24']) { const c = gw.mutationCoverage(id); assert.equal(c.level, 'play', id); assert.deepEqual(c.gaps, []); }
    assert.ok(gw.mutationCoverage('physical-7').gaps.some(g => /never use it/.test(g)));
});

test('the sheet is one window with four tabs, opened by K, P and I, and never stops travel', () => {
    const sheet = read('sheet.js'), play = read('play.js'), html = read('play.html');
    assert.match(sheet, /\['sheet', 'Sheet', 'K'\], \['mutations', 'Mutations', 'P'\], \['gear', 'Gear', 'I'\], \['company', 'Company', ''\]/);
    assert.doesNotMatch(sheet, /\bstop\(\)|showModal|<dialog/);
    assert.doesNotMatch(sheet, /side === 'right'|foe|creature/i, 'the opponent is never read by the sheet');
    assert.match(play, /k: 'sheetBtn', p: 'mutBtn', i: 'bagBtn'/);
    assert.match(play, /e\.key === 'Escape' && sheet\.isOpen\(\)/);
    for (const id of ['sheetBtn', 'mutBtn', 'bagBtn', 'bagTab', 'partyTab']) assert.match(html, new RegExp(`id="${id}"`));
    assert.doesNotMatch(play, /function showSheet/);
});

test('Gear weights reconcile with actual encumbrance including worn shield and grouped supplies',()=>{
 const entry={record:{equipment:{weaponId:'long-sword',armorId:'hide-shield'}},inventory:[{id:'supplies',name:'Supplies'},{id:'supplies',name:'Supplies'},{id:'mystery',name:'Mystery'}]};
 const owned={weapon:['long-sword','dagger'],armor:['hide-shield','metal']};
 const rows=gearRows(entry,owned);
 assert.equal(rows.find(r=>r.id==='hide-shield').weightKg,14);
 assert.equal(rows.find(r=>r.id==='hide-shield').loadKg,5);
 assert.equal(rows.find(r=>r.id==='supplies').loadKg,4);
 assert.equal(rows.find(r=>r.id==='mystery').weightKg,null);
 assert.equal(rows.reduce((n,r)=>n+(r.loadKg??0),0),gw.carriedLoad(entry.record.equipment,owned,entry.inventory).kg);
});


test('Gear labels display actual weights, counted weights, unit totals and unknowns',()=>{
 assert.equal(gearWeightLabel({kind:'weapon',weightKg:4,loadKg:4}),'4 kg');
 assert.equal(gearWeightLabel({kind:'armor',equipped:true,weightKg:9,loadKg:0}),'9 kg · 0 kg counted');
 assert.equal(gearWeightLabel({kind:'item',count:2,weightKg:.25,loadKg:.5}),'0.25 kg each · 0.5 kg total');
 assert.equal(gearWeightLabel({kind:'item',weightKg:null,loadKg:null}),'Unknown weight');
 assert.match(read('sheet.js'),/gearWeightLabel\(r\)/);
});
