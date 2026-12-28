const test = require('node:test');
const assert = require('node:assert/strict');
const { load, seed } = require('./harness');
const { lit } = require('../scripts/lib/js-literal');

const SCREENS = ['hud', 'panelBody', 'leftBody', 'modalCard', 'dashCard', 'bankCard', 'toasts', 'coach', 'hint', 'mega'];

// Drives the game through nearly every screen, every failure and every event, and returns what threw
// plus any rendered text with an unfilled {placeholder}, "undefined", "NaN" or a raw label (text shown without
// tr(), such as an N_() label from a table) in it.
function tour(ev) {
  const thrown = [], leaks = new Set(), panels = {};
  const step = (label, src) => {
    try { ev(src); } catch (e) { thrown.push(`${label}: ${e.message}`); }
    const txt = ev(`${lit(SCREENS)}.map(i=>{const e=document.getElementById(i);return e?e.textContent:''}).join('\\n')`);
    for (const m of txt.match(/[^\n]{0,40}(\{[a-z]\w*\}|undefined|NaN)[^\n]{0,40}/g) || []) leaks.add(m.trim());
    for (const m of txt.match(/[a-z0-9_]+(\.[a-z0-9_]+)+/g) || []) if (ev(`!!EN[${lit(m)}]`)) leaks.add(`raw label: ${m}`);
  };
  step('title', 'showTitle()');
  step('start', 'ACT.start({});S.cash=1e8;S.lvl=4;S.day=100');
  step('pops', "for(const c of ['ams','lon','nyc','mos','mnl','sin','sao','dxb','tpe','jnb'])if(CITY[c])ACT.buildPop({city:c})");
  step('basics', "ACT.launchBB({city:'fra'});ACT.buyTransit({city:'fra',net:'cog',tier:1});ACT.buyIx({city:'fra',tier:1,signed:true});ACT.rs({city:'fra'})");
  step('links', "UI.pending={a:'fra',b:'ams'};ACT.buildLink({tier:1});UI.via='grace';openLinkModal('nyc','lon');ACT.buildLink({tier:1});closeModal()");
  step('dark fiber', "UI.pending={a:'fra',b:'ams'};UI.lmode='df';UI.dfSys='roadm';openLinkModal('fra','ams');ACT.orderDf();UI.lmode='wave';S.pops.fra.rgen=2;S.pops.ams.rgen=2;const df=S.links.find(l=>l.kind==='df');if(df){ACT.addCh({id:df.id,o:'zr4'});df.ready=S.day}");
  for (let d = 0; d < 40; d++) step('day ' + d, 'dayTick();if(S.day%10===0)for(const o of S.offers.slice())if(S.pops[o.city]&&(!o.city2||S.pops[o.city2]))ACT.accept({id:o.id})');
  for (const c of ['fra', 'ams', 'nyc', 'sha', 'sin', 'sao', 'mos', 'lon', 'stg']) {
    for (const t of ['cust', 'up', 'peer', 'links']) {
      step(`panel ${c}/${t}`, `selectCity('${c}');ACT.tab({t:'${t}'})`);
      if (c === 'fra') panels[t] = ev("document.getElementById('panelBody').textContent.length");
    }
  }
  step('link panels', 'for(const l of S.links){ACT.selLink({id:l.id});renderPanel()}');
  for (const t of ['goals', 'deals', 'noc', 'nets']) step('left ' + t, `ACT.leftTab({t:'${t}'})`);
  step('dash', 'ACT.dash({})');
  const dashSvg = ev("document.querySelectorAll('#dashCard svg').length");
  for (const [label, src] of [['dash close', 'ACT.dashClose()'], ['bank', 'ACT.bank();ACT.bankClose()'],
    ['help', 'showHelp();closeModal()'], ['menu', 'ACT.menu();closeModal()'], ['reset', 'ACT.resetAsk();closeModal()'],
    ['scenarios', 'scenarioModal();closeModal()'], ['trace', "traceModal('fra');closeModal()"],
    ['route script', 'S.lvl=Math.max(S.lvl,3);S.cash+=1e6;ACT.coreUp();ACT.coreUp();ACT.buyTE();ACT.teEdit();ACT.teExample();ACT.teCheck();closeModal()'],
    ['routers', "selectCity('fra');ACT.tab({t:'links'});ACT.models()"], ['vxc', "openVxcModal({from:'fra',to:'ams'});closeModal()"],
    ['tutorial', 'S.tut=0;renderCoach();S.tut=3;renderCoach();S.tut=null;renderCoach()'], ['win', 'showWin()']]) step(label, src);
  const failSrc = ev('failureRun.toString()');
  for (const t of ['harmless', 'fatwave', 'label', 'mtu', 'oops', 'cleaner', 'maxpfx', 'prepend', 'rpki', 'amp', 'roadmff', 'optic', 'ac', 'cut', 'crash', 'power', 'transit', 'ixloop', 'leak', 'ddos']) {
    const kind = ['harmless', 'fatwave', 'label', 'mtu', 'oops', 'cleaner', 'maxpfx', 'prepend', 'rpki', 'roadmff', 'ac'].includes(t) ? 'funny' : t;
    const patched = failSrc.replace(/^function\* failureRun/, 'function*')
      .replace('let tot=opts.reduce', `if(!opts.some(o=>o[0]==='${kind}'))return;opts.splice(0,opts.length,['${kind}',1]);let tot=opts.reduce`)
      .replace('type=pick(f);}', `type=f.includes('${t}')?'${t}':pick(f);}`);
    assert.ok(patched.includes(`['${kind}',1]`) && patched.includes(`f.includes('${t}')`), 'failureRun() still has the hooks this tour forces');
    step('failure ' + t, `window.__ff=${patched};S.links.forEach(l=>{l.cut=0;l.eqDown=0;l.chFail=null});S.transit.forEach(t=>t.down=0);for(const c in S.pops)S.pops[c].down=0;compute();runNow(__ff());dayTick();ACT.leftTab({t:'noc'})`);
  }
  // A cable the Baltic event can hit, so the anchor badge does not depend on what the random days built.
  step('baltic cable', "if(!S.pops.hel)ACT.buildPop({city:'hel'});UI.via='clion';openLinkModal('fra','hel');ACT.buildLink({tier:0});closeModal();UI.via=null");
  const evSrc = ev('fireEvent.toString()');
  for (const e of ['viral', 'price', 'grant', 'sanction', 'tariff', 'hijack', 'landban', 'shutdown', 'redsea', 'baltic', 'runet', 'typhoon', 'golden', 'double11', 'aiboom', 'xborder', 'gfw', 'gulf']) {
    const patched = evSrc.replace(/^function fireEvent/, 'function').replace('const e=pick(opts);', `const e='${e}';`);
    assert.ok(patched.includes(`const e='${e}';`), 'fireEvent still has the hook this tour forces');
    step('event ' + e, `window.__fe=${patched};__fe();dayTick();ACT.leftTab({t:'deals'})`);
  }
  for (let d = 0; d < 60; d++) step('late day ' + d, 'dayTick()');
  const stale = ev('S.inc.filter(i=>i.until<=S.day).length');
  step('lose', 'showLose()');
  return { thrown, leaks: [...leaks], panels, dashSvg, stale };
}

