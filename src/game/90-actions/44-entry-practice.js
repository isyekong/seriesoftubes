// A replayable worked example. It runs on the title too, without advancing the game or buying anything.
Object.assign(ACT,{
 entryPractice:({step}={})=>{
  const demand=12,rate=100,cap=8;
  const offers=[
    {id:'transit',label:tr('common.transit'),gb:14,cost:150,ms:45},
    {id:'direct',label:tr('entry.direct'),gb:16,cost:300,ms:12},
  ];
  const chosen=offers.find(o=>o.id===step);
  const action=(label,step)=>btn(label,'entryPractice',{step},'big');
  let body;
  if(chosen){
    const now=Math.min(demand,chosen.gb),gain=(now-cap)*rate-chosen.cost;
    body=`<h3>${chosen.label} · ${chosen.ms} ms</h3>
      <p>${tr('common.traffic_served')} · ${fmtG(cap)} → ${fmtG(now)}</p>
      <p>${tr('common.revenue')} · ${fmt$(rate*cap)} → ${fmt$(rate*now)}</p>
      <p>${tr('common.monthly')} · −${fmt$(chosen.cost)}</p>
      <p class="entry-confirmed"><b>${tr('entry.gain')} · +${fmt$(gain)}</b></p>
      ${btn(tr('common.try_again'),'entryPractice',{},'sm')}`;
  }else if(step==='upgrade'){
    body=`<p>${tr('entry.upgrade',{rate:fmt$(rate)})}</p>
      ${offers.map(o=>action(`${o.label} · ${fmtG(o.gb)}<br><small>${o.ms} ms · ${tr('common.monthly')} +${fmt$(o.cost)}</small>`,o.id)).join('')}`;
  }else{
    body=`<p>${tr('entry.practice_q',{demand:fmtG(demand)})}</p>
      ${step==='spare'?`<p class="why" role="status">${tr('entry.spare')}</p>`:''}
      ${action(tr('common.home_broadband')+' · '+fmtG(20),'spare')}
      ${action(tr('specialist.global_backbone')+' · '+fmtG(16),'spare')}
      ${action(tr('common.transit')+' · '+fmtG(cap),'upgrade')}`;
  }
  openModal(`<h2>${tr('entry.practice')}</h2><div class="entry-practice">${body}
    ${btn(chosen?tr('common.got_it'):tr('common.skip_tutorial'),'helpClose',{},'ghost')}</div>`);
  $('modalCard').scrollTop=0;
 },
});

// Use only the original local scenario definition or a validated weekly descriptor. Old free-play
// saves without an initial seed can still start a new network but do not offer a fabricated replay.
function entryReplay(){
  if(!S?.lost)return null;
  const sc=S.scn;
  if(sc?.id==='weekly'){
    if(sc.wk){
      const w=wsValid(sc.wk,sc.wk.key);
      return w?{seed:w.seed,start:()=>wsBegin(w,S.name)}:null;
    }
    if(typeof sc.key!=='string'||!/^\d{4}-W\d{2}$/.test(sc.key))return null;
    const w=weekly(sc.key);
    return {seed:w.seed,start:()=>beginGame(S.name,w.city,{scn:w,seed:w.seed})};
  }
  if(sc){
    const original=SCN.find(x=>x.id===sc.id);
    if(!original)return null;
    const seed=S.seed0??(hstr(original.id)|0);
    return {seed,start:()=>beginGame(S.name,original.city,{scn:original,seed})};
  }
  if(S.mode!=='normal'||!isCity(S.home)||!Number.isInteger(S.seed0))return null;
  const seed=S.seed0;
  return {seed,start:()=>beginGame(S.name,S.home,{mode:'normal',seed,asn:S.asn,preset:rulePreset(),rules:S.rules,charter:charter()})};
}
Object.assign(ACT,{
 entryRetry:()=>{entryReplay()?.start();},
});
