export const VERSION = '0.6.58';

if (typeof document !== 'undefined' && typeof document.querySelectorAll === 'function')
    for (const node of document.querySelectorAll('[data-version]')) node.textContent = VERSION;
