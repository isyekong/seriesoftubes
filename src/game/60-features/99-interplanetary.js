/* ---------- Wave 5: Pie Dual-Array Gateway (#371), Enlarged Globe Telemetry & Interplanetary Reserved Engine ---------- */

/* === 1. Mega-Hub Dual-Array Dish Upgrade (#371) === */
const PIE_DUAL_COST = 8000000;
const PIE_DUAL_MO = 60000;

function pieDishDualOk(d, s = S) {
  if (!d || d.array2 || !s || !s.pops || !s.pops[d.city]) return false;
  if ((d.ant | 0) < PIE_ANT_MAX) return false;
  const p = s.pops[d.city];
  return siteN(p) >= 2 || (typeof campusCount === 'function' && campusCount(p) > 0);
}

function pieDishDualBtn(d) {
  if (!d || !S || !S.pops || !S.pops[d.city]) return '';
  if (d.array2) return `<span class="tag open" title="${esc(tr('space.dual_active_tip'))}">⚡ 2×</span>`;
  if ((d.ant | 0) < PIE_ANT_MAX) return '';
  const p = S.pops[d.city], ok = siteN(p) >= 2 || (typeof campusCount === 'function' && campusCount(p) > 0);
  const cost = piePrice(PIE_DUAL_COST);
  return pieBtn(`⚡ 2× <small>${fmt$(cost)}</small>`, 'pieDishDual', { id: d.id }, 'ghost sm', cost, ok ? '' : tr('space.dual_need_site2'));
}

/* === 2. Save-Persistent Reserved Deep-Space State (S.space) === */
function spaceBlank() {
  return { version: 1, bodies: {}, relays: [], dtnBuffers: {}, dsnSites: [], reserved: {} };
}

function spaceSanitize(s) {
  if (!s) return;
  const raw = s.space;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    delete s.space;
    return;
  }
  const o = spaceBlank();
  o.version = int(raw.version, 1, 99, 1);
  if (raw.bodies && typeof raw.bodies === 'object' && !Array.isArray(raw.bodies)) {
    for (const k of Object.keys(raw.bodies).slice(0, 32)) {
      if (own(CELESTIAL_BODIES, k) && raw.bodies[k] && typeof raw.bodies[k] === 'object') {
        o.bodies[k] = { ...raw.bodies[k] };
      }
    }
  }
  if (Array.isArray(raw.relays)) {
    o.relays = raw.relays.filter(r => r && typeof r === 'object' && typeof r.id === 'string').slice(0, 64)
      .map(r => ({ id: String(r.id).slice(0, 40), body: own(CELESTIAL_BODIES, r.body) ? r.body : 'mars', kind: String(r.kind || 'relay').slice(0, 24) }));
  }
  if (raw.dtnBuffers && typeof raw.dtnBuffers === 'object' && !Array.isArray(raw.dtnBuffers)) {
    for (const k of Object.keys(raw.dtnBuffers).slice(0, 32)) {
      if (own(CELESTIAL_BODIES, k)) o.dtnBuffers[k] = Math.max(0, Math.round(num(raw.dtnBuffers[k], 0)));
    }
  }
  if (Array.isArray(raw.dsnSites)) {
    o.dsnSites = [...new Set(raw.dsnSites.filter(isCity))].slice(0, 32);
  }
  if (raw.reserved && typeof raw.reserved === 'object' && !Array.isArray(raw.reserved)) {
    o.reserved = { ...raw.reserved };
  }
  s.space = o;
}

/* === 3. Dynamic Orbital Mechanics, Light-Time & Solar Conjunction === */
const spaceRad = d => d * Math.PI / 180;
const spaceDeg = r => r * 180 / Math.PI;
const spaceNorm360 = d => ((d % 360) + 360) % 360;

function spaceHelioXY(body, day) {
  const ang = spaceRad(spaceNorm360((body.phase0Deg || 0) + (360 / (body.periodDays || 365.256)) * day));
  const e = body.ecc || 0;
  const r = (body.orbitAu || 1) * (1 - e * e) / (1 + e * Math.cos(ang));
  return { x: r * Math.cos(ang), y: r * Math.sin(ang), rAu: r, lonDeg: spaceNorm360(spaceDeg(ang)) };
}

