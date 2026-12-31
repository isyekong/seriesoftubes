const test = require('node:test');
const assert = require('node:assert/strict');
const { load } = require('./harness');
const fixture = require('./fixtures/big-network.json');

function desk(t, width = 390) {
  const g = load({ seed: 777 }), { ev, dom, errors } = g;
  t.after(() => { dom.window.close(); assert.deepEqual(errors, []); });
  dom.window.__fixture = JSON.stringify(fixture);
  ev(`window.innerWidth=${width};S=migrate(JSON.parse(window.__fixture));UI.started=true;UI.pitched=true;
    UI.speed=0;closeModal();compute();UI.dtab='links';ACT.dash()`);
  return { ...g, doc: dom.window.document, json: src => JSON.parse(ev(`JSON.stringify(${src})`)) };
}

test('Wave upgrade prices the new rate against the signed rent, pins its receipt and guards the next tap', t => {
  const { ev, doc } = desk(t);
  const rows = [...doc.querySelectorAll('#linksSec [data-act=upLink]:enabled')];
  const args = JSON.parse(rows[0].dataset.args);
  const old = ev(`S.links.find(l=>l.id==='${args.id}').mo`);
  assert.equal(args.prior, old);
  const cash = ev('S.cash');
  assert.ok(rows[0].textContent.includes(ev('fmt$(' + args.quoted + ')')));
  assert.ok(rows[0].textContent.includes(ev('deskSigned(' + (args.quoted - old) + ')')));
  rows[0].click();
  assert.equal(ev('S.cash'), cash - args.quoted);
  assert.equal(ev(`S.links.find(l=>l.id==='${args.id}').mo`), args.quoted);
  const receipt = doc.querySelector('#linksSec .ilist .wave-receipt');
  assert.match(receipt.textContent, /→/);
  assert.match(receipt.textContent, /Traffic now/i);
  assert.equal(JSON.parse(receipt.querySelector('button').dataset.args).id, args.id);
  ev(`ACT.upLink(${rows[1].dataset.args})`);
  assert.equal(ev('S.cash'), cash - args.quoted, 'an immediate second tap cannot pay again');
});

test('Large wave upgrades execute in one tap, reject stale quotes, and keep optional review toggle', t => {
  const { ev, doc } = desk(t, 1280);
  const args = JSON.parse(doc.querySelector('#linksSec [data-act=upLink]:enabled').dataset.args);
  ev(`S.cash=${2 * args.quoted};renderDash()`);
  const selector = `[data-link="${args.id}"]`;
  assert.equal(doc.querySelector(selector + ' [data-act=waveReview]'), null);
  assert.ok(doc.querySelector(selector + ' [data-act=upLink]'));
  ev(`ACT.waveReview({id:'${args.id}',tier:${args.tier}})`);
  assert.ok(doc.querySelector(selector + ' .wave-review [data-act=upLink]'));
  ev(`ACT.waveReview({id:'${args.id}',tier:${args.tier}})`);
  assert.equal(doc.querySelector(selector + ' .wave-review'), null);
  ev(`S.links.find(l=>l.id==='${args.id}').mo+=100;ACT.upLink(${JSON.stringify(args)})`);
  assert.equal(ev('S.cash'), 2 * args.quoted);
  ev(`S.links.find(l=>l.id==='${args.id}').mo-=100;renderDash()`);
  doc.querySelector(selector + ' [data-act=upLink]').click();
  assert.equal(ev('S.cash'), args.quoted);
});

