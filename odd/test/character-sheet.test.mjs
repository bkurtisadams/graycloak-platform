import test from "node:test";
import assert from "node:assert/strict";
import * as rs from "../../packages/odd-chainmail-rules/src/roster.mjs";
import { sheetHtml } from "../roster-ui.mjs";

const hero = (extra = {}) => ({
  ...rs.rollCharacter(() => 4), id:"pc", status:"ready", name:"Bren", hp:7, maxHp:9,
  day:8, where:"Langstead", items:[{key:"sword",qty:1},{key:"shortbow",qty:1},{key:"quiver20",qty:1,units:7}],
  ready:{weapon:"sword",missile:"shortbow"}, ...extra
});
const sheet = (ch, tab, options) => sheetHtml(rs,ch,{canEdit:true,tab,...options});

test("controlled figure overrides the roster and leaves it intact", () => {
  const ch = hero(), figure = rs.toFigure(ch);
  Object.assign(figure,{hp:2,status:"held",pfe:true,weaponId:null});
  figure.inv.items.find(it=>it.kind==="ammo").qty = 3;
  const context = {figure, round:3, target:"<orc>", party:"Bren’s party", turn:6};
  const html = sheet(ch,"sheet",{context});
  for (const text of ["2 / 9","Unarmed","3 arrows","held","Protection from Evil","&lt;orc&gt;","Turn 6","Bren’s party"]) assert.ok(html.includes(text),text);
  assert.doesNotMatch(sheet(ch,"gear",{context}), /data-rs-ready/);
  assert.match(sheet(ch,"gear",{context}), /3 left/);
  assert.match(sheet(ch),/7 arrows/);
  figure.charId = "other";
  assert.doesNotMatch(sheet(ch,"sheet",{context}), /3 arrows|Protection from Evil/);
});

test("actual load sums once, including valuables and excluding estate", () => {
  const ch = hero({strongbox:{Langstead:{gp:5000}},haul:[{room:"R1",coins:{gp:15,sp:5},items:[]}],
    valuables:[{kind:"magic",name:"Ring",weight:1,id:"a",lid:"b"}]});
  const html = sheet(ch,"gear");
  const rows = html.split("<tbody>")[1].split("</tbody>")[0];
  const sum = [...rows.matchAll(/class="num">([\d,]+)</g)].reduce((a,m)=>a+Number(m[1].replaceAll(",","")),0);
  assert.equal(sum,rs.sheetFor(ch).load);
  assert.match(html,/21<\/td>/);
  assert.doesNotMatch(html,/data-rs-identify/);
  assert.match(sheet(ch,"gear",{ref:true}),/data-rs-identify/);
  ch.coins.gp=3400;
  assert.match(sheet(ch,"gear"),/Overloaded/);
});

test("prepared and spent spells reconcile before, during and after casting", () => {
  const ch=hero({cls:"magic-user",level:2,remembered:["sleep"],spellsSpent:["sleep","light"]});
  const html = sheet(ch,"spells");
  assert.match(html,/Ready · 1\/2.*Sleep/s);
  assert.match(html,/Spent.*Light · Rest/s);
  assert.doesNotMatch(html,/data-rs-spells/);
  const figure={...rs.toFigure(ch),remembered:[],slotsLeft:[0]};
  assert.match(sheet(ch,"spells",{context:{figure,round:1}}),/Sleep, Light · Rest/);
  ch.spellsSpent=null;
  assert.match(sheet(ch,"spells",{editingSpells:true}),/data-rs-spells-save/);
  assert.doesNotMatch(sheet(ch,"spells",{canEdit:false,editingSpells:true}),/data-rs-spells/);
  assert.doesNotMatch(sheet(hero()),/data-rs-tab="spells"/);
});

test("XP uses the current level interval and observes racial limits", () => {
  const ch=hero({level:2,xp:3000});
  assert.match(sheet(ch),/1,000 XP.*4,000/);
  assert.match(sheet(ch),/rs-meter xp.*width:50%/);
  assert.match(sheet(hero({race:"dwarf",level:6})),/Racial level limit reached/);
});

test("read-only sheets keep referee actions and edit controls hidden", () => {
  const c=hero({notes:"<script>",restOwed:1});
  for (const tab of ["gear","notes","gm","effects"])
    assert.doesNotMatch(sheet(c,tab,{canEdit:false}),/rsGm|data-rs-ready|data-rs-delete|<script>/);
  assert.match(sheet(c,"effects"),/Rest owed/);
  assert.match(sheet(c,"gm",{ref:true}),/rsGm/);
});
