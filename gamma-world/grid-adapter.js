// Combat squares and the campaign's flat-top, odd-column-down hexes.
export const SQUARE_KEYS = Object.freeze({w:[0,-1],a:[-1,0],s:[0,1],d:[1,0],q:[-1,-1],e:[1,-1],z:[-1,1],c:[1,1],arrowup:[0,-1],arrowdown:[0,1],arrowleft:[-1,0],arrowright:[1,0]});
export const HEX_KEYS = Object.freeze({w:'n',s:'s',q:'nw',e:'ne',z:'sw',c:'se',a:'sw',d:'se',arrowup:'n',arrowdown:'s',arrowleft:'w',arrowright:'e'});
const SQUARE_PAD={numpad8:[0,-1],numpad2:[0,1],numpad4:[-1,0],numpad6:[1,0],numpad7:[-1,-1],numpad9:[1,-1],numpad1:[-1,1],numpad3:[1,1]};
const HEX_PAD={numpad8:'n',numpad2:'s',numpad7:'nw',numpad9:'ne',numpad1:'sw',numpad3:'se',numpad4:'w',numpad6:'e'};
const DIRECTIONS={n:[0,-1],s:[0,1],w:[-1,0],e:[1,0],nw:[-1,-1],ne:[1,-1],sw:[-1,1],se:[1,1]};
const STORE='graycloak.gw.movementKeys';
export const DEFAULT_LETTERS=Object.freeze({square:{n:'w',s:'s',w:'a',e:'d',nw:'q',ne:'e',sw:'z',se:'c'},hex:{n:'w',s:'s',nw:'q',ne:'e',sw:'z',se:'c'}});
export function validateLetters(layout, letters) {
    const directions=Object.keys(DEFAULT_LETTERS[layout]??{}),values=directions.map(d=>String(letters?.[d]??'').toLowerCase());
    if(!directions.length||values.some(k=>!(/^[a-z]$/.test(k))||'kpimjtf'.includes(k))||new Set(values).size!==values.length)throw Error('Use distinct letter keys; K, P, I, M, J, T and F are reserved.');
    return Object.fromEntries(directions.map((d,i)=>[d,values[i]]));
}
export function loadLetters(layout) {
    try {const stored=JSON.parse(globalThis.localStorage?.getItem(STORE)??'{}');if(stored[layout])return validateLetters(layout,stored[layout]);}catch{}
    return {...DEFAULT_LETTERS[layout]};
}
export function saveLetters(layout, letters) {
    const value=validateLetters(layout,letters);let stored={};try{stored=JSON.parse(globalThis.localStorage?.getItem(STORE)??'{}')??{};}catch{}
    globalThis.localStorage?.setItem(STORE,JSON.stringify({...stored,[layout]:value}));return value;
}
export function resetLetters(layout){return saveLetters(layout,DEFAULT_LETTERS[layout]);}
export function movementKey(event){return typeof event==='string'?event.toLowerCase():/^Numpad[12346789]$/.test(event?.code??'')?event.code.toLowerCase():String(event?.key??'').toLowerCase();}
function bindingsFor(layout){
    const hex=layout==='hex',kind=hex?'hex':'square',letters=loadLetters(kind),base=hex?HEX_KEYS:SQUARE_KEYS;
    const map=Object.fromEntries(Object.entries(base).filter(([k])=>k.startsWith('arrow')));
    for(const [d,k] of Object.entries(letters))map[k]=hex?d:DIRECTIONS[d];
    // Legacy A/D hex shortcuts remain available unless either is explicitly assigned.
    if(hex){map.a??='sw';map.d??='se';}
    return {...map,...(hex?HEX_PAD:SQUARE_PAD)};
}
export function gridStep(layout, from, key, bindings = null) {
    key=movementKey(key);const binding=(bindings??bindingsFor(layout))[key];if(!binding)return null;
    const odd=from.x&1;
    const delta=layout==='hex'?{n:[0,-1],s:[0,1],nw:[-1,odd?0:-1],ne:[1,odd?0:-1],sw:[-1,odd?1:0],se:[1,odd?1:0],w:[-1,0],e:[1,0]}[binding]:binding;
    return delta?{x:from.x+delta[0],y:from.y+delta[1]}:null;
}
export function isMovementKey(event,layout='square'){return Object.hasOwn(bindingsFor(layout),movementKey(event));}