function spaceOrbitalState(bodyId = 'mars', day = (S && S.day) || 0) {
  const B = CELESTIAL_BODIES[bodyId];
  if (!B) return null;
  const earth = spaceHelioXY(CELESTIAL_BODIES.earth, day);
  if (bodyId === 'earth') {
    return {
      bodyId, day, earthLonDeg: earth.lonDeg, bodyLonDeg: earth.lonDeg,
      distKm: 0, distAu: 0, oneWaySec: 0, rttSec: 0, phaseDeg: 0, sunAngleDeg: 180,
      conjunction: false, nextConjunctionDays: null, nextOppositionDays: null,
      earthXY: earth, bodyXY: earth,
    };
  }
  if (B.parent === 'earth') {
    const ang = spaceRad(spaceNorm360((B.phase0Deg || 0) + (360 / (B.periodDays || 27.322)) * day));
    const distKm = Math.round((B.meanKm || 384400) * (1 - (B.ecc || 0) * Math.cos(ang)));
    const oneWaySec = distKm / SPACE_C_KM_S;
    return {
      bodyId, day, earthLonDeg: earth.lonDeg, bodyLonDeg: spaceNorm360(spaceDeg(ang)),
      distKm, distAu: distKm / SPACE_AU_KM, oneWaySec, rttSec: oneWaySec * 2,
      phaseDeg: spaceNorm360(spaceDeg(ang)), sunAngleDeg: 90,
      conjunction: false, nextConjunctionDays: null, nextOppositionDays: null,
      earthXY: earth,
      bodyXY: { x: earth.x + Math.cos(ang) * 0.19, y: earth.y + Math.sin(ang) * 0.19, rAu: 0.19 },
    };
  }
  const target = spaceHelioXY(B, day);
  const dx = target.x - earth.x, dy = target.y - earth.y;
  const distAu = Math.hypot(dx, dy);
  const distKm = Math.round(distAu * SPACE_AU_KM);
  const oneWaySec = distKm / SPACE_C_KM_S;
  // Angle at Earth between Sun (-earth) and target (target - earth)
  const seDot = (-earth.x * dx + -earth.y * dy) / Math.max(1e-9, Math.hypot(earth.x, earth.y) * distAu);
  const sunAngleDeg = spaceDeg(Math.acos(clamp(seDot, -1, 1)));
  // Conjunction occurs when target is on the far side of the Sun (distAu > earth.rAu) and angular separation < threshold
  const conjunction = !!B.conjunction && distAu > earth.rAu && sunAngleDeg < SPACE_CONJUNCTION_DEG;
  const relDeg = spaceNorm360(earth.lonDeg - target.lonDeg); // 0° = opposition, 180° = superior conjunction
  const synodic = Math.abs(1 / (1 / SPACE_EARTH_PERIOD - 1 / B.periodDays));
  const toConjDeg = spaceNorm360(180 - relDeg);
  const toOppDeg = spaceNorm360(360 - relDeg);
  const nextConjunctionDays = conjunction ? 0 : Math.round((toConjDeg / 360) * synodic);
  const nextOppositionDays = relDeg < 2 || relDeg > 358 ? 0 : Math.round((toOppDeg / 360) * synodic);
  return {
    bodyId, day, earthLonDeg: earth.lonDeg, bodyLonDeg: target.lonDeg,
    distKm, distAu, oneWaySec, rttSec: oneWaySec * 2,
    phaseDeg: relDeg, sunAngleDeg, conjunction,
    nextConjunctionDays, nextOppositionDays,
    earthXY: earth, bodyXY: target,
  };
}

