import { loadLetters, saveLetters, resetLetters } from './grid-adapter.js';
import { ALL_SLOTS, loadCombatKeys, saveCombatKeys, resetCombatKeys, eventKey, keyLabel } from './combat-keys.js';
const NAMES={n:'North',s:'South',w:'West',e:'East',nw:'Northwest',ne:'Northeast',sw:'Southwest',se:'Southeast'};
const SLOT_NAMES=Object.fromEntries(ALL_SLOTS.map((s,i)=>[s,i<6?`Action ${s}`:s.startsWith('s')?`Second row ${s.slice(1)}`:`Special ${s}`]));
export function mountKeyboardSettings(button){
    const make=(tag,text='')=>{const n=document.createElement(tag);n.textContent=text;return n;};
    const dialog=make('dialog');dialog.className='movement-settings practice-inspector';dialog.setAttribute('aria-label','Controls');
    const form=make('form'), title=make('h2','Movement controls'), info=make('p','Customize letter keys for each grid. Arrow keys and the numeric keypad remain available. K opens the character sheet.');
    const layout=make('select');for(const [v,t] of [['square','Square grid'],['hex','Flat-top hex grid']]){const o=make('option',t);o.value=v;layout.append(o);}
    const label=make('label','Grid type');label.append(layout);const fields=make('div');fields.className='practice-custom';
    const error=make('p');error.setAttribute('role','alert');
    const save=make('button','Save controls');save.type='submit';const reset=make('button','Reset this grid');reset.type='button';const close=make('button','Close');close.type='button';const actions=make('div');actions.className='movement-settings-actions';actions.append(save,reset);
    // Combat keys (v0.6.84): click a box and press the key (Shift allowed); Backspace clears it.
    const combatTitle=make('h2','Combat keys'), combatInfo=make('p','Click a box and press a key for that slot of the combat bar. Shift with a key is allowed. Backspace leaves the slot without a key.');
    const combatFields=make('div');combatFields.className='practice-custom combat-keys';
    const combatError=make('p');combatError.setAttribute('role','alert');
    const combatSave=make('button','Save combat keys');combatSave.type='button';const combatReset=make('button','Reset combat keys');combatReset.type='button';
    const combatActions=make('div');combatActions.className='movement-settings-actions';combatActions.append(combatSave,combatReset,close);
    form.append(title,info,label,fields,error,actions,combatTitle,combatInfo,combatFields,combatError,combatActions);dialog.append(form);document.body.append(dialog);
    let inputs={};function fill(){inputs={};fields.replaceChildren();const letters=loadLetters(layout.value);for(const [d,k] of Object.entries(letters)){const l=make('label',NAMES[d]),input=make('input');input.type='text';input.maxLength=1;input.required=true;input.value=k;l.append(input);fields.append(l);inputs[d]=input;}error.textContent='';}
    let combat={};
    function fillCombat(keys=loadCombatKeys()){
        combat={...keys};combatFields.replaceChildren();combatError.textContent='';
        for(const s of ALL_SLOTS){
            const l=make('label',SLOT_NAMES[s]),input=make('input');input.type='text';input.readOnly=true;input.value=keyLabel(combat[s]);input.placeholder='none';
            input.onkeydown=e=>{if(e.key==='Tab'||e.key==='Escape')return;e.preventDefault();if(e.key==='Backspace'||e.key==='Delete'){combat[s]='';input.value='';return;}if(['Shift','Control','Alt','Meta'].includes(e.key))return;const k=eventKey(e);if(!k){combatError.textContent='That key cannot be used.';return;}combat[s]=k;input.value=keyLabel(k);combatError.textContent='';};
            l.append(input);combatFields.append(l);
        }
    }
    layout.onchange=fill;reset.onclick=()=>{try{resetLetters(layout.value);fill();}catch(e){error.textContent=e.message;}};close.onclick=()=>dialog.close();
    combatSave.onclick=()=>{try{fillCombat(saveCombatKeys(combat));combatError.textContent='Combat keys saved.';}catch(e){combatError.textContent=e.message;}};
    combatReset.onclick=()=>fillCombat(resetCombatKeys());
    form.addEventListener('submit',e=>{e.preventDefault();try{saveLetters(layout.value,Object.fromEntries(Object.entries(inputs).map(([d,i])=>[d,i.value])));dialog.close();}catch(err){error.textContent=err.message;}});
    button.onclick=()=>{if(!layout.value)layout.value='square';fill();fillCombat();dialog.showModal();};
    return {isOpen:()=>dialog.open};
}
