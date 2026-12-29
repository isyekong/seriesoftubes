const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./harness');

test('NOC Inspect follows the chosen hot port, opens its controls and leaves saved folds alone', t => {
  const { ev, dom, errors } = load();
  t.after(() => dom.window.close());
  const { document, localStorage } = dom.window;
  dom.window.__big = JSON.stringify(require('./fixtures/big-network.json'));
  ev(`S=migrate(JSON.parse(window.__big));UI.started=true;UI.speed=0;UI.leftOpen=true;UI.left='noc';UI.pitched=true;closeModal();compute();
    // Fill two ports in one POP and one of each other kind, independent of the current routing balance.
    for(const x of S.transit.slice(0,2))R.useT[x.id]=lagCap(PORT[x.tier].g,x.n);
    R.useIx['fra~2']=ixCap('fra~2');
    R.usePni[S.pni[0].id]=lagCap(pniG(S.pni[0]),S.pni[0].n);
    R.useCache[S.caches[0].id]=1e6;
    R.nodeLoad.fra=R.nodeCap.fra;
    renderLeft();ACT.leftFold({k:'ports'})`);
  const saved = localStorage.getItem('sot-folds');
  for (const [kind, id, tab, section, fold] of [
    ['t', ev('S.transit[1].id'), 'up'],
    ['t', ev('S.transit[0].id'), 'up'],
    ['ix', 'fra~2', 'peer', 'ix'],
    ['p', ev('S.pni[0].id'), 'peer', 'pni'],
    ['c', ev('S.caches[0].net'), 'peer', 'cache'],
    ['r', undefined, 'links', 'rt', 'rtc']
  ]) {
    ev("UI.tab='cust';UI.netQ='unmatched';UI.pniF='worth'");
    const btn = [...document.querySelectorAll('#leftBody .hrow button')].find(b => {
      const a = JSON.parse(b.dataset.args);
      return a.city === 'fra' && a.k === kind && a.id === id;
    });
    assert.ok(btn, 'missing NOC row for ' + kind);
    btn.click();
    assert.deepEqual(errors, []);
    assert.equal(ev('UI.sel.id'), 'fra');
    assert.equal(ev('UI.tab'), tab, kind);
    if (section) assert.ok(document.querySelector('#panelBody [data-sec="' + section + '"]'), section);
    const port = (kind === 'ix' ? 'x' : kind) + ':' + id;
    if (id) assert.ok(document.querySelector('#panelBody [data-port="' + port + '"]'), port);
    if (kind !== 'c') assert.equal(ev('pnOpen(' + JSON.stringify(fold || port) + ')'), true, kind);
    assert.equal(localStorage.getItem('sot-folds'), saved, 'inspecting a port must not change other POPs');
  }
  assert.deepEqual(errors, []);
});
