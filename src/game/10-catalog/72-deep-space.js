/* ---------- Deep-Space & Interplanetary Network Catalog (Reserved Architecture v1) ----------
   Physical constants, celestial body registry, DTN Bundle Protocol specs, and deep-space link templates.
   Designed as an extensible foundation for future Lunar, Martian, and Lagrange-point relay expansions
   without adding runtime overhead to Earth-only routing. */
const SPACE_C_KM_S = 299792.458;
const SPACE_AU_KM = 149597870.7;
const SPACE_CONJUNCTION_DEG = 2.5;
const SPACE_MARS_SYNODIC = 779.94;
const SPACE_EARTH_PERIOD = 365.256;
const SPACE_MARS_PERIOD = 686.98;
const SPACE_LUNA_PERIOD = 27.322;

const SPACE_PROTOCOLS = {
  bpv7: {
    id: 'bpv7',
    rfc: 'RFC 9171',
    nameKey: N_('space.proto_bpv7_n'),
    descKey: N_('space.proto_bpv7_d'),
    custody: true,
    delayTolerant: true,
  },
  ltp: {
    id: 'ltp',
    rfc: 'RFC 5326',
    nameKey: N_('space.proto_ltp_n'),
    descKey: N_('space.proto_ltp_d'),
    custody: false,
    delayTolerant: true,
  },
  dsoc: {
    id: 'dsoc',
    rfc: 'CCSDS 141.0',
    nameKey: N_('space.proto_dsoc_n'),
    descKey: N_('space.proto_dsoc_d'),
    custody: false,
    delayTolerant: true,
  },
};

// Baseline Celestial Body Registry. Future DLC/mods can add Venus, L1/L2/L4/L5 relays, or Jovian moons via SOT_SPACE.registerCelestialBody().
const CELESTIAL_BODIES = {
  earth: {
    id: 'earth',
    kind: 'planet',
    icon: '🌍',
    nameKey: N_('space.body_earth'),
    hubKey: N_('space.hub_earth'),
    orbitAu: 1.0,
    periodDays: SPACE_EARTH_PERIOD,
    phase0Deg: 20,
    color: '#38bdf8',
    radiusPx: 9,
    conjunction: false,
    playable: true,
    status: 'live',
  },
  leo: {
    id: 'leo',
    kind: 'shell',
    icon: '🛰️',
    nameKey: N_('space.body_leo'),
    hubKey: N_('space.hub_leo'),
    parent: 'earth',
    meanKm: 550,
    ecc: 0,
    periodDays: 0.066,
    phase0Deg: 0,
    color: '#ff4f9a',
    radiusPx: 4,
    conjunction: false,
    playable: true,
    status: 'live',
  },
  luna: {
    id: 'luna',
    kind: 'moon',
    icon: '🌕',
    nameKey: N_('space.body_luna'),
    hubKey: N_('space.hub_luna'),
    parent: 'earth',
    meanKm: 384400,
    ecc: 0.0549,
    periodDays: SPACE_LUNA_PERIOD,
    phase0Deg: 42,
    color: '#e2e8f0',
    radiusPx: 6,
    conjunction: false,
    playable: false,
    status: 'reserved',
    linkRefKm: 384400,
    kaMbpsRef: 622,
    optMbpsRef: 25000,
    dtnMinTb: 8,
  },
  mars: {
    id: 'mars',
    kind: 'planet',
    icon: '🔴',
    nameKey: N_('space.body_mars'),
    hubKey: N_('space.hub_mars'),
    orbitAu: 1.5237,
    ecc: 0.0934,
    periodDays: SPACE_MARS_PERIOD,
    phase0Deg: 95,
    color: '#f97316',
    radiusPx: 7.5,
    conjunction: true,
    conjunctionDays: 14,
    playable: false,
    status: 'reserved',
    linkRefKm: 78000000,
    kaMbpsRef: 42,
    optMbpsRef: 1200,
    dtnMinTb: 240,
  },
};

// 3-longitude Earth rotation coverage complexes required for 24/7 continuous deep-space tracking (~120° spacing).
const DSN_SECTORS = [
  { id: 'amer', nameKey: N_('space.dsn_amer'), refCities: 'Goldstone / Mexico / Santiago', cityIds: ['lax', 'mex', 'scl'], lonMin: -170, lonMax: -30 },
  { id: 'emea', nameKey: N_('space.dsn_emea'), refCities: 'Madrid / Frankfurt / Johannesburg', cityIds: ['mad', 'fra', 'jnb'], lonMin: -30, lonMax: 70 },
  { id: 'apac', nameKey: N_('space.dsn_apac'), refCities: 'Canberra / Kashgar / Jiamusi / Tokyo', cityIds: ['syd', 'urc', 'tok', 'sin'], lonMin: 70, lonMax: 180 },
];

// Reserved hook pipeline for future interplanetary compute(), daily ticks, and relay routing.
const SPACE_HOOKS = { compute: [], day: [], relays: [] };