test('Delivery reports the actual rolling sample, separately from live QoE and paying customers', t => {
  const { ev, doc } = desk(t);
  for (const n of [0, 1, 20, 30, 31]) {
    ev(`S.hist=Array.from({length:${n}},(_,i)=>({d:i,dem:100,srv:i===0?50:100,rev:0,cost:0,c:0,p:0,t:0,ix:0}));ACT.dashTab({k:'overview'})`);
    const tile = doc.querySelector('[data-act=dashMetric]');
    assert.match(tile.textContent, new RegExp(Math.min(n, 30) + '/30'));
    assert.equal(tile.querySelector('.val').textContent, !n ? '—' : n === 31 ? '100.0%' : (100 - 50 / n).toFixed(1) + '%');
  }
  ev("ACT.dashMetric({k:'qoe'})");
  assert.match(doc.querySelector('.desk-info').textContent, /Stability/);
  ev("ACT.dashMetric({k:'mood'})");
  assert.ok(doc.querySelector('.desk-info [data-act=custOpen]'));
});

test('One fiber cut covering multiple links has one priority, and the NOC deep link clears other filters', t => {
  const { ev, doc, json } = desk(t);
  ev(`S.links[1].trench=S.links[0].trench='shared';S.links[0].cut=S.links[1].cut=S.day+10;
    S.inc=[{type:'cut',id:'c1',ref:'shared',impact:50,msg:'A cut',until:S.day+10}];
    UI.infraCity='fra';UI.infraF='own';UI.left='noc';UI.leftOpen=true;renderLeft()`);
  assert.equal(doc.querySelectorAll('.desk-cause').length, 3);
  const first = doc.querySelector('.desk-cause');
  assert.match(first.textContent, /fiber cut/i);
  first.click();
  assert.equal(doc.querySelectorAll('.desk-cause-more [data-act=selLink]').length, 2);
  ev('ACT.nocLinks();UI.listN={links:1e6};renderDash()');
  const shown = [...doc.querySelectorAll('#linksSec [data-link]')].map(el => el.dataset.link).sort();
  assert.deepEqual(shown, json('S.links.filter(nocCongested).map(l=>l.id).sort()'));
  assert.ok(shown.length > 0);
  assert.match(doc.querySelector('#linksSec').textContent, /85%/);
  const order = doc.querySelector('.desk-strip select:last-child');
  order.value = 'route+';
  order.dispatchEvent(new doc.defaultView.Event('change', { bubbles: true }));
  assert.deepEqual(json("infraSortOf('links')"), { k: 'route', d: 1 });
  const menu = doc.querySelector('.dhead select');
  assert.ok(menu.querySelector('option[value=market]'));
  menu.value = 'conn';
  menu.dispatchEvent(new doc.defaultView.Event('change', { bubbles: true }));
  assert.equal(ev('UI.dtab'), 'conn');
});

test('Desk drill-down returns to the 70th link and falls back to its neighbor when removed', t => {
  const { ev, doc } = desk(t);
  assert.match(doc.querySelector('#linksSec [data-act=listMore]').parentElement.textContent, /10.*146.*50/);
  ev("ACT.listMore({k:'links'});ACT.listMore({k:'links'})");
  const rows = doc.querySelectorAll('#linksSec [data-link]');
  const id = rows[69].dataset.link, next = rows[70].dataset.link;
  const open = () => doc.querySelector(`[data-link="${id}"] button[data-act=dashLink]`).click();
  const back = () => doc.querySelector('#panelBody [data-act=deskBack]').click();
  open();
  assert.equal(doc.getElementById('dash').hidden, true);
  back();
  assert.equal(doc.querySelector('#linksSec .desk-target').dataset.link, id);
  open();
  ev(`S.links=S.links.filter(l=>l.id!=='${id}')`);
  back();
  assert.equal(doc.querySelector('#linksSec .desk-target').dataset.link, next);
  assert.ok(doc.querySelector('#toasts').textContent.includes(ev("tr('desk.gone')")));
  ev(`ACT.deskSearch({k:'links',v:'${next}'})`);
  assert.equal(doc.querySelectorAll('#linksSec [data-link]').length, 1);
});

