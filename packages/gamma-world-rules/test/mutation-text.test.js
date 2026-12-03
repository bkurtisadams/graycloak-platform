import test from 'node:test';
import assert from 'node:assert/strict';
import * as gw from '../index.js';

test('every mutation in the catalog has a book description', async () => {
    const all = [...gw.PHYSICAL, ...gw.MENTAL, ...gw.PLANT];
    for (const e of all) assert.ok(gw.mutationText(e.id).length > 10, e.id);
    assert.match(gw.mutationText('physical-44'), /3-8 m tall/);
    assert.match(gw.mutationText('mental-49'), /once a day/);
});
