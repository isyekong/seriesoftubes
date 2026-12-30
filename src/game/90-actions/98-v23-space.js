/* ---------- Wave 5 Actions: Pie Enlarged Globe Controls, Dual-Array Dish (#371), & Deep-Space Explorer ---------- */
Object.assign(ACT, {
  pieDishDual: ({ id }) => {
    const P = pieGet();
    const x = P && P.dishes.find(d => d.id === id);
    if (!x) return;
    if (!pieCanBuild()) return pieNo(tr('pie.why_not_t1'));
    if (!pieDishDualOk(x)) return pieNo(tr('space.dual_need_site2'));
    const cost = piePrice(PIE_DUAL_COST);
    if (!pieSpend(cost)) return pieRe();
    x.array2 = true;
    toast(tr('space.dual_built_toast', { city: esc(cityName(x.city)) }), 'good');
    pieRe();
  },
  pieExpand: () => {
    UI.pieExpand = !UI.pieExpand;
    sfx('click');
    pieModal();
  },
  pieGlobeReset: () => {
    UI.pieHi = null;
    UI.pieFocus = null;
    if (PG.cv) {
      PG.goal = { yaw: -20, tilt: 18, z: 1 };
      PG.vy = 0;
      PG.dirty = true;
    }
    sfx('click');
    pieModal();
  },
  pieGlobeToggle: () => {
    UI.pieGlobeHide = !UI.pieGlobeHide;
    sfx('click');
    pieModal();
  },
  pieCrustVis: ({ cr }) => {
    if (!own(CRUSTS, cr)) return;
    const h = UI.pieCrHide || (UI.pieCrHide = {});
    h[cr] = !h[cr];
    if (PG.cv) { PG.dAt = -1e9; PG.dirty = true; }
    sfx('click');
    pieModal();
  },
  pieSpaceBody: ({ body }) => {
    if (!own(CELESTIAL_BODIES, body) || body === 'earth') return;
    UI.spaceBody = body;
    sfx('click');
    pieModal();
  },
  pieSpaceMode: ({ mode }) => {
    UI.spaceMode = mode === 'ka' ? 'ka' : 'optical';
    sfx('click');
    pieModal();
  },
  pieSpaceDay: ({ v }) => {
    UI.spaceDayOff = clamp(Math.round(+v || 0), 0, 780);
    pieModal();
  },
});