test('Desk customer risk ranks by monthly exposure and opens a specific account, retaining search and sort', t => {
  const { ev, doc } = desk(t);
  ev(`S.biz.slice(0,8).forEach((b,i)=>{b.pm=80;b.mood=10+i;});UI.tab='ports';ACT.custOpen({sad:1})`);
  doc.querySelector('#custSec .desk-metric').click();
  assert.equal(ev('UI.custSort'), 'risk');
  assert.ok(ev(`(()=>{const b=S.biz[0],html=deskCustomerInfo(b),r=R;R=Object.assign(emptyR(),nocR());try{return deskCustomerInfo(b)===html;}finally{R=r;}})()`));
  const first = doc.querySelector('[data-cid]');
  const id = first.dataset.cid;
  assert.equal(ev(`bizMo(S.biz.find(b=>b.id==='${id}'))`), ev('Math.max(...S.biz.filter(b=>b.mood<60).map(bizMo))'));
  first.querySelector('[data-act=custGo]').click();
  assert.equal(doc.querySelector('#panelBody .desk-target').dataset.account, id);
  doc.querySelector('#panelBody [data-act=deskBack]').click();
  assert.equal(doc.querySelector('[data-cid].desk-target').dataset.cid, id);
  ev(`ACT.dashPick({k:'cust',v:'trend-'});ACT.deskSearch({k:'cust',v:bizName(S.biz[0])})`);
  assert.equal(ev('UI.custSort'), 'trend');
  assert.equal(doc.querySelector('[data-cid]').dataset.cid, ev('S.biz[0].id'));
});

test('Desk forecast accounts for statement day, completion of a PNI and planned cash without mutating contracts', t => {
  const { ev, doc, json } = desk(t);
  ev(`S.day=4;S.cash=50;R.revMo=0;R.costMo=0;R.cost.loans=0;S.pni=[];
    S.loans=[{model:'balloon',bank:'gov',start:0,left:1,bal:500,apr:0,pay:0,covs:[]}];`);
  const f = json('deskForecast()');
  assert.equal(f.rows.length, 30);
  assert.equal(f.short, ev('Array.from({length:30},(_,i)=>5+i).find(d=>monthiversary(0,d))'));
  assert.equal(f.low, -450);
  assert.equal(f.debt, 500);
  assert.equal(ev('deskForecast(60).short'), 4);
  ev('S.pni=[JSON.parse(window.__fixture).pni[0]];S.pni[0].ready=8');
  const initial = ev('JSON.stringify([S.loans,S.pni,S.cash])');
  const order = json('deskForecast(60)');
  assert.equal(order.events[0].d, 8);
  assert.ok(order.pending > 0);
  assert.ok(Math.abs(order.cash + 510 + order.pending) < 1e-5);
  ev("ACT.dashTab({k:'money'});ACT.deskPlan({v:'60'})");
  assert.equal(doc.querySelector('.desk-money input').value, '60');
  assert.ok(doc.querySelector('.desk-money [data-act=goConn]'));
  assert.equal(ev('JSON.stringify([S.loans,S.pni,S.cash])'), initial);
  ev('R.rev={business:3100};R.revMo=3100;R.costMo=R.cost.revshare=310;S.pni=[];S.loans[0].share=0.1');
  const share = json('deskForecast()');
  assert.ok(Math.abs(share.shares - ev(`Array.from({length:${f.short}-4},(_,i)=>310/monLen(5+i)).reduce((a,b)=>a+b,0)`)) < 1e-5);
  assert.equal(share.rows.at(-1).cost, 0, 'lender no longer shares revenue after payoff');
});

test('Desk wave order preview agrees with actual charges, respects the monthly cap, and stops when disabled', t => {
  const { ev, json } = desk(t);
  ev(`S.optx.size=Object.keys(OPTX)[0];S.ops.on.waveup=true;S.ops.floor=0;
    S.ops.cap.waveup=250000;S.ops.mon=monthIdx(S.day+1);
    for(const l of S.links)if(l.kind==='wave')R.load[l.id]=capOf(l);`);
  const preview = json('deskOrderPlan()');
  assert.ok(preview.jobs.length && preview.skips.length);
  assert.ok(preview.cost <= 250000);
  const run = '(()=>{const X=opsShift();opsQuiet(()=>{for(const step of OPS_RUN.waveup(X)){} });return X})()';
  const actual = json(run);
  assert.equal(actual.up, preview.cost);
  assert.equal(actual.waves.reduce((s, x) => s + x.mo, 0), actual.up);
  assert.equal(actual.waves.reduce((s, x) => s + x.delta, 0), preview.delta);
  assert.equal(actual.waveSkip, preview.skips.length);
  ev('S.ops.on.waveup=false;S.ops.spent={};S.ops.cap.waveup=0');
  assert.equal(json(run).up, 0);
});