function spaceLinkBudget(bodyId = 'mars', day = (S && S.day) || 0, opts = {}) {
  const B = CELESTIAL_BODIES[bodyId];
  const st = spaceOrbitalState(bodyId, day);
  if (!B || !st) return null;
  const mode = opts.mode === 'ka' ? 'ka' : 'optical';
  const relayBypass = !!opts.relay;
  if (st.conjunction && !relayBypass) {
    return {
      ok: false, reason: 'solar_conjunction', mode,
      distKm: st.distKm, oneWaySec: st.oneWaySec, rttSec: st.rttSec,
      maxMbps: 0, dtnBufferTb: B.dtnMinTb || 240,
      recommendedRelay: 'Sun–Earth L4/L5 Optical Relay',
    };
  }
  const refKm = B.linkRefKm || 384400;
  const refMbps = mode === 'optical' ? (B.optMbpsRef || 1000) : (B.kaMbpsRef || 50);
  // Inverse-square attenuation clamped softly for adaptive coding & modulation (ACM)
  const factor = Math.pow(refKm / Math.max(1000, st.distKm), 1.65);
  const weatherMul = mode === 'optical' ? (opts.clearSky === false ? 0.45 : 1) : 0.96;
  const relayMul = st.conjunction && relayBypass ? 0.55 : 1;
  const maxMbps = Math.max(0.5, +(refMbps * clamp(factor, 0.04, 4.0) * weatherMul * relayMul).toFixed(1));
  // Buffer needed to store telemetry/bundles across worst-case outage or round-trip custody window
  const holdHours = B.conjunction ? (relayBypass ? 4 : 24 * (B.conjunctionDays || 14)) : 2;
  const dtnBufferTb = Math.max(B.dtnMinTb || 4, Math.ceil((maxMbps * 3600 * holdHours) / (8 * 1e6)));
  return {
    ok: true, reason: st.conjunction ? 'l4_relay_bypass' : 'clear_los', mode,
    distKm: st.distKm, oneWaySec: st.oneWaySec, rttSec: st.rttSec,
    maxMbps, dtnBufferTb,
    recommendedRelay: B.conjunction ? 'Sun–Earth L4/L5 Optical Relay' : 'Lunar South-Pole Halo Relay',
  };
}

function spaceDsnReadiness(s = S) {
  const P = s && s.pie;
  const dishes = (P && Array.isArray(P.dishes)) ? P.dishes.filter(d => s.pops && s.pops[d.city]) : [];
  const sectors = DSN_SECTORS.map(sec => {
    const matching = dishes.filter(d => {
      const lon = CITY[d.city] && CITY[d.city].lon;
      return isFinite(lon) && lon >= sec.lonMin && lon < sec.lonMax;
    });
    const best = matching.slice().sort((a, b) => (b.ant * (b.array2 ? 2 : 1)) - (a.ant * (a.array2 ? 2 : 1)))[0] || null;
    const bestAnt = best ? best.ant : 0;
    const prog = Math.min(1, bestAnt / 8);
    const ready = bestAnt >= 8;
    return { id: sec.id, nameKey: sec.nameKey, refCities: sec.refCities, cityIds: sec.cityIds || [], count: matching.length, bestCity: best ? best.city : null, bestAnt, prog, ready };
  });
  const covered = sectors.filter(x => x.ready).length;
  const sectorProg = sectors.reduce((a, x) => a + x.prog, 0) / 3;
  const hasLasers = !!(P && P.rd && P.rd.las);
  const hasHighBand = !!(P && P.rd && (P.rd.vband || P.rd.eband));
  const hasHeavy = !!(P && P.rd && P.rd.heavy);
  const score = Math.round(sectorProg * 55 + (hasLasers ? 20 : 0) + (hasHighBand ? 15 : 0) + (hasHeavy ? 10 : 0));
  return { sectors, covered, totalSectors: 3, hasLasers, hasHighBand, hasHeavy, score };
}

/* === 4. Public Extension API (window.SOT_SPACE) === */
const DEEP_SPACE_API = {
  version: '1.0-reserved',
  protocols: SPACE_PROTOCOLS,
  listBodies: () => Object.values(CELESTIAL_BODIES),
  getBody: id => CELESTIAL_BODIES[id] || null,
  registerCelestialBody(def) {
    if (!def || typeof def.id !== 'string' || !def.id.trim()) return false;
    CELESTIAL_BODIES[def.id] = { playable: false, status: 'custom', ...def };
    return true;
  },
  registerDeepSpaceRelay(def) {
    if (!def || typeof def.id !== 'string') return false;
    SPACE_HOOKS.relays.push({ ...def });
    return true;
  },
  registerComputeHook(fn) {
    if (typeof fn !== 'function') return false;
    SPACE_HOOKS.compute.push(fn);
    return true;
  },
  orbitalState: spaceOrbitalState,
  linkBudget: spaceLinkBudget,
  dsnReadiness: spaceDsnReadiness,
};
if (typeof window !== 'undefined') window.SOT_SPACE = DEEP_SPACE_API;

/* === 5. Formatting & Orbital Telemetry HUD === */
function spaceFmtLight(sec) {
  if (!(sec > 0)) return '0 ms';
  if (sec < 1) return (sec * 1000).toFixed(1) + ' ms';
  if (sec < 90) return sec.toFixed(2) + ' s';
  const m = Math.floor(sec / 60), s = Math.round(sec % 60);
  return `${m}m ${String(s).padStart(2, '0')}s`;
}

