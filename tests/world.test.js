// The world: cities, countries, borders and where cables land.
// One block per area, each in a function of its own so their names never clash.

// ─── any-home-city ─────────────────────────────────────────────────────────────────────────────────────────────────
(() => {
const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./harness');
const { lit } = require('../scripts/lib/js-literal');

const choose = (ev, v) => ev(`(()=>{const s=document.getElementById('homeSel');s.value=${lit(v)};s.dispatchEvent(new Event('change',{bubbles:true}));})()`);

test('picking any city starts the network there, and the line under the drawer follows the choice', () => {
  const { ev, errors } = load();
  ev("ACT.titleStep({s:'co'})");
  choose(ev, 'lis');
  assert.equal(ev('UI.startCity'), 'lis');
  assert.equal(ev("document.getElementById('homeWhat').textContent"), 'Lisbon · ' + ev("REG[CITY.lis.reg]"), 'and names the city in full');
  choose(ev, 'nyc');
  assert.equal(ev("document.getElementById('homeWhat').textContent"), ev("tr('title.huge_eyeball_market_pricey')"), 'a suggested home says what it is like');
  choose(ev, 'akl');
  ev("ACT.start({});if(UI.pendGame)ACT.pitchSkip()");
  assert.equal(ev('S.home'), 'akl');
  assert.ok(ev("!!S.pops.akl"), 'the first POP is in Auckland');
  assert.ok(ev("NETS.some(n=>sellsAt(n,'akl'))"), 'with transit to buy');
  assert.deepEqual(errors, []);
});
})();

// ─── au-north ──────────────────────────────────────────────────────────────────────────────────────────────────────
(() => {
// #255: northern Australia. Port Hedland lands the cable up to Darwin and the one out to Singapore, Townsville is North
// Queensland's data centre, Alice Springs sits in the middle with no sea at all. In the wet season (November to April)
// a cut on land in the tropical north takes twice as long to reach.
const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./harness');

const J = (ev, code) => JSON.parse(ev(`JSON.stringify(${code})`));

test('#255 the wet season doubles the time to reach a cut in the tropical north, and only there', () => {
  const { ev, errors } = load();
  ev("ACT.start({});S.cash=1e9;S.lvl=6;for(const g of GOALS)S.done[g.id]=0;S.nextFail=S.nextEvent=1e9;");
  const cut = (a, b, month) => {
    ev(`S.day=dayOf(cal(S.day).y,${month},15);S.inc=[];S.links=[{id:'l',a:'${a}',b:'${b}',kind:'wave',sub:false,tier:0,km:kmBetween('${a}','${b}'),cut:0,mo:1000}];compute();`);
    ev("Math.random=(()=>{let s=7;return()=>{s=(s*16807)%2147483647;return s/2147483647;};})();fireFailure('cut')");
    const i = J(ev, "S.inc.find(i=>i.type==='cut')");
    return { days: i.until - ev('S.day'), msg: i.msg };
  };
  const wet = cut('tsv', 'bne', 0), dry = cut('tsv', 'bne', 6), south = cut('syd', 'mel', 0);
  assert.equal(wet.days, dry.days * 2, 'January takes twice as long as July in Townsville');
  assert.match(wet.msg, /wet season washed out the track/);
  assert.doesNotMatch(dry.msg, /wet season/);
  assert.equal(south.days, dry.days, 'Sydney–Melbourne has no wet season');
  assert.equal(ev("CITY.drw.wet&&CITY.phe.wet&&!CITY.asp.wet"), true, 'Darwin is tropical too; Alice Springs is desert');
  assert.deepEqual(errors, []);
});
})();

// ─── bilbao-landing ────────────────────────────────────────────────────────────────────────────────────────────────
(() => {
const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./harness');
const { lit } = require('../scripts/lib/js-literal');

const start = "ACT.start({});S.cash=1e9;S.nextFail=1e9;S.nextEvent=1e9;for(const g of GOALS)S.done[g.id]=0";

test('transit and peers in Bilbao: the big carriers, Drizzle Electric and Tangerine Telecom; old saves still load', () => {
  const { ev, errors } = load();
  ev(start);
  for (const n of ['lvl', 'cog', 'skl', 'drz', 'tng']) assert.equal(ev(`NET.${n}.pops.includes('bio')`), true, `${n} is in Bilbao`);
  assert.equal(ev("CITY_PDB.bio.join()"), '1,8,1341', 'PeeringDB: one facility, eight networks');
  ev("ACT.buildPop({city:'bio'})");
  for (const n of ['drz', 'tng']) {
    ev(`ACT.buyTransit({city:'bio',net:'${n}',tier:1})`);
    assert.equal(ev(`S.transit.some(t=>t.city==='bio'&&t.net==='${n}')`), true, `${n} sells transit in Bilbao`);
  }
  // A save from before: a Marea link between Ashburn and Madrid.
  ev("ACT.buildPop({city:'ash'});ACT.buildPop({city:'mad'})");
  const save = JSON.parse(ev("JSON.stringify(Object.assign(JSON.parse(JSON.stringify(S)),{links:[{id:'old1',a:'ash',b:'mad',kind:'wave',tier:2,km:6500,mo:100,cut:0,sub:true,cable:'marea',ready:0}]}))"));
  const out = JSON.parse(ev(`JSON.stringify(sanitize(JSON.parse(${lit(JSON.stringify(save))})).links.map(l=>[l.a,l.b,l.cable]))`));
  assert.deepEqual(out, [['ash', 'mad', null]], 'the link survives as a plain subsea link');
  for (const z of [0.35, 1.4, 6]) ev(`cam.z=${z};draw(performance.now())`);
  assert.deepEqual(errors, []);
});
})();

// ─── border-closed-links ───────────────────────────────────────────────────────────────────────────────────────────
(() => {
// #329: a link a political event takes down (the Gulf spat, Russia's sovereign internet drill) is drawn broken on
// the map, so its panel must say why and for how long, and the link modal must warn before you lease one.
const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./harness');

const start = "ACT.start({});S.cash=1e9;S.lvl=13;S.nextFail=S.nextEvent=1e9;for(const g of GOALS)S.done[g.id]=0;";
const panel = ev => ev("document.getElementById('panel').textContent");

test('#329 a link down for the Gulf spat says so in its panel, with the days left', () => {
  const { ev, errors } = load();
  ev(start + "ACT.launchBB({city:'doh'});S.pops.auh={day:0,bb:null,boost:0,down:0,routers:1,gen:false,rgen:3};compute()");
  ev("S.links.push({id:'w1',a:'doh',b:'auh',kind:'wave',tier:0,km:300,sub:false,mo:1,cut:0,day:0})");
  const id = 'w1';
  ev('S.ev.gulf=S.day+40;compute()');
  assert.equal(ev(`linkDown(S.links.find(l=>l.id==='${id}'))`), true, 'the spat takes it down');
  ev(`selectLink('${id}')`);
  assert.match(panel(ev), /Border closed/);
  assert.match(panel(ev), /Qatar/);
  assert.match(panel(ev), /Back in 40 days/);
  // Leasing another one now warns that it stays dark.
  ev("openLinkModal('doh','auh')");
  assert.match(ev("document.getElementById('modalCard').textContent"), /stay dark/);
  assert.match(ev("dfModalBody('doh','auh',300,0)"), /stay dark/, 'dark fiber warns too');
  // On a phone the panel is a bottom sheet with the same note.
  ev(`closeModal();window.innerWidth=390;selectLink('${id}')`);
  assert.match(panel(ev), /Border closed/);
  ev('window.innerWidth=1280');
  // After the spat, nothing about it.
  ev('S.ev.gulf=0;compute();closeModal()');
  ev(`selectLink('${id}')`);
  assert.doesNotMatch(panel(ev), /Border closed/);
  ev("openLinkModal('doh','auh')");
  assert.doesNotMatch(ev("document.getElementById('modalCard').textContent"), /stay dark/);
  assert.deepEqual(errors, []);
});
})();

// ─── borders-overland ──────────────────────────────────────────────────────────────────────────────────────────────
(() => {
// Fiber over land inside one country: cities on land with no road in (Russia's Arctic and Kamchatka, Alaska, Greenland's
// towns) can be dug to from the rest of their own country, and only their own. North and South Korea, like Kyiv and
// Moscow, get no circuit between them at all.
const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./harness');

const start = "ACT.start({});S.cash=1e9;S.lvl=13;S.nextFail=S.nextEvent=1e9;for(const g of GOALS)S.done[g.id]=0;";

test('cities of one country on one piece of land can build terrestrial fiber between them', () => {
  const { ev, errors } = load();
  ev(start);
  for (const [a, b, why] of [['pvs', 'dyr', 'Pevek–Anadyr, both Chukotka'], ['pvs', 'mos', 'Pevek–Moscow, across Russia'], ['pkc', 'dyr', 'Kamchatka–Anadyr'],
    ['jnu', 'sea', 'Juneau–Seattle, both US'], ['brw', 'ome', "Alaska's Arctic coast"], ['nuk', 'sis', "Greenland's towns, one island"]]) {
    assert.equal(ev(`isSub('${a}','${b}')`), false, `${why}: over land`);
    assert.equal(ev(`dfAllowed('${a}','${b}')`), true, `${why}: dark fiber can be built`);
    assert.equal(ev(`landMult('${a}','${b}')`) < 45, true, `${why}: not priced as a crossing between continents`);
  }
  // Inside one country the route may run the long way round (#527): Kamchatka to Vladivostok, round the Sea of Okhotsk.
  assert.equal(ev("isSub('pkc','vvo')"), false, 'Kamchatka–Vladivostok: Russia may dig round the Sea of Okhotsk');
  assert.ok(ev("landKm('pkc','vvo')") > 1.5 * ev("kmBetween('pkc','vvo')"), 'Kamchatka–Vladivostok runs round the sea');
  ev("UI.lmode='wave';openLinkModal('pvs','dyr')");
  assert.match(ev("document.getElementById('modalCard').textContent"), /Terrestrial/);
  assert.deepEqual(errors, []);
});

test('no circuit of any kind between North and South Korea, and still none between Kyiv and Moscow', () => {
  const { ev, errors } = load();
  ev(start + "ACT.launchBB({city:'icn'});S.pops.fnj={day:0,bb:null,boost:0,down:0,routers:1,gen:false,rgen:3};compute()");
  for (const [a, b, msg] of [['icn', 'fnj', /North and South Korea/], ['fnj', 'icn', /North and South Korea/], ['kyv', 'mos', /Kyiv and Moscow/]]) {
    ev(`UI.pending=null;openLinkModal('${a}','${b}')`);
    assert.match(ev("document.getElementById('modalCard').textContent"), msg);
    assert.equal(ev('UI.pending'), null, 'nothing to order');
    assert.equal(ev(`dfAllowed('${a}','${b}')`), false);
  }
  // Even an action called directly (an agent, a stale window) builds nothing.
  const n = ev('S.links.length');
  ev("UI.pending={a:'icn',b:'fnj'};ACT.buildLink({tier:0});UI.pending={a:'icn',b:'fnj'};UI.dfSrc='build';ACT.orderDf();UI.pending={a:'icn',b:'fnj'};ACT.orderCable()");
  assert.equal(ev('S.links.length'), n);
  // Seoul and Pyongyang are still on one landmass, but a latency customer cannot count on a link between them.
  assert.ok(ev("latFloor('icn','fnj')") > ev("latMaxOf('icn','fnj')"));
  assert.deepEqual(errors, []);
});
})();

// ─── capitals ──────────────────────────────────────────────────────────────────────────────────────────────────────
(() => {
// Every UN member's capital is a city on the map (Vatican City is served from Rome, five kilometres away). Each region's
// list grows as its capitals arrive; a capital is there when a city of that country sits within 25 km of it, or carries
// its name.
const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./harness');

const { ev } = load();
const cities = JSON.parse(ev('JSON.stringify(CITIES.filter(c=>!c.off).map(c=>({id:c.id,name:c.name,cc:c.cc,ll:[c.lon,c.lat],capital:!!c.capital})))'));
const R = Math.PI / 180, km = (a, b) => 6371 * Math.acos(Math.min(1, Math.sin(a[1] * R) * Math.sin(b[1] * R) + Math.cos(a[1] * R) * Math.cos(b[1] * R) * Math.cos((a[0] - b[0]) * R)));
const at = (k, ll) => cities.find((c) => c.cc === k.slice(0, 2) && (km(c.ll, ll) < 25 || c.name === k.slice(3)));
const missing = (caps) => Object.entries(caps).filter(([k, ll]) => !at(k, ll)).map(([k]) => k);

const AMERICAS = {
  'AG Saint John\'s': [-61.85, 17.12], 'BS Nassau': [-77.35, 25.05], 'BB Bridgetown': [-59.62, 13.10], 'BZ Belmopan': [-88.77, 17.25], 'BO Sucre': [-65.26, -19.03],
  'BR Brasília': [-47.88, -15.79], 'CA Ottawa': [-75.70, 45.42], 'CL Santiago': [-70.67, -33.45], 'CO Bogotá': [-74.07, 4.71], 'CR San José': [-84.08, 9.93],
  'CU Havana': [-82.37, 23.11], 'DM Roseau': [-61.39, 15.30], 'DO Santo Domingo': [-69.93, 18.49], 'EC Quito': [-78.47, -0.18], 'SV San Salvador': [-89.19, 13.69],
  'GD Saint George\'s': [-61.75, 12.05], 'GT Guatemala City': [-90.51, 14.63], 'GY Georgetown': [-58.16, 6.80], 'HT Port-au-Prince': [-72.34, 18.54],
  'HN Tegucigalpa': [-87.19, 14.07], 'JM Kingston': [-76.79, 17.97], 'MX Mexico City': [-99.13, 19.43], 'NI Managua': [-86.25, 12.13], 'PA Panama City': [-79.52, 8.98],
  'PY Asunción': [-57.58, -25.26], 'PE Lima': [-77.04, -12.05], 'KN Basseterre': [-62.72, 17.30], 'LC Castries': [-60.99, 14.01], 'VC Kingstown': [-61.22, 13.16],
  'SR Paramaribo': [-55.20, 5.85], 'TT Port of Spain': [-61.51, 10.66], 'US Washington': [-77.04, 38.91], 'UY Montevideo': [-56.16, -34.90], 'VE Caracas': [-66.90, 10.49],
  'AR Buenos Aires': [-58.38, -34.60],
};

const EUROPE = {
  'AL Tirana': [19.82, 41.33], 'AD Andorra la Vella': [1.52, 42.51], 'AT Vienna': [16.37, 48.21], 'BY Minsk': [27.56, 53.90], 'BE Brussels': [4.35, 50.85],
  'BA Sarajevo': [18.41, 43.86], 'BG Sofia': [23.32, 42.70], 'HR Zagreb': [15.98, 45.81], 'CY Nicosia': [33.38, 35.19], 'CZ Prague': [14.44, 50.08],
  'DK Copenhagen': [12.57, 55.68], 'EE Tallinn': [24.75, 59.44], 'FI Helsinki': [24.94, 60.17], 'FR Paris': [2.35, 48.86], 'DE Berlin': [13.40, 52.52],
  'GR Athens': [23.73, 37.98], 'HU Budapest': [19.04, 47.50], 'IS Reykjavik': [-21.94, 64.15], 'IE Dublin': [-6.26, 53.35], 'IT Rome': [12.50, 41.90],
  'LV Riga': [24.11, 56.95], 'LI Vaduz': [9.52, 47.14], 'LT Vilnius': [25.28, 54.69], 'LU Luxembourg': [6.13, 49.61], 'MT Valletta': [14.51, 35.90],
  'MD Chișinău': [28.86, 47.01], 'MC Monaco': [7.42, 43.74], 'ME Podgorica': [19.26, 42.44], 'NL Amsterdam': [4.90, 52.37], 'MK Skopje': [21.43, 41.99],
  'NO Oslo': [10.75, 59.91], 'PL Warsaw': [21.01, 52.23], 'PT Lisbon': [-9.14, 38.72], 'RO Bucharest': [26.10, 44.43], 'RU Moscow': [37.62, 55.76],
  'SM San Marino': [12.45, 43.94], 'RS Belgrade': [20.46, 44.79], 'SK Bratislava': [17.11, 48.15], 'SI Ljubljana': [14.51, 46.06], 'ES Madrid': [-3.70, 40.42],
  'SE Stockholm': [18.07, 59.33], 'CH Bern': [7.45, 46.95], 'UA Kyiv': [30.52, 50.45], 'GB London': [-0.13, 51.51],
};

const MIDEAST = {
  'AF Kabul': [69.17, 34.53], 'AM Yerevan': [44.51, 40.18], 'AZ Baku': [49.87, 40.41], 'BH Manama': [50.59, 26.23], 'GE Tbilisi': [44.79, 41.72],
  'IR Tehran': [51.39, 35.69], 'IQ Baghdad': [44.37, 33.31], 'IL Jerusalem': [35.21, 31.77], 'JO Amman': [35.93, 31.95], 'KZ Astana': [71.45, 51.17],
  'KW Kuwait City': [47.99, 29.38], 'KG Bishkek': [74.59, 42.87], 'LB Beirut': [35.50, 33.89], 'OM Muscat': [58.41, 23.59], 'PK Islamabad': [73.05, 33.68],
  'QA Doha': [51.53, 25.29], 'SA Riyadh': [46.68, 24.71], 'SY Damascus': [36.29, 33.51], 'TJ Dushanbe': [68.77, 38.56], 'TR Ankara': [32.86, 39.93],
  'TM Ashgabat': [58.38, 37.95], 'AE Abu Dhabi': [54.37, 24.45], 'UZ Tashkent': [69.24, 41.30], 'YE Sanaa': [44.19, 15.37],
};

const AFRICA = {
  'AO Luanda': [13.23, -8.84], 'BF Ouagadougou': [-1.53, 12.37], 'BI Gitega': [29.92, -3.43], 'BJ Porto-Novo': [2.63, 6.50], 'BW Gaborone': [25.91, -24.65],
  'CD Kinshasa': [15.27, -4.32], 'CF Bangui': [18.56, 4.39], 'CG Brazzaville': [15.24, -4.27], 'CI Yamoussoukro': [-5.28, 6.82], 'CM Yaoundé': [11.50, 3.87],
  'CV Praia': [-23.51, 14.93], 'DJ Djibouti': [43.15, 11.59], 'DZ Algiers': [3.06, 36.75], 'EG Cairo': [31.24, 30.04], 'ER Asmara': [38.93, 15.32],
  'ET Addis Ababa': [38.75, 9.03], 'GA Libreville': [9.45, 0.39], 'GH Accra': [-0.19, 5.60], 'GM Banjul': [-16.58, 13.45], 'GN Conakry': [-13.68, 9.64],
  'GQ Malabo': [8.78, 3.75], 'GW Bissau': [-15.60, 11.86], 'KE Nairobi': [36.82, -1.29], 'KM Moroni': [43.26, -11.70], 'LR Monrovia': [-10.80, 6.30],
  'LS Maseru': [27.48, -29.31], 'LY Tripoli': [13.19, 32.89], 'MA Rabat': [-6.84, 34.02], 'MG Antananarivo': [47.52, -18.88], 'ML Bamako': [-8.00, 12.64],
  'MR Nouakchott': [-15.98, 18.09], 'MU Port Louis': [57.50, -20.16], 'MW Lilongwe': [33.79, -13.96], 'MZ Maputo': [32.57, -25.97], 'NA Windhoek': [17.08, -22.56],
  'NE Niamey': [2.11, 13.51], 'NG Abuja': [7.49, 9.06], 'RW Kigali': [30.06, -1.94], 'SC Victoria': [55.45, -4.62], 'SD Khartoum': [32.53, 15.50],
  'SL Freetown': [-13.23, 8.48], 'SN Dakar': [-17.45, 14.69], 'SO Mogadishu': [45.32, 2.05], 'SS Juba': [31.58, 4.86], 'ST São Tomé': [6.73, 0.34],
  'SZ Mbabane': [31.14, -26.31], 'TD N’Djamena': [15.04, 12.13], 'TG Lomé': [1.22, 6.13], 'TN Tunis': [10.18, 36.81], 'TZ Dodoma': [35.74, -6.16],
  'UG Kampala': [32.58, 0.35], 'ZA Pretoria': [28.19, -25.75], 'ZM Lusaka': [28.32, -15.39], 'ZW Harare': [31.05, -17.83],
};

const ASIAPAC = {
  'AU Canberra': [149.13, -35.28], 'BD Dhaka': [90.41, 23.81], 'BN Bandar Seri Begawan': [114.94, 4.89], 'BT Thimphu': [89.64, 27.47], 'CN Beijing': [116.40, 39.90],
  'FJ Suva': [178.44, -18.14], 'FM Palikir': [158.16, 6.92], 'ID Jakarta': [106.85, -6.21], 'IN New Delhi': [77.21, 28.61], 'JP Tokyo': [139.69, 35.69],
  'KH Phnom Penh': [104.92, 11.56], 'KI Tarawa': [172.98, 1.33], 'KP Pyongyang': [125.76, 39.04], 'KR Seoul': [126.98, 37.57], 'LA Vientiane': [102.63, 17.97],
  'LK Sri Jayawardenepura Kotte': [79.89, 6.89], 'MH Majuro': [171.38, 7.09], 'MM Naypyidaw': [96.13, 19.76], 'MN Ulaanbaatar': [106.92, 47.92], 'MV Malé': [73.51, 4.18],
  'MY Kuala Lumpur': [101.69, 3.14], 'NP Kathmandu': [85.32, 27.72], 'NR Yaren': [166.92, -0.55], 'NZ Wellington': [174.78, -41.29], 'PG Port Moresby': [147.18, -9.44],
  'PH Manila': [120.98, 14.60], 'PW Ngerulmud': [134.62, 7.50], 'SB Honiara': [159.95, -9.43], 'SG Singapore': [103.82, 1.35], 'TH Bangkok': [100.50, 13.76],
  'TL Dili': [125.57, -8.56], 'TO Nukuʻalofa': [-175.20, -21.14], 'TV Funafuti': [179.19, -8.52], 'VN Hanoi': [105.85, 21.03], 'VU Port Vila': [168.32, -17.73],
  'WS Apia': [-171.76, -13.83],
};

test('the five tables are the 193 UN members, each once', () => {
  const all = [AMERICAS, EUROPE, MIDEAST, ASIAPAC, AFRICA].flatMap((t) => Object.keys(t).map((k) => k.slice(0, 2)));
  assert.equal(all.length, 193);
  assert.equal(new Set(all).size, 193);
});

test('every capital of Africa is a city', () => {
  assert.equal(Object.keys(AFRICA).length, 54);
  assert.deepEqual(missing(AFRICA), []);
});

test('every capital of Asia and the Pacific is a city', () => {
  assert.equal(Object.keys(ASIAPAC).length, 36);
  assert.deepEqual(missing(ASIAPAC), []);
});

test('every capital of the Middle East, the Caucasus and Central Asia is a city', () => {
  assert.equal(Object.keys(MIDEAST).length, 24);
  assert.deepEqual(missing(MIDEAST), []);
  // Bahrain is an island on its cables; the groups already in the game serve the new countries they really run
  assert.ok(ev("CITY.bah.land!==CITY.ruh.land&&CABLE_PAIRS.some(p=>p.cid==='falcon'&&(p.a==='bah'||p.b==='bah'))"));
  for (const [n, cc] of [['stc', 'KW'], ['ord', 'IQ'], ['tng', 'JO'], ['mgf', 'TJ'], ['zai', 'BH']]) assert.ok(ev(`[].concat(NET.${n}.cc).includes('${cc}')`), `${n} serves ${cc}`);
});

test('every capital of Europe is a city', () => {
  assert.equal(Object.keys(EUROPE).length, 44, 'the 44 UN members in Europe (Turkey is with the Middle East)');
  assert.deepEqual(missing(EUROPE), []);
  // the islands land their real cables, and the group networks really serve the new countries
  for (const c of ['mla', 'nic']) assert.ok(ev(`CABLE_PAIRS.some(p=>p.cid==='peace'&&(p.a==='${c}'||p.b==='${c}'))`), `${c} on PEACE`);
  for (const [n, cc] of [['aat', 'HR'], ['tng', 'MD'], ['mts', 'BA'], ['mgt', 'MK'], ['vdp', 'AL'], ['tim', 'SM']]) assert.ok(ev(`[].concat(NET.${n}.cc).includes('${cc}')`), `${n} serves ${cc}`);
});

test('every capital of the Americas is a city', () => {
  assert.equal(Object.keys(AMERICAS).length, 35, 'the 35 UN members of the Americas');
  assert.deepEqual(missing(AMERICAS), []);
});

test('capitals are flagged, so the density rule lets small ones sit near a big city', () => {
  const unflagged = Object.entries(AMERICAS).map(([k, ll]) => at(k, ll))
    .filter((c) => c && !['BS', 'BB', 'BR', 'CA', 'CL', 'CO', 'CR', 'CU', 'DO', 'EC', 'GT', 'JM', 'MX', 'PA', 'PY', 'PE', 'TT', 'US', 'UY', 'VE', 'AR'].includes(c.cc)).filter((c) => !c.capital).map((c) => c.id);
  assert.deepEqual(unflagged, []);
});
})();

