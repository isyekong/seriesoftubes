// One-way wholesale is sold against the spare direction of a specific
// owned strand. Neither resale, automation nor a parallel route creates
// more customers in a city. P is the game's local market size.
const OM_LANE_RATE=95;
const omLaneLimit=c=>Math.floor(CITY[c].P*(CITY[c].dc ? .12 : .04));
const omLaneLive=x=>S.day>=x.start&&S.day<x.until;
function omLaneClean(raw,s){
  const lanes=[],cities={},links=new Set();
  for(const x of omArray(raw,160)){
    if(!x||!isCity(x.a)||!isCity(x.b)||x.a===x.b||!journalKey(x.link)||links.has(x.link)||
      !Number.isInteger(x.g)||x.g<=0||!Number.isInteger(x.start)||x.start>s.day+1||x.until!==x.start+30||x.until<=s.day)continue;
    if((cities[x.a]||0)+x.g>omLaneLimit(x.a))continue;
    cities[x.a]=(cities[x.a]||0)+x.g;
    links.add(x.link);
    // Keep the obligation (and its penalty) after the strand is sold.
    const p={link:x.link,a:x.a,b:x.b,g:x.g,start:x.start,until:x.until};
    if(x.pending?.d===s.day&&x.start<=s.day)p.pending={d:s.day,moved:omNum(x.pending.moved,x.g),share:omNum(x.pending.share,1)};
    lanes.push(p);
  }
  return lanes;
}
const omLaneOk=l=>l&&ownGlassL(l)&&!l.fx&&!l.fwv&&!l.standby&&!l.l2Only&&!l.noL2&&
  cnCity(l.a)===cnCity(l.b)&&!linkDown(l)&&popUp(l.a)&&popUp(l.b)&&omBase(l)>0;
function omLaneQuote(l,d){
  if(!opsOn()||!hubUnlocked('market')||!omLaneOk(l)||chFrozen()||S.lost)return null;
  const lanes=S.hub.market.lanes;
  if(lanes.length>=160||lanes.some(x=>x.link===l.id&&x.until>S.day))return null;
  const a=d?l.b:l.a,b=d?l.a:l.b,series=R.tide?.series,pair=series?.loadDir[l.id];
  if(!pair||!series.nodeLoad[a]||!series.nodeLoad[b])return null;
  let g=omLaneLimit(a),freeA=R.nodeCap[a]-Math.max(...series.nodeLoad[a]),freeB=R.nodeCap[b]-Math.max(...series.nodeLoad[b]);
  for(const x of lanes){
    if(x.a===a&&x.until>S.day)g-=x.g;
    // Today's loads already include live sales. Tomorrow's bookings also
    // share router throughput, even when they point the other way.
    if(x.start<=S.day)continue;
    if(x.a===a||x.b===a)freeA-=x.g;
    if(x.a===b||x.b===b)freeB-=x.g;
  }
  // Require actual spare capacity across the whole route, even at peak.
  g=Math.floor(Math.min(g,omBase(l)*(1-S.hub.market.reserve/100)-Math.max(...pair[d]),freeA,freeB));
  return g>0?{link:l.id,a,b,g,start:S.day+1,until:S.day+31}:null;
}
const omLaneKey=x=>'lane-'+x.link;
function omLanePlace(r){
  const lanes=S.hub.market.lanes;
  if(!lanes?.length)return;
  const s=r.tide.series,byId=new Map(S.links.map(l=>[l.id,l])),touched=new Set();
  for(const x of lanes)if(omLaneLive(x)){
    const l=byId.get(x.link),row=s.hub[omLaneKey(x)]=new Float64Array(24);
    if(!omLaneOk(l)||edgeKey(l)!==edgeKey(x))continue;
    const curve=s.loadDir[l.id]?.[l.a===x.a?0:1],a=s.nodeLoad[x.a],b=s.nodeLoad[x.b];
    if(!curve||!a||!b)continue;
    const cap=omBase(l);
    for(let h=0;h<24;h++){
      const g=row[h]=Math.max(0,Math.min(x.g,cap-curve[h],r.nodeCap[x.a]-a[h],r.nodeCap[x.b]-b[h]));
      curve[h]+=g;a[h]+=g;b[h]+=g;r.tide.total[h]+=g;
    }
    duplexPeak(r,'load',l.id);
    r.nodeLoad[x.a]=Math.max(...a);r.nodeLoad[x.b]=Math.max(...b);
    touched.add(edgeKey(l));
  }
  const totals=new Map();
  for(const l of S.links){
    const k=edgeKey(l),pair=s.loadDir[l.id];
    if(!touched.has(k)||!pair)continue;
    if(!totals.has(k))totals.set(k,duplexHours());
    const v=totals.get(k),d=l.a<l.b?0:1;
    opsTideAdd(v[d],pair[0],1);opsTideAdd(v[1-d],pair[1],1);
  }
  for(const [k,v] of totals)r.corridorDir[k]=v.map(a=>Math.max(...a));
}
function omLaneMoved(x,r){
  const row=r.tide?.series?.hub[omLaneKey(x)];
  return row?Math.min(x.g,opsTideMean(row)):0;
}
function omLaneInvoice(x,r){
  const moved=omLaneMoved(x,r);
  return {moved,income:moved*OM_LANE_RATE,cost:Math.max(0,x.g-moved)*OM_LANE_RATE*.5};
}
