// Assets are optional; unresolved IDs retain the current text token.
let manifest = {};
const requests = new WeakMap();
export async function loadArtwork(fetcher = globalThis.fetch) {
    try { const r = await fetcher(new URL('./assets/manifest.json', import.meta.url)); if (!r.ok) return false; manifest = await r.json(); return true; } catch { return false; }
}
export function artworkPath(kind, id) {
    const path = manifest?.[kind]?.[id];
    if (typeof path !== 'string' || !/^[\w/-]+\.(webp|png|jpg|jpeg)$/i.test(path) || path.split('/').includes('..')) return null;
    return new URL('./assets/' + path, import.meta.url).href;
}
export function applyArtwork(node, kind, id, fallbackId) {
    if (!node) return;
    const ticket = {}; requests.set(node,ticket);
    const path = artworkPath(kind,id) ?? (fallbackId ? artworkPath(kind,fallbackId) : null); if (!path) return;
    const img = document.createElement('img'); img.className='game-art'; img.alt='';
    img.onload=()=>{if (requests.get(node)===ticket) node.replaceChildren(img);}; img.src=path;
}
