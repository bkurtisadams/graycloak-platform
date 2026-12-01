import test from 'node:test';
import assert from 'node:assert/strict';
import * as gw from '../index.js';
import { addMinutes } from '../../../gamma-world/scenes.js';

const seq = (...v) => { let i = 0; return () => v[Math.min(i++, v.length - 1)]; };
const DAY1 = 360, NIGHT1 = 1080, DAY2 = 1800;

test('a check is made when travel enters the period, and says when', () => {
    const r = gw.advanceWandering(null, 364, 827, seq(0.4));
    assert.equal(r.check.made, 364, 'travel left at 06:04, not 13:47 when the step ended');
    const n = gw.advanceWandering(r.state, 900, 1200, seq(0.1));
    assert.equal(n.check.made, NIGHT1, 'the night check belongs to 18:00');
});

test('a six books the encounter for its hour; the next step past that hour meets it then', () => {
    // Day 2 entered at 06:00, step ends 06:54; d6 = 6, d12 = 2: 07:00.
    let r = gw.advanceWandering({ period: 1 }, DAY2 - 10, DAY2 + 54, seq(0.99, 0.1));
    assert.deepEqual([r.due, r.check.hour, r.check.at], [false, 2, DAY2 + 60]);
    r = gw.advanceWandering(r.state, DAY2 + 54, DAY2 + 400, seq(0.5));
    assert.deepEqual([r.due, r.at], [true, DAY2 + 60], 'met at 07:00, not at the end of the step');
});

test('an hour already past when travel enters the period comes at once', () => {
    const r = gw.advanceWandering({ period: 0 }, NIGHT1 + 300, NIGHT1 + 400, seq(0.99, 0.0));
    assert.deepEqual([r.due, r.at], [true, NIGHT1 + 300]);
});

test('a booking whose day or night is over before travel resumes is dropped', () => {
    const booked = { period: 0, at: DAY1 + 600 };
    const r = gw.advanceWandering(booked, DAY2 + 100, DAY2 + 200, seq(0.5));
    assert.equal(r.expired, DAY1 + 600);
    assert.equal(r.due, false);
    assert.equal(r.check.period, 2, 'the new day gets its own check');
    assert.equal(gw.advanceWandering(booked, DAY1 + 500, DAY1 + 700, seq(0.5)).due, true, 'still on the road: it comes');
});

test('the clock can step back across midnight', () => {
    assert.deepEqual(addMinutes({ days: 2, minutes: 10 }, -30), { days: 1, minutes: 1420 });
    assert.deepEqual(addMinutes({ days: 0, minutes: 600 }, 30), { days: 0, minutes: 630 });
});
