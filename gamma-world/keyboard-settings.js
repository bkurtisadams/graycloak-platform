import { loadLetters, saveLetters, resetLetters } from './grid-adapter.js';
const NAMES={n:'North',s:'South',w:'West',e:'East',nw:'Northwest',ne:'Northeast',sw:'Southwest',se:'Southeast'};
export function mountKeyboardSettings(button){
    const make=(tag,text='')=>{const n=document.createElement(tag);n.textContent=text;return n;};
    const dialog=make('dialog');dialog.className='movement-settings practice-inspector';dialog.setAttribute('aria-label','Movement controls');
    const form=make('form'), title=make('h2','Movement controls'), info=make('p','Customize letter keys for each grid. Arrow keys and the numeric keypad remain available. K opens the character sheet.');
    const layout=make('select');for(const [v,t] of [['square','Square grid'],['hex','Flat-top hex grid']]){const o=make('option',t);o.value=v;layout.append(o);}
    const label=make('label','Grid type');label.append(layout);const fields=make('div');fields.className='practice-custom';
    const error=make('p');error.setAttribute('role','alert');
    const save=make('button','Save controls');save.type='submit';const reset=make('button','Reset this grid');reset.type='button';const close=make('button','Close');close.type='button';const actions=make('div');actions.className='movement-settings-actions';actions.append(save,reset,close);
    form.append(title,info,label,fields,error,actions);dialog.append(form);document.body.append(dialog);
    let inputs={};function fill(){inputs={};fields.replaceChildren();const letters=loadLetters(layout.value);for(const [d,k] of Object.entries(letters)){const l=make('label',NAMES[d]),input=make('input');input.type='text';input.maxLength=1;input.required=true;input.value=k;l.append(input);fields.append(l);inputs[d]=input;}error.textContent='';}
    layout.onchange=fill;reset.onclick=()=>{try{resetLetters(layout.value);fill();}catch(e){error.textContent=e.message;}};close.onclick=()=>dialog.close();
    form.addEventListener('submit',e=>{e.preventDefault();try{saveLetters(layout.value,Object.fromEntries(Object.entries(inputs).map(([d,i])=>[d,i.value])));dialog.close();}catch(err){error.textContent=err.message;}});
    button.onclick=()=>{if(!layout.value)layout.value='square';fill();dialog.showModal();};
    return {isOpen:()=>dialog.open};
}