test('Desk quiets routine tick chatter, keeps actionable incidents, and labels a resolved notice', t => {
  const { ev, doc, json } = desk(t);
  ev(`$('dash').hidden=true;toastClear();S.log=[];S.tut=null;UI.tick=true;UI.tap=false;PREFS.np=undefined;
     for(const n of 'abcdefghijk')toast('Update '+n);UI.tick=false;`);
  assert.equal(doc.querySelectorAll('#toasts .toast').length, 0);
  assert.ok(ev('S.log.length') >= 10);
  ev(`S.inc=[{type:'cut',id:'a1',ref:'test',impact:20,msg:'A cut',until:S.day+5}];
     toast('Cut','bad',[{act:'fixInc',args:{id:'a1'}}]);`);
  assert.deepEqual(json('S.log[0].o'), { a:'inc', v:'a1' });
  ev('ACT.logOpen({id:S.log[0].id})');
  assert.ok(doc.querySelector('#leftBody [data-event=a1].desk-target'));
  ev('S.inc=[]');
  assert.ok(ev("deskNoticeButton(S.log[0]).includes(tr('desk.expired'))"));
});

test('Desk market shows the first eligible route, leaves out disabled ones and explains a network without fiber once', t => {
  const { ev, doc } = desk(t);
  ev("ACT.dashTab({k:'market'})");
  const panel = () => doc.querySelector('#dashCard .bz-dash');
  assert.equal(panel().textContent.split(ev("tr('market.lead_short')")).length, 2);
  assert.match(panel().querySelector('.desk-market b').textContent, /0$/);
  assert.ok(panel().querySelector('.desk-market [data-act=dashTab]'));
  ev(`S.links.push({id:'fiber',a:'ams',b:'fra',kind:'df',own:true,sys:'cl',ch:Array(8).fill('tp16'),
        km:401,ready:0,day:0,cut:0,mo:100,trench:'own:fiber',pairs:1});
      S.cm.p.w400.floor=60;S.cm.p.w400.min=1;S.cm.p.w400.on=true;cmRelist();renderDash()`);
  assert.match(panel().querySelector('.desk-market b').textContent, /1$/);
  panel().querySelector('.desk-market [data-act=marketOpen]').click();
  assert.equal(ev('UI.bazOpen'), 'ams|fra');
  ev("closeModal();S.cm.off['ams|fra']=1;renderDash()");
  assert.match(panel().querySelector('.desk-market b').textContent, /0$/);
  assert.ok(panel().querySelector('.desk-market').textContent.includes(ev("tr('market.not_selling')")));
});

test('the 700 ms wave tap guard starts when the new dashboard is visible, even after a slow redraw', t => {
  const {ev,doc}=desk(t);
  const rows=[...doc.querySelectorAll('#linksSec [data-act=upLink]:enabled')];
  const first=JSON.parse(rows[0].dataset.args),next=rows.find(b=>JSON.parse(b.dataset.args).id!==first.id);
  assert.ok(next);
  const second=next.dataset.args;
  ev(`window.elapsed=100;
    Object.defineProperty(performance,'now',{value:()=>elapsed,configurable:true});
    const originalDash=renderDash;
    renderDash=()=>{originalDash();elapsed+=920;};`);
  rows[0].click();
  const cash=ev('S.cash');
  assert.ok(ev('waveLast()?.until>=performance.now()+700'));
  ev(`elapsed+=699;ACT.upLink(${second})`);
  assert.equal(ev('S.cash'),cash);
  ev(`elapsed+=2;ACT.upLink(${second})`);
  assert.ok(ev('S.cash')<cash);
});