test('the game starts in English unless the player or the browser asks for another language', () => {
  assert.equal(load().ev('LANG'), 'en');
  assert.equal(load({ navigatorLanguage: 'it-IT' }).ev('SOT_LANG'), 'it', 'an Italian browser asks for Italian');
  // One code path for every language: the region is dropped, so a Swiss German browser asks for German.
  assert.equal(load({ navigatorLanguage: 'de-CH' }).ev('SOT_LANG'), 'de', 'a Swiss German browser asks for German');
  assert.equal(load({ navigatorLanguage: 'ja-JP' }).ev('SOT_LANG'), 'ja', 'a Japanese browser asks for Japanese');
  assert.equal(load({ navigatorLanguage: 'ko-KR' }).ev('SOT_LANG'), 'ko', 'a Korean browser asks for Korean');
  const it = load({ lang: 'it' });
  assert.equal(it.ev('LANG'), 'it');
  assert.equal(it.ev('document.documentElement.lang'), 'it');
  assert.equal(load({ navigatorLanguage: 'it-IT', storage: { 'sot-lang': 'en' } }).ev('LANG'), 'en', 'a saved choice wins');
  assert.equal(load({ storage: { 'sot-lang': 'xx' } }).ev('LANG'), 'en', 'unknown languages fall back to English');
  const offline = load({ storage: { 'sot-lang': 'it' } });
  assert.equal(offline.ev('LANG'), 'en', 'no dictionary, no Italian');
  assert.equal(offline.ev('document.documentElement.lang'), 'en');
});

