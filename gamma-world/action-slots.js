// Fixed exploration shortcuts, independent of which actions are visible.
const KEYS = Object.freeze({interact:'1',resume:'2',tradeBtn:'3',restBtn:'4',supply:'5',sleepBtn:'6',paceBtn:'7',marchBtn:'8',stop:'9'});
export function assignFixedSlots(buttons) {
    for (const b of buttons) {
        const key = KEYS[b.id] ?? (b.dataset.action === 'mental-47' ? '0' : null);
        if (key) b.dataset.key = key; else delete b.dataset.key;
    }
}