// ─── china-gateways ────────────────────────────────────────────────────────────────────────────────────────────────
(() => {
// Physical border stations and submarine landings sell waves. An IP gateway without a physical
// corridor to the other city still needs backhaul. Keep every circuit an older save paid for.
const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./harness');

const start = "ACT.start({});S.cash=1e9;S.lvl=13;S.nextFail=S.nextEvent=1e9;for(const g of GOALS)S.done[g.id]=0;S.cnLic={state:'ok'};";
const pop = c => `S.pops.${c}={day:0,bb:null,boost:0,down:0,routers:1,gen:false,rgen:3};`;
const links = (ev, a, b) => ev(`S.links.filter(l=>[l.a,l.b].sort().join()===[${JSON.stringify(a)},${JSON.stringify(b)}].sort().join()).length`);
const modal = ev => ev("document.getElementById('modal').textContent");
function game(t) {
  const h = load();
  t.after(() => h.dom.window.close());
  h.ev(start + ['fra', 'tok', 'sin', 'mos', 'hkg', 'icn', 'pek', 'sha'].map(pop).join('') + 'compute()');
  return h;
}
const wave = (ev, a, b) => ev(`UI.pending={a:'${a}',b:'${b}'};UI.via='';UI.cnPrem=false;UI.route='';ACT.buildLink({tier:0})`);

test('a wave into mainland China needs a real terrestrial hand-off or cable', (t) => {
  const { ev, errors } = game(t);
  for (const [a, b] of [['fra', 'pek'], ['hkg', 'pek'], ['sin', 'sha'], ['mos', 'sha'], ['pek', 'fra']]) {
    wave(ev, a, b);
    assert.equal(links(ev, a, b), 0, `${a}–${b} is refused`);
  }
  ev("openLinkModal('fra','pek')");
  assert.ok(modal(ev).includes(ev("tr('link_modal.china_gates_only',{city:CITY.pek.name})")));
  wave(ev, 'mos', 'pek');
  assert.equal(links(ev, 'mos', 'pek'), 1, 'Moscow–Beijing over land');
  wave(ev, 'tok', 'sha');
  assert.equal(links(ev, 'tok', 'sha'), 1, 'Tokyo–Shanghai on the APG cable');
  wave(ev, 'icn', 'sha');
  assert.equal(links(ev, 'icn', 'sha'), 1, 'Seoul–Shanghai under the sea');
  wave(ev, 'sin', 'hkg');
  assert.equal(links(ev, 'sin', 'hkg'), 1, 'Hong Kong itself is open to everyone');
  // Inside China, from China: no border, no gate needed.
  wave(ev, 'pek', 'sha');
  assert.equal(links(ev, 'pek', 'sha'), 1);
  assert.equal(ev("hsOpsWaveQuote('fra','pek',10)"), null, "the Hyperscaler's wave order never quotes one either");
  assert.deepEqual(errors, []);
});

test('the big cities of mainland China open in every game, with the licence and through the gateways like Beijing', (t) => {
  const { ev, errors } = game(t);
  assert.equal(ev("hyper()"), false);
  assert.equal(ev("['gzh','ctu','wuh','zhy','zjk','gya'].every(cityOn)"), true, 'the three campus towns open to carriers too');
  ev("S.cnLic={state:'none'};ACT.buildPop({city:'gzh'})");
  assert.equal(ev("!!S.pops.gzh"), false, 'no POP without a licence');
  ev("S.cnLic={state:'ok'};ACT.buildPop({city:'gzh'});ACT.buildPop({city:'hak'})");
  assert.equal(ev("!!S.pops.gzh&&!!S.pops.hak"), true);
  wave(ev, 'sin', 'gzh');
  assert.equal(links(ev, 'sin', 'gzh'), 0, 'no direct land or subsea link');
  wave(ev, 'hkg', 'gzh');
  assert.equal(links(ev, 'hkg', 'gzh'), 1);
  wave(ev, 'gzh', 'hak');
  assert.equal(links(ev, 'gzh', 'hak'), 1, 'Hainan is one cable hop away');
  assert.equal(ev("dfAllowed('gzh','ctu')||!homeOk('gzh')||homeOk('zhy')"), false, 'no fiber of your own, and starts in cities only');
  assert.deepEqual(errors, []);
});

test('the terrestrial graph and link quotes agree on the Chinese border stations', t => {
  const { ev, errors } = game(t);
  assert.equal(ev(`(()=>{while(!landStep()){}
    const served=(a,b)=>LANDG.nb.subarray(LANDG.off[CIDX[a]],LANDG.off[CIDX[a]+1]).includes(CIDX[b]);
    return CN_BORDER_LAND.every(([a,b])=>!isSub(a,b)&&served(a,b)&&served(b,a))&&
      [['xiy','han'],['urc','icn'],['ctu','hkg'],['sha','mos']].every(([a,b])=>isSub(a,b)&&!served(a,b)&&!served(b,a));
  })()`), true);
  assert.equal(ev("ccInfo('MO').main"), 'mfm');
  assert.equal(ev("CITIES.filter(c=>c.cn).every(c=>colo(c.id)===1)"), true);
  assert.deepEqual(errors, []);
});

test('a save with a wave into China from elsewhere keeps it, and it still carries traffic', (t) => {
  const h = load();
  t.after(() => h.dom.window.close());
  const { ev, errors } = h;
  ev(start + "ACT.launchBB({city:'fra'});ACT.buyTransit({city:'fra',net:'cog',tier:1});" + pop('pek') +
    "S.links.push({id:'old1',a:'fra',b:'pek',kind:'wave',border:true,premium:false,tier:0,km:7781,sub:false,mo:1,mult:3,trench:'old1',cut:0,day:0});ACT.launchBB({city:'pek'});compute()");
  ev("(()=>{const q=parseSave(JSON.stringify(packSave(S)));S=migrate(q.s);compute()})()");
  assert.equal(ev("S.links.some(l=>l.id==='old1')"), true);
  assert.ok(ev("(R.load&&R.load.old1)||0") > 0, 'traffic still crosses on it');
  assert.deepEqual(errors, []);
});
})();

// ─── city-size ─────────────────────────────────────────────────────────────────────────────────────────────────────
(() => {
const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./harness');

// A game with three POPs around Europe, and a hook that keeps the cities cityRoom() saw on the last frame.
function game(t) {
  const h = load();
  t.after(() => h.dom.window.close());
  h.ev("ACT.start({});S.lvl=6;S.cash=1e9;for(const c of ['ams','lon','par'])ACT.buildPop({city:c});UI.speed=0;compute()");
  h.ev("window.__v=null;const o=cityRoom;cityRoom=(v,s)=>{o(v,s);window.__v=v;}");
  return h;
}
// Draw one frame at a zoom and return what each visible city got: tier, room, dot or not, label or not.
const frame = (ev, z, x = 1040, y = 300) => {
  ev(`window.__v=null;cam.x=${x};cam.y=${y};cam.z=${z};draw(0)`);
  return JSON.parse(ev("JSON.stringify((window.__v||[]).map(v=>({id:v.C.id,P:v.C.P,t:cTier(v.C.id),sx:v.sx,sy:v.sy,r:v.r,dem:v.dem,pr:v.pr,ly:v.ly})))"));
};
const near = (a, b) => Math.hypot(a.sx - b.sx, a.sy - b.sy) < a.r + b.r - 1e-6;

test('five city sizes from eyeballs: megacities are rare, outposts are huts', t => {
  const { ev, errors } = game(t);
  assert.equal(ev("cTier('sha')"), 4, 'Shanghai');
  assert.equal(ev("cTier('nyc')"), 4, 'New York');
  assert.equal(ev("cTier('dks')"), 0, 'Dikson');
  const n = JSON.parse(ev("JSON.stringify([0,1,2,3,4].map(t=>CITIES.filter(C=>cTier(C.id)===t).length))"));
  assert.ok(n.every(x => x > 0), `every size is used: ${n}`);
  assert.ok(n[4] <= 20, `megacities stay rare: ${n[4]}`);
  // bigger cities draw bigger, near and far
  assert.equal(ev("[1,2,3,4].every(t=>SKY_H[t]>SKY_H[t-1]&&SKY_W[t]>SKY_W[t-1]&&FAR_R[t]>FAR_R[t-1])"), true);
  assert.deepEqual(errors, []);
});

test('a city above another needs less room than one beside it: Tallinn keeps its skyline under Helsinki', t => {
  const { ev, errors } = game(t);
  // The same two cities, the same distance apart on screen: stacked they both fit, side by side the smaller is a dot.
  const room = (dx, dy) => JSON.parse(ev(`JSON.stringify((()=>{const v=[{C:CITY.hel,sx:500,sy:300},{C:CITY.tll,sx:${500 + dx},sy:${300 + dy}}];cityRoom(v,1.35);return v.map(x=>x.dem);})())`));
  assert.deepEqual(room(0, 45), [false, false], 'above each other');
  assert.deepEqual(room(45, 0), [false, true], 'side by side');
  // And on the map, where the city finder lands (zoom 7): both capitals drawn, Tallinn at its real spot.
  const f = frame(ev, 7, ev('CITY.tll.x'), ev('CITY.tll.y'));
  assert.deepEqual(['hel', 'tll'].map(id => f.find(v => v.id === id).dem), [false, false]);
  assert.deepEqual(errors, []);
});

test('a big city keeps its name among the dots of small ones, and never over another name', t => {
  const { ev, errors } = game(t);
  // Moscow with a ring of dots right where its name goes: covered, not a reason to leave it nameless.
  ev("for(let i=0;i<24;i++){const c={...CITY.dks,id:'q'+i,x:CITY.mos.x-40+(i%12)*7,y:CITY.mos.y+(i<12?14:-26),P:1};CITIES.push(c);CITY[c.id]=c;CIDX[c.id]=CITIES.length-1;}");
  const f = frame(ev, 1.7, ev('CITY.mos.x'), ev('CITY.mos.y')), mos = f.find(v => v.id === 'mos');
  assert.ok(f.some(v => v.id[0] === 'q' && v.dem), 'dots around it');
  assert.notEqual(mos.ly, null);
  assert.deepEqual(errors, []);
});

test('Tallinn is a harbour town like Helsinki: on land, with its bay right above it', t => {
  const { ev, errors } = game(t);
  // Half a map pixel is about 5 km here: the drawn bay reaches down to where Tallinn is drawn.
  const shore = id => JSON.parse(ev(`JSON.stringify((c=>[onLand(c.x,c.y),onLand(c.x,c.y-0.5)])(CITY.${id}))`));
  assert.deepEqual(shore('tll'), [true, false]);
  assert.deepEqual(errors, []);
});
})();

// ─── colombia-coast ────────────────────────────────────────────────────────────────────────────────────────────────
(() => {
// #416 follow-up: Colombia's Caribbean cables land where they really do, in Cartagena (PCCS, ARCOS, CFX-1) and
// Barranquilla (AMX-1), not 2,600 m up in Bogotá. Older saves keep the waves and IRUs they hold on the old pairs.
const test = require('node:test');
const assert = require('node:assert/strict');
const { load: load0 } = require('./harness');

const load = t => { const h = load0(); t.after(() => h.dom.window.close()); return h; };
const pairs = (ev, cid) => JSON.parse(ev(`JSON.stringify(CABLE_PAIRS.filter(p=>p.cid==='${cid}').map(p=>p.a+'-'+p.b))`));

test('an older save keeps its waves and IRUs on the old pairs, still drawn to Bogotá', t => {
  const { ev, errors } = load(t);
  ev("ACT.start({});S.cash=1e9;for(const c of ['mia','bog','kin'])if(!S.pops[c])ACT.buildPop({city:c});");
  // What a save from before holds: a PCCS wave Miami–Bogotá and a CFX-1 IRU Kingston–Bogotá.
  ev("S.links.push({id:'old1',a:'mia',b:'bog',kind:'wave',tier:2,km:2400,sub:true,cable:'pccs',cut:0,mo:9000},{id:'old2',a:'bog',b:'kin',kind:'df',km:1900,sub:true,cable:'cfx',cut:0,mo:20000,pairs:1,sys:'lite',ch:['zr4']})");
  ev('S=migrate(JSON.parse(JSON.stringify(S)));compute()');
  const kept = JSON.parse(ev("JSON.stringify(S.links.filter(l=>l.id.startsWith('old')).map(l=>[l.id,l.a,l.b,l.cable]))"));
  assert.deepEqual(kept, [['old1', 'mia', 'bog', 'pccs'], ['old2', 'bog', 'kin', 'cfx']], 'both kept, cables and all');
  for (const [id, a, b] of [['old1', 'mia', 'bog'], ['old2', 'bog', 'kin']]) {
    const p = JSON.parse(ev(`JSON.stringify(cablePair(S.links.find(l=>l.id==='${id}').cable,'${a}','${b}'))`));
    assert.ok(p, `${id}: its cable still resolves`);
    assert.deepEqual([p.a, p.b], [a, b], `${id}: in the link's direction`);
    const ends = [p.pts[0], p.pts[p.pts.length - 1]], A = JSON.parse(ev(`JSON.stringify([CITY.${a}.x,CITY.${a}.y])`)), B = JSON.parse(ev(`JSON.stringify([CITY.${b}.x,CITY.${b}.y])`)), W = ev('W');
    const at = (q, c) => Math.abs(q[1] - c[1]) < 1e-9 && Math.abs(((q[0] - c[0]) % W + W + W / 2) % W - W / 2) < 1e-9;
    assert.ok(at(ends[0], A) && at(ends[1], B), `${id}: drawn from ${a} to ${b}`);
  }
  assert.ok(ev("R.reachable&&S.links.find(l=>l.id==='old1').cut===0"), 'the wave is up');
  assert.deepEqual(errors, []);
});
})();

// ─── islands-and-arctic ────────────────────────────────────────────────────────────────────────────────────────────
(() => {
// The Caribbean (#125), the south-west Indian Ocean (#152), Pitcairn (#124), and Alaska, northern British Columbia
// and Russia's Arctic and Pacific coasts (#145).
const test = require('node:test');
const assert = require('node:assert');
const { load } = require('./harness');

function start(ev) { ev("ACT.start({});S.cash=1e9;S.lvl=6;for(const g of GOALS)S.done[g.id]=0"); }
const lands = (ev, cid, a, b) => ev(`CABLE_PAIRS.some(p=>p.cid==='${cid}'&&[p.a,p.b].sort().join()==='${[a, b].sort().join()}')`);

test('Pitcairn: no cable and no network, but you may land your own, and the UK pays while the islanders are online (#124)', () => {
  const { ev, errors } = load();
  start(ev);
  assert.equal(ev("CABLE_PAIRS.some(p=>p.a==='pcn'||p.b==='pcn')"), false, 'no cable lands there');
  assert.equal(ev("NETS.some(n=>n.type!=='cdn'&&n.pops.includes('pcn'))"), false, 'no provider but you');
  assert.equal(ev("landing('pcn')"), true, 'a beach for your own cable');
  assert.ok(ev("isFinite(ownCabKm('ppt','pcn'))&&ownCabKm('ppt','pcn')<4000"), 'a sea route from Tahiti');
  // the grant needs a POP with broadband that is nearly fully served
  ev("ACT.buildPop({city:'pcn'});compute()");
  assert.equal(ev('R.rev.grant'), 0, 'no grant without broadband');
  ev("ACT.launchBB({city:'pcn'});compute()");
  const served = ev("sfOf(R,'pcn')");
  assert.equal(ev('R.rev.grant'), served >= 0.9 ? ev('GRANT_MO') : 0);
  // islanders served: the grant shows in the monthly revenue
  ev("R.citySrv.pcn=R.cityDem.pcn");
  assert.equal(ev("grantOn(R)"), true);
  ev("S.pops.pcn.down=S.day+3");
  assert.equal(ev("grantOn(R)"), false, 'not while the POP is down');
  ev("S.pops.pcn.down=0;UI.sel={type:'city',id:'pcn'};renderPanel()");
  assert.match(ev("document.body.innerHTML"), /UK grant/);
  assert.deepEqual(errors, []);
});

test('saves with POPs in the new places survive a save and reload', () => {
  const { ev, errors } = load();
  start(ev);
  for (const c of ['sju', 'run', 'anc', 'vvo', 'pcn']) ev(`ACT.buildPop({city:'${c}'})`);
  ev("const o=JSON.parse(JSON.stringify(S));S=migrate(o);compute()");
  assert.ok(ev("['sju','run','anc','vvo','pcn'].every(c=>!!S.pops[c])"));
  assert.deepEqual(errors, []);
});
})();