function spaceFmtKm(km) {
  if (km >= 1e6) return (km / 1e6).toFixed(2) + 'M km';
  if (km >= 1e3) return Math.round(km).toLocaleString() + ' km';
  return km + ' km';
}

function pieGlobeHudHtml() {
  const P = S && S.pie;
  if (!P || !P.co) return '';
  const live = Object.keys(CRUSTS).reduce((a, id) => a + pieLive(id), 0);
  const las = Object.keys(CRUSTS).reduce((a, id) => a + pieLiveLas(id), 0);
  const Q = R && R.pie;
  const g = Q && Q.flows ? Q.flows.reduce((a, f) => a + (f.g || 0), 0) : 0;
  return `<div class="pghud" aria-label="${esc(tr('space.hud_aria'))}">
    <span>🛰️ <b>${live.toLocaleString()}</b></span>
    <span>🔦 <b>${las.toLocaleString()}</b></span>
    <span>📡 <b>${P.dishes.length}</b></span>
    <span>⚡ <b>${fmtG(g)}</b></span>
  </div>`;
}

function pieCrustFilterHtml() {
  const P = S && S.pie;
  if (!P || !P.co) return '';
  const hid = UI.pieCrHide || {};
  const cols = ['#60a5fa', '#ffd23f', '#ff4f9a', '#a78bfa'];
  const ids = Object.keys(CRUSTS);
  return `<div class="pgfilters" role="group" aria-label="${esc(tr('space.layer_filter'))}">
    ${ids.map((id, i) => {
      const on = !hid[id], nm = tr(CRUSTS[id].n).replace(/\s*\(.*\)$/, '');
      return `<button class="pgchip${on ? ' on' : ''}" data-act="pieCrustVis" data-args='${JSON.stringify({ cr: id })}' aria-pressed="${on}"><i style="background:${cols[i % 4]}"></i>${esc(nm)}</button>`;
    }).join('')}
  </div>`;
}

