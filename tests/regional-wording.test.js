const test = require('node:test');
const assert = require('node:assert/strict');
const { read, langs } = require('../scripts/lib/dict');
const { load } = require('./harness');

test('the ground station panel and disputes use local wording for Macau, Hong Kong and Taiwan', t => {
  const { dom, ev, errors } = load({ lang: 'zh' });
  t.after(() => dom.window.close());
  ev("ACT.modeSet({m:'sandbox'});ACT.start({});if(UI.pendGame)ACT.pitchSkip();ACT.pieFound()");
  ev("for(const city of ['mfm','hkg','tpe']){ACT.buildPop({city});ACT.pieDish({city});" +
    "S.pie.lic[CITY[city].cc]={state:'sus',until:S.day+30}}compute();ACT.pieTab({t:'dish'})");
  const pane = dom.window.document.querySelector('#modalCard');
  for (const [cc, city] of [['MO', '澳门'], ['HK', '香港'], ['TW', '台湾']]) {
    ev("ACT.pieCc({cc:'" + cc + "'})");
    const row = [...pane.querySelectorAll('[data-act=pieCc]')].find(b => JSON.parse(b.dataset.args).cc === cc);
    assert.ok(row && row.textContent.includes(city), city);
    assert.equal(row.nextElementSibling.querySelector('.why').textContent, '当地暂不批准落地许可。');
    assert.equal(row.nextElementSibling.querySelector('[data-act=pieLic]'), null);
  }
  assert.match(pane.textContent, /按地区/);
  assert.match(pane.textContent, /3 个地区的落地许可/);
  const notes = ev("['air','home','band','kill'].map(k=>JSON.stringify(PIE_SPAT_DEF[k].txt({cc:'MO',cc2:'HK'}))).join(' ')");
  assert.match(notes, /澳门.*香港/);
  assert.doesNotMatch(pane.textContent + notes, /国家|该国|本国|两国|全国|各国|国界/);
  assert.deepEqual(errors, []);
});

test('generic geographic labels and templates stay neutral in every supported language', () => {
  const national = {
    en: /\bcountr(?:y|ies)\b/i, zh: /国家|该国|本国|所在国|两国|五国|各国/,
    de: /\b(?:Land|Länder[n]?)\b/, es: /\bpaís(?:es)?\b/i, fr: /\bpays\b/i,
    it: /\bpaes[ei]\b/i, ja: /国/, ko: /국가|나라|국내|자국|양국|개국/, pt: /\bpaís(?:es)?\b/i,
  };
  // These templates can describe any map area. Named institutions and historical
  // events have their own vocabulary and are deliberately outside this list.
  const keys = [
    'pie.dv_cc', 'pie.gs_name', 'pie.dish_note', 'pie.ground_none', 'pie.ground_soon',
    'pie.lic_all', 'pie.t_lic_all', 'pie.why_lic_refused', 'pie_fix.home_h', 'pie_fix.why_home',
    'pie_spat.home_b', 'pie_spat.air_b', 'pie_spat.air_c0', 'pie_spat.air_c1', 'pie_spat.air_r0',
    'find.city_country_or_exchange', 'find.type_a_city_a_country', 'fedui.country', 'fedui.share_my_country',
    'fedui.players_from_is_the_real_country', 'fedui.only_your_country_never_anything_finer',
    'hyper.goal_cc5_d', 'hyper_noc.h_countries', 'hyper_noc.in_n_countries', 'hyper_badges.share_users',
    'hyper_ui.card_users_n', 'hyper_fed.miss_launch', 'peering_policy.their_lawyers_are_reviewing_every',
    'hyper_reg.city_eu_unsafe', 'hyper_reg.card_eu_unsafe', 'hyper_reg.eu_n_unsafe',
  ];
  for (const lang of ['en', ...langs()]) {
    const { dict } = read(lang);
    assert.notEqual(dict['pie.gs_name'], dict['pie.gs_reg'], lang + ' area name and world region sort options');
    assert.ok(dict['privacy.your_game_sends_these_signed_records'].includes(dict['fedui.share_my_country']), lang + ' privacy setting');
    for (const key of keys) {
      assert.ok(dict[key], lang + ' ' + key);
      assert.doesNotMatch(JSON.stringify(dict[key]), national[lang], lang + ' ' + key);
    }
  }
});
