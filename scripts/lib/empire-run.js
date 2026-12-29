// All four careers inherit the same Frankfurt–Paris–London network and
// opening reserve. No cash resets, free repairs, auto-renewed traffic, or
// fabricated business rows. Every order passes the live inventory check.
const {load}=require('../../tests/harness');
const routes=['global','boutique','hyper','broker'];
function open(k,remarket=false){
  if(!routes.includes(k))throw Error('Unknown career');
  const h=load({seed:3719,online:false}),{ev,dom}=h;
  dom.window.structuredClone=global.structuredClone;
  ev(`UI.startCity='fra';UI.pitched=true;ACT.start({});closeModal();
    S.cash=50000000;S.lvl=8;S.rules.chaos='calm';S.chartSet=true;S.charter='${k}';
    S.asn=64541;S.home='fra';S.rng=31941;S.offers=[];S.biz=[];S.transit=[];
    S.pops={};S.links=[];S.ixp={};S.pni=[];S.caches=[];
    for(const c of ['fra','par','lon']){
      S.pops[c]={routers:1,rgen:5,down:0};
      S.transit.push({city:c,net:'cog',id:'tx'+c,tier:4,down:0,hist:[]});
    }
    for(const [a,b] of [['fra','par'],['par','lon'],['fra','lon']]){
      S.links.push({id:a+b,a,b,kind:'df',km:Math.round(kmBetween(a,b)),own:true,trench:a+b,sys:'roadm',
        sub:b==='lon',pairs:1,ch:['tp16','tp16'],mo:0,cut:0,ready:0});
    }
    S.cm=cmNew();S.cm.hold=25;
    if(broker())for(const p of CM_W){S.cm.p[p].on=true;S.cm.p[p].min=1;}
    if(hyper()){
      S.rv=null;S.hs=hsNew();
      for(const c of ['fra','par']){
        S.hs.rg[c]={t:1,ready:0,mw:HS_T[1].mw};S.hs.pw[c]=hsPwDef(c);
        S.cash-=HS_T[1].cost;
      }
      // Two nearby demand pools. Launching both largest metros at once
      // would swamp 3 Tbps before the second month.
      compute();
      for(const cc of ['LU','BE']){
        ACT.hsLaunch({cc});
        if(!S.hs.cc[cc])throw Error('Cloud launch refused '+cc);
      }
    }
    compute();opsStart(true);compute();window.__reseed(7105);
    window.stats={popups:0,late:0,quotes:0,sold:0,declines:0,failed:0,months:0};
    window.decide=()=>{
      const k=charter(),premium=k==='boutique';
      if(hyper()&&!chFrozen()&&S.day>=90&&!S.hs.cc.NL&&hsServed(R)>.99&&!hsWhy('NL'))ACT.hsLaunch({cc:'NL'});
      if(hyper()&&!chFrozen()&&S.day%28===0)for(const c of ['fra','par']){
        const row=R.hs?.rg[c],site=S.hs.rg[c],offer=hsTNext(site);
        if(!row||site.up||!offer||S.cash<offer.cost+5000000||row.load<.8*row.g)continue;
        ACT.hsRegion({city:c});
      }
      if(broker()&&${!!remarket}&&!chFrozen()){
        // Keep the same wave orders. Only the *remaining* physical
        // inventory can carry metered traffic on a submarine corridor.
        for(const v of omRoutes().values()){
          if(!v.sub||!v.sale||omTrade(v.k,'sell'))continue;
          const q=omFill(v,{t:'meter',g:400,rate:omQuote(v).spot});
          stats.quotes++;
          if(q.g>0&&q.margin>0&&omPlace(v,q))stats.sold++;else stats.declines++;
        }
      }
      if(k!=='global'&&!premium)return;
      for(const v of omRoutes().values()){
        if(!v.base||omTrade(v.k,'sell'))continue;
        const unit=omQuote(v).spot;
        const p={t:premium?'premium':'firm',g:premium?240:600,rate:Math.round(unit*(premium?1.45:.82))};
        const q=omFill(v,p);stats.quotes++;
        if(q.g>0&&omPlace(v,q))stats.sold++;else stats.declines++;
      }
    };
    window.advance=()=>{
      const date=cal(S.day);
      if(S.day%7===0)decide();
      const d=S.day;
      dayTick();
      if(S.day!==d+1||UI.tickErr||S.lost||!Number.isFinite(S.cash)||Math.abs(Object.values(R.cost).reduce((a,b)=>a+b,0)-R.costMo)>.00001)
        throw Error('Career stopped: '+charter()+' / '+S.day+' / '+S.cash);
      if(!$('modal').hidden){stats.popups++;if(date.y>10)stats.late++;closeModal();}
      if(date.d===1)stats.months++;
      if(S.inc.some(i=>i.until>S.day))stats.failed++;
    };`);
  return h;
}
module.exports={open,routes};