/* === 6. Interactive 🪐 Deep Space & Interplanetary Tab UI + Live 2D Orbital Canvas === */
function pieSpaceHtml(P) {
  const body = own(CELESTIAL_BODIES, UI.spaceBody) && UI.spaceBody !== 'earth' ? UI.spaceBody : 'mars';
  const mode = UI.spaceMode === 'ka' ? 'ka' : 'optical';
  const dayOff = clamp(UI.spaceDayOff | 0, 0, 780);
  const simDay = (S ? S.day : 0) + dayOff;
  const st = spaceOrbitalState(body, simDay);
  const bud = spaceLinkBudget(body, simDay, { mode });
  const budRelay = st.conjunction ? spaceLinkBudget(body, simDay, { mode, relay: true }) : null;
  const dsn = spaceDsnReadiness(S);
  const bodies = ['leo', 'luna', 'mars'];

  let h = `<div class="sp-wrap">
    <div class="sp-top">
      <div class="sp-stage">
        <canvas class="sp-cv" width="560" height="360" role="img" aria-label="${esc(tr('space.map_aria'))}"></canvas>
        <div class="sp-badge">${st.conjunction ? `<span class="tag restrictive">☀️ ${tr('space.conjunction_now')}</span>` : `<span class="tag open">📡 ${tr('space.los_clear')}</span>`}</div>
        <div class="sp-controls">
          <div class="seg">${bodies.map(id => segB(`${CELESTIAL_BODIES[id].icon} ${tr(CELESTIAL_BODIES[id].nameKey)}`, 'pieSpaceBody', { body: id }, body === id)).join('')}</div>
          <div class="seg">${segB('🔦 ' + tr('ux.space_optical'), 'pieSpaceMode', { mode: 'optical' }, mode === 'optical')}${segB('📻 ' + tr('ux.space_ka'), 'pieSpaceMode', { mode: 'ka' }, mode === 'ka')}</div>
        </div>
        <div class="sp-scrub">
          <label for="spDayRange"><span>🗓️ ${tr('space.epoch_label', { d: dateStr(simDay), off: dayOff })}</span>
            <input id="spDayRange" type="range" min="0" max="780" step="5" value="${dayOff}" data-chg="pieSpaceDay">
          </label>
          <div class="btns">
            ${btn(tr('space.day_now'), 'pieSpaceDay', { v: 0 }, dayOff === 0 ? 'sm' : 'ghost sm')}
            ${body === 'mars' && st.nextOppositionDays !== null ? btn(tr('space.jump_opp'), 'pieSpaceDay', { v: (dayOff + st.nextOppositionDays) % 780 }, 'ghost sm') : ''}
            ${body === 'mars' && st.nextConjunctionDays !== null ? btn(tr('space.jump_conj'), 'pieSpaceDay', { v: (dayOff + st.nextConjunctionDays) % 780 }, 'ghost sm') : ''}
          </div>
        </div>
      </div>
      <div class="sp-info">
        <div class="panel2">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
            <h3 style="margin:0">${CELESTIAL_BODIES[body].icon} ${tr(CELESTIAL_BODIES[body].nameKey)}</h3>
            <span class="tag ${CELESTIAL_BODIES[body].status === 'live' ? 'open' : 'selective'}">${CELESTIAL_BODIES[body].status === 'live' ? tr('space.status_live') : tr('space.status_reserved')}</span>
          </div>
          <p class="meta" style="margin:4px 0 8px">${tr(CELESTIAL_BODIES[body].hubKey)}</p>
          <div class="kv"><span>${tr('space.dist_lbl')}</span><b>${spaceFmtKm(st.distKm)}${st.distAu >= 0.01 ? ` (${st.distAu.toFixed(3)} AU)` : ''}</b></div>
          <div class="kv"><span>${tr('space.owlt_lbl')}</span><b>${spaceFmtLight(st.oneWaySec)}</b></div>
          <div class="kv"><span>${tr('space.rtt_lbl')}</span><b>${spaceFmtLight(st.rttSec)}</b></div>
          <div class="kv"><span>${tr('space.rate_lbl')}</span><b style="color:${bud.ok ? 'var(--eye)' : 'var(--bad)'}">${bud.ok ? (bud.maxMbps >= 1000 ? (bud.maxMbps / 1000).toFixed(2) + ' Gbps' : bud.maxMbps + ' Mbps') : tr('space.blackout')}</b></div>
          <div class="kv"><span>${tr('space.dtn_buf_lbl')}</span><b>${bud.dtnBufferTb.toLocaleString()} TB</b></div>
          ${body === 'mars' ? `<div class="kv"><span>${tr('space.conj_lbl')}</span><b>${st.conjunction ? tr('space.conjunction_now') : tr('space.in_days', { d: st.nextConjunctionDays })}</b></div>` : ''}
          ${budRelay ? `<p class="why" style="margin-top:6px">☀️ ${tr('space.conj_relay_hint', { rate: budRelay.maxMbps >= 1000 ? (budRelay.maxMbps / 1000).toFixed(2) + ' Gbps' : budRelay.maxMbps + ' Mbps' })}</p>` : ''}
        </div>
        <div class="panel2" style="margin-top:10px">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
            <h3 style="margin:0">📡 ${tr('space.dsn_title')}</h3>
            <span class="tag ${dsn.score >= 80 ? 'open' : dsn.score >= 40 ? 'paid' : 'st'}">${dsn.score}%</span>
          </div>
          <p class="meta" style="margin:4px 0 6px">${tr('space.dsn_lead')}</p>
          <div class="bar ${dsn.score >= 80 ? 'me' : dsn.score >= 40 ? 'warn' : ''}"><i style="width:${dsn.score}%"></i></div>
          ${dsn.sectors.map(sec => { const rec = Array.isArray(sec.cityIds) && sec.cityIds.length ? sec.cityIds.filter(isCity).map(c => cityName(c)).join(' / ') : String(sec.refCities || ''); return `<div class="kv"><span>${sec.ready ? '✅' : sec.bestAnt > 0 ? '🟡' : '⬜'} ${tr(sec.nameKey)}</span><b>${sec.bestCity ? `${esc(cityName(sec.bestCity))} (${sec.bestAnt}/8📡)` : tr('space.dsn_none')}</b></div>${sec.ready ? '' : `<div class="meta" style="margin:-1px 0 4px 20px">${tr('ux.space_dsn_rec', { cities: rec })}</div>`}`; }).join('')}
          <div class="kv"><span>${dsn.hasLasers ? '✅' : '⬜'} ${tr('space.req_lasers')}</span><b>${dsn.hasLasers ? tr('common.done') : tr('space.req_pending')}</b></div>
          <div class="kv"><span>${dsn.hasHighBand ? '✅' : '⬜'} ${tr('space.req_band')}</span><b>${dsn.hasHighBand ? tr('common.done') : tr('space.req_pending')}</b></div>
          <div class="kv"><span>${dsn.hasHeavy ? '✅' : '⬜'} ${tr('space.req_heavy')}</span><b>${dsn.hasHeavy ? tr('common.done') : tr('space.req_pending')}</b></div>
          ${dsn.score < 100 ? `<div class="btns" style="margin-top:8px">${dsn.covered < 3 ? btn('📡 ' + tr('ux.space_go_dish'), 'pieTab', { t: 'dish' }, 'ghost sm') : ''}${!dsn.hasLasers || !dsn.hasHighBand || !dsn.hasHeavy ? btn('🧪 ' + tr('ux.space_go_rd'), 'pieTab', { t: 'co' }, 'ghost sm') : ''}</div>` : ''}
        </div>
      </div>
    </div>
    <div class="panel2" style="margin-top:10px">
      <h3 style="margin:0 0 6px">🪐 ${tr('space.arch_title')}</h3>
      <p class="meta" style="margin:0 0 8px">${tr('space.arch_lead')}</p>
      <div class="sp-protos">
        ${Object.values(SPACE_PROTOCOLS).map(pr => `<div class="sp-pcard"><div class="nm"><b>${tr(pr.nameKey)}</b></div><small class="meta">${tr(pr.descKey)}</small></div>`).join('')}
      </div>
      <div class="meta" style="margin-top:8px">✨ ${tr('space.arch_hooks', { bodies: Object.keys(CELESTIAL_BODIES).length })}</div>
    </div>
  </div>`;
  return h;
}