test('missing translations fall back to the English, with placeholders filled', () => {
  const { ev } = load({ lang: 'it' });
  ev("DICT['test.cats']=EN['test.cats']={one:'{n} cat',other:'{n} cats'}");
  assert.ok(ev("Object.keys(EN).every(k=>DICT[k]===(I18N.it[k]??EN[k]))"), 'each label is Italian where there is Italian, else English');
  assert.equal(ev("tr('test.no_such_label {n}',{n:3})"), 'test.no_such_label 3', 'an unknown label comes back as it is');
  assert.equal(ev("trn('test.cats',1)"), '1 cat');
  assert.equal(ev("trn('test.cats',2)"), '2 cats');
  assert.equal(ev("trn('slots.n_day_ago',1)"), '1 giorno fa');
  assert.equal(ev("trn('slots.n_day_ago',3)"), '3 giorni fa');
});

test('text that old saves stored in English is still translated', () => {
  const { ev } = load({ lang: 'it' });
  assert.equal(ev("tr('Delivery: 2 to 6 weeks')"), ev("tr('pnis.delivery_2_to_6_weeks')"));
  assert.equal(ev("tr('{n} days ago',{n:3})"), '3 giorni fa', 'plural forms too');
  assert.equal(load().ev("tr('Delivery: 2 to 6 weeks')"), 'Delivery: 2 to 6 weeks');
});

test('a network\'s peering policy tag is shown in the player\'s language, not as its English id', () => {
  for (const [lang, want] of [['en', 'Restrictive'], ['de', 'Restriktiv'], ['ja', 'リストリクティブ'], ['ko', '제한형']]) {
    const { ev, errors } = load(lang === 'en' ? {} : { lang });
    assert.equal(ev("npolL('restrictive')"), want, lang);
    assert.equal(ev("npolL('paid')"), ev("tr('common.paid_policy')"), lang);
    ev('ACT.start({});S.cash=1e8');
    ev("ACT.leftTab({t:'nets'})");
    if (lang !== 'en') assert.doesNotMatch(ev("document.getElementById('leftBody').innerHTML"), />(restrictive|selective|paid)</, lang);
    assert.deepEqual(errors, []);
  }
});

test('the static markup is translated by label', () => {
  const { ev } = load({ lang: 'it' });
  ev('ACT.start({})');
  assert.equal(ev("document.querySelector('[data-i18n=\"common.customers\"]').textContent"), 'Clienti');
  assert.equal(ev("document.querySelector('#hud [data-act=dash]').getAttribute('aria-label')"), ev("tr('common.noc_dashboard')"));
});

test('a scenario started in English shows its Italian name after switching', () => {
  const en = load();
  en.ev("ACT.startScn({id:'stg'});save()");
  const { ev } = load({ lang: 'it', storage: { 'sot-save-v1': en.ev("slotRaw(UI.slot)") } });
  const name = ev("SCN.find(x=>x.id==='stg').n");
  assert.notEqual(name, en.ev("SCN.find(x=>x.id==='stg').n"));
  assert.ok(ev("document.getElementById('hAsn').textContent").includes(name));
});

