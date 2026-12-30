// A small per-game return trail. It holds locations and filters, never a
// submitted quote, payment callback, tab HTML, or another game's state.
let HUB_TRAIL=[];
function hubLocation(){
  if(!$('modal').hidden){
    if($('modal').classList.contains('hub'))return 'hub';
    if(procLive())return 'purchase';
    if(fuShown())return 'lobby';
    return '';
  }
  return UI.sel?'map':UI.left==='noc'&&UI.leftOpen?'noc':'';
}
function hubCapture(from,to){
  const p=from==='purchase'?procState():null;
  const top=sel=>document.querySelector(sel)?.scrollTop||0;
  if(!from||from===to&&from!=='map'||!S||!UI.started)return;
  const u=hubDraft(),f=UI.fu||{};
  if(HUB_TRAIL.at(-1)?.s!==S||HUB_TRAIL.at(-1)?.to!==from)HUB_TRAIL=[];
  if(HUB_TRAIL.length>=6)HUB_TRAIL.shift();
  HUB_TRAIL.push({s:S,from,to,cam:{x:cam.x,y:cam.y,z:cam.z},left:UI.left,show:UI.leftOpen,sel:UI.sel,tab:UI.tab,
    filters:Object.fromEntries([...deskCaptureKeys,'logAll','logKind','hubDrawer'].map(k=>[k,UI[k]])),desk:DESK_ORIGIN,
    atlas:{...u,path:[...u.path]},plan:!!document.querySelector('[data-ops-plan]')?.open,
    section:UI.hubSection||'home',market:{...omView()},china:{...ocnView(),confirm:''},tide:{...opsTideInspector(),read:null},
    industry:{...industryView()},ma:{...maView(),review:null},tech:{...techDraft()},
    fu:{v:f.v||'home',id:f.id,key:f.key,back:f.back},purchase:p&&{tab:p.tab,city:p.city,kind:p.kind,type:p.type,state:p.state,goal:p.goal,query:p.query,limit:p.limit,detail:p.detail,
      scroll:{...p.scroll},pages:{...p.pages},problem:p.problem,upfront:p.upfront,monthly:p.monthly,
      policy:p.policy===null?null:S.proc?.policies?.[p.policy]},
    hubTop:top('.hub-body'),listTop:top('.pc-list'),detailTop:top('.pc-detail'),
    panelTop:top('#panelBody .scroll'),cardTop:top('#modalCard'),leftTop:top('#leftBody')});
}
function hubBackButton(to){
  const last=HUB_TRAIL.at(-1);
  if(!last||last.s!==S||last.to!==to||!opsOn())return '';
  const title={hub:hubLabel(),noc:'NOC',map:tr('common.back_to_the_map'),purchase:tr('proc.title'),lobby:tr('title.lobby')};
  return btn('‹ '+title[last.from],'hubBack',{},'ghost sm hub-back');
}
function hubBack(){
  const b=HUB_TRAIL.at(-1);
  if(!b||!opsOn()||b.s!==S||S.lost||!UI.started||b.to!==hubLocation()||UI.onlineSetup)return false;
  HUB_TRAIL.pop();
  const scroll=(q,y)=>{const el=document.querySelector(q);if(el)el.scrollTop=y;};
  if(b.to==='lobby'){UI.fu=null;FU.msg=null;}
  if(!$('modal').hidden)closeModal();
  Object.assign(cam,b.cam);DESK_ORIGIN=b.desk;
  Object.assign(UI,b.filters,{sel:b.sel,tab:b.tab,left:b.left,leftOpen:b.show,confirm:null});
  if(UI.sel?.type==='link'&&!S.links.some(l=>l.id===UI.sel.id))UI.sel=null;
  Object.assign(industryView(),b.industry);Object.assign(maView(),b.ma);Object.assign(techDraft(),b.tech);
  Object.assign(hubDraft(),b.atlas);Object.assign(omView(),b.market);Object.assign(ocnView(),b.china);Object.assign(opsTideInspector(),b.tide);
  renderPanel();renderLeft();renderTabbar();
  scroll('#panelBody .scroll',b.panelTop);scroll('#leftBody',b.leftTop);
  if(b.from==='hub'){
    hubOpen({tab:b.section});
    const plan=document.querySelector('[data-ops-plan]');if(b.plan&&plan)plan.open=true;
    scroll('.hub-body',b.hubTop);
  }
  if(b.from==='purchase'){
    const p=procState(),prior=b.purchase;
    // Another comparison may have reordered policies or changed the cart.
    // Keep its edits but never reinstate its trial, payment or confirmation.
    const index=prior.policy?S.proc?.policies?.indexOf(prior.policy):-1;
    Object.assign(p,prior,{policy:index>=0?index:null,trial:null,comp:null,notice:'',returnTo:null});
    p.scroll[p.tab]=b.listTop;
    if(p.detail&&!procValid(p.detail))p.detail=null;
    procDraw(true);scroll('.pc-detail',b.detailTop);
  }
  if(b.from==='lobby'){ACT.fuOpen(b.fu);scroll('#modalCard',b.cardTop);}
  return true;
}
function hubTarget({tab,city,id,contract}){
  const l=id&&S.links.find(x=>x.id===id),c=city&&isCity(city)&&cityOn(city)?city:'';
  if(tab==='tide'&&(l||c))opsTideInspector().scope=l?(opsCorridorTide(l).count>1?'k/'+edgeKey(l):'l/'+l.id):'c/'+c;
  if(tab==='market'){
    if(l)omView().k=edgeKey(l);
    if(contract){
      const o=omLots(omRoutes(R,true)).find(x=>omClientKey(x)===contract);
      if(o)omChooseLot(o);
    }
  }
  if(tab==='china'&&OCN_AT.has(c)&&ocnView().a!==c)opsChinaAct('cnOrigin',{v:c});
}
function hubTravel(to,d={}){
  if(!opsOn()||!UI.started||S.lost||!['hub','focus','lobby','purchase','noc'].includes(to))return;
  const from=d.source==='noc'&&UI.left==='noc'&&$('modal').hidden?'noc':hubLocation();
  if(to==='focus'&&!(isCity(d.city)&&cityOn(d.city)||S.links.some(l=>l.id===d.id)))return;
  hubCapture(from,to==='focus'?'map':to);
  if(to==='hub')return hubOpen(d);
  if(to==='purchase')return ACT.procOpen({viaHub:true,city:d.city,kind:d.kind,a:d.a,tab:d.tab,problem:d.problem});
  if(to==='lobby')return ACT.fuOpen({v:'home'});
  closeModal();$('dash').hidden=true;DESK_ORIGIN=null;mapOrigin=null;
  if(to==='noc'){UI.sel=null;renderPanel();ACT.leftTab({t:'noc'});return;}
  if(isCity(d.city))ACT.focusCity({city:d.city});else ACT.selLink({id:d.id});
  const content=$('panelBody').querySelector('.scroll');if(content)content.scrollTop=0;
}
