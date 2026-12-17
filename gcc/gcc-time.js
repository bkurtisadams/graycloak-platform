// Campaign minutes stay numeric in clocks, saves, travel plans and encounter checks.
globalThis.GHTime = Object.freeze({
  format(minutes) {
    if (!Number.isFinite(minutes)) return '—';
    const m = ((Math.floor(minutes) % 1440) + 1440) % 1440;
    return (Math.floor(m / 60) % 12 || 12) + ':' + String(m % 60).padStart(2,'0') + (m < 720 ? ' AM' : ' PM');
  }
});
