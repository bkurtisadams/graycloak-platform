import test from 'node:test';
import assert from 'node:assert/strict';
import { randomName } from '../index.js';
import { seededRandom } from '../../../gamma-world/tactical-setup.js';

test('random survivor names are short, capitalised and repeatable from a seed', () => {
    const a = seededRandom(7), b = seededRandom(7), seen = new Set();
    for (let i = 0; i < 500; i++) {
        const n = randomName(a);
        assert.equal(n, randomName(b));
        assert.match(n, /^[A-Z][a-z]{2,7}$/);
        seen.add(n);
    }
    assert.ok(seen.size > 300, 'plenty of variety');
});