// ─── north-america ─────────────────────────────────────────────────────────────────────────────────────────────────
(() => {
const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./harness');

const { ev } = load();
const J = (s) => JSON.parse(ev(`JSON.stringify(${s})`));
const R = Math.PI / 180, km = (a, b) => 6371 * Math.acos(Math.min(1, Math.sin(a[1] * R) * Math.sin(b[1] * R) + Math.cos(a[1] * R) * Math.cos(b[1] * R) * Math.cos((a[0] - b[0]) * R)));
const cities = J('CITIES.filter(c=>!c.off).map(c=>({id:c.id,name:c.name,cc:c.cc,ll:[c.lon,c.lat]}))');
// A capital is on the map when a city of its country sits within 25 km of it.
const has = (cc, ll) => cities.some((c) => c.cc === cc && km(c.ll, ll) < 25);

test('every US state capital and Washington, DC is a city', () => {
  const caps = { Montgomery: [-86.30, 32.37], Juneau: [-134.42, 58.30], Phoenix: [-112.07, 33.45], 'Little Rock': [-92.29, 34.75], Sacramento: [-121.49, 38.58],
    Denver: [-104.99, 39.74], Hartford: [-72.68, 41.76], Dover: [-75.52, 39.16], Tallahassee: [-84.28, 30.44], Atlanta: [-84.39, 33.75], Honolulu: [-157.86, 21.31],
    Boise: [-116.20, 43.62], Springfield: [-89.65, 39.80], Indianapolis: [-86.16, 39.77], 'Des Moines': [-93.61, 41.59], Topeka: [-95.68, 39.05], Frankfort: [-84.87, 38.20],
    'Baton Rouge': [-91.15, 30.45], Augusta: [-69.78, 44.31], Annapolis: [-76.49, 38.98], Boston: [-71.06, 42.36], Lansing: [-84.56, 42.73], 'Saint Paul': [-93.09, 44.95],
    Jackson: [-90.18, 32.30], 'Jefferson City': [-92.17, 38.58], Helena: [-112.03, 46.59], Lincoln: [-96.70, 40.81], 'Carson City': [-119.77, 39.16], Concord: [-71.54, 43.21],
    Trenton: [-74.76, 40.22], 'Santa Fe': [-105.94, 35.69], Albany: [-73.76, 42.65], Raleigh: [-78.64, 35.78], Bismarck: [-100.78, 46.81], Columbus: [-82.99, 39.96],
    'Oklahoma City': [-97.52, 35.47], Salem: [-123.03, 44.94], Harrisburg: [-76.88, 40.27], Providence: [-71.41, 41.82], Columbia: [-81.03, 34.00], Pierre: [-100.35, 44.37],
    Nashville: [-86.78, 36.16], Austin: [-97.74, 30.27], 'Salt Lake City': [-111.89, 40.76], Montpelier: [-72.58, 44.26], Richmond: [-77.44, 37.54], Olympia: [-122.90, 47.04],
    Charleston: [-81.63, 38.35], Madison: [-89.40, 43.07], Cheyenne: [-104.82, 41.14], Washington: [-77.04, 38.91] };
  assert.equal(Object.keys(caps).length, 51);
  assert.deepEqual(Object.entries(caps).filter(([, ll]) => !has('US', ll)).map(([n]) => n), []);
});

test('every Canadian provincial and territorial capital, and Greenland on its cables', () => {
  const caps = { Victoria: [-123.37, 48.43], Edmonton: [-113.49, 53.55], Regina: [-104.62, 50.45], Winnipeg: [-97.14, 49.90], Toronto: [-79.38, 43.65], 'Quebec City': [-71.21, 46.81],
    Fredericton: [-66.64, 45.96], Halifax: [-63.57, 44.65], Charlottetown: [-63.13, 46.24], "St. John's": [-52.71, 47.56], Whitehorse: [-135.06, 60.72], Yellowknife: [-114.37, 62.45],
    Iqaluit: [-68.52, 63.75], Ottawa: [-75.70, 45.42] };
  assert.deepEqual(Object.entries(caps).filter(([, ll]) => !has('CA', ll)).map(([n]) => n), []);
  // Greenland: no road and no fiber over the ice, so each town is its own landmass, reached on Greenland Connect's real landings.
  const gl = J("CITIES.filter(c=>c.cc==='GL').map(c=>({id:c.id,land:c.land,cab:CABLE_PAIRS.some(p=>p.a===c.id||p.b===c.id)}))");
  assert.deepEqual(gl.map((c) => c.id).sort(), ['aas', 'nuk', 'qaq', 'sis']);
  assert.equal(new Set(gl.map((c) => c.land)).size, 4, 'one landmass per town');
  assert.ok(gl.every((c) => c.cab), 'every town lands a cable');
  for (const [a, b] of [['rek', 'qaq'], ['qaq', 'nuk'], ['nuk', 'yyt'], ['nuk', 'sis'], ['sis', 'aas']])
    assert.ok(J(`CABLES.some(c=>c.pairs.some(p=>(p[0]==='${a}'&&p[1]==='${b}')||(p[0]==='${b}'&&p[1]==='${a}')))`), `${a}–${b} has a cable`);
  assert.ok(J("CABLES.find(c=>c.id==='gcon').pairs.some(p=>p[0]==='rek'&&p[1]==='mtl')"), 'the old Reykjavik–Montreal pair stays for saves');
});

test('who sells transit in the new cities', () => {
  const sellers = (c) => J(`NETS.filter(n=>sellsAt(n,'${c}')).map(n=>n.id)`);
  for (const c of ['was', 'aus', 'pir', 'mpv']) assert.ok(sellers(c).includes('lvl'), `${c}: Level Tree`);
  for (const c of ['yeg', 'ywg', 'yxe', 'yqb']) assert.ok(sellers(c).includes('drz'), `${c}: on its exchange, per PeeringDB`);
  assert.ok(sellers('yqr').includes('skt'), 'Regina: SaskTell-Tale');
  for (const n of ['lvl', 'cog', 'drz']) assert.ok(sellers('phl').includes(n), `Philadelphia: ${n}`);
  for (const c of ['yfc', 'yyg', 'yyt']) assert.ok(sellers(c).includes('bal'), `${c}: Bell Alien`);
  for (const c of ['yxy', 'yzf']) assert.deepEqual(sellers(c), ['nwt'], `${c}: only the north's carrier`);
  for (const c of ['nuk', 'qaq', 'sis', 'aas']) assert.deepEqual(sellers(c), ['tus'], `${c}: only Too Sassy`);
  // Iqaluit has only satellites: nobody sells, but a beach takes your own cable.
  assert.deepEqual(sellers('yfb'), []);
  assert.equal(J("CITY.yfb.beach"), true);
});

test('the big US markets beyond the capitals are cities with transit, drawn apart from the towns beside them', () => {
  const metros = ['bwi', 'crl', 'dtw', 'jax', 'lvs', 'mke', 'orf', 'pdx', 'pit', 'sdo', 'sfo', 'stl', 'tpa'];
  for (const c of metros) {
    assert.equal(J(`CITY.${c}&&CITY.${c}.cc`), 'US', c);
    assert.ok(J(`NETS.filter(n=>sellsAt(n,'${c}')).map(n=>n.id)`).includes('lvl'), `${c}: Level Tree`);
  }
  // Milwaukee sits by Mount Pleasant and Baltimore by Annapolis: links must not overlap.
  for (const [a, b] of [['mke', 'mtp'], ['bwi', 'anp']]) assert.ok(J(`Math.hypot(CITY.${a}.x-CITY.${b}.x,CITY.${a}.y-CITY.${b}.y)`) > 5, `${a} apart from ${b}`);
  for (const c of ['jax', 'orf']) assert.equal(J(`CITY.${c}.beach`), true, `${c} lands cables`);
});
})();

// ─── philippines ───────────────────────────────────────────────────────────────────────────────────────────────────
(() => {
// The Philippines: Manila's exchanges and networks, Cebu, Davao and the cables that really land there.
const test = require('node:test');
const assert = require('node:assert');
const { load } = require('./harness');

function start(ev) { ev("ACT.start({});S.cash=1e9;S.lvl=6;for(const g of GOALS)S.done[g.id]=0"); }
const ids = (ev, js) => JSON.parse(ev(`JSON.stringify(${js})`));

test('Manila: an exchange the player founded there before GotchaFIX existed keeps working', () => {
  const { ev, errors } = load();
  start(ev);
  ev("ACT.buildPop({city:'mnl'});S.myIx.mnl={name:'Mine-IX Manila',members:['dto','tail0'],next:0};S.ixp.mnl=2");
  ev('const o=JSON.parse(JSON.stringify(S));sanitize(o);window.__o=o');
  assert.equal(ev('__o.myIx.mnl.name'), 'Mine-IX Manila');
  ev('S=__o;after()');
  assert.equal(ev("ixName('mnl')"), 'Mine-IX Manila');
  assert.deepEqual(ids(ev, "ixMembers('mnl')"), ['dto', 'tail0']);
  // and nobody can found a second one now that a real exchange runs in Manila
  ev("delete S.myIx.mnl;delete S.ixp.mnl;ACT.foundIx({city:'mnl'})");
  assert.ok(ev('!S.myIx.mnl'));
  assert.deepEqual(errors, []);
});

test('Davao: a saved link on a Bifrost or SEA-US pair that moved keeps working, without the cable', () => {
  const { ev, errors } = load();
  start(ev);
  for (const c of ['mnl', 'jkt', 'hkg']) ev(`ACT.buildPop({city:'${c}'});S.pops.${c}.rgen=3`);
  ev("UI.via='sjcph';UI.route='same';openLinkModal('mnl','hkg');ACT.buildLink({tier:2});closeModal()");
  ev("UI.via='sjcph';UI.route='same';openLinkModal('mnl','hkg');ACT.buildLink({tier:2});closeModal()");
  assert.equal(ev('S.links.length'), 2);
  // as an old save had them: Bifrost Jakarta–Manila and an untouched Manila–Hong Kong link
  ev("const l=S.links[0];l.a='jkt';l.b='mnl';l.km=kmBetween('jkt','mnl');l.cable='bifrost'");
  ev('const o=JSON.parse(JSON.stringify(S));sanitize(o);window.__o=o');
  assert.equal(ev('__o.links.length'), 2, 'the link survives');
  assert.equal(ev("__o.links.find(l=>l.a==='jkt').cable"), null, 'its cable tag is dropped');
  assert.equal(ev("__o.links.find(l=>l.b==='hkg').cable"), 'sjcph', 'a pair that still exists keeps its cable');
  ev('S=__o;after();compute()');
  ev('cam.z=1;draw(0)');
  assert.deepEqual(errors, []);
});
})();

// ─── land-routes ───────────────────────────────────────────────────────────────────────────────────────────────────
(() => {
// Land routes follow the land (#527): a land route's length is the way round the sea, priced at least like the sea when
// it is stitched across many borders, and where land does not really join two cities there is no overland option. Links
// a save already has keep their length, price and latency.
const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./harness');

const start = "ACT.start({});S.cash=1e9;S.lvl=13;S.nextFail=S.nextEvent=1e9;for(const g of GOALS)S.done[g.id]=0;";
const pop = c => `S.pops.${c}={day:0,bb:null,boost:0,down:0,routers:1,gen:false,rgen:3};`;
const card = ev => ev("document.getElementById('modalCard').textContent");

test('a wave round the South China Sea is quoted, built and priced at its land length, and costs at least what the cable does', () => {
  const { ev, errors } = load();
  ev(start + ['hkg', 'sin', 'bom', 'del', 'bkk', 'pkc', 'vvo'].map(pop).join('') + 'compute()');
  assert.equal(ev("landKm('hkg','sin')") > ev("kmBetween('hkg','sin')") * 1.15, true, 'the land route runs round the South China Sea');
  ev("UI.via='land';UI.route='';UI.lmode='wave';window.innerWidth=360;openLinkModal('hkg','sin')");
  const m = card(ev);
  assert.match(m, new RegExp(ev("landKm('hkg','sin').toLocaleString()") + ' km'), 'the order screen shows the land length');
  assert.ok(m.includes(ev("tr('land_routes.the_land_route_runs_x',{x:(landKm('hkg','sin')/kmBetween('hkg','sin')).toFixed(1)})")), 'and how much longer it runs');
  assert.ok(m.includes(ev("tr('land_routes.stitched_from_several_carriers')")), 'and that it is stitched from several carriers');
  ev('ACT.buildLink({tier:0});closeModal()');
  const l = JSON.parse(ev("JSON.stringify(S.links.find(l=>l.a==='hkg'&&l.b==='sin'))"));
  assert.equal(l.km, ev("landKm('hkg','sin')"));
  assert.equal(l.sub, false);
  assert.ok(ev("cablesOk('hkg','sin').length > 0"));
  assert.ok(ev(`cablesOk('hkg','sin').every(c=>{
    UI.via=c.cid;
    const selected=waveRoute('hkg','sin',1,false),planned=waveRoute('hkg','sin',1,{via:'land'});
    return selected.sub&&selected.cab===c.cid&&selected.km===c.km&&!planned.sub&&planned.km===landKm('hkg','sin')&&UI.via===c.cid;
  })`), 'each quote follows the selected cable while a separate overland quote leaves that choice alone');
  const sea = ev("Math.min(...cablesOk('hkg','sin').map(c=>{UI.via=c.cid;const w=waveRoute('hkg','sin',1,false);return Math.round(waveMo(w.km,true,0)*w.wm);}))");
  assert.ok(l.mo >= sea, `the land wave (${l.mo}) costs at least the cheapest cable's (${sea})`);
  // Stockholm to Warsaw round the Baltic is too far across borders, and India to Singapore or Thailand is on no corridor a
  // carrier sells: no direct overland link (build it hop by hop; from inland Warsaw or Delhi not by sea either), and the order screens say why.
  for (const [a, b, why] of [['sto', 'waw', 'land_routes.no_land_route_sea_hop'], ['bom', 'sin', 'land_routes.no_land_route_no_carrier_sells'], ['del', 'bkk', 'land_routes.no_land_route_no_carrier_hop']]) {
    assert.equal(ev(`isSub('${a}','${b}')`), true, `${a}–${b}`);
    ev(`UI.via='';UI.lmode='wave';openLinkModal('${a}','${b}')`);
    assert.ok(card(ev).includes(ev(`tr('${why}')`)), `${a}–${b} says why`);
    ev(`closeModal();UI.lmode='df';openLinkModal('${a}','${b}')`);
    assert.ok(card(ev).includes(ev(`tr('${why}')`)), `${a}–${b}: the dark fiber tab too`);
    ev('closeModal()');
  }
  ev('window.innerWidth=1280');
  assert.deepEqual(errors, []);
});

// Asmara has no cable landing, so before the Horn of Africa had a corridor it reached nothing at all (#602).
test('Asmara links over land to its neighbours, and a dark fiber or a wave to Djibouti can be ordered (#602)', () => {
  const { ev, errors } = load();
  ev(start + ['asm', 'jib', 'krt', 'add'].map(pop).join('') + 'compute()');
  for (const b of ['jib', 'krt', 'add']) assert.equal(ev(`isSub('asm','${b}')`), false, `asm–${b} is overland`);
  ev("UI.via='';UI.lmode='df';UI.dfSrc='build';openLinkModal('asm','jib')");
  assert.ok(!card(ev).includes(ev("tr('land_routes.no_land_route_no_carrier_hop')")), 'no "No land route"');
  const n = ev('S.links.length');
  ev("closeModal();UI.lmode='wave';openLinkModal('asm','jib');ACT.buildLink({tier:0});closeModal()");
  assert.equal(ev('S.links.length'), n + 1, 'the wave is built');
  assert.deepEqual(errors, []);
});

test('a route to an inland city that no carrier sells is not called subsea, nor sent by sea (#600)', () => {
  const { ev, errors } = load();
  ev(start + ['cas', 'bko', 'alg', 'nim'].map(pop).join('') + 'compute()');
  for (const [a, b] of [['cas', 'bko'], ['alg', 'nim']]) {
    for (const m of ['wave', 'df']) {
      ev(`UI.via='';UI.lmode='${m}';window.innerWidth=360;openLinkModal('${a}','${b}')`);
      const eb = ev("document.querySelector('#modalCard .eyebrow').textContent"), t = card(ev);
      assert.ok(!eb.includes(ev("tr('common.subsea_a6be')")), `${a}–${b} (${m}): not labelled subsea: ${eb}`);
      assert.ok(t.includes(ev("tr('land_routes.no_land_route_no_carrier_hop')")), `${a}–${b} (${m}): build it hop by hop`);
      assert.ok(!t.includes(ev("tr('land_routes.no_land_route_no_carrier_sells')")), `${a}–${b} (${m}): no "go by sea"`);
      assert.ok(!t.includes(ev(`tr('own_cable.city_has_no_cable_landing_station',{city:CITY['${b}'].name})`)), `${a}–${b} (${m}): no sea option to grey out`);
      ev('closeModal()');
    }
  }
  // A coastal pair on one landmass still goes by sea.
  ev("UI.lmode='wave';openLinkModal('bom','sin')");
  assert.ok(ev("document.querySelector('#modalCard .eyebrow').textContent").includes(ev("tr('common.subsea_a6be')")));
  ev('closeModal();window.innerWidth=1280');
  assert.deepEqual(errors, []);
});

test('links a save already has keep their length, price and latency, even where land no longer joins the cities', () => {
  const { ev, errors } = load();
  ev(start + ['bom', 'sin', 'sto', 'hel'].map(pop).join(''));
  // As an old save had them: straight across the bay, and Stockholm–Helsinki overland across the Baltic.
  ev("S.links.push({id:'old1',a:'bom',b:'sin',kind:'wave',border:false,premium:false,tier:1,km:kmBetween('bom','sin'),sub:false,cable:null,mo:6700,mult:1.7,trench:'old1',cut:0,day:0})");
  ev("S.links.push({id:'old2',a:'sto',b:'hel',kind:'df',own:true,sys:'lite',ch:['zr4'],km:kmBetween('sto','hel'),sub:false,cable:null,mo:59,trench:'old2',cut:0,day:0,ready:0})");
  const before = JSON.parse(ev("JSON.stringify(S.links.map(l=>[l.km,l.mo,linkLat(l)]))"));
  ev("(()=>{const q=parseSave(JSON.stringify(packSave(S)));S=migrate(q.s);compute()})()");
  assert.deepEqual(JSON.parse(ev("JSON.stringify(S.links.map(l=>[l.km,l.mo,linkLat(l)]))")), before, 'nothing moved');
  assert.equal(ev("isSub('sto','hel')"), true, 'a new link there needs a cable');
  assert.ok(ev("R.load.old2>=0&&!linkDown(S.links.find(l=>l.id==='old2'))"), 'the old one still carries traffic');
  assert.equal(ev("Math.round(waveMo(S.links[0].km,false,2)*S.links[0].mult)"), ev("Math.round(waveMo(kmBetween('bom','sin'),false,2)*1.7)"), 'an upgrade is priced on the length it was built with');
  assert.deepEqual(errors, []);
});
})();