function spaceMapDraw(cv) {
  if (!cv || !cv.getContext) return;
  const ctx = cv.getContext('2d');
  const W = cv.clientWidth || 560, H = cv.clientHeight || 360;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) {
    cv.width = Math.round(W * dpr);
    cv.height = Math.round(H * dpr);
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const body = own(CELESTIAL_BODIES, UI.spaceBody) && UI.spaceBody !== 'earth' ? UI.spaceBody : 'mars';
  const mode = UI.spaceMode === 'ka' ? 'ka' : 'optical';
  const simDay = (S ? S.day : 0) + clamp(UI.spaceDayOff | 0, 0, 780);
  const stEarth = spaceOrbitalState('earth', simDay);
  const stMars = spaceOrbitalState('mars', simDay);
  const stLuna = spaceOrbitalState('luna', simDay);
  const stSel = body === 'mars' ? stMars : body === 'luna' ? stLuna : spaceOrbitalState('leo', simDay);

  // Deep space background gradient + deterministic starfield
  const bg = ctx.createRadialGradient(W * 0.5, H * 0.5, 10, W * 0.5, H * 0.5, Math.max(W, H) * 0.72);
  bg.addColorStop(0, '#131d47');
  bg.addColorStop(1, '#070b1f');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  let seed = 42;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  for (let i = 0; i < 80; i++) {
    const sx = rnd() * W, sy = rnd() * H, sr = 0.6 + rnd() * 1.1;
    ctx.fillRect(sx, sy, sr, sr);
  }

  const cx = W * 0.5, cy = H * 0.52;
  const scale = Math.min(W, H) * 0.25; // 1 AU = scale px (Mars ~1.52 AU fits inside comfortably)
  const pt = p => [cx + p.x * scale, cy - p.y * scale];

  // Orbit rings: Earth (1.0 AU) and Mars (1.524 AU)
  ctx.save();
  ctx.setLineDash([4, 5]);
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = 'rgba(56,189,248,0.35)';
  ctx.beginPath(); ctx.arc(cx, cy, scale * 1.0, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = 'rgba(249,115,22,0.35)';
  ctx.beginPath(); ctx.arc(cx, cy, scale * 1.524, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // Sun glow
  const sg = ctx.createRadialGradient(cx, cy, 3, cx, cy, 26);
  sg.addColorStop(0, '#fff7c2');
  sg.addColorStop(0.4, '#fbbf24');
  sg.addColorStop(1, 'rgba(251,191,36,0)');
  ctx.fillStyle = sg;
  ctx.beginPath(); ctx.arc(cx, cy, 26, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fef08a';
  ctx.beginPath(); ctx.arc(cx, cy, 10, 0, Math.PI * 2); ctx.fill();

  const [ex, ey] = pt(stEarth.earthXY);
  const [mx, my] = pt(stMars.bodyXY);
  const [lx, ly] = pt(stLuna.bodyXY);

  // Reserved Sun-Earth L4 & L5 relay markers (±60° ahead/behind Earth)
  for (const [lbl, off] of [['L4', 60], ['L5', -60]]) {
    const a = spaceRad(stEarth.earthLonDeg + off);
    const rx = cx + Math.cos(a) * scale, ry = cy - Math.sin(a) * scale;
    ctx.strokeStyle = 'rgba(167,139,250,0.75)';
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(rx, ry, 4.5, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = 'rgba(196,181,253,0.85)';
    ctx.font = '700 10px Nunito,sans-serif';
    ctx.fillText(lbl, rx + 7, ry + 3);
  }

  // Lunar orbit circle around Earth (visualized at enlarged scale)
  ctx.strokeStyle = 'rgba(226,232,240,0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(ex, ey, scale * 0.19, 0, Math.PI * 2); ctx.stroke();

  // Active Deep-Space Link Beam
  const [tx, ty] = body === 'mars' ? [mx, my] : body === 'luna' ? [lx, ly] : [ex + 16, ey - 14];
  ctx.save();
  if (stSel.conjunction) {
    // Solar Conjunction exclusion zone & blocked direct beam
    ctx.strokeStyle = 'rgba(248,113,113,0.85)';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 5]);
    ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(tx, ty); ctx.stroke();
    // Draw suggested L4 optical bypass arc in lavender
    const a4 = spaceRad(stEarth.earthLonDeg + 60);
    const l4x = cx + Math.cos(a4) * scale, l4y = cy - Math.sin(a4) * scale;
    ctx.strokeStyle = 'rgba(167,139,250,0.85)';
    ctx.setLineDash([3, 3]);
    ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(l4x, l4y); ctx.lineTo(tx, ty); ctx.stroke();
  } else {
    ctx.strokeStyle = mode === 'optical' ? '#38bdf8' : '#fbbf24';
    ctx.lineWidth = 2.4;
    ctx.shadowColor = mode === 'optical' ? '#38bdf8' : '#fbbf24';
    ctx.shadowBlur = 10;
    ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(tx, ty); ctx.stroke();
  }
  ctx.restore();

  // Draw Earth, Moon, Mars discs + anti-overlap labels
  const drawBody = (x, y, r, col, label, sel, align = 'left', dy = 4) => {
    if (sel) {
      ctx.beginPath(); ctx.arc(x, y, r + 5, 0, Math.PI * 2);
      ctx.strokeStyle = '#ff4f9a'; ctx.lineWidth = 2; ctx.stroke();
    }
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = col; ctx.fill();
    ctx.strokeStyle = '#070b1f'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.save();
    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 11px Nunito,sans-serif';
    const pad = r + 6;
    let tx = align === 'right' ? x - pad : x + pad;
    let ta = align;
    if (ta === 'left' && tx > W - 42) { ta = 'right'; tx = x - pad; }
    else if (ta === 'right' && tx < 42) { ta = 'left'; tx = x + pad; }
    ctx.textAlign = ta;
    ctx.fillText(label, tx, clamp(y + dy, 34, H - 8));
    ctx.restore();
  };
  const moonRight = lx >= ex, moonBelow = ly >= ey;
  const earthDy = my < ey ? 16 : (moonBelow ? -9 : 14);
  drawBody(ex, ey, 8, '#38bdf8', tr('space.body_earth'), body === 'leo', moonRight ? 'right' : 'left', earthDy);
  drawBody(lx, ly, 4.5, '#e2e8f0', tr('space.body_luna'), body === 'luna', moonRight ? 'left' : 'right', moonBelow ? 10 : -6);
  drawBody(mx, my, 6.5, '#f97316', tr('space.body_mars'), body === 'mars', mx > W * 0.72 ? 'right' : 'left', my < ey ? -8 : 4);

  // Top-left live telemetry caption inside canvas
  ctx.fillStyle = 'rgba(248,250,252,0.88)';
  ctx.font = '700 11.5px Nunito,sans-serif';
  ctx.fillText(`${CELESTIAL_BODIES[body].icon} ${spaceFmtKm(stSel.distKm)} · RTT ${spaceFmtLight(stSel.rttSec)}`, 12, 20);
}
