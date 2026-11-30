import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { VERSION } from '../../../gamma-world/version.js';

test('gamma-world version has one source and matches the rules package', () => {
    const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
    assert.equal(VERSION, pkg.version);
    for (const file of ['lab', 'technology', 'workshop', 'lobby', 'create', 'practice'])
        assert.doesNotMatch(readFileSync(new URL(`../../../gamma-world/${file}.html`, import.meta.url), 'utf8'), /v\d+\.\d+\.\d+/);
});