// Mainland starts, local events and the regulated crossing price.
(() => {
const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./harness');

test('a mainland carrier can join from a new standard network without losing its native licence', t => {
  const { ev, dom, errors } = load();
  t.after(() => dom.window.close());
  ev("ACT.titleStep({s:'co'});ACT.titleCo({k:'global'});ACT.pickStart({city:'qdo'});ACT.titleStep({s:'lvl'});ACT.titleLv({l:'normal'});ACT.start({});if(UI.pendGame)ACT.pitchSkip()");
  assert.ok(ev("S.home==='qdo'&&S.cnLic.native&&cnOk()&&fedEligible()&&!realEco()"));
  ev("S=migrate(JSON.parse(JSON.stringify(S)));compute()");
  assert.ok(ev("S.cnLic.native&&cnOk()&&fedEligible()&&!realEco()"));
  assert.deepEqual(errors, []);
});

test('a mainland carrier starts licensed, keeps the licence on reload and sees a four-day streaming surge', () => {
  const { ev, errors } = load();
  ev("ACT.titleStep({s:'co'});ACT.titleCo({k:'hyper'})");
  assert.equal(ev("homeOk('qdo')"), false);
  ev("ACT.titleCo({k:'global'})");
  assert.ok(ev('CITIES.filter(c=>c.cn&&!c.off).every(c=>homeOk(c.id)===!cnPark(c))'));
  ev("ACT.pickStart({city:'qdo'});ACT.titleStep({s:'lvl'});ACT.titleLv({l:'normal'});ACT.titleLv({l:'custom'});ACT.modeToggle({id:'economics'});ACT.start({});if(UI.pendGame)ACT.pitchSkip()");
  assert.ok(ev("S.home==='qdo'&&S.cnLic.native&&cnOk()&&realEco()"));
  assert.equal(ev("Math.round(transitPerG(NET.cn2,'pek',true))"), Math.round(ev("txMul('pek')*NET.cn2.price*NET.cn2.premium")));
  assert.equal(ev("Math.round(transitPerG(NET.cnt,'pek',false))"), Math.round(ev("txMul('pek')*NET.cnt.price")));
  ev("S=migrate(JSON.parse(JSON.stringify(S)));compute()");
  assert.ok(ev('cnOk()&&S.cnLic.native&&S.cnLic.ready===0&&realEco()&&!fedEligible()'));
  const native = ev('R.cost.extras');
  ev("delete S.cnLic.native;compute()");
  assert.equal(ev('R.cost.extras') - native, ev('CN_JV_MO'));
  ev("S.cnLic.native=true;S.cash=1e9;ACT.launchBB({city:'qdo'});ACT.buildPop({city:'hkg'});ACT.launchBB({city:'hkg'});compute()");
  const q = ev('R.cityEye.qdo'), h = ev('R.cityEye.hkg');
  assert.ok(q > 0 && h > 0);
  const forced = ev('fireEvent.toString()').replace("const e=pick(opts);", "const e=opts.find(k=>k==='double11');");
  ev(`(${forced})();compute()`);
  assert.equal(ev('S.ev.double11-S.day'), 4);
  assert.equal(ev('R.cityEye.qdo'), q * 1.45);
  assert.equal(ev('R.cityEye.hkg'), h);
  ev('S.day+=4;compute()');
  assert.equal(ev('R.cityEye.qdo'), q);
  assert.deepEqual(errors, []);
});

test('the crossing quote matches the wave built, with public IP/low-loss crossings only at the 7 IGWs and L2-only dedicated waves elsewhere', () => {
  const { ev, errors } = load();
  ev("UI.startCity='qdo';ACT.start({});S.cash=1e9;S.lvl=13;for(const city of ['swa','szx','gzh'])ACT.buildPop({city})");
  for (const [a, b, rate, igw] of [['qdo', 'icn', 4.14, true], ['swa', 'tok', 1.5, false], ['swa', 'hkg', 1.5, false], ['szx', 'hkg', 1.5, false], ['gzh', 'hkg', 3.6, true]]) {
    ev(`UI.via=null;UI.cnPrem=true;openLinkModal('${a}','${b}')`);
    assert.equal(ev("!!document.querySelector('#modalCard [data-act=cnPrem]')"), igw, `${a} to ${b}: cnPrem only at IGWs`);
    assert.equal(ev("!!document.querySelector('#modalCard [data-act=cnL2Only]')"), igw, `${a} to ${b}: crossing selector only at IGWs`);
    assert.equal(ev(`cnPremiumOk('${b}','${a}')`), igw, `${b} to ${a}`);
    assert.equal(ev(`cnL2Forced('${a}','${b}')`), !igw, `${a} to ${b}: forced L2-only outside IGWs`);
    assert.ok(Math.abs(ev(`cnRate('${a}','${b}',true)`) - rate * (igw ? 1.75 : 1)) < 1e-9);
    const quote = ev(`waveRoute('${a}','${b}').wm`);
    ev('ACT.buildLink({tier:0})');
    assert.equal(ev('S.links.at(-1).a'), a);
    assert.equal(ev('S.links.at(-1).b'), b);
    assert.equal(ev('S.links.at(-1).premium'), igw);
    assert.equal(ev('!!S.links.at(-1).l2Only'), !igw, `${a} to ${b}: non-IGW builds pure L2/IPLC wave`);
    assert.equal(ev('S.links.at(-1).mult'), quote);
  }
  // Even calling cnPrem or cnL2Only({v:0}) directly on a non-IGW border cannot disable L2-only.
  ev("UI.via=null;openLinkModal('szx','hkg');ACT.cnPrem({v:1});ACT.cnL2Only({v:0});");
  assert.equal(ev("waveRoute('szx','hkg').l2Only"), true, 'non-IGW stays l2Only even after direct action calls');
  assert.equal(ev("waveRoute('szx','hkg').premium"), false);
  // A legacy saved non-l2Only low-loss wave still keeps its contract on reload.
  ev("const l=S.links.find(l=>l.a==='szx'&&l.b==='hkg');delete l.l2Only;l.premium=true;S=migrate(JSON.parse(JSON.stringify(S)))");
  assert.equal(ev("S.links.find(l=>l.a==='szx'&&l.b==='hkg').premium"), true, 'a saved low-loss wave keeps its contract');
  assert.deepEqual(errors, []);
});

test('Pyongyang (fnj) is a strict stub: zero third-party IP/L2/TE/traceroute/diversity transit, while fnj own traffic works', (t) => {
  const { ev, dom, errors } = load({ lang: 'zh', navigatorLanguage: 'zh-CN' });
  t.after(() => dom.window.close());
  ev("UI.startCity='pek';ACT.start({});if(UI.pendGame)ACT.pitchSkip();S.cash=1e9;S.lvl=13;");
  ev("for(const c of ['she','fnj','vvo'])ACT.buildPop({city:c});");
  // Build chain pek - she - fnj - vvo (fnj is the only bridge between Mainland China and Vladivostok)
  ev("UI.via=null;UI.cnPrem=false;UI.cnL2Only=false;UI.pending={a:'pek',b:'she'};ACT.buildLink({tier:1});");
  ev("UI.via=null;UI.cnPrem=false;UI.cnL2Only=false;UI.pending={a:'she',b:'fnj'};ACT.buildLink({tier:1});");
  ev("UI.via=null;UI.cnPrem=false;UI.cnL2Only=false;UI.pending={a:'fnj',b:'vvo'};ACT.buildLink({tier:1});");
  assert.equal(ev("isNoTransit('fnj')"), true);
  assert.equal(ev("isNoTransit('she')"), false);
  // Core Dijkstra and reachability checks block third-party transit through fnj, while fnj itself reaches both ends
  ev(`window.__adj = Array.from({length:CITIES.length},()=>[]);
    for(const l of S.links){const ai=CIDX[l.a],bi=CIDX[l.b],e={ai,bi,w:l.km+60};__adj[ai].push([bi,e]);__adj[bi].push([ai,e]);}`);
  assert.equal(ev("dijkstra(__adj, CIDX.she, e=>e.w).D[CIDX.vvo]"), Infinity, 'she cannot reach vvo via fnj');
  assert.equal(ev("dijkstra(__adj, CIDX.vvo, e=>e.w).D[CIDX.she]"), Infinity, 'vvo cannot reach she via fnj');
  assert.equal(ev("dijkstraTo(__adj, CIDX.she, e=>e.w, null, CIDX.vvo)"), Infinity, 'dijkstraTo blocks transit via fnj');
  assert.ok(ev("Number.isFinite(dijkstra(__adj, CIDX.fnj, e=>e.w).D[CIDX.she]) && Number.isFinite(dijkstra(__adj, CIDX.fnj, e=>e.w).D[CIDX.vvo])"), 'fnj reaches its own neighbors');
  assert.ok(ev("Number.isFinite(dijkstraTo(__adj, CIDX.fnj, e=>e.w, null, CIDX.she)) && Number.isFinite(dijkstraTo(__adj, CIDX.fnj, e=>e.w, null, CIDX.vvo))"), 'dijkstraTo works when fnj is an endpoint');
  assert.equal(ev("terrestrialPath('she','vvo')"), false, 'terrestrialPath refuses transit via fnj');
  assert.equal(ev("diversePaths('she','vvo')"), false, 'diversePaths refuses transit via fnj');
  assert.equal(ev("bestLat('she','vvo')"), Infinity, 'bestLat refuses transit via fnj');
  // Buy overseas transit at vvo, launch broadband in fnj and she, add both third-party (she-vvo) and stub-originated (fnj-vvo) L2VPN circuits
  ev("const vn=NETS.find(n=>sellsAt(n,'vvo'));ACT.buyTransit({city:'vvo',net:vn.id,tier:1});");
  ev("ACT.launchBB({city:'fnj'});ACT.launchBB({city:'she'});");
  ev("S.biz.push({id:'b_transit',type:'l2vpn',name:'Cross',city:'she',city2:'vvo',bw:20,rate:5000,reqs:[],route:'normal',mood:100,since:0},{id:'b_stub',type:'l2vpn',name:'LocalKP',city:'fnj',city2:'vvo',bw:15,rate:5000,reqs:[],route:'normal',mood:100,since:0});");
  ev("S.autoTe=true;S.l2Te=true;compute();");
  assert.equal(ev("R.l2.b_transit || 0"), 0, 'third-party L2VPN cannot transit fnj even with Auto-TE');
  assert.equal(ev("R.l2.b_stub"), 15, 'fnj-originated L2VPN to vvo works at full rate');
  assert.ok(ev("(R.citySrv.fnj || 0) > 0"), 'fnj broadband is served via its vvo transit');
  // Traceroute from she to an overseas network must never transit fnj
  assert.equal(ev("(()=>{const n=NETS.find(x=>!x.cn&&x.type==='cdn');const r=traceroute('she',{net:n.id},'normal');return r.asPath!==null || r.text.includes('.fnj.');})()"), false, 'IP traceroute from she never transits fnj');
  // City panel displays stub badge and note in Chinese
  ev("selectCity('fnj');");
  const txt = dom.window.document.getElementById('panel').textContent;
  assert.match(txt, /仅限末梢（禁止中转）/);
  // Pyongyang has zero foreign CDN POPs (no Google/Netflix/Akamai) and allows zero embedded caches
  assert.deepEqual(JSON.parse(ev("JSON.stringify(NETS.filter(n=>(n.pops||[]).includes('fnj')).map(n=>n.id))")), ['stj']);
  assert.equal(ev("NETS.some(n=>cacheOkAt(n,'fnj'))"), false, 'no CDN cache can be deployed in Pyongyang');
  // Zhengzhou via China Mobile transit to an accessible overseas CDN (Akamai) hands off via CMI's IGW & overseas hub (never Pyongyang) with GFW loss%
  ev("ACT.buildPop({city:'cgo'});ACT.buyTransit({city:'cgo',net:'cmb',tier:1});compute();");
  const trA = JSON.parse(ev("JSON.stringify(traceroute('cgo',{net:'akm'},'normal'))"));
  assert.doesNotMatch(trA.text, /\.fnj\.|平壤/, 'China Mobile never hands off overseas traffic in Pyongyang');
  assert.match(trA.text, /igw\.(pek|sha|gzh|nng|hak)\.china-mobile\.net/, 'CMI routes via a licensed Chinese IGW');
  assert.match(trA.text, /\.(icn|hkg|tok|sin)\./, 'China Mobile hands off Akamai via a real CMI overseas hub');
  assert.ok(trA.ok && trA.loss > 0 && trA.loss < 1, 'accessible overseas CDN shows real GFW packet loss');
  assert.match(trA.text, /Loss%/, 'traceroute table shows Loss% column');
  // Mainland China traceroute to GFW-blocked services (Google, Meta, Netflix) stops at the IGW with null-route (* * *, 100% loss)
  for (const blockedNet of ['ggl', 'fbk', 'nfx']) {
    const trB = JSON.parse(ev(`JSON.stringify(traceroute('cgo',{net:'${blockedNet}'},'normal'))`));
    assert.equal(trB.blocked, true, `${blockedNet} is flagged as GFW-blocked from Mainland China`);
    assert.equal(trB.asPath, null, `${blockedNet} has no reachable AS path from Mainland China`);
    assert.equal(trB.loss, 1, `${blockedNet} shows 100% packet loss`);
    assert.match(trB.text, /igw\.(pek|sha|gzh|nng|hak)\.china-mobile\.net/, `${blockedNet} reaches carrier IGW first`);
    assert.match(trB.text, /\* \* \*.*100\.0%/, `${blockedNet} blackholes with * * * and 100.0% loss after IGW`);
    assert.doesNotMatch(trB.text.split('\n').slice(1).join('\n'), /www\.(google|meta|netflix)\.example/, `${blockedNet} never reaches destination host from Mainland China`);
  }
  // Own cross-border link from Mainland (gzh -> hkg) to Google ALSO stops at gzh IGW with null-route, whereas Hong Kong -> Google works with 0.0% loss
  ev("ACT.buildPop({city:'gzh'});ACT.buildPop({city:'hkg'});UI.via=null;UI.cnL2Only=false;UI.cnPrem=true;UI.pending={a:'gzh',b:'hkg'};ACT.buildLink({tier:1});const ht=NETS.find(n=>sellsAt(n,'hkg')&&n.type==='t1');ACT.buyTransit({city:'hkg',net:ht.id,tier:1});compute();");
  const trGzh = JSON.parse(ev("JSON.stringify(traceroute('gzh',{net:'ggl'},'normal'))"));
  assert.equal(trGzh.blocked, true, 'own cross-border link from gzh still blackholes Google at IGW');
  assert.match(trGzh.text, /igw\.gzh\.cn-gw\.net/, 'stops at Guangzhou IGW');
  assert.doesNotMatch(trGzh.text, /\.hkg\./, 'never crosses to HKG POP for GFW-blocked Google');
  const trHkg = JSON.parse(ev("JSON.stringify(traceroute('hkg',{net:'ggl'},'normal'))"));
  assert.equal(trHkg.ok, true, 'Hong Kong reaches Google normally');
  assert.equal(trHkg.loss, 0, 'Hong Kong to Google has 0% loss on healthy links');
  // Link optical degradation shows up in per-hop Loss%
  ev("const lk=S.links.find(l=>edgeKey(l)==='gzh|hkg');lk.loss={until:S.day+3,f:0.75};compute();");
  const trDeg = JSON.parse(ev("JSON.stringify(traceroute('gzh',{city:'hkg'},'normal'))"));
  assert.ok(Math.abs(trDeg.loss - 0.25) < 1e-6, 'degraded link shows exact 25% packet loss');
  assert.match(trDeg.text, /25\.0%/);
  // traceModal uses the wide 'trace' class and renders the summary strip + color-coded pre matching r.text
  ev("traceModal('cgo','net:ggl','normal');");
  assert.equal(dom.window.document.getElementById('modal').className, 'trace', 'traceroute modal uses wide trace class');
  assert.match(dom.window.document.querySelector('#modalCard .trsum').textContent, /100\.0%/, 'summary strip displays packet loss');
  assert.equal(dom.window.document.querySelector('#modalCard pre.term').textContent, ev("UI.trText"), 'pre textContent matches copied plain text');
  ev("closeModal();");
  assert.deepEqual(errors, []);
});

test('China cross-border L2/IP plane isolation: 1.5x pure L2 waves, premium default IP-only, toggleNoL2, and expanded borders', (t) => {
  const { ev, dom, errors } = load({ lang: 'zh', navigatorLanguage: 'zh-CN' });
  t.after(() => dom.window.close());
  ev("UI.startCity='gzh';ACT.start({});if(UI.pendGame)ACT.pitchSkip();S.cash=1e9;S.lvl=13;");
  // The 7 public IP international gateways remain strictly unchanged
  assert.deepEqual(JSON.parse(ev("JSON.stringify(Object.keys(CN_IGW).sort())")), ['gzh', 'hak', 'kmg', 'nng', 'pek', 'qdo', 'sha']);
  // Expanded terrestrial border stations exist and are quotable overland
  for (const [a, b] of [['cgq', 'vvo'], ['she', 'vvo'], ['kmg', 'bkk'], ['kmg', 'han'], ['nng', 'hkg'], ['pek', 'ikt'], ['urc', 'nqz']]) {
    assert.ok(ev(`landOk('${a}','${b}')`), `expanded border ${a}-${b} is in LAND_OK`);
  }
  ev("ACT.buildPop({city:'hkg'});ACT.launchBB({city:'gzh'});");
  ev("const hn=NETS.find(n=>sellsAt(n,'hkg')&&n.type==='t1');ACT.buyTransit({city:'hkg',net:hn.id,tier:1});");
  // 1. Build a 100G Pure L2 / IPLC cross-border wave on gzh <-> hkg (1.5x border multiplier)
  assert.equal(ev("cnRate('gzh','hkg',false,true)"), 1.5, 'cnRate for l2Only is 1.5x');
  ev("UI.via=null;UI.cnPrem=false;UI.cnL2Only=true;window.__qL2=waveRoute('gzh','hkg').wm;UI.pending={a:'gzh',b:'hkg'};ACT.buildLink({tier:1});");
  const l2Id = ev("S.links.at(-1).id");
  assert.equal(ev("S.links.at(-1).l2Only"), true);
  assert.equal(ev("S.links.at(-1).premium"), false);
  assert.ok(Math.abs(ev("S.links.at(-1).mult - __qL2")) < 1e-6, 'Pure L2 border wave matches quoted wm');
  // Public IP traffic must NEVER flow across an l2Only cross-border wave
  ev("compute();");
  assert.equal(ev(`R.load[${JSON.stringify(l2Id)}] || 0`), 0, 'no Mainland public IP traffic on l2Only wave');
  assert.equal(ev("(()=>{const n=NETS.find(x=>!x.cn&&x.type==='cdn');const r=traceroute('gzh',{net:n.id},'normal');return r.asPath!==null || r.text.includes('.hkg.');})()"), false, 'IP traceroute skips l2Only wave');
  // Add a 120G L2VPN circuit between gzh and hkg -> l2Only carries 100G (its cap)
  ev("S.biz.push({id:'b_iplc',type:'l2vpn',name:'BigBank',city:'gzh',city2:'hkg',bw:120,rate:9000,reqs:[],route:'normal',mood:100,since:0});compute();");
  assert.equal(ev("R.l2.b_iplc"), 100, 'l2Only wave carries L2VPN up to 100G');
  assert.equal(ev(`R.load[${JSON.stringify(l2Id)}]`), 100);
  // 2. Build a parallel Premium IGW wave on gzh <-> hkg -> defaults to noL2: true (IP-only)
  ev("UI.via=null;UI.cnL2Only=false;UI.cnPrem=true;UI.pending={a:'gzh',b:'hkg'};ACT.buildLink({tier:1});");
  const premId = ev("S.links.at(-1).id");
  assert.equal(ev("S.links.at(-1).premium"), true);
  assert.equal(ev("S.links.at(-1).noL2"), true, 'new premium border wave defaults to IP-only (noL2)');
  ev("compute();");
  assert.equal(ev("R.l2.b_iplc"), 100, 'premium noL2 wave refuses L2 spill while IP-only');
  assert.ok(ev(`(R.load[${JSON.stringify(premId)}] || 0) > 0`), 'premium wave carries public IP traffic');
  assert.equal(ev("R.cnNoIgw && R.cnNoIgw.gzh"), undefined, 'gzh has live public IP IGW via premium wave');
  // 3. Toggle noL2 off on the premium wave -> L2 circuit now spills onto premium wave to reach full 120G
  ev(`ACT.toggleNoL2({id:${JSON.stringify(premId)}});`);
  assert.equal(ev(`!!S.links.find(l=>l.id===${JSON.stringify(premId)}).noL2`), false);
  assert.equal(ev("R.l2.b_iplc"), 120, 'toggling noL2 off lets L2 overflow onto the premium wave');
  // Toggle back on and verify save/reload persistence
  ev(`ACT.toggleNoL2({id:${JSON.stringify(premId)}});S=migrate(JSON.parse(JSON.stringify(S)));compute();`);
  assert.equal(ev(`S.links.find(l=>l.id===${JSON.stringify(l2Id)}).l2Only`), true);
  assert.equal(ev(`S.links.find(l=>l.id===${JSON.stringify(premId)}).noL2`), true);
  assert.equal(ev("R.l2.b_iplc"), 100);
  // Link panel renders plane info and toggle button
  ev(`selectLink(${JSON.stringify(premId)});`);
  assert.match(dom.window.document.getElementById('panel').textContent, /仅限 IP/);
  assert.deepEqual(errors, []);
});

test('Mainland China IX license, 1.5x fabric cost, domestic-only members, 5-tier DPI appliances, and 35% DDoS attenuation', (t) => {
  const { ev, dom, errors } = load({ lang: 'zh', navigatorLanguage: 'zh-CN' });
  t.after(() => dom.window.close());
  // 1. Sandbox auto-grants China IX license
  ev("ACT.modeSet({m:'sandbox'});ACT.pickStart({city:'pek'});ACT.start({});if(UI.pendGame)ACT.pitchSkip();");
  assert.equal(ev("cnIxOk()"), true, 'Sandbox auto-grants Mainland China IX license');
  // 2. Normal native Mainland carrier must reach level 4 and apply ($350k / 30d; JV is $500k / 45d)
  ev("ACT.modeSet({m:'normal'});ACT.pickStart({city:'pek'});ACT.start({});if(UI.pendGame)ACT.pitchSkip();S.cash=1e8;S.lvl=3;");
  assert.equal(ev("cnIxOk()"), false);
  assert.ok(ev("foundIxWhy('pek').length > 0"), 'cannot found Mainland IX before license');
  assert.equal(ev("cnIxCost()"), 350000);
  assert.equal(ev("cnIxDays()"), 30);
  ev("S.cnLic.native=false;");
  assert.equal(ev("cnIxCost()"), 500000);
  assert.equal(ev("cnIxDays()"), 45);
  ev("S.cnLic.native=true;");
  ev("ACT.applyCnIx();");
  assert.equal(ev("S.cnIxLic.state"), 'none', 'refused below level 4');
  ev("S.lvl=4;const c0=S.cash;ACT.applyCnIx();window.__spent=c0-S.cash;");
  assert.equal(ev("__spent"), 350000);
  assert.equal(ev("S.cnIxLic.state"), 'pending');
  // Advance to approval day
  ev("S.day=S.cnIxLic.ready-1;dayTick();");
  assert.equal(ev("S.cnIxLic.state"), 'ok', 'China IX license approved on ready day');
  // 3. Found greenfield IX in Wuhan (wuh, $250k) and rival IX in Beijing (pek~you, $350k)
  ev("ACT.buildPop({city:'wuh'});");
  const foundCn = JSON.parse(ev("JSON.stringify(myIxFoundable('').map(x=>({c:x.c,cost:x.cost,mo:x.mo})))"));
  assert.deepEqual(foundCn.find(x => x.c === 'wuh'), { c: 'wuh', cost: 250000, mo: 4500 });
  assert.deepEqual(foundCn.find(x => x.c === 'pek'), { c: 'pek', cost: 350000, mo: 4500 });
  ev("for(const g of GOALS)S.done[g.id]=1;const c1=S.cash;ACT.foundIx({city:'wuh'});ACT.foundIx({city:'pek'});window.__fspent=c1-S.cash;");
  assert.equal(ev("__fspent"), 600000);
  assert.equal(ev("S.myIx.wuh.dpi"), -1, 'newly founded Mainland IX starts without DPI');
  assert.equal(ev("S.myIx['pek~you'].dpi"), -1);
  assert.equal(ev("ixCap('wuh')"), 0, 'offline until DPI deployed');
  assert.equal(ev("myIxMaxMem('wuh')"), 0);
  // Advance 20 days without DPI -> zero members join
  ev("for(let i=0;i<20;i++)dayTick();");
  assert.equal(ev("S.myIx.wuh.members.length"), 0, 'no members join Mainland IX before DPI is deployed');
  // 4. Deploy 400G DPI on Wuhan IX ($120k + $4k/mo) -> goes online and attracts strictly domestic (n.cn) members
  ev("const c2=S.cash;ACT.myIxDpi({city:'wuh'});window.__dspent=c2-S.cash;");
  assert.equal(ev("__dspent"), 120000);
  assert.equal(ev("S.myIx.wuh.dpi"), 0);
  assert.equal(ev("ixCap('wuh')"), 400);
  assert.equal(ev("myIxMaxMem('wuh')"), ev("MYIX_FAB[0].max"));
  assert.equal(ev("ixMo('wuh')"), 4500 + 4000, 'monthly opex includes 1.5x fabric + DPI tier opex');
  ev("for(let i=0;i<30;i++)dayTick();");
  assert.ok(ev("S.myIx.wuh.members.length > 0"), 'domestic members join once DPI is deployed');
  assert.equal(ev("S.myIx.wuh.members.every(id=>!!NET[id].cn)"), true, 'Mainland IX only admits domestic networks');
  // 5. Upgrade fabric to 1.6T (1.5x cost = $300k): throughput & max members remain capped at 400G until DPI upgraded
  ev("S.lvl=10;const c3=S.cash;ACT.myIxUp({city:'wuh'});window.__uspent=c3-S.cash;");
  assert.equal(ev("__uspent"), Math.round(ev("MYIX_FAB[1].cost * CN_MYIX_MUL")));
  assert.equal(ev("S.myIx.wuh.fab"), 1);
  assert.equal(ev("ixCap('wuh')"), 400, 'fabric 1.6T is capped at 400G while DPI is tier 0');
  assert.equal(ev("myIxMaxMem('wuh')"), ev("MYIX_FAB[0].max"), 'member cap stays at DPI tier');
  // Batch DPI deploy/upgrade via My IXs dashboard upgrades wuh (0->1) and deploys pek~you (-1->0)
  ev("ACT.myIxOpen({});");
  assert.match(dom.window.document.getElementById('dashCard').textContent, /一键部署\/升级 DPI/);
  ev("ACT.myIxDpiAll();");
  assert.equal(ev("S.myIx.wuh.dpi"), 1, 'wuh DPI upgraded to 1.6T');
  assert.equal(ev("S.myIx['pek~you'].dpi"), 0, 'pek~you DPI deployed to 400G');
  assert.equal(ev("ixCap('wuh')"), 1600, 'wuh full 1.6T throughput unlocked');
  assert.equal(ev("myIxMaxMem('wuh')"), ev("MYIX_FAB[1].max"));
  // 6. Active DPI attenuates volumetric DDoS flood ingress by 35% on that Mainland IX
  const ddosUp = ev(`(()=>{
    S.myIx.wuh.members=NETS.filter(n=>n.cn&&NSH_CN[n.id]>0&&!isProvCbn(n)&&(n.pol==='open'||n.pol==='selective')).slice(0,3).map(n=>n.id);
    S.pops.wuh.bb=1;S.transit=[];S.pni=[];S.scrubs=[];
    S.ev.ddos={id:'atk1',city:'wuh',gbps:200,tgt:'bb:wuh',vec:'amp',start:S.day,until:S.day+2};
    compute();
    const up = R.ddos[0] ? R.ddos[0].up : 0;
    S.ev.ddos=null;compute();
    return up;
  })()`);
  assert.ok(Math.abs(ddosUp - 200 * 0.35) < 1e-6, `DPI filters 35% DDoS ingress (${ddosUp} vs 70)`);
  // Save/load preserves cnIxLic and m.dpi
  ev("S=migrate(JSON.parse(JSON.stringify(S)));compute();");
  assert.equal(ev("S.cnIxLic.state"), 'ok');
  assert.equal(ev("S.myIx.wuh.dpi"), 1);
  assert.deepEqual(errors, []);
});

test('China region group (REG.CN), Ningbo (ngb), 15 custom operators, 31 provincial Broadnets + IDCs, and split CN domestic/intl ASNs', (t) => {
  const { ev, dom, errors } = load({ lang: 'zh', navigatorLanguage: 'zh-CN' });
  t.after(() => dom.window.close());
  // 1. REG.CN separate from REG.AS; continent counting still groups CN with AS; Ningbo exists with overland routes
  assert.equal(ev("REG.CN"), '中国');
  assert.equal(ev("REG.AS"), '亚洲');
  assert.equal(ev("['pek','sha','gzh','hkg','mfm','tpe','ngb'].every(c=>CITY[c].reg==='CN')"), true);
  assert.equal(ev("cityName('ngb')"), '宁波');
  assert.equal(ev("CITY.ngb.cn && CITY.ngb.beach && landOk(CITY.ngb, CITY.hgh)"), true);
  ev("ACT.titleStep({s:'co'});");
  const groups = JSON.parse(ev("JSON.stringify([...document.querySelectorAll('#homeSel optgroup')].map(g=>g.label))"));
  assert.ok(groups.includes('中国') && groups.includes('亚洲'), 'home picker has separate China and Asia optgroups');
  ev("ACT.pickStart({city:'pek'});ACT.start({});if(UI.pendGame)ACT.pitchSkip();S.cash=1e9;");
  ev("ACT.buildPop({city:'tok'});");
  assert.equal(ev("regionsCount()"), 1, 'pek (CN) + tok (AS) count as 1 continent');
  ev("ACT.buildPop({city:'fra'});");
  assert.equal(ev("regionsCount()"), 2, 'adding fra (EU) counts as 2 continents');

  // 2. All 15 custom operators with exact ASNs, types, coverage, international transit rights, and Chinese labels
  const custom = [
    ['mdv', 44324, 't2', ['ash', 'phx', 'sjc', 'fra', 'lon', 'tok', 'sin', 'syd', 'sao', 'jnb'], '萌鸽 MoeDove'],
    ['dhm', 139317, 't2', ['ngb', 'cgo', 'hkg', 'tok'], '宁波大花猫 Dahuamao'],
    ['qfl', 199310, 't2', ['fra', 'lon', 'hkg', 'tok'], 'QFLink'],
    ['cgl', 9515, 't2', ['lon', 'fra', 'ams', 'par', 'zrh'], '牛津校长 Compute Global'],
    ['pma', 203472, 'eye', ['tpe', 'tao', 'tnn'], 'Poema Network'],
    ['mds', 198304, 'eye', ['sha'], '萌鸽上海 MoeDove SHA'],
    ['nyl', 207529, 'eye', ['hgh', 'ngb', 'hkg', 'tpe', 'sin', 'tok', 'osa', 'fra', 'ams', 'lon'], 'NYANLOLI LTD'],
    ['lly', 203236, 'eye', ['sjw', 'zjk'], 'Lily Network'],
    ['ktn', 204535, 'eye', ['kul', 'pen', 'kch'], 'Kevin Tan Networks'],
    ['lcy', 204211, 'eye', ['sha'], '乐青网络 LoCyan'],
    ['snk', 47778, 'eye', ['pek'], 'Sunoaki Network'],
    ['wjy', 62246, 't2', ['wuh', 'sha', 'hkg', 'tok', 'sin', 'lon', 'fra', 'ams', 'lax', 'sea'], 'WJY'],
    ['axv', 204539, 'cdn', ['ams'], 'Axivora Connect'],
    ['pa7', 214963, 'eye', ['gzh', 'szx', 'swa', 'hkg'], 'PA733 Network'],
    ['lps', 65421, 'cdn', ['wuh'], 'LapisNetwork'],
  ];
  for (const [id, asn, type, pops, label] of custom) {
    assert.equal(ev(`NET.${id}.asn`), asn, `${id} ASN`);
    assert.equal(ev(`NET.${id}.type`), type, `${id} type`);
    assert.equal(ev(`${JSON.stringify(pops)}.every(c=>NET.${id}.pops.includes(c))`), true, `${id} POP coverage`);
    assert.equal(ev(`netName('${id}')`), label, `${id} zh label`);
  }
  assert.equal(ev("sellsAt(NET.dhm,'ngb') && sellsAt(NET.dhm,'hkg') && sellsAt(NET.wjy,'wuh') && sellsAt(NET.wjy,'lax')"), true, 'dhm and wjy sell domestic and international transit');
  assert.ok(ev("NET.lps.asn >= 65000 && NET.lps.asn <= 65534"), 'LapisNetwork uses private 65xxx ASN');

  // 3 & 4. All 31 Mainland provincial divisions have independent provincial Broadnet + 2-4 small regional IDCs
  const provCities = ['pek','tsn','sjw','tyn','het','she','cgq','hrb','sha','nkg','hgh','hfe','foc','khn','jin','cgo','wuh','csx','gzh','nng','hak','ckg','ctu','kwe','kmg','lxa','xiy','lhw','xnn','inc','urc'];
  for (const c of provCities) {
    assert.ok(ev(`NETS.some(n=>n.type==='eye'&&n.cn&&(n.up||[]).includes('cgb')&&n.pops.includes('${c}'))`), `provincial Broadnet covers ${c}`);
    const idcCount = ev(`NETS.filter(n=>n.id.startsWith('idc')&&n.cn&&n.pops.includes('${c}')).length`);
    assert.ok(idcCount >= 2 && idcCount <= 4, `${c} has 2-4 small regional IDCs (got ${idcCount})`);
  }
  assert.equal(ev("netName('idchn1')"), '郑州景安网络');
  assert.equal(ev("NET.idchn1.pops.includes('cgo')"), true);
  assert.ok(ev("CN_DOM_SH >= 0.86 && CN_DOM_SH <= 0.90"), `CN_DOM_SH stays ~88% (${ev('CN_DOM_SH')})`);

  // 5. Domestic vs international ASN split for Chinese carriers
  for (const id of ['ctc', 'cun', 'cmb', 'cnt']) {
    assert.equal(ev(`NET.${id}.pops.every(cnCity) && !!NET.${id}.sellCnOnly`), true, `${id} is domestic Mainland-only`);
    assert.equal(ev(`sellsAt(NET.${id},'hkg')`), false, `${id} does not sell in Hong Kong`);
  }
  for (const [id, asn, overseas] of [['ctg', 23764, 'hkg'], ['cn2', 4809, 'lax'], ['cug', 10099, 'fra'], ['cui', 9929, 'tok'], ['cmi', 58453, 'sin'], ['cm2', 58807, 'lon'], ['ctcp', 9931, 'hkg']]) {
    assert.equal(ev(`NET.${id}.asn`), asn, `${id} ASN`);
    assert.equal(ev(`sellsAt(NET.${id},'${overseas}')`), true, `${id} sells transit in ${overseas}`);
  }
  assert.equal(ev("premCity(NET.cn2,'kmg') && !premCity(NET.cn2,'qdo') && premCity(NET.cui,'qdo') && premCity(NET.cm2,'nng')"), true, 'IGW carrier group enforcement preserved across split ASNs');
  assert.equal(ev("gfwLoss(false,false,'cn2')===0.015 && gfwLoss(false,false,'cui')===0.018 && gfwLoss(false,false,'cm2')===0.02"), true, 'CN2/CUII/CMIN2 carry inherent low loss');
  ev("ACT.buildPop({city:'hkg'});ACT.buyTransit({city:'hkg',net:'cn2',tier:1});");
  assert.equal(ev("REQS.china.ok()"), true, 'CN2 transit meets China low-loss requirement');
  assert.deepEqual(errors, []);
});

test('Compact Map mode (normal & sandbox), English IX naming in zh, Mainland wave resilience + 4 carriers, and higher Mainland pricing', (t) => {
  const { ev, dom, errors } = load({ lang: 'zh', navigatorLanguage: 'zh-CN' });
  t.after(() => dom.window.close());

  // 6. Compact Map mode works in both Normal Custom and Sandbox, hiding Cheyenne (cys) & small towns
  ev("ACT.titleStep({s:'sb'});");
  assert.ok(ev("!!document.querySelector('[data-act=modeToggle][data-mode-id=compact]')"), 'Sandbox screen exposes compact mode switch');
  ev("ACT.modeToggle({id:'compact'});ACT.pickStart({city:'pek'});ACT.start({});if(UI.pendGame)ACT.pitchSkip();");
  assert.equal(ev("compactOn()"), true, 'compact mode active in Sandbox');
  assert.equal(ev("cityOn('cys')"), false, 'Cheyenne hidden in compact mode');
  assert.equal(ev("cityOn('pir')"), false, 'Pierre hidden in compact mode');
  assert.equal(ev("cityOn('gya')"), false, 'Gui\'an campus hidden in compact mode');
  assert.equal(ev("cityOn('pek') && cityOn('ngb') && cityOn('cgo') && cityOn('fra') && cityOn('nyc') && cityOn('hkg')"), true, 'major hubs and provincial capitals stay visible');
  assert.equal(ev("CITIES.filter(c=>!c.off&&landing(c.id)).every(c=>cityOn(c.id))"), true, 'every subsea cable landing station stays visible in compact mode');
  assert.equal(ev("cityOn('fuj') && cityOn('bod') && cityOn('drw') && cityOn('hfx') && cityOn('jax') && cityOn('orf')"), true, 'key cable landing cities stay visible');
  assert.equal(ev("cityOn('mao') && cityOn('bsb') && cityOn('ikt') && cityOn('ywg') && cityOn('yxy') && cityOn('asp') && cityOn('cor') && cityOn('lpb') && cityOn('kla')"), true, 'sparse-country regional hubs and per-country primary cities stay visible');
  assert.equal(ev("offcNow().includes('cys')"), false, 'compact mode filters hidden cities out of customer pool');
  assert.ok(ev("popOffWhy('cys').length > 0"), 'popOffWhy explains hidden compact city');
  ev("ACT.buildPop({city:'cys'});");
  assert.equal(ev("!!S.pops.cys"), false, 'cannot build POP in compact-hidden city');
  // Sandbox compact mode survives save/reload (sanitize/migrate), while other challenge mods are still stripped
  ev("S.rules.mods=['compact','outcast'];S=migrate(JSON.parse(JSON.stringify(packSave(S))));");
  assert.deepEqual(JSON.parse(ev("JSON.stringify(S.rules.mods)")), ['compact'], 'Sandbox reload preserves compact and strips other mods');
  assert.equal(ev("compactOn() && !cityOn('cys')"), true, 'Sandbox compact mode stays active after reload');
  // Settings modal can toggle Compact Map live in Sandbox and Normal mode
  ev("ACT.settings({});");
  assert.ok(ev("!!document.querySelector('#modal [data-act=\"compactSet\"][data-args*=\\'\"on\"\\'].pink')"), 'Settings shows Compact Map ON');
  ev("ACT.compactSet({v:'off'});");
  assert.equal(ev("compactOn()"), false, 'Settings turns Compact Map OFF live');
  assert.equal(ev("cityOn('cys')"), true, 'small cities reappear when Compact Map is turned OFF');
  ev("ACT.compactSet({v:'on'});ACT.settingsClose({});");
  assert.equal(ev("compactOn() && !cityOn('cys')"), true, 'Settings turns Compact Map back ON');
  // Also works in Normal mode (including preset level + live Settings toggle + reload persistence)
  ev("S=null;ACT.titleStep({s:'co'});ACT.pickStart({city:'pek'});ACT.titleStep({s:'lvl'});ACT.titleLv({l:'realistic'});ACT.start({});if(UI.pendGame)ACT.pitchSkip();S.cash=1e9;S.lvl=13;");
  assert.equal(ev("S.rules.level"), 'realistic');
  ev("ACT.compactSet({v:'on'});S=migrate(JSON.parse(JSON.stringify(packSave(S))));");
  assert.equal(ev("compactOn() && !cityOn('cys')"), true, 'Normal mode compact toggle persists across reload');
  assert.equal(ev("S.rules.level"), 'realistic', 'Normal preset level badge stays intact with compact toggled on');
  assert.ok(ev("ruleTags().some(t=>t.includes(GAME_MOD_NAME.compact))"), 'HUD rule tags include Compact Map');
  ev("S=null;ACT.titleStep({s:'co'});ACT.pickStart({city:'pek'});ACT.titleStep({s:'lvl'});if(!UI.mods.includes('compact'))ACT.modeToggle({id:'compact'});");
  assert.equal(ev("homeOk('cys')"), false, 'Cheyenne unavailable as start city in compact mode');
  assert.equal(ev("homeOk('pek')"), true);
  ev("ACT.start({});if(UI.pendGame)ACT.pitchSkip();S.cash=1e9;S.lvl=13;");
  assert.equal(ev("compactOn() && !cityOn('cys')"), true, 'compact mode active in Normal mode');

  // 7. Founding IX in Chinese preserves English city names (greenfield & rival)
  ev("S.cnIxLic={state:'ok',ready:0};ACT.buildPop({city:'wuh'});ACT.foundIx({city:'wuh'});ACT.foundIx({city:'pek'});");
  assert.match(ev("S.myIx.wuh.name"), /Wuhan/, 'greenfield IX keeps English city name');
  assert.doesNotMatch(ev("S.myIx.wuh.name"), /武汉/);
  assert.match(ev("S.myIx['pek~you'].name"), /Beijing/, 'rival IX keeps English city name');
  assert.doesNotMatch(ev("S.myIx['pek~you'].name"), /北京/);

  // 8. Mainland China leased waves: 4 selectable carriers with distinct pricing, persisted & rendered, and immune to ctrlplane all-outage
  ev("for(const c of ['sha','gzh'])ACT.buildPop({city:c});");
  const quotes = {};
  for (const p of ['cm', 'cu', 'ct', 'citic']) {
    ev(`UI.via=null;UI.cnPrem=false;UI.cnL2Only=false;openLinkModal('pek','sha');ACT.cnWaveProv({p:'${p}'});`);
    quotes[p] = ev("waveRoute('pek','sha').wm");
  }
  assert.ok(quotes.cm < quotes.cu && quotes.cu < quotes.ct && quotes.ct < quotes.citic, `carrier multipliers strictly increase: ${JSON.stringify(quotes)}`);
  assert.match(dom.window.document.getElementById('modalCard').textContent, /中国移动.*中国联通.*中国电信.*中国中信/);
  assert.match(dom.window.document.getElementById('modalCard').textContent, /永远不会发生大面积控制面全体故障/);
  ev("ACT.buildLink({tier:1});");
  const cnWaveId = ev("S.links.at(-1).id");
  assert.equal(ev("S.links.at(-1).cnProv"), 'citic');
  ev("S=migrate(JSON.parse(JSON.stringify(S)));compute();");
  assert.equal(ev(`S.links.find(l=>l.id===${JSON.stringify(cnWaveId)}).cnProv`), 'citic', 'cnProv survives save/load');
  ev(`selectLink(${JSON.stringify(cnWaveId)});`);
  assert.match(dom.window.document.getElementById('panel').textContent, /中国中信/);
  // Build 4 Mainland terrestrial waves and verify ctrlplane never cuts any Mainland wave (S.day > 90)
  ev("S.day=120;for(const [a,b] of [['sha','gzh'],['gzh','wuh'],['wuh','pek']]){UI.via=null;UI.pending={a,b};ACT.buildLink({tier:1});}");
  const forceCtrl = ev('fireEvent.toString()').replace("const e=pick(opts);", "window.__ctrlInOpts=opts.includes('ctrlplane');const e='ctrlplane';");
  ev(`(${forceCtrl})();`);
  assert.equal(ev("__ctrlInOpts"), false, 'ctrlplane is not even eligible with only Mainland waves');
  assert.equal(ev("S.links.filter(l=>cnCity(l.a)&&cnCity(l.b)).every(l=>!(l.cut>S.day))"), true, 'no Mainland wave is cut by ctrlplane');
  // Non-China EU waves ARE still eligible for ctrlplane
  ev("for(const c of ['fra','par','ams','lon','bru'])ACT.buildPop({city:c});for(const [a,b] of [['fra','par'],['fra','ams'],['par','ams'],['ams','bru']]){UI.via=null;UI.pending={a,b};ACT.buildLink({tier:1});}");
  ev(`(${forceCtrl})();`);
  assert.equal(ev("__ctrlInOpts"), true, 'non-China terrestrial waves still trigger ctrlplane');
  assert.ok(ev("S.links.some(l=>!cnCity(l.a)&&!cnCity(l.b)&&l.cut>S.day)"), 'EU waves get cut by ctrlplane');
  assert.equal(ev("S.links.filter(l=>cnCity(l.a)&&cnCity(l.b)).every(l=>!(l.cut>S.day))"), true, 'Mainland waves stay completely untouched');

  // 9. Higher Mainland China pricing across POPs, IX ports, domestic/subsea waves, and cross-border rates
  assert.ok(ev("popCost('pek') > popCost('fra') && popMo('pek') > popMo('fra')"), 'Mainland POP setup & monthly opex higher than EU');
  assert.ok(ev("ixMul('pek') > ixMul('fra') && CN_IX === 1.6"), 'Mainland public IX ports priced at 1.6x');
  assert.ok(ev("CN_WAVE.land > WAVE_LAND.AS && CN_WAVE.sub > WAVE_SUB.AS"), 'Mainland wave markets higher than general Asia');
  assert.equal(ev("cnRate('gzh','hkg',false,true)"), 1.5);
  assert.equal(ev("cnRate('gzh','hkg',false,false)"), 3.6);
  assert.deepEqual(errors, []);
});

test('Mainland China Realistic mode playability: start cash, bbCost cap, calibrated transit vs ARPU, GZ/CD IXs, and domestic B2B/L2 offers', () => {
  const { ev, errors } = load({ lang: 'zh', navigatorLanguage: 'zh-CN' });
  ev("newGame('CNISP','pek');S.mode='normal';S.rules=makeRules('oncall',{mods:['optics','geopolitics','rivals','economics'],level:'realistic'});compute();");
  // Native Mainland start cash & broadband launch cap
  assert.equal(ev("S.cash"), 280000, 'Mainland native start gets START_CASH_CN');
  assert.equal(ev("bbCost('pek')"), 38000, 'Beijing broadband launch capped at CN_BB_CAP');
  assert.equal(ev("bbCost('sha')"), 38000, 'Shanghai broadband launch capped at CN_BB_CAP');
  // Calibrated Real Economics margin: net broadband revenue exceeds domestic Mobile/Unicom transit, and domestic beats intl arms
  const econ = JSON.parse(ev(`JSON.stringify({
    bbNet: +(EYE_RATE*arpuOf('pek')*(1-accessCut('pek'))).toFixed(1),
    cmb: +(NET.cmb.price*txMul('pek')).toFixed(1),
    cun: +(NET.cun.price*txMul('pek')).toFixed(1),
    ctc: +(NET.ctc.price*txMul('pek')).toFixed(1),
    cmi: +(NET.cmi.price*txMul('pek')).toFixed(1),
    cug: +(NET.cug.price*txMul('pek')).toFixed(1),
    ctg: +(NET.ctg.price*txMul('pek')).toFixed(1)
  })`));
  assert.ok(econ.bbNet > econ.cmb && econ.bbNet > econ.cun, `bbNet (${econ.bbNet}) > cmb (${econ.cmb}) and cun (${econ.cun})`);
  assert.ok(econ.cmb < econ.cmi && econ.cun < econ.cug && econ.ctc < econ.ctg, `domestic carriers cheaper than intl arms: ${JSON.stringify(econ)}`);
  // Regional IXs in Guangzhou & Chengdu while Wuhan stays greenfield
  assert.equal(ev("CITY.gzh.ix"), 'GZ-BIX Guangzhou');
  assert.equal(ev("CITY.ctu.ix"), 'CD-BIX Chengdu');
  assert.equal(ev("CITY.wuh.ix"), '');
  assert.ok(ev("ixMembers('gzh').includes('dyc') && ixMembers('gzh').includes('tcs') && ixMembers('ctu').includes('dyc') && ixMembers('ctu').includes('abc')"));
  // Lowered domestic cache thresholds
  assert.ok(ev("NET.dyc.cache.min===10 && NET.tcs.cache.min===10 && NET.kua.cache.min===6 && NET.bil.cache.min===6"));
  // Domestic Mainland offer pool & B2B/L2 multipliers
  ev("ACT.buildPop({city:'sha'});ACT.buyTransit({city:'pek',net:'cmb',tier:1});ACT.launchBB({city:'pek'});");
  const offerStats = JSON.parse(ev(`(()=>{
    let l2=0, l2Cn=0, hostMin=1e9, l2Min=1e9;
    for(let i=0;i<150;i++){S.offers=[];spawnOffer();for(const o of S.offers){
      if(o.type==='l2vpn'&&o.city2){l2++;if(cnCity(o.city)&&cnCity(o.city2)){l2Cn++;l2Min=Math.min(l2Min,o.rate);}}
      if(o.type==='host'&&cnCity(o.city))hostMin=Math.min(hostMin,o.rate);
    }}
    return JSON.stringify({l2,l2Cn,hostMin,l2Min});
  })()`));
  assert.ok(offerStats.l2 >= 10 && offerStats.l2Cn / offerStats.l2 >= 0.85, `Mainland L2 offers stay domestic: ${JSON.stringify(offerStats)}`);
  assert.ok(offerStats.hostMin >= 162, `Mainland host rate includes CN_BIZ_MUL (${offerStats.hostMin})`);
  assert.ok(offerStats.l2Min >= 240, `Mainland L2VPN rate includes CN_L2_MUL (${offerStats.l2Min})`);
  // Realistic Beijing start reaches positive monthly cashflow within 60 days even without manual selective peering
  ev("newGame('CNISP','pek');S.mode='normal';S.rules=makeRules('oncall',{mods:['optics','geopolitics','rivals','economics'],level:'realistic'});ACT.buyTransit({city:'pek',net:'cmb',tier:1});ACT.buyIx({city:'pek',tier:1});ACT.rs({city:'pek'});ACT.launchBB({city:'pek'});for(let d=0;d<60;d++){S.nextFail=1e9;S.nextEvent=1e9;dayTick();}");
  assert.ok(ev("R.revMo - R.costMo") > 2000, 'Beijing Realistic casual start turns solidly profitable by day 60');
  assert.deepEqual(errors, []);
});

test('CN wave carriers have independent sold-out stock, never all sell out together, and respect physical cable cuts', () => {
  const { ev, dom, errors } = load({ lang: 'zh', navigatorLanguage: 'zh-CN' });
  ev("newGame('CNWave','pek');S.mode='normal';S.cash=1e9;S.lvl=12;S.pops.pek.rgen=3;ACT.buildPop({city:'sha'});S.pops.sha.rgen=3;S.nextFail=1e9;S.nextEvent=1e9;");
  // Find a day >= 90 where China Telecom is sold out of 400G between Beijing and Shanghai.
  const day = ev("(()=>{for(let d=90;d<20000;d++){S.day=d;if(soldOut('pek','sha',2,null,'ct'))return d;}return -1;})()");
  assert.ok(day >= 90, 'China Telecom occasionally sells out of 400G');
  ev(`S.day=${day}`);
  const soCt = JSON.parse(ev("JSON.stringify(soldOut('pek','sha',2,null,'ct'))"));
  assert.ok(soCt.until - day <= 45, `sold-out window capped at 45 days (got ${soCt.until - day})`);
  // On that exact same day, other CN carriers are NOT forced into the same sold-out verdict.
  const avail = ev("CN_WAVE_ORDER.find(p=>!soldOut('pek','sha',2,null,p))");
  assert.ok(avail && avail !== 'ct', `another carrier has stock on day ${day}: ${avail}`);

  // In the link modal, switching from sold-out China Telecom to the available carrier immediately unlocks 400G.
  ev("UI.via=null;UI.cnWaveProv='ct';openLinkModal('pek','sha');");
  assert.match(dom.window.document.getElementById('modalCard').textContent, /已售罄/);
  const n0 = ev('S.links.length');
  ev('ACT.buildLink({tier:2});');
  assert.equal(ev('S.links.length'), n0, 'blocked on sold-out carrier');
  ev(`ACT.cnWaveProv({p:${JSON.stringify(avail)}});ACT.buildLink({tier:2});`);
  assert.equal(ev('S.links.length'), n0 + 1, 'switching to another carrier lets you lease 400G immediately');
  assert.equal(ev('S.links.at(-1).cnProv'), avail);

  // Never all 4 CN carriers sold out simultaneously on any tier across 5,000 days.
  const allOut = ev("(()=>{for(let d=90;d<5090;d+=7){S.day=d;for(let t=0;t<LT.length;t++){if(CN_WAVE_ORDER.every(p=>soldOut('pek','sha',t,null,p)))return {d,t};}}return null;})()");
  assert.equal(allOut, null, 'at least one CN carrier always has stock when no cable is cut');

  // Physical subsea cable cut still blocks all carriers on that specific cable.
  const cab = ev("(cablesOk('sha','tok')[0]||{}).cid");
  assert.ok(cab, 'Shanghai-Tokyo has a subsea cable');
  ev(`S.day=200;S.inc.push({id:'cut1',type:'cut',ref:'cab:'+${JSON.stringify(cab)},until:212,msg:'cut',cost:0});`);
  assert.equal(ev(`CN_WAVE_ORDER.every(p=>!!soldOut('sha','tok',1,${JSON.stringify(cab)},p))`), true, 'cut subsea cable blocks every carrier on that cable');
  assert.deepEqual(errors, []);
});

test('Mainland domestic transit exits via international ASNs, global China share sits in international ASNs, and provincial Broadnets route via CGB AS7641', (t) => {
  const { ev, dom, errors } = load({ lang: 'zh', navigatorLanguage: 'zh-CN' });
  t.after(() => dom.window.close());

  // 1. Domestic Mainland transit carriers sit behind their international arm ASNs and exit abroad via them
  assert.deepEqual(JSON.parse(ev("JSON.stringify([NET.ctc.up, NET.cun.up, NET.cmb.up, NET.cnt.up])")), [
    ['ctg', 'cn2'], ['cug', 'cui'], ['cmi', 'cm2'], ['ctcp', 'ctc', 'cun'],
  ]);
  ev("ACT.pickStart({city:'pek'});ACT.start({});if(UI.pendGame)ACT.pitchSkip();S.cash=1e9;S.lvl=13;");
  for (const [domId, domAsn, intlId, intlAsn] of [
    ['ctc', 4134, 'ctg', 23764],
    ['cun', 4837, 'cug', 10099],
    ['cmb', 9808, 'cmi', 58453],
    ['cnt', 17622, 'ctcp', 9931],
  ]) {
    ev(`S.transit=[];ACT.buyTransit({city:'pek',net:'${domId}',tier:1});compute();`);
    const tr = JSON.parse(ev("JSON.stringify(traceroute('pek',{net:'akm'},'normal'))"));
    assert.deepEqual(tr.asPath, [ev('S.asn'), domAsn, intlAsn, 20940], `${domId} exits abroad via ${intlId} (${intlAsn})`);
    assert.match(tr.text, new RegExp(`igw\\.(pek|sha|gzh|qdo|kmg|nng|hak)\\.${ev(`slug(NET.${domId}.name)`)}\\.net`), `${domId} hits domestic IGW first`);
    assert.match(tr.text, new RegExp(`ae-2\\.core\\.[a-z]{3}\\.${ev(`slug(NET.${intlId}.name)`)}\\.net`), `${intlId} carries the overseas leg`);
    assert.doesNotMatch(tr.text, new RegExp(`ae-2\\.core\\.(hkg|tok|sin|icn|fra|lon|lax)\\.${ev(`slug(NET.${domId}.name)`)}\\.net`), `domestic ${domId} never appears overseas`);
    // Tracing to the carrier's own international arm does not duplicate its ASN
    const trArm = JSON.parse(ev(`JSON.stringify(traceroute('pek',{net:'${intlId}'},'normal'))`));
    assert.deepEqual(trArm.asPath, [ev('S.asn'), domAsn, intlAsn], `${domId} -> ${intlId} has clean 3-AS path`);
  }
  // Handoff for foreign CDN over domestic CN transit resolves via the carrier's international arm POPs
  assert.ok(ev("NET.cmi.pops.includes(handoff('cgo','cmb','akm').to)"), 'cmb foreign CDN handoff uses CMI overseas hub');

  // 2. Global China traffic sits in international ASNs; domestic-only CN ASNs have zero overseas POPs and share=0; Mainland domestic ratio unchanged
  const badDomPop = JSON.parse(ev("JSON.stringify(NETS.filter(n=>n.cn&&!n.cnIntl&&!n.pops.every(cnCity)).map(n=>n.id))"));
  assert.deepEqual(badDomPop, [], 'no domestic-only CN ASN has any overseas POP');
  assert.equal(ev("NET.csn.pops.includes('hkg') || (NET.csn.ix||[]).includes('hkg')"), false, 'CSTNET is strictly domestic Mainland');
  const badDomShare = JSON.parse(ev("JSON.stringify(NETS.filter(n=>n.cn&&!n.cnIntl&&(n.share!==0||NSH[n.id]!==0||!(NSH_CN[n.id]>0))).map(n=>n.id))"));
  assert.deepEqual(badDomShare, [], 'every domestic-only CN ASN has NSH===0 and positive NSH_CN');
  const intlCnShare = ev("['ctg','cn2','cug','cui','cmi','cm2','ctcp'].reduce((a,id)=>a+NSH[id],0)");
  assert.ok(intlCnShare > 0.06, `Chinese international ASNs carry China global share (${(intlCnShare * 100).toFixed(2)}%)`);
  assert.ok(ev("CN_DOM_SH >= 0.86 && CN_DOM_SH <= 0.90"), 'Mainland domestic interconnect split stays ~88/12');
  // Overseas POP (HKG) sends zero traffic to domestic-only CN ASNs and routes China traffic to international ASNs
  ev("S.pops={hkg:{day:0,bb:{d:1000},boost:0,down:0,routers:1,rgen:3,gen:false}};S.transit=[{id:'t1',city:'hkg',net:'ntt',tier:2,n:1,site:'a',pref:'normal',hist:[]}];S.ixp={};S.peers={};S.pni=[];compute();");
  assert.equal(ev("(R.demTo.ctc||0) + (R.demTo.cun||0) + (R.demTo.cmb||0) + (R.demTo.tcs||0) + (R.demTo.dyc||0) + (R.demTo.hnb||0)"), 0, 'overseas POP sends zero demand to domestic-only CN ASNs');
  assert.ok(ev("(R.demTo.ctg||0) > 10 && (R.demTo.cmi||0) > 10 && (R.demTo.cug||0) > 5"), 'overseas POP sends China demand to CTG/CMI/CUG');

  // 3. Provincial Broadnets route exclusively through China Broadnet backbone (cgb AS7641), never directly on public or self-run IXs
  const provCbnIds = JSON.parse(ev("JSON.stringify(['geh','ocn','tpw','wsu','gdcn','jsc','cqb',...NETS.filter(n=>n.asn>=141101&&n.asn<=141125).map(n=>n.id)])"));
  assert.equal(provCbnIds.length, 32, 'all 32 provincial/municipal Broadnet operators checked');
  assert.equal(ev(`${JSON.stringify(provCbnIds)}.every(id=>NET[id].up.length===1&&NET[id].up[0]==='cgb'&&NET[id].ix.length===0)`), true, 'every provincial Broadnet has sole upstream cgb and empty ix');
  assert.equal(ev(`CITIES.filter(c=>c.ix).some(c=>ixMembers(c.id).some(id=>${JSON.stringify(provCbnIds)}.includes(id)))`), false, 'zero provincial Broadnets sit directly on any public IX');
  assert.equal(ev("['pek','sha','gzh','szx','hgh','ctu','cgo','zhy'].every(c=>ixMember(c,'cgb'))"), true, 'China Broadnet backbone (cgb AS7641) sits on all Mainland public IXs');
  assert.deepEqual(JSON.parse(ev("JSON.stringify(NET.cgb.up)")), ['cmb', 'ctc', 'cun']);
  assert.equal(ev(`${JSON.stringify(provCbnIds)}.every(id=>CONE_S.cgb.has(id))`), true, 'CGB cone covers all 32 provincial Broadnets');

  // Self-run Mainland IX admits cgb backbone, never individual provincial Broadnets
  ev("S.pops={pek:{day:0,bb:{d:500},boost:0,down:0,routers:1,rgen:3,gen:false},wuh:{day:0,bb:null,boost:0,down:0,routers:1,rgen:3,gen:false}};S.cnLic={state:'ok',native:true,ready:0};S.cnIxLic={state:'ok',ready:0};S.transit=[];S.ixp={};S.peers={};S.pni=[];ACT.foundIx({city:'wuh'});ACT.myIxDpi({city:'wuh'});");
  assert.equal(ev("myIxCands('wuh').some(n=>n.id==='cgb')"), true, 'self-run Wuhan IX can admit China Broadnet backbone');
  assert.equal(ev(`myIxCands('wuh').some(n=>${JSON.stringify(provCbnIds)}.includes(n.id))`), false, 'self-run Wuhan IX never admits provincial Broadnets directly');

  // Traceroute via upstream transit (cmb -> cgb -> hnb)
  ev("ACT.buyTransit({city:'pek',net:'cmb',tier:2});compute();");
  const trUp = JSON.parse(ev("JSON.stringify(traceroute('pek',{net:'hnb'},'normal'))"));
  assert.deepEqual(trUp.asPath, [ev('S.asn'), 9808, 7641, 141112], 'upstream transit reaches Henan Broadnet via China Mobile -> China Broadnet AS7641 -> Henan Broadnet');

  // Traceroute via IX peering with CGB (IX -> cgb -> hnb) and verify domestic traffic offloaded onto IX
  ev("ACT.buyIx({city:'pek',tier:2});S.peers['cgb@pek']=true;compute();");
  const trIx = JSON.parse(ev("JSON.stringify(traceroute('pek',{net:'hnb'},'normal'))"));
  assert.deepEqual(trIx.asPath, [ev('S.asn'), 7641, 141112], 'IX peering reaches Henan Broadnet via BJ-BIX -> China Broadnet AS7641 -> Henan Broadnet');
  assert.ok(ev("(R.netEg.hnb||{}).ix > 0 && !((R.netEg.hnb||{}).t > 0)"), 'peering with CGB at IX offloads provincial Broadnet traffic off transit');
  assert.equal(ev("R.cone.hnb"), 'cgb', 'R.cone attributes provincial Broadnet to cgb');
  assert.deepEqual(errors, []);
});

test('calibrated latency physics, sleek zoomed-out/active city icons, and IGW-backhauled exit via non-IGW border stations (Beijing -> Urumqi -> Astana)', (t) => {
  const { ev, dom, errors } = load({ lang: 'zh', navigatorLanguage: 'zh-CN' });
  t.after(() => dom.window.close());
  ev("ACT.pickStart({city:'pek'});ACT.start({});if(UI.pendGame)ACT.pitchSkip();S.cash=1e10;S.lvl=13;S.nextFail=S.nextEvent=1e9;");

  // 1. Realistic latency calibration: global land, China including Hainan overland, subsea speed-of-light floor
  const rttW = (a, b) => ev(`2*linkLat({kind:'wave',a:'${a}',b:'${b}',km:landKm('${a}','${b}'),sub:false})`);
  const rttC = (a, b, cid) => ev(`2*linkLat({kind:'wave',a:'${a}',b:'${b}',km:cablePair('${cid}','${a}','${b}').km,sub:true,cable:'${cid}'})`);
  assert.ok(rttW('nyc', 'lax') >= 60 && rttW('nyc', 'lax') <= 70, `NYC-LA wave RTT realistic (${rttW('nyc', 'lax').toFixed(1)} ms)`);
  assert.ok(rttW('nyc', 'chi') >= 18 && rttW('nyc', 'chi') <= 22, `NYC-CHI wave RTT realistic (${rttW('nyc', 'chi').toFixed(1)} ms)`);
  assert.ok(rttW('fra', 'ams') >= 6.5 && rttW('fra', 'ams') <= 9, `FRA-AMS wave RTT realistic (${rttW('fra', 'ams').toFixed(1)} ms)`);
  assert.ok(rttW('mos', 'vvo') >= 108 && rttW('mos', 'vvo') <= 125, `MOS-VVO Trans-Siberian RTT realistic (${rttW('mos', 'vvo').toFixed(1)} ms)`);
  assert.ok(rttW('pek', 'hak') > rttW('pek', 'gzh') + 4, `Beijing-Haikou (${rttW('pek', 'hak').toFixed(1)} ms) slower than Beijing-Guangzhou (${rttW('pek', 'gzh').toFixed(1)} ms)`);
  assert.ok(rttW('gzh', 'hak') >= 9 && rttW('gzh', 'hak') <= 14, `Guangzhou-Haikou RTT realistic (${rttW('gzh', 'hak').toFixed(1)} ms)`);
  assert.ok(rttC('nyc', 'lon', 'hibx') >= 58 && rttC('nyc', 'lon', 'hibx') <= 60.5, `Hibernia Express obeys glass speed of light (${rttC('nyc', 'lon', 'hibx').toFixed(1)} ms)`);
  assert.ok(rttC('nyc', 'lon', 'grace') >= 65 && rttC('nyc', 'lon', 'grace') <= 71, `Grace Hopper RTT realistic (${rttC('nyc', 'lon', 'grace').toFixed(1)} ms)`);
  assert.ok(rttC('sha', 'tok', 'apg') >= 26 && rttC('sha', 'tok', 'apg') <= 33, `Shanghai-Tokyo APG RTT realistic (${rttC('sha', 'tok', 'apg').toFixed(1)} ms)`);
  assert.ok(rttC('hkg', 'sin', 'ase') >= 29.5 && rttC('hkg', 'sin', 'ase') <= 34, `HKG-SIN ASE RTT realistic (${rttC('hkg', 'sin', 'ase').toFixed(1)} ms)`);
  assert.ok(rttC('lon', 'par', 'chn') >= 5.5 && rttC('lon', 'par', 'chn') <= 8, `LON-PAR subsea RTT realistic (${rttC('lon', 'par', 'chn').toFixed(1)} ms)`);

  // 2. Smaller zoomed-out iconScale floor, trimmer FAR_R, and sleeker active POP dimensions
  assert.ok(ev('cam.z=0.35;iconScale()') < 0.62, 'zoomed-out iconScale shrinks below old 0.70 floor');
  assert.ok(ev('FAR_R[4]') <= 4.5, 'megacity zoomed-out dot stays compact');
  assert.ok(ev("cityTop('pek',S.pops.pek)") < 20, 'active POP height is trimmer');

  // 3. Direct drag Beijing -> Astana gives physical border relay guidance (Urumqi)
  ev("ACT.buildPop({city:'urc'});ACT.buildPop({city:'nqz'});ACT.buildPop({city:'fra'});");
  ev("openLinkModal('pek','nqz');");
  assert.match(dom.window.document.getElementById('modalCard').textContent, /乌鲁木齐/, 'Beijing -> Astana modal recommends routing via Urumqi border station');
  ev("closeModal();");

  // 4. Before connecting pek <-> urc domestically, Urumqi <-> Astana is forced L2-only (1.5x)
  assert.equal(ev("cnBackhaulIgw('urc','nqz')"), null);
  assert.equal(ev("cnL2Forced('urc','nqz')"), true);
  ev("UI.via=null;openLinkModal('urc','nqz');");
  assert.equal(ev("!!document.querySelector('#modalCard [data-act=cnPrem]')"), false, 'without domestic IGW path, Urumqi cannot select public IP crossing');
  assert.match(dom.window.document.getElementById('modalCard').textContent, /北京|国际出口局/, 'explains connecting to an IGW unlocks public IP backhaul');
  // Build Urumqi <-> Astana as Pure L2 first
  ev("ACT.buildLink({tier:1});");
  const urcLinkId = ev("S.links.at(-1).id");
  assert.equal(ev("S.links.at(-1).l2Only"), true);
  assert.equal(ev("isCnIgw('urc')"), false, 'Urumqi never becomes an IGW');

  // 5. Connect Beijing (IGW) <-> Urumqi domestically + Astana <-> Frankfurt + Frankfurt T1 transit
  ev("UI.via=null;openLinkModal('pek','urc');ACT.buildLink({tier:1});");
  ev("UI.via=null;openLinkModal('nqz','fra');ACT.buildLink({tier:1});");
  ev("const ft=NETS.find(n=>sellsAt(n,'fra')&&n.type==='t1');ACT.buyTransit({city:'fra',net:ft.id,tier:1});ACT.launchBB({city:'pek'});S.pops.pek.bb.d=500;compute();");
  assert.equal(ev("cnBackhaulIgw('urc','nqz')"), 'pek', 'Beijing IGW anchors Urumqi border crossing');
  assert.equal(ev("cnL2Forced('urc','nqz')"), false, 'IGW-backhauled public IP unlocked on Urumqi <-> Astana');

  // New modal on Urumqi <-> Astana still defaults to safe L2-only, while exposing Regular & Low-Loss IGW Backhaul buttons
  ev("UI.via=null;openLinkModal('urc','nqz');");
  assert.equal(ev("UI.cnL2Only"), true, 'non-IGW border station defaults to L2-only until opted in');
  assert.equal(ev("!!document.querySelector('#modalCard [data-act=cnPrem]')"), true, 'IGW backhaul unlocks Regular & Low-Loss options');
  assert.match(dom.window.document.getElementById('modalCard').textContent, /经 北京 国际出口局回传承载/);
  ev("closeModal();");

  // 6. Switch existing Urumqi <-> Astana L2 wave to Low-Loss IGW Backhaul in link panel -> public IP flows Beijing -> Urumqi -> Astana -> Frankfurt!
  ev(`selectLink(${JSON.stringify(urcLinkId)});`);
  assert.match(dom.window.document.getElementById('panel').textContent, /锚定国际出口局.*北京/);
  ev(`ACT.setBorderMode({id:${JSON.stringify(urcLinkId)},mode:'premium'});compute();`);
  assert.equal(ev(`!!S.links.find(l=>l.id===${JSON.stringify(urcLinkId)}).l2Only`), false);
  assert.equal(ev(`S.links.find(l=>l.id===${JSON.stringify(urcLinkId)}).premium`), true);
  assert.equal(ev(`S.links.find(l=>l.id===${JSON.stringify(urcLinkId)}).noL2`), true);
  assert.ok(ev(`(R.load[${JSON.stringify(urcLinkId)}] || 0) > 0`), 'Beijing public IP exits physically via Urumqi -> Astana -> Frankfurt');

  // Traceroute from Beijing to Akamai transits Urumqi -> Astana -> Frankfurt; Google still stops at Beijing IGW!
  const trAkm = JSON.parse(ev("JSON.stringify(traceroute('pek',{net:'akm'},'normal'))"));
  assert.equal(trAkm.ok, true);
  assert.match(trAkm.text, /\.urc\..*\.nqz\..*\.fra\./s, 'Beijing -> Akamai physically crosses Urumqi -> Astana -> Frankfurt');
  const trGgl = JSON.parse(ev("JSON.stringify(traceroute('pek',{net:'ggl'},'normal'))"));
  assert.equal(trGgl.blocked, true);
  assert.match(trGgl.text, /igw\.pek\.cn-gw\.net/);
  assert.doesNotMatch(trGgl.text, /\.nqz\./, 'GFW-blocked traffic stops at Beijing IGW before leaving Urumqi');

  // 7. Cutting Beijing <-> Urumqi immediately halts public IP over Urumqi <-> Astana (Urumqi is not an IGW!)
  ev("const d=S.links.find(l=>edgeKey(l)==='pek|urc');d.cut=S.day+5;compute();");
  assert.equal(ev("cnBackhaulIgw('urc','nqz')"), null, 'no live IGW backhaul while Beijing-Urumqi is cut');
  assert.equal(ev("R.cnNoIgw && R.cnNoIgw.urc"), 1, 'Urumqi flagged as unanchored when domestic backhaul to Beijing breaks');
  assert.equal(ev(`R.load[${JSON.stringify(urcLinkId)}] || 0`), 0, 'zero public IP crosses Urumqi-Astana without a live IGW anchor');
  ev(`selectLink(${JSON.stringify(urcLinkId)});`);
  assert.match(dom.window.document.getElementById('panel').textContent, /至国际出口局的境内回传已中断/);
  assert.deepEqual(errors, []);
});

test('country borders (China-POV land borders + dashed SAR/regional dividers) and settings toggle', (t) => {
  const { ev, dom, errors } = load({ lang: 'zh', navigatorLanguage: 'zh-CN' });
  t.after(() => dom.window.close());
  assert.ok(ev('Array.isArray(BORDERS) && BORDERS.length > 300'), 'land border polylines loaded');
  assert.ok(ev('Array.isArray(BORDERS_SAR) && BORDERS_SAR.length >= 3'), 'SAR/regional dashed borders loaded');
  // Zero antimeridian jump artifacts
  assert.equal(ev('BORDERS.some(p=>p.some((q,i)=>i>0&&Math.abs(q[0]-p[i-1][0])>400))'), false, 'no antimeridian wrap artifacts');
  // Settings default ON, toggle invalidates cached world layer key
  assert.equal(ev("pref('borders')"), true, 'borders enabled by default');
  ev("ACT.pickStart({city:'pek'});ACT.start({});if(UI.pendGame)ACT.pitchSkip();WL.key='k0';");
  assert.equal(ev("wlKey(1).endsWith('b')"), true);
  ev("ACT.prefSet({v:'borders:0'})");
  assert.equal(ev("pref('borders')"), false);
  assert.equal(ev('WL.key'), null, 'toggling borders invalidates world layer cache');
  assert.equal(ev("wlKey(1).endsWith('b')"), false);
  assert.deepEqual(errors, []);
});

test('regional local ecosystems, country traffic affinity, and multi-tier customer cones (2-4 hops)', (t) => {
  const { ev, dom, errors } = load({ lang: 'zh', navigatorLanguage: 'zh-CN' });
  t.after(() => dom.window.close());

  // Multi-tier downstream cones: dwg -> skr -> iij -> ntt (3 hops), bhm -> twn -> cht/ntt, vid -> biz -> sgt -> ntt, vls -> htz -> tly
  assert.equal(ev("CONE_S.ntt.has('dwg') && CONE_IND.ntt.includes('dwg') && CONE_DEPTH.ntt >= 3"), true, 'NTT cone includes indirect 3-hop downstream Dwango');
  assert.equal(ev("CONE_S.iij.has('dwg') && CONE_IND.iij.includes('dwg') && CONE_DIR.iij.includes('skr')"), true, 'IIJ has direct Sakura and indirect Dwango');
  assert.equal(ev("CONE_S.sgt.has('vid') && CONE_IND.sgt.includes('vid')"), true, 'Singtel cone reaches Vidio through Biznet');
  assert.equal(ev("CONE_S.tly.has('vls') && CONE_IND.tly.includes('vls')"), true, 'Arelion cone reaches Velia through Hetzner/Leaseweb');
  assert.equal(ev("CONE_S.cht.has('bhm') && CONE_IND.cht.includes('bhm')"), true, 'Chunghwa cone reaches Bahamut through Chief Telecom');

  // Country-specific local demand differences: Tokyo strongly favors JP content/eyeballs, Taipei favors TW, Frankfurt favors DE
  assert.ok(ev("locSh(NSH,'tok')[LOC_NIX.get('abm')] > locSh(NSH,'fra')[LOC_NIX.get('abm')] * 10"), 'Tokyo sends far more traffic to ABEMA than Frankfurt');
  assert.ok(ev("locSh(NSH,'tpe')[LOC_NIX.get('bhm')] > locSh(NSH,'fra')[LOC_NIX.get('bhm')] * 10"), 'Taipei sends far more traffic to Bahamut than Frankfurt');
  assert.ok(ev("locSh(NSH,'fra')[LOC_NIX.get('htz')] > locSh(NSH,'tok')[LOC_NIX.get('htz')] * 5"), 'Frankfurt sends far more traffic to Hetzner than Tokyo');
  assert.ok(ev("locSh(NSH,'tok')[LOC_NIX.get('bhm')] > locSh(NSH,'fra')[LOC_NIX.get('bhm')] * 3"), 'regional Asia corridor boosts Tokyo <-> Taiwan over Europe');
  // Global CDN without cc keeps exact global share
  assert.equal(ev("locSh(NSH,'tok')[LOC_NIX.get('ggl')]"), ev('NSH.ggl'), 'global CDN share invariant');

  // Multi-hop cone visible in traceroute and Networks tab UI
  ev("ACT.pickStart({city:'tok'});ACT.start({});if(UI.pendGame)ACT.pitchSkip();S.cash=1e9;S.lvl=13;ACT.buyTransit({city:'tok',net:'ntt',tier:1});compute();");
  const trDwg = JSON.parse(ev("JSON.stringify(traceroute('tok',{net:'dwg'},'normal'))"));
  assert.deepEqual(trDwg.asPath, [ev('S.asn'), 2914, 9370, 131149], 'NTT transit traces through Sakura Internet to Dwango');
  assert.match(ev("coneInfoHtml(NET.ntt)"), /下游客户锥/);
  assert.deepEqual(errors, []);
});

test('regional peering policies and regional PNI pricing differ by market (e.g. HiNet TW paid vs US selective)', (t) => {
  const { ev, dom, errors } = load({ lang: 'zh', navigatorLanguage: 'zh-CN' });
  t.after(() => dom.window.close());
  ev("ACT.pickStart({city:'tpe'});ACT.start({});if(UI.pendGame)ACT.pitchSkip();S.cash=1e9;S.lvl=5;ACT.buildPop({city:'lax'});S.pops.tpe.bb={d:500};S.pops.lax.bb={d:500};ACT.buyTransit({city:'tpe',net:'ntt',tier:1});ACT.buyTransit({city:'lax',net:'lvl',tier:1});compute();");

  // Chunghwa Telecom (HiNet AS3462): mandatory paid PNI in Taipei vs low-bar selective peering in Los Angeles
  assert.equal(ev("netPolAt('cht','tpe').pol"), 'paid');
  assert.equal(ev("netPolAt('cht','tpe').paidFee"), 8500);
  assert.equal(ev("netPolAt('cht','tpe').perG"), 28);
  assert.equal(ev("netPolAt('cht','lax').pol"), 'selective');
  assert.equal(ev("netPolAt('cht','lax').paidFee"), 0);
  assert.equal(ev("peerOk('cht','ix','tpe').ok"), false, 'HiNet refuses IX peering in Taipei');
  assert.equal(ev("peerOk('cht','pni','tpe').fee"), 8500, 'HiNet charges paid PNI fee in Taipei');
  // In Los Angeles with sufficient traffic, HiNet accepts IX and settlement-free PNI
  ev("R.demTo.cht=10;");
  assert.equal(ev("peerOk('cht','ix','lax').ok"), true, 'HiNet accepts IX peering in Los Angeles');
  assert.equal(ev("peerOk('cht','pni','lax').ok && !peerOk('cht','pni','lax').fee"), true, 'HiNet accepts free PNI in Los Angeles');

  // Regional PNI pricing: Taipei > Los Angeles for same port tier & same carrier
  const moTpe = ev("pniMo({net:'cht',city:'tpe',tier:1,ready:0}, 20)");
  const moLax = ev("pniMo({net:'cht',city:'lax',tier:1,ready:0}, 20)");
  assert.ok(moTpe > moLax + 8000, `HiNet Taipei PNI (${moTpe}) far pricier than Los Angeles (${moLax})`);
  // Port cross-connect multiplier alone differentiates CN/TW/JP vs EU/US
  assert.ok(ev("pniPortUnitMo(1,'pek') > pniPortUnitMo(1,'tpe') && pniPortUnitMo(1,'tpe') > pniPortUnitMo(1,'tok') && pniPortUnitMo(1,'tok') > pniPortUnitMo(1,'fra')"));
  // Other regional policy contrasts: Orange paid in Paris vs selective in Frankfurt; Singtel paid in SG vs selective in HK; DTAG pricier in DE than NL
  assert.equal(ev("netPolAt('tng','par').pol === 'paid' && netPolAt('tng','fra').pol === 'selective'"), true);
  assert.equal(ev("netPolAt('sgt','sin').pol === 'paid' && netPolAt('sgt','hkg').pol === 'selective'"), true);
  assert.ok(ev("netPolAt('dtk','fra').paidFee > netPolAt('dtk','ams').paidFee"));
  assert.deepEqual(errors, []);
});

test('regional T1/T2 carrier interconnection matrix (Cogent-NTT Asia detour) and unified QoE metric', (t) => {
  const { ev, dom, errors } = load({ lang: 'zh', navigatorLanguage: 'zh-CN' });
  t.after(() => dom.window.close());

  // 1. Cogent <-> NTT lacks local peering in Asia (detours via Los Angeles), but not in Europe
  const icAs = JSON.parse(ev("JSON.stringify(carrierIcBetween('cog','ntt','tok'))"));
  assert.equal(icAs.kind, 'detour');
  assert.equal(icAs.via, 'lax');
  assert.ok(icAs.ms >= 60);
  assert.equal(ev("carrierIcBetween('cog','ntt','fra')"), null, 'Cogent and NTT peer cleanly in Europe');
  // Indirect cone inheritance: Taiwan downstream behind CHT/NTT feels Cogent Asia peering gap
  assert.ok(ev("carrierIcBetween('cog','bhm','tok') !== null"), 'Taiwan downstream behind CHT/NTT feels Cogent Asia peering gap');
  // Cogent <-> Hurricane Electric global rift
  assert.equal(ev("carrierIcBetween('cog','drz','fra').kind"), 'detour');

  // 2. Live routing in Tokyo on Cogent alone vs NTT + IX peering: QoE & traceroute reflect Asia detour clearly
  ev("ACT.pickStart({city:'tok'});ACT.start({});if(UI.pendGame)ACT.pitchSkip();S.cash=1e9;S.lvl=6;S.pops.tok.rgen=2;ACT.launchBB({city:'tok'});S.pops.tok.bb.d=300;ACT.buyTransit({city:'tok',net:'cog',tier:2});compute();");
  const trBad = JSON.parse(ev("JSON.stringify(traceroute('tok',{net:'ntt'},'normal'))"));
  assert.match(trBad.text, /detour\.lax\.cogent\.net/, 'traceroute over Cogent in Tokyo visibly detours via Los Angeles');
  assert.ok(trBad.rtt > 120, `Cogent -> NTT Asia detour RTT elevated (${trBad.rtt.toFixed(1)} ms)`);
  assert.ok(ev('R.icIssues.length > 0 && R.icIssues.some(x=>x.carrier==="cog"&&x.city==="tok")'), 'R.icIssues reports active Cogent Asia interconnect warning');
  const qCog = JSON.parse(ev('JSON.stringify(R.qoeCity.tok)'));
  assert.ok(qCog.score >= 0 && qCog.score <= 100 && qCog.reach >= 0 && qCog.peer >= 0 && qCog.lat >= 0 && qCog.stab >= 0);

  // Adding NTT transit + JPNAP Tokyo IX peering eliminates the Asia detour and raises Tokyo QoE substantially
  ev("ACT.buyTransit({city:'tok',net:'ntt',tier:2});ACT.buyIx({city:'tok',tier:2});ACT.rs({city:'tok'});compute();");
  const qGood = JSON.parse(ev('JSON.stringify(R.qoeCity.tok)'));
  assert.ok(qGood.peer > qCog.peer + 10, `peering + NTT improves Tokyo interconnect score (${qCog.peer} -> ${qGood.peer})`);
  assert.ok(qGood.score > qCog.score + 5, `overall Tokyo QoE improves (${qCog.score} -> ${qGood.score})`);

  // Real Economics mode folds carrier interconnect drag into hoArrays & reputation ceiling
  ev("S.rules.mods=['economics'];S.transit=[S.transit[0]];S.ixp={};S.rs={};compute();");
  assert.ok(ev("qoeIcRepDrag('tok') > 0"), 'Real Economics applies interconnect ceiling drag on detoured carrier');
  assert.ok(ev("hoArrays('tok','cog').ms[NET_IDS.indexOf('ntt')] >= 60"), 'hoArrays includes Cogent-NTT Asia detour ms');
  assert.deepEqual(errors, []);
});

test('calibrated latency budgets: latMaxOf covers multi-hop FIN routes and migrate() lifts pre-calibration saved latMax', (t) => {
  const { ev, dom, errors } = load();
  t.after(() => dom.window.close());
  ev("ACT.pickStart({city:'lon'});ACT.start({});if(UI.pendGame)ACT.pitchSkip();S.cash=1e9;S.lvl=8;ACT.buildPop({city:'par'});");
  assert.equal(ev('S.latV'), 1, 'new games start with latV === 1');

  // 1. Multi-hop subsea financial routes now have achievable budgets (>= latFloor), while impossible pairs stay rejected.
  for (const [a, b] of [['lon', 'par'], ['lon', 'fra'], ['lon', 'tok'], ['fra', 'tok'], ['tok', 'ams'], ['pek', 'sha'], ['fra', 'ams']]) {
    assert.ok(ev(`latFloor('${a}','${b}') <= latMaxOf('${a}','${b}')`), `${a}-${b} latFloor <= latMaxOf`);
  }
  assert.ok(ev("latFloor('yfb','nuk') > latMaxOf('yfb','nuk')"), 'Iqaluit-Nuuk remains unbuildable');

  // 2. Legacy save (without latV) holding old pre-calibration London-Paris Flex-Algo customer (2.3 ms, mood 7%)
  //    gets lifted to calibrated 3.7 ms, recovers breach mood damage, and passes SLA over a calibrated cable.
  ev(`(()=>{
    const cab = cablesOk('lon','par')[0];
    S.links.push({id:'lp1',a:'lon',b:'par',kind:'wave',tier:2,km:cab.km,sub:true,cable:cab.cid,mo:100,cut:0,day:0});
    const raw = JSON.parse(JSON.stringify(packSave(S)));
    delete raw.latV;
    raw.biz.push({id:'old_flex',city:'lon',city2:'par',name:'Low-Ping Esports League',type:'flex',bw:5,rate:1500,reqs:['lat'],latMax:2.3,route:'fast',mood:7,pm:7,warned:true,warn60:true,lcB:1,since:0});
    raw.offers.push({id:'old_off',city:'lon',city2:'fra',name:'Old HFT',type:'hft',bw:1,rate:2000,reqs:['lat'],latMax:4.3,exp:S.day+30});
    S = migrate(raw);
    compute();
  })()`);
  assert.equal(ev('S.latV'), 1, 'migrate sets latV = 1');
  const b = JSON.parse(ev("JSON.stringify(S.biz.find(x=>x.id==='old_flex'))"));
  assert.equal(b.latMax, ev("latMaxOf('lon','par')"), 'legacy lon-par Flex-Algo latMax lifted from 2.3 to calibrated budget');
  assert.ok(b.latMax >= 3.7, `calibrated lon-par budget (${b.latMax} ms) covers realistic 3.5 ms path`);
  assert.equal(b.mood, 85, 'unfair SLA-breach mood damage recovered on migration');
  assert.equal(b.warned, false, 'breach warning flag cleared');
  assert.equal(ev("REQS.lat.ok(S.biz.find(x=>x.id==='old_flex'))"), true, 'migrated customer now meets latency SLA');
  const o = JSON.parse(ev("JSON.stringify(S.offers.find(x=>x.id==='old_off'))"));
  assert.equal(o.latMax, ev("latMaxOf('lon','fra')"), 'legacy pending offer latMax also lifted');
  assert.deepEqual(errors, []);
});

test('Pie satellite backhaul & sky circuits with cross-border l2Only links never produce NaN, and NaN-corrupted saves recover cleanly', (t) => {
  const { ev, dom, errors } = load();
  t.after(() => dom.window.close());
  // 1. Mainland China POPs linked to overseas solely via l2Only cross-border wave (PLANE=true) + Pie satellite backhaul & sky laser links
  ev(`(()=>{
    ACT.pickStart({city:'pek'});ACT.start({});if(UI.pendGame)ACT.pitchSkip();
    S.cash=1e9;S.lvl=14;S.day=500;
    for(const c of ['gzh','hkg','tok','lon','nyc']){if(!S.pops[c])ACT.buildPop({city:c});}
    for(const c of ['pek','gzh','hkg','tok','lon','nyc'])S.pops[c].bb={d:150};
    S.links.push(
      {id:'l_cn',a:'pek',b:'gzh',kind:'wave',tier:5,km:1900,sub:false,cable:null,mo:5000,cut:0,day:0},
      {id:'l_l2',a:'gzh',b:'hkg',kind:'wave',tier:5,km:130,sub:false,cable:null,mo:5000,cut:0,day:0,l2Only:true,border:true},
      {id:'l_sea1',a:'hkg',b:'tok',kind:'wave',tier:5,km:2900,sub:true,cable:null,mo:5000,cut:0,day:0},
      {id:'l_sea2',a:'tok',b:'nyc',kind:'wave',tier:5,km:10800,sub:true,cable:null,mo:5000,cut:0,day:0},
      {id:'l_sea3',a:'nyc',b:'lon',kind:'wave',tier:5,km:5600,sub:true,cable:null,mo:5000,cut:0,day:0}
    );
    S.transit.push(
      {id:'t_cn',city:'pek',net:'ctc',tier:3,n:2,down:0,hist:[]},
      {id:'t_hk',city:'hkg',net:'ntt',tier:3,n:2,down:0,hist:[]},
      {id:'t_ny',city:'nyc',net:'lvl',tier:3,n:2,down:0,hist:[]}
    );
    // Baked laser crust + ground dishes on both Mainland island (pek, gzh) and main overseas backbone (hkg, tok, lon, nyc)
    S.pie={
      born:100,co:{name:'TestSky'},fac:true,lines:2,stock:100,
      rd:{reuse:true,heavy:false,heavyTests:0,las:true,vband:false,eband:false},
      pads:[],
      crusts:{
        short:{cohorts:[{n:1600,day:120,las:true}],queued:0,bk:1,open:150},
        frozen:{cohorts:[{n:800,day:120,las:true}],queued:0,bk:1,open:150},
        upper:{cohorts:[],queued:0},flaky:{cohorts:[],queued:0}
      },
      dishes:[
        {id:'d1',city:'pek',ant:16,down:0,band:0},
        {id:'d2',city:'gzh',ant:16,down:0,band:0},
        {id:'d3',city:'hkg',ant:16,down:0,band:0},
        {id:'d4',city:'tok',ant:16,down:0,band:0},
        {id:'d5',city:'lon',ant:16,down:0,band:0},
        {id:'d6',city:'nyc',ant:16,down:0,band:0}
      ],
      lic:{CN:{state:'ok',until:9999},HK:{state:'ok',until:9999},JP:{state:'ok',until:9999},GB:{state:'ok',until:9999},US:{state:'ok',until:9999}},
      spat:{},book:{earned:0,spent:0}
    };
    // Add both a cross-border L2 circuit and a long-haul low-latency sky-eligible circuit
    S.biz.push(
      {id:'b_l2',city:'gzh',city2:'hkg',name:'CB Line',type:'l2vpn',bw:10,rate:200,reqs:[],route:'normal',mood:100,pm:100,since:0},
      {id:'b_sky',city:'tok',city2:'lon',name:'Sky Fin',type:'hft',bw:5,rate:1500,reqs:['lat'],latMax:200,route:'fast',mood:100,pm:100,since:0}
    );
    S=migrate(S);
    compute();
  })()`);
  const r0 = JSON.parse(ev("JSON.stringify({bh:R.pie.bh.length,sky:R.pie.sky,dem:R.demand,srv:R.served,rev:R.revMo,cost:R.costMo,l2:R.l2,l2lat:R.l2lat})"));
  assert.ok(r0.bh >= 1, 'Mainland island dishes establish satellite backhaul edges');
  assert.ok(Number.isFinite(r0.dem) && r0.dem > 0, 'demand is finite');
  assert.ok(Number.isFinite(r0.srv) && r0.srv > 0, 'served is finite (no NaN from Pie+l2Only)');
  assert.ok(Number.isFinite(r0.rev) && r0.rev > 0, 'revMo is finite');
  assert.ok(Number.isFinite(r0.cost) && r0.cost > 0, 'costMo is finite');
  assert.ok(Number.isFinite(r0.l2.b_l2) && r0.l2.b_l2 === 10, 'cross-border l2Only circuit served in full');
  assert.ok(Number.isFinite(r0.l2.b_sky) && r0.l2.b_sky === 5 && Number.isFinite(r0.l2lat.b_sky), 'sky fast circuit served with finite latency');
  ev('for(let i=0;i<5;i++)dayTick();');
  assert.equal(ev('Number.isFinite(S.cash) && Number.isFinite(R.served) && Number.isFinite(R.demand)'), true, 'cash and traffic stay finite over 5 days');
  assert.equal(ev('Object.values(S.pops).every(p=>!p.bb||Number.isFinite(p.bb.d)&&p.bb.d>0)'), true, 'all broadband POPs stay finite and positive');

  // 2. Corrupted save recovery (both post-reload cash=0 + zeroed bb.d with null hist rows, and raw cash=null + bb.d=null)
  const rec = JSON.parse(ev(`JSON.stringify((()=>{
    const base=JSON.parse(JSON.stringify(packSave(S)));
    base.day=2240;base.cash=0;base.neg=4;base.stats.peak=0;
    base.pops.pek.day=0;base.pops.pek.bb={d:0};
    base.pops.gzh.day=0;base.pops.gzh.bb={d:0};
    base.pops.nyc.day=100;base.pops.nyc.bb={d:eyeP('nyc')*0.9};
    base.hist=[
      {d:2232,dem:303014.82,srv:302367.49,rev:169389803,cost:38342993,cash:300009693,inc:0,qoe:100},
      {d:2233,dem:303073.82,srv:null,rev:87000,cost:null,cash:null,inc:0,qoe:74},
      {d:2234,dem:null,srv:null,rev:87000,cost:null,cash:null,inc:0,qoe:74}
    ];
    const p1=parseSave(JSON.stringify(base));
    if(p1.err)return {err1:p1.err};
    const m1=migrate(p1.s);
    // Raw null cash & null bb.d (before first reload)
    const rawNull=JSON.parse(JSON.stringify(base));
    rawNull.cash=null;rawNull.pops.pek.bb.d=null;
    const p2=parseSave(JSON.stringify(rawNull));
    if(p2.err)return {err2:p2.err};
    const m2=migrate(p2.s);
    // Second load after recovery must be idempotent (cash stays exact even if set to 0 later with clean hist)
    const cleanZero=JSON.parse(JSON.stringify(m1));
    cleanZero.cash=0;
    const m3=migrate(cleanZero);
    return {
      c1:m1.cash,neg1:m1.neg,hist1:m1.hist.length,peak1:m1.stats.peak,pek1:m1.pops.pek.bb.d,gzh1:m1.pops.gzh.bb.d,
      c2:m2.cash,pek2:m2.pops.pek.bb.d,
      c3:m3.cash
    };
  })())`));
  assert.equal(rec.c1, 300009693, 'recovers cash from last valid history row');
  assert.equal(rec.neg1, 0, 'clears false negative-cash streak after cash recovery');
  assert.equal(rec.hist1, 1, 'strips null/NaN history rows');
  assert.equal(rec.peak1, 302367.49, 'recovers peak traffic from valid history');
  assert.ok(rec.pek1 > 100 && rec.gzh1 > 100, `recovers wiped broadband demand (pek=${rec.pek1}, gzh=${rec.gzh1})`);
  assert.equal(rec.c2, 300009693, 'parseSave + migrate accepts and recovers raw cash:null save');
  assert.ok(rec.pek2 > 100, 'recovers raw bb.d:null broadband demand');
  assert.equal(rec.c3, 0, 'recovery is idempotent once corrupted history rows are cleaned');
  assert.deepEqual(errors, []);
});

test('cross-border L2/Public IP split display, calibrated China/global demand, and MEGA/world-event gameplay updates', (t) => {
  const { ev, dom, errors } = load({ lang: 'zh', navigatorLanguage: 'zh-CN' });
  t.after(() => dom.window.close());

  // 1. Set up Qingdao <-> Seoul with 4x pure L2 waves + 1x low-loss premium IP-only wave on EAC-C2C
  ev(`(()=>{
    ACT.pickStart({city:'qdo'});ACT.start({});if(UI.pendGame)ACT.pitchSkip();
    S.cash=1e9;S.lvl=13;S.nextFail=1e9;S.nextEvent=1e9;
    S.pops.qdo.routers=8;S.pops.qdo.rgen=6;
    ACT.buildPop({city:'icn'});S.pops.icn.routers=8;S.pops.icn.rgen=6;
    ACT.buildPop({city:'pek'});S.pops.pek.routers=8;S.pops.pek.rgen=6;
    S.pops.qdo.bb={d:800};S.pops.pek.bb={d:1200};
    S.links.push(
      {id:'l_pq',a:'pek',b:'qdo',kind:'wave',tier:5,km:660,sub:false,cable:null,mo:5000,cut:0,day:0},
      {id:'l_l2_1',a:'qdo',b:'icn',kind:'wave',tier:5,km:610,sub:true,cable:'c2c',mo:15000,cut:0,day:0,border:true,l2Only:true},
      {id:'l_l2_2',a:'qdo',b:'icn',kind:'wave',tier:5,km:610,sub:true,cable:'c2c',mo:15000,cut:0,day:0,border:true,l2Only:true},
      {id:'l_l2_3',a:'qdo',b:'icn',kind:'wave',tier:5,km:610,sub:true,cable:'c2c',mo:15000,cut:0,day:0,border:true,l2Only:true},
      {id:'l_l2_4',a:'qdo',b:'icn',kind:'wave',tier:5,km:610,sub:true,cable:'c2c',mo:15000,cut:0,day:0,border:true,l2Only:true},
      {id:'l_ip_1',a:'qdo',b:'icn',kind:'wave',tier:5,km:610,sub:true,cable:'c2c',mo:45000,cut:0,day:0,border:true,premium:true,noL2:true}
    );
    S.transit.push(
      {id:'t_cn',city:'pek',net:'ctc',tier:3,n:4,down:0,hist:[]},
      {id:'t_kr',city:'icn',net:'ntt',tier:3,n:4,down:0,hist:[]}
    );
    S.biz.push(
      {id:'b_cb1',city:'pek',city2:'icn',name:'Alibaba Cloud DCI',type:'l2vpn',bw:2400,rate:220,reqs:[],route:'normal',mood:100,pm:100,since:0},
      {id:'b_cb2',city:'qdo',city2:'icn',name:'Seoul Quant Link',type:'hft',bw:800,rate:650,reqs:['lat'],latMax:60,route:'fast',mood:100,pm:100,since:0}
    );
    compute();
  })()`);

  // Map grouping splits L2 waves from Premium IP waves even on the same subsea cable, with separate pills and offset curves
  const grps = JSON.parse(ev(`JSON.stringify(linkGroups().filter(g=>edgeKey(g[0])==='icn|qdo').map(g=>{
    const gm=linkGeom(g[0]);
    return {gk:gKey(g[0]), n:g.length, lab:groupLabel(g, g), mid:gm.pts[Math.floor(gm.pts.length/2)]};
  }))`));
  assert.equal(grps.length, 2, 'Qingdao<->Seoul waves split into 2 distinct map bundles (L2 vs Premium IP)');
  assert.ok(grps.some(g => g.n === 4 && /纯L2/.test(g.lab)), `4x L2 bundle labeled clearly: ${JSON.stringify(grps)}`);
  assert.ok(grps.some(g => g.n === 1 && /精品IP/.test(g.lab)), `1x Premium IP bundle labeled clearly: ${JSON.stringify(grps)}`);
  assert.ok(Math.hypot(grps[0].mid[0] - grps[1].mid[0], grps[0].mid[1] - grps[1].mid[1]) > 0.5, 'co-located subsea L2 and IP bundles are visually offset');

  // Selecting an L2 wave opens the link panel with all 5 waves in overlapSwitcher, split routeTotal bars, and split traffic charts
  ev("selectLink('l_l2_1');ACT.panelFold({k:'s:traf',o:1});ACT.panelFold({k:'tr',o:1});");
  const panelHtml = ev("document.getElementById('panel').innerHTML");
  const panelText = ev("document.getElementById('panel').textContent");
  assert.equal(ev("document.querySelectorAll('#panel .lsw button').length"), 5, 'overlap switcher lists all 5 parallel waves across both planes');
  assert.match(panelText, /纯L2.*精品IP|精品IP.*纯L2/, 'overlap switcher distinguishes pure L2 and premium IP badges');
  assert.equal(ev("document.querySelectorAll('#panel .plane-bars .bar').length"), 2, 'routeTotal renders separate Public IP and L2 capacity bars');
  assert.equal(ev("document.querySelectorAll('#panel .tplane-ip').length"), 1, 'Public IP traffic card rendered');
  assert.equal(ev("document.querySelectorAll('#panel .tplane-l2').length"), 1, 'L2 Private Circuit traffic card rendered');
  assert.equal(ev("document.querySelectorAll('#panel .stack[data-plane=\"ip\"]').length"), 1, 'Public IP has its own stacked bar chart');
  assert.equal(ev("document.querySelectorAll('#panel .stack[data-plane=\"l2\"]').length"), 1, 'L2 plane has its own stacked bar chart');
  // When viewing an L2 link, the L2 plane card appears first; viewing the IP link puts the IP plane card first
  assert.equal(ev("document.querySelector('#panel .tplane').classList.contains('tplane-l2')"), true, 'L2 plane shown first when an L2 wave is selected');
  assert.match(ev("document.querySelector('#panel .tplane-l2').textContent"), /Alibaba Cloud DCI/, 'L2 card lists individual L2 customer names');
  assert.match(ev("document.querySelector('#panel .tplane-l2').textContent"), /Seoul Quant Link/, 'L2 card lists second L2 customer');
  assert.doesNotMatch(ev("document.querySelector('#panel .tplane-ip').textContent"), /L2VPN 客户|Alibaba Cloud DCI/, 'Public IP card excludes L2VPN traffic');
  assert.ok(ev("document.querySelectorAll('#panel .tplane-l2 [data-act=\"custGo\"]').length >= 2"), 'L2 card provides direct custGo links to customers');

  // Plane filter buttons filter cleanly and selecting another route resets UI.trPlane
  ev("ACT.trPlane({v:'ip'});");
  assert.equal(ev("document.querySelectorAll('#panel .tplane-ip').length === 1 && document.querySelectorAll('#panel .tplane-l2').length === 0"), true, 'IP filter shows only Public IP card');
  ev("ACT.trPlane({v:'l2'});");
  assert.equal(ev("document.querySelectorAll('#panel .tplane-l2').length === 1 && document.querySelectorAll('#panel .tplane-ip').length === 0"), true, 'L2 filter shows only L2 card');
  ev("selectLink('l_ip_1');");
  assert.equal(ev("UI.trPlane"), 'l2', 'switching between parallel waves on same route keeps filter');
  ev("ACT.trPlane({v:'all'});");
  assert.equal(ev("document.querySelector('#panel .tplane').classList.contains('tplane-ip')"), true, 'IP plane shown first when an IP wave is selected');
  ev("selectLink('l_pq');");
  assert.equal(ev("UI.trPlane"), 'all', 'selecting a different route resets trPlane filter');
  assert.equal(ev("document.querySelectorAll('#panel .tplane').length"), 0, 'regular domestic route keeps compact single-stack traffic section');

  // addParallel preserves cross-border wave mode, and link modal shows existing plane capacity breakdown
  ev("ACT.addParallel({id:'l_l2_1'});");
  assert.equal(ev("UI.cnL2Only && !UI.cnPrem"), true, 'addParallel on pure L2 wave preserves L2-only mode');
  assert.match(ev("document.getElementById('modalCard').textContent"), /公网 IP 1 条.*L2 专线 4 条/, 'link modal summarizes existing IP and L2 planes');
  ev("ACT.addParallel({id:'l_ip_1'});");
  assert.equal(ev("!UI.cnL2Only && UI.cnPrem"), true, 'addParallel on premium IP wave preserves premium IP mode');
  ev("closeModal();");

  // NOC Links tab renders plane badges and split route header totals
  const nocHtml = ev("linksTab()");
  assert.match(nocHtml, /纯L2/, 'NOC Links tab shows L2 plane badge');
  assert.match(nocHtml, /精品IP/, 'NOC Links tab shows Premium IP plane badge');

  // 2. Calibrated China domestic/international + global traffic scales and global BB_CAP
  assert.ok(ev("CITIES.filter(c=>c.cn).reduce((a,c)=>a+c.P,0) >= 34000"), 'China Mainland total eyeball scale calibrated >= 34,000G');
  assert.ok(ev("CITY.tok.P >= 2000 && CITY.icn.P >= 1600 && CITY.sin.P >= 800 && CITY.hkg.P >= 1000 && CITY.nyc.P >= 1700 && CITY.lon.P >= 1600 && CITY.fra.P >= 640"), 'major global hubs calibrated');
  assert.ok(ev("['ctg','cn2','cug','cui','cmi','cm2','ctcp'].reduce((a,id)=>a+NSH[id],0) >= 0.08"), 'global demand toward China international telecom ASNs calibrated >= 8%');
  assert.ok(ev("['ctg','cn2','cug','cui','cmi','cm2','ctcp','ali','tgi','hwi','bdc'].reduce((a,id)=>a+NSH[id],0) >= 0.12"), 'total China-linked global traffic share calibrated >= 12%');
  assert.equal(ev("bbCost('tok')"), 48000, 'global megacities respect BB_CAP');
  assert.equal(ev("bbCost('pek')"), 38000, 'Mainland China cities keep CN_BB_CAP');

  // 3. Expanded China MEGA hubs and new aiboom / xborder demand surge events
  assert.equal(ev("['hgh','szx','ctu','wuh'].every(c=>MEGA.some(m=>m.c===c))"), true, 'China national computing hubs included in MEGA');
  ev("S.ev={};S.day=300;S.pops.hgh={day:0,bb:{d:100},boost:0,down:0,routers:2,rgen:3,gen:false};S.pops.lon={day:0,bb:{d:100},boost:0,down:0,routers:2,rgen:3,gen:false};S.pops.osl={day:0,bb:{d:100},boost:0,down:0,routers:2,rgen:3,gen:false};compute();");
  const baseHgh = ev("R.cityDem.hgh"), baseOsl = ev("R.cityDem.osl");
  ev("S.ev.aiboom=306;compute();");
  assert.ok(ev("R.cityDem.hgh") / baseHgh > 1.30 && ev("R.cityDem.osl") / baseOsl > 1.15 && ev("R.cityDem.osl") / baseOsl < 1.25, 'aiboom boosts MEGA hubs +35% and other cities +20%');
  ev("S.ev={xborder:305};compute();");
  assert.ok(ev("R.cityDem.hgh") / baseHgh > 1.25 && Math.abs(ev("R.cityDem.osl") / baseOsl - 1) < 0.02, 'xborder boosts China & global trade hubs +30% without affecting non-trade hubs');
  // Save sanitize preserves active aiboom / xborder timers (within max durations) and HS_EV_DROP excludes them
  ev("S.ev={aiboom:305,xborder:304};S=migrate(JSON.parse(JSON.stringify(packSave(S))));");
  assert.equal(ev("S.ev.aiboom===305 && S.ev.xborder===304"), true, 'aiboom and xborder timers survive save/load');
  assert.equal(ev("HS_EV_DROP.includes('aiboom') && HS_EV_DROP.includes('xborder')"), true, 'Hyperscaler mode excludes aiboom and xborder events');
  assert.ok(panelHtml.length > 0);
  assert.deepEqual(errors, []);
});

test('traceroute places GFW hop and loss at Mainland China IGW, never on Taipei/Tokyo/HK/overseas cities', (t) => {
  const { ev, dom, errors } = load({ lang: 'zh', navigatorLanguage: 'zh-CN' });
  t.after(() => dom.window.close());

  // 1. Reproduce user topology: cgo -> sjw -> pek (IGW) -> jin -> hfe -> foc -> tpe (TSE-1) -> tok -> JPNAP Tokyo -> IIJ
  ev(`(()=>{
    ACT.pickStart({city:'cgo'});ACT.start({});if(UI.pendGame)ACT.pitchSkip();
    S.cash=1e9;S.lvl=13;S.nextFail=1e9;S.nextEvent=1e9;
    const cs=['cgo','sjw','pek','jin','hfe','foc','tpe','tok'];
    for(const c of cs){if(!S.pops[c])ACT.buildPop({city:c});S.pops[c].routers=6;S.pops[c].rgen=6;}
    const pairs=[['cgo','sjw',410],['sjw','pek',280],['pek','jin',410],['jin','hfe',590],['hfe','foc',760],['tpe','tok',2100]];
    for(const [a,b,km] of pairs)S.links.push({id:'l_'+a+'_'+b,a,b,kind:'wave',tier:5,km,sub:a==='tpe',cable:null,mo:5000,cut:0,day:0});
    S.links.push({id:'l_foc_tpe',a:'foc',b:'tpe',kind:'wave',tier:5,km:260,sub:true,cable:'tse',mo:25000,cut:0,day:0,border:true,premium:true,noL2:true});
    ACT.buyIx({city:'tok',tier:2});S.rs.tok=true;S.peers['iij@tok']=true;
    compute();
  })()`);

  const trOut = JSON.parse(ev("JSON.stringify(traceroute('cgo',{net:'iij'},'scenic'))"));
  assert.equal(trOut.ok, true, 'cgo -> IIJ reachable via pek IGW backhaul + foc->tpe->tok');
  const outLines = trOut.text.split('\n');
  const gfwLines = outLines.filter(l => /GFW/.test(l));
  assert.equal(gfwLines.length, 1, `exactly one GFW hop in outbound trace:\n${trOut.text}`);
  assert.match(gfwLines[0], /igw\.pek\.cn-gw\.net.*2\.0%.*北京 国际出口局 \(IGW\) · GFW/, `GFW hop placed at Beijing IGW:\n${gfwLines[0]}`);
  const tpeLine = outLines.find(l => /\.tpe\./.test(l));
  assert.ok(tpeLine && !/GFW/.test(tpeLine), `Taipei hop must NOT carry GFW label:\n${tpeLine}`);
  const pekIdx = outLines.findIndex(l => /\.pek\.moedove|\.pek\./.test(l) && !/igw\.pek/.test(l));
  const igwIdx = outLines.findIndex(l => /igw\.pek\.cn-gw\.net/.test(l));
  const focIdx = outLines.findIndex(l => /\.foc\./.test(l));
  assert.ok(pekIdx > 0 && igwIdx === pekIdx + 1 && igwIdx < focIdx, `Beijing IGW GFW hop immediately follows Beijing router before Fuzhou:\n${trOut.text}`);
  // Zero loss before Beijing IGW, 2.0% from Beijing IGW onward
  assert.match(outLines[pekIdx], /0\.0%/, 'Beijing router itself has 0.0% loss before GFW');
  assert.match(outLines[igwIdx], /2\.0%/, 'Beijing IGW hop introduces 2.0% GFW loss');

  // 2. Direct exit from an IGW (pek -> tok via direct wave): GFW at igw.pek.cn-gw.net BEFORE Tokyo
  ev("S.links.push({id:'l_pek_tok',a:'pek',b:'tok',kind:'wave',tier:5,km:2100,sub:false,cable:null,mo:25000,cut:0,day:0,border:true,premium:true,noL2:true});compute();");
  const trDir = JSON.parse(ev("JSON.stringify(traceroute('pek',{net:'iij'},'normal'))"));
  assert.match(trDir.text, /igw\.pek\.cn-gw\.net.*2\.0%.*北京 国际出口局 \(IGW\) · GFW/);
  const tokLine = trDir.text.split('\n').find(l => /\.cr1\.tok\./.test(l));
  assert.ok(tokLine && !/GFW/.test(tokLine), `Tokyo hop must NOT carry GFW label:\n${tokLine}`);

  // 3. Inbound overseas -> Mainland China domestic network (tok -> pek -> cgo): GFW at Beijing IGW, never at Tokyo
  ev("ACT.buyTransit({city:'cgo',net:'ctc',tier:2});compute();");
  const trIn = JSON.parse(ev("JSON.stringify(traceroute('tok',{net:'tcs'},'normal'))"));
  assert.equal(trIn.ok, true);
  const inGfw = trIn.text.split('\n').filter(l => /GFW/.test(l));
  assert.equal(inGfw.length, 1, `exactly one GFW hop in inbound trace:\n${trIn.text}`);
  assert.match(inGfw[0], /igw\.pek\.cn-gw\.net.*北京 国际出口局 \(IGW\) · GFW/, `inbound GFW placed at Beijing IGW:\n${inGfw[0]}`);
  assert.doesNotMatch(trIn.text.split('\n').find(l => /\.tok\./.test(l)) || '', /GFW/);

  // 4. Mainland domestic transit to overseas (cgo -> China Telecom -> CTG -> overseas -> IIJ): GFW on igw.*.china-telecom.net, never on HK/Tokyo
  ev("S.links=S.links.filter(l=>!l.border);compute();");
  const trTr = JSON.parse(ev("JSON.stringify(traceroute('cgo',{net:'iij'},'normal'))"));
  const trGfw = trTr.text.split('\n').filter(l => /GFW/.test(l));
  assert.equal(trGfw.length, 1, `domestic transit has single GFW hop:\n${trTr.text}`);
  assert.match(trGfw[0], /igw\.(pek|sha|gzh|kmg|hak)\.china-telecom\.net.*国际出口局 \(IGW\) · GFW/, `transit GFW placed on carrier Mainland IGW:\n${trGfw[0]}`);
  assert.equal(trTr.text.split('\n').filter(l => /ae-2\.core\./.test(l) && /GFW/.test(l)).length, 0, 'overseas carrier core hop never carries GFW label');

  // 5. Overseas transit to Chinese international gateway (tok -> NTT -> CTG) and Mainland ASN (tok -> NTT -> CTC): GFW on Mainland IGW, never on Tokyo/HK
  ev("ACT.buyTransit({city:'tok',net:'ntt',tier:2});compute();");
  for (const dstNet of ['ctg', 'ctc']) {
    const trInTr = JSON.parse(ev(`JSON.stringify(traceroute('tok',{net:'${dstNet}'},'normal'))`));
    const inTrGfw = trInTr.text.split('\n').filter(l => /GFW/.test(l));
    assert.equal(inTrGfw.length, 1, `overseas transit tok -> ${dstNet} has single GFW hop:\n${trInTr.text}`);
    assert.match(inTrGfw[0], /igw\.(pek|sha|gzh|kmg|hak)\..*\.net.*国际出口局 \(IGW\) · GFW/, `overseas transit tok -> ${dstNet} places GFW on Mainland IGW:\n${inTrGfw[0]}`);
    assert.equal(trInTr.text.split('\n').filter(l => /\.(tok|hkg)\./.test(l) && /GFW/.test(l)).length, 0, `tok/hkg hops never carry GFW for ${dstNet}`);
  }

  assert.deepEqual(errors, []);
});
})();