// An incoming circuit ends in the same city as an unrelated IP customer.
// The two marginals of an edge (destination and exit) are not pairs.
function customerDesk(t) {
  const { ev, dom, errors } = load({ lang: 'zh', seed: 733 });
  t.after(() => { dom.window.close(); assert.deepEqual(errors, []); });
  ev(`UI.startCity='fra';UI.pitched=true;ACT.start({});closeModal();S.cash=1e9;S.lvl=8;
    ACT.buildPop({city:'ams'});S.links=[{id:'wave',a:'ams',b:'fra',kind:'wave',tier:1,km:450,sub:false,mo:1,cut:0,ready:0}];
    window.ipCust={id:'server',name:'Origin',type:'stream',bw:20,rate:1,city:'fra',mood:3,pm:5,reqs:[],since:0};
    window.circuitCust={...ipCust,id:'circuit',type:'l2vpn',bw:74,city:'ams',city2:'fra'};
    S.biz=[ipCust,circuitCust];S.transit=[];S.ixp={};S.pni=[];compute();
    R.ef['ams|fra'].eg['ix:ams']=5;R.egDesc['ix:ams']={lab:'Unrelated IX',city:'ams',k:'ix'};
    R.cityDem.fra=20;R.citySrv.fra=18;R.ipPools={fra:[.8,1,null]};
    R.latFar.fra={to:'lon',ms:38.76,g:1.6,share:0.08};R.latF.fra=.9;
    window.customerCopy=b=>{const c=R;R=Object.assign(emptyR(),nocR());try{return deskCustomerInfo(b);}finally{R=c;}}`);
  return ev;
}

test('NOC separates the contract from slow city traffic and unrelated L2 and IX counters', t => {
  const ev=customerDesk(t);
  assert.equal(ev("R.ef['ams|fra'].dst.fra"),74);
  const html=ev('deskCustomerInfo(ipCust)');
  assert.doesNotMatch(html,/Unrelated IX|dashLink|74%/);
  assert.ok(html.includes(ev("tr('duplex.delivered')")+' 100%'), 'the source pool is fully served');
  assert.ok(html.includes(ev("tr('desk.local')")));
  assert.match(html,/伦敦.*8%.*39 ms/);
  assert.equal(ev('customerCopy(ipCust)'),html);
  ev("R.latFar.fra.ho=true");
  assert.doesNotMatch(ev('deskCustomerInfo(ipCust)'),/伦敦|dashLink/);
  ev('R.latFar={};R.latF={};R.ipPools.fra=[1,.8,null]');
  const short=ev('deskCustomerInfo(ipCust)');
  assert.match(short,/80%/);
  assert.doesNotMatch(short,/伦敦|dashLink/);
});

test('NOC offers a specific physical link for L2 or leased fibre, never a terminal city guess', t => {
  const ev=customerDesk(t);
  ev(`window.terminalCust={...ipCust,id:'term',type:'flywifi'};
    window.glassCust={...ipCust,id:'lease',type:'mwave',link:'wave',city2:'ams'};
    S.biz.push(terminalCust,glassCust);
    S.links.push({...S.links[0],id:'ipOnly',noL2:true});R.load.ipOnly=99;
    R.pie={sf:{term:.87},gs:{term:'ams'}}`);
  const orbit=ev('deskCustomerInfo(terminalCust)');
  assert.match(orbit,/87%/);
  assert.doesNotMatch(orbit,/Unrelated IX|dashLink|伦敦/);
  assert.equal(ev('customerCopy(terminalCust)'),orbit);
  for (const b of ['circuitCust','glassCust']) {
    const html=ev(`deskCustomerInfo(${b})`);
    assert.match(html,/dashLink.*wave/);
    assert.doesNotMatch(html,/Unrelated IX|伦敦/);
    assert.equal(ev(`customerCopy(${b})`),html);
  }
});