// The whole tour in English, Italian and Chinese: what it finds, a raw label, NaN, a throw, comes from the code, the
// same in every language, and the dictionaries themselves are checked by tests/gameplay-rules.test.js (C3). The other
// languages check their own few labels.
for (const lang of ['en', 'it', 'pt', 'fr', 'es', 'de', 'ja', 'ko', 'zh']) {
  const full = lang === 'en' || lang === 'it' || lang === 'zh';
  test(full ? `${lang}: every screen, failure and event renders without errors or unfilled placeholders` : `${lang}: How to play and the top bar in ${lang}`, () => {
    const { ev, errors } = load(lang === 'en' ? {} : { lang });
    seed(ev, 3);
    if (lang === 'it') {
      assert.match(ev("document.getElementById('modalCard').textContent"), /Come si gioca/);
      assert.equal(ev("document.querySelector('#hud [data-act=bank] .lbl').textContent"), 'Cassa · Banca');
    }
    if (lang === 'fr') {
      assert.match(ev("document.getElementById('modalCard').textContent"), /Comment jouer/);
      // short enough to stay on one line in the phone's top bar (Caisse · Banque wrapped and cut off the monthly line)
      assert.equal(ev("document.querySelector('#hud [data-act=bank] .lbl').textContent"), 'Cash · Banque');
    }
    if (lang === 'es') {
      assert.match(ev("document.getElementById('modalCard').textContent"), /Cómo jugar/);
      assert.equal(ev("document.querySelector('#hud [data-act=bank] .lbl').textContent"), 'Caja · Banco');
    }
    if (lang === 'de') {
      assert.match(ev("document.getElementById('modalCard').textContent"), /Spielanleitung/);
      // the link card to the real "How the Internet Works" site used to be hard-coded English; it lives in How to play
      assert.match(ev("(()=>{showHelp&&showHelp();return document.getElementById('modalCard').textContent})()"), /Wie funktioniert das Internet\?/);
      ev("showTitle()");
      assert.equal(ev("document.querySelector('#hud [data-act=bank] .lbl').textContent"), 'Kasse · Bank');
      // networking jargon stays English in German (Peering, Dark Fiber); plain "fiber" is Glasfaser
      assert.equal(ev("tr('common.peering')"), 'Peering');
      assert.equal(ev("tr('common.dark_fiber')"), 'Dark Fiber');
      assert.equal(ev("tr('common.terrestrial_fiber')"), 'Terrestrische Glasfaser');
    }
    if (lang === 'ja' || lang === 'ko') {
      // How to play is in kana / hangul, and Cash · Bank stays short enough for the phone's top bar
      assert.match(ev("document.getElementById('modalCard').textContent"), lang === 'ja' ? /[\u3040-\u30ff]/ : /[\uac00-\ud7af]/);
      assert.equal(ev("document.querySelector('#hud [data-act=bank] .lbl').textContent"), lang === 'ja' ? '現金 · 銀行' : '현금 · 은행');
      assert.equal(ev('document.documentElement.lang'), lang);
      // the glossary: peering in katakana / hangul, acronyms and pun names stay as they are
      assert.equal(ev("tr('common.peering')"), lang === 'ja' ? 'ピアリング' : '피어링');
      assert.equal(ev("tr('common.dark_fiber')"), lang === 'ja' ? 'ダークファイバー' : '다크 파이버');
    }
    if (!full) { assert.deepEqual(errors, []); return; }
    const { thrown, leaks, panels, dashSvg, stale } = tour(ev);
    assert.ok(ev('(S.stats.f||{}).anchor'), 'Baltic and Red Sea anchors count for the badge');
    assert.deepEqual(thrown, []);
    assert.deepEqual(leaks, []);
    for (const [t, n] of Object.entries(panels)) assert.ok(n > 50, `Frankfurt ${t} tab has content`);
    assert.ok(dashSvg >= 1, 'the dashboard draws its charts');
    assert.equal(stale, 0, 'expired incidents are cleared');
    assert.deepEqual(errors, []);
  });
}

test('the translation check catches labels the build could not see, and English-keyed calls', () => {
  const { sourceLabels } = require('../scripts/i18n-check');
  const { problems, labels } = sourceLabels("<html><body><script>const x='pnis.foo_bar';tr('pnis.ok_label');N_('pnis.kept');trn('{n} POP','{n} POPs',n)</script></body></html>");
  assert.ok(labels.has('pnis.ok_label') && labels.has('pnis.kept'));
  assert.ok(problems.some((p) => p.includes('pnis.foo_bar') && p.includes('N_()')), 'a bare label');
  assert.ok(problems.some((p) => p.includes('not a label')), 'English text where a label belongs');
});

