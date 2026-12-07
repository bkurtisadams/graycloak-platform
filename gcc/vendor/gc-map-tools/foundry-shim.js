// foundry-shim.js - 2026-12-07
// Stand-ins for the few Foundry globals the gc-map-tools dungeon generator touches, so it runs on a plain page
// (gcc/dungeon-gen.html) and in Node tests. Load before vendor/gc-map-tools/dungeon-generator.js.
(function (g) {
  'use strict';
  if (!g.foundry) g.foundry = { appv1: { api: { Application: class { constructor() {} static get defaultOptions() { return {}; } render() {} close() {} }, Dialog: class {} } },
    utils: { mergeObject: (a, b) => Object.assign({}, a, b) } };
  if (!g.game) g.game = { settings: { get: () => undefined, register() {} }, modules: { get: () => null }, i18n: { localize: (s) => s }, user: { isGM: true } };
  if (!g.ui) g.ui = { notifications: { info() {}, warn() {}, error() {} } };
  if (!g.Hooks) g.Hooks = { on() {}, once() {}, call() {}, callAll() {} };
})(typeof window !== 'undefined' ? window : globalThis);