test('Chinese city labels and search keep the English names and the carrier aliases', () => {
  const { ev, errors } = load({ lang: 'zh', navigatorLanguage: 'zh-CN' });
  assert.equal(ev('document.documentElement.lang'), 'zh');
  ev("ACT.titleStep({s:'co'})");
  assert.equal(ev("document.querySelector('#homeSel option[value=qdo]').textContent"), '青岛');
  assert.equal(ev('CITY.qdo.name'), 'Qingdao');
  assert.ok(ev('CITIES.every(c=>!!CITY_ZH[c.id])'));
  ev("ACT.pickStart({city:'qdo'});ACT.start({});if(UI.pendGame)ACT.pitchSkip()");
  for (const [q, id] of Object.entries({ qdo: 'qdo', Qingdao: 'qdo', 青岛: 'qdo', qd: 'qdo', sz: 'szx', wlmq: 'urc', xm: 'xmn', bj: 'pek', 东京: 'tok', 澳门: 'mfm' })) {
    assert.equal(ev(`findCities('${q}')[0]`), id, q);
  }
  for (const [q, id] of Object.entries({ 4134: 'ctc', 4809: 'cn2', 23764: 'ctg', 4837: 'cun', 9929: 'cui', 9808: 'cmb', 58453: 'cmi', 7641: 'cgb', 4538: 'cer', 7497: 'csn', 17622: 'cnt', 9931: 'ctcp', 中国联通: 'cun' })) {
    assert.ok(ev(`nlHit(NET.${id},'${q}')`), q);
    assert.ok(ev(`findAll('${q}').find(g=>g.g==='net').rows.some(r=>r[1].id==='${id}')`), q);
  }
  assert.match(ev("cnFacts('qdo')+chinaSection('qdo')"), /国际通信业务出入口局.*独家运营商.*中国联通/);
  assert.match(ev("cnFacts('zhy')"), /国家新型互联网交换中心.*东数西算枢纽/);
  assert.deepEqual(errors, []);
});

test('switching to Chinese rebuilds transit and PNI labels and keeps English RouteScript names', () => {
  const en = load();
  en.ev("ACT.pickStart({city:'qdo'});ACT.start({});S.cash=1e8;ACT.launchBB({city:'qdo'});ACT.buyTransit({city:'qdo',net:'cun',tier:1})");
  en.ev("S.pni.push({id:'aliqdo',net:'abc',city:'qdo',tier:1});compute()");
  const labels = "Object.values(R.egDesc).map(d=>d.lab).join('|')";
  assert.equal(en.ev("netName('cun')"), 'China Unicom');
  assert.match(en.ev(labels), /China Unicom/);
  assert.match(en.ev(labels), /Alibaba Cloud China/);
  assert.ok(en.ev('LABS.size') >= 2);
  en.ev("ACT.langSet({v:'zh'})");
  assert.equal(en.ev('LABS.size'), 0);
  assert.deepEqual(en.errors, []);

  // Switching languages reloads the page. Reopen the exact save written by langSet.
  const { ev, errors } = load({ lang: en.ev("localStorage.getItem('sot-lang')"), storage: { 'sot-save-v1': en.ev('slotRaw(UI.slot)') } });
  assert.equal(ev("netName('cun')"), '中国联通');
  assert.equal(ev('netName(NET.ctc)'), '中国电信');
  assert.equal(ev("netName({id:'ctc',fed:'player',name:'Alice ISP'})"), 'Alice ISP');
  assert.equal(ev("NET.cun.name"), 'China Unicom');
  assert.equal(ev("teParse('prefer transit China Unicom').up.cun"), 'prefer');
  assert.match(ev(labels), /中国联通/);
  assert.match(ev(labels), /阿里云（中国）/);
  assert.doesNotMatch(ev("[...LABS.values()].join('|')"), /China Unicom|Alibaba Cloud China/);
  assert.match(ev("pniListHtml('qdo')"), /阿里云（中国）/);
  ev("selectCity('qdo');ACT.tab({t:'up'})");
  assert.match(ev("document.getElementById('panelBody').textContent"), /中国电信/);
  for (const q of ['中国联通', 'China Unicom', 'AS4837']) {
    ev(`UI.netQ=UI.nlQ=${lit(q)}`);
    assert.ok(ev("netKeep(NET.cun,true) && !netKeep(NET.ctc,true)"), q);
    assert.match(ev('netsTab()'), /中国联通/, q);
    assert.match(ev('findRows(UI.nlQ)'), /中国联通/, q);
  }
  assert.deepEqual(errors, []);
});

test('Chinese cable planner localizes landings and explains unavailable 2-char Chinese or alias cities', () => {
  const { ev, errors } = load({ lang: 'zh', navigatorLanguage: 'zh-CN' });
  ev("ACT.pickStart({city:'tok'});ACT.start({});if(UI.pendGame)ACT.pitchSkip();S.lvl=10;S.won=1;S.cash=1e10;ACT.buildPop({city:'sin'});ACT.sysPlan({a:'tok',b:'sin'});ACT.cpOpen({act:'spAdd'})");
  assert.match(ev("document.getElementById('panelBody').textContent"), /1\. 东京.*2\. 新加坡/s);
  assert.equal(ev("cpFind('spAdd','香港').rows[0][0]"), 'hkg');
  assert.equal(ev("cpFind('spAdd','xg').rows[0][0]"), 'hkg');
  assert.match(ev("cpRows('spAdd','香港')"), /距(东京|新加坡)/);
  assert.match(ev("cpFind('spAdd','上海').why"), /海缆|外国|许可证|牌照/);
  assert.match(ev("cpFind('spAdd','qd').why"), /海缆|外国|许可证|牌照/);
  assert.match(ev("cpFind('spAdd','法兰克福').why"), /法兰克福/);
  assert.deepEqual(errors, []);
});

test('Chinese UI localizes domestic cache names, tier badges, city names, and fixed telecom terms', () => {
  const { ev, errors } = load({ lang: 'zh', navigatorLanguage: 'zh-CN' });
  ev("ACT.pickStart({city:'pek'});ACT.start({});if(UI.pendGame)ACT.pitchSkip();S.cash=1e9;S.lvl=10;");
  assert.equal(ev("cacheName('dyc')"), '火山引擎边缘节点');
  assert.equal(ev("cacheName('tcs')"), '腾讯云 EdgeOne');
  assert.equal(ev("cacheName('bil')"), '哔哩哔哩边缘节点');
  assert.equal(ev("cacheName('iqy')"), '爱奇艺 HCDN');
  assert.equal(ev("cacheName('wsc')"), '网宿边缘 CDN');
  assert.equal(ev("cacheName('nfx')"), 'Open Connect');
  assert.equal(ev("tierText('Tier 1')"), 'T1');
  assert.equal(ev("tierText('Tier 3')"), 'T3');
  assert.equal(ev("tr('common.open')"), '打开');
  assert.equal(ev("tr('common.no')"), '拒绝');
  assert.equal(ev("tr('common.decommission')"), '下线拆除');
  assert.equal(ev("tr('dashboard.in_in_out_out',{in:'$1',out:'$2'})"), '收入 $1 · 支出 $2');
  assert.equal(ev("tr('common.jan')"), '1月');
  assert.equal(ev("cityName('pek')"), '北京');
  ev("ACT.buyIx({city:'pek',tier:1,signed:true});compute();selectCity('pek');ACT.tab({t:'peer'})");
  const peerTxt = ev("document.getElementById('panelBody').textContent");
  assert.match(peerTxt, /抖音集团 \/ 火山引擎|火山引擎边缘节点/);
  assert.doesNotMatch(peerTxt, /Volcano Edge Cache|Bilibili Edge Cache|Wangsu Edge CDN/);
  assert.deepEqual(errors, []);
});


