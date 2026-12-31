/* Purchase centre navigation is local to this network. The quote used at checkout stays in
   memory, not in a data attribute that might outlive a re-render. */
const PROC_TABS={catalog:N_('proc.catalog'),orders:N_('proc.orders'),plan:N_('proc.plan'),review:N_('proc.review'),policy:N_('proc.policy'),cart:N_('proc.cart')};
let PROC=null,procSerial=0;
function procState(){
  if(!PROC||PROC.game!==S)PROC={game:S,cart:new Map(),tab:'catalog',city:'',kind:'',size:'',type:'',query:'',goal:'',state:'',limit:18,
    detail:null,notice:'',upfront:null,monthly:null,pages:{},scroll:{},policy:null,trial:null};
  return PROC;
}
const procBudget=p=>({upfront:p.upfront,monthly:p.monthly});
const procLive=()=>!!S&&PROC?.game===S&&!$('modal').hidden&&$('modal').classList.contains('proc-modal');
const procSamePick=(cur,a)=>!!cur&&cur.op===a.op&&(a.k==='c'||a.k==='r'||!['buy','down'].includes(a.op)||cur.tier===a.tier);
function procTab(p,tab){
  if(!own(PROC_TABS,tab))return;
  if(p.tab==='orders'||p.tab==='catalog')p.pages[p.tab]={state:p.state,limit:p.limit};
  p.tab=tab;p.detail=null;p.notice='';p.trial=null;p.comp=null;p.limit=18;
  if(tab==='orders'||tab==='catalog'){
    p.state=p.pages[tab]?.state||'';p.limit=p.pages[tab]?.limit||18;
    if(tab==='orders'){if(p.kind==='r')p.kind='';if(p.size==='-1')p.size='';}
  }
}
function procSetCart(p,a){
  if(!procValid(a)||(!p.cart.has(procKey(a))&&p.cart.size>=PROC_LIMIT))return false;
  const key=procKey(a),item=procIntent(a);
  if(a.k==='p'){
    item.basis=procPniBasis(procService(a));
    if(UI.sel?.type==='city'&&UI.sel.id===a.c&&UI.tab==='peer'&&UI.pn?.pniSpec)UI.pn.pniSpec[a.id]=item;
  }
  // Put a newly selected router before the services it enables at that POP.
  if(a.k==='r'&&!p.cart.has(key)){
    const rows=[...p.cart],i=rows.findIndex(([,q])=>q.c===a.c);
    rows.splice(i<0?rows.length:i,0,[key,item]);p.cart=new Map(rows);
  }else p.cart.set(key,item);
  p.trial=null;return true;
}
// The displayed row or inspector is an offer in its own right. Recheck it before selection
// as well as checking the combined quote again just before payment.
// The inspector and the underlying list can display different specifications at once.
const procOfferId=a=>JSON.stringify([procKey(a),a.op,a.op==='buy'?a.tier:null]);
function procOffer(p,q){
  const sig=JSON.stringify([S.cash,procQuoteKey(q)]);
  p.offers.set(procOfferId(q),sig);
}
function procOfferChanged(p,a){
  const prev=p.offers.get(procOfferId(a));
  if(!prev)return false;
  const q=procQuote(a);
  return !q||prev!==JSON.stringify([S.cash,procQuoteKey(q)]);
}
function procSelectMany(p,items,scope){
  let n=0,overflow=false;
  for(const a of items){
    const cur=p.cart.get(procKey(a));
    if(cur&&(!p.size||procSamePick(cur,a)))continue;
    if(!cur&&p.cart.size>=PROC_LIMIT){overflow=true;break;}
    if(procSetCart(p,a))n++;
  }
  p.notice=tr('proc.add_scope',{n,scope});
  if(overflow)p.notice+=' '+tr('proc.list_limit',{n:PROC_LIMIT});
}
function procCommit(single){
  if(!procLive())return;
  const p=PROC;
  if(single){
    if(!procValid(single)||procOfferChanged(p,single)){p.notice=tr('proc.changed');procDraw();return;}
    const plan=procPlan([single],procBudget(p));
    if(!plan.approved.length){p.notice=plan.rows[0]?.why||tr('proc.changed');procDraw();return;}
    p.basket=null;
    const out=procExecute([single],procBudget(p),plan.key);
    if(out.done?.length){
      sfx('build');p.cart.delete(procKey(single));
      p.notice=tr('proc.done',{n:out.done.length,cost:procMoney(out.cost)})+' '+tr('proc.find_orders');
    }else p.notice=tr('proc.changed');
    p.trial=null;p.comp=null;procDraw();return;
  }
  const b=p.basket;if(!b)return;
  p.basket=null;
  const out=procExecute([...p.cart.values()],procBudget(p),b.key);
  if(out.done?.length){
    const pol=p.policy===null?null:S.proc.policies[p.policy];
    if(pol){pol.runs.unshift({day:S.day,n:out.done.length,cost:out.cost});pol.runs.length=Math.min(8,pol.runs.length);save();}
    for(const a of out.done)p.cart.delete(procKey(a));
    p.notice=tr('proc.done',{n:out.done.length,cost:procMoney(out.cost)})+' '+tr('proc.find_orders');
    if(out.changed)p.notice+=' '+tr('proc.changed');
  }else p.notice=tr('proc.changed');
  p.trial=null;p.comp=null;procDraw();
}
function procFocusCity(a){
  if(!procValid(a))return;
  if(opsOn())hubCapture('purchase','map');
  const p=PROC;p.returnTo=a;closeModal();$('dash').hidden=true;selectCity(a.c);
  ACT.tab({t:'links'});
}
// Direct orders execute immediately against the displayed quote; optional basket picks stay
// shared across POPs for players who want budget-capped multi-city batches.
function procCityPick(a,op,quote){
  if(!S||S.lost||pzOn()||!$('modal').hidden||a?.k!=='p'||!procValid(a)||
    UI.sel?.type!=='city'||UI.sel.id!==a.c||UI.tab!=='peer')return;
  const p=procState(),panel=pnState(),el=$('pni-spec-'+a.c+'-'+a.id);
  if(!el||el.closest('[hidden]'))return;
  const sc=el.closest('.scroll'),st=sc?sc.scrollTop:0;
  const y=el.getBoundingClientRect().top,focus=document.activeElement?.dataset?.pniChoice===a.id;
  if(op==='cityDrop'){p.cart.delete(procKey(a));p.trial=null;}
  else if(!procAvailable(a).some(b=>procPniMatchSpec(a,b)))toast(tr('proc.changed'),'bad');
  else if(op==='citySpec'){
    panel.pniSpec=panel.pniSpec||{};panel.pniSpec[a.id]=procIntent(a);
  }else if(op==='cityBuy'){
    const q=procQuote(a);
    if(!q||quote!==JSON.stringify(procQuoteKey(q))){toast(tr('proc.changed'),'bad');sfx('err');}
    else if(!q.ok){toast(q.why,'bad');sfx('err');}
    else{
      const plan=procPlan([a]),out=procExecute([a],{},plan.key);
      if(out.done?.length){
        p.cart.delete(procKey(a));p.trial=null;sfx('build');
        toast(tr('proc.done',{n:out.done.length,cost:procMoney(out.cost)}),'good');
      }else{toast(tr('proc.changed'),'bad');sfx('err');}
    }
  }else{
    const q=procQuote(a);
    if(!q||quote!==JSON.stringify(procQuoteKey(q)))toast(tr('proc.changed'),'bad');
    else if(!q.ok&&q.code!=='ports')toast(q.why,'bad');
    else if(!procSetCart(p,a))toast(tr('proc.list_limit',{n:PROC_LIMIT}),'bad');
    else toast(tr('proc.added'),'good');
  }
  renderPanel();
  const now=$(el.id),scroll=now?.closest('.scroll');
  if(now&&scroll)scroll.scrollTop+=now.getBoundingClientRect().top-y;
  else if(sc?.isConnected)sc.scrollTop=st;
  if(focus)now?.querySelector('[data-pni-choice]')?.focus({preventScroll:true});
}
Object.assign(ACT,{
 procOpen:({tab,city,kind,a,scope,problem,resume,filter,viaHub}={})=>{
   if(!S||S.lost||pzOn())return;
   const p=procState();
   if(!viaHub&&opsOn()&&$('modal').hidden){
     if(resume&&p.returnTo&&HUB_TRAIL.at(-1)?.from==='purchase'&&hubBack())return;
     const from=problem&&UI.left==='noc'?'noc':hubLocation();
     if(!resume&&(from==='map'||from==='noc'))hubCapture(from,'purchase');
   }
   if(!resume){
     procTab(p,tab||'catalog');p.city=S.pops[city]?city:'';p.kind=own(PROC_KINDS,kind)?kind:'';
     p.size=p.query=p.type=p.state=p.goal='';p.problem=problem||null;p.policy=null;p.scroll={};p.pages={};p.limit=18;
     if(a&&procValid(a)){p.detail=a;p.kind=a.k;p.city=a.c;p.scroll={};}
     if(scope==='connections'||scope&&p.city){
       const items=scope==='connections'?procConnections(filter):scope==='pni'?procCityPni(p.city):procHotItems(p.city,scope);
       const filtered=scope==='connections'||netFiltered()||scope!=='transit'&&UI.pniF&&UI.pniF!=='all';
       procTab(p,'cart');procSelectMany(p,items,tr(filtered?N_('proc.filtered'):N_('proc.city')));
     }
   }else if(p.returnTo){p.detail=p.returnTo;p.returnTo=null;}
   procDraw(true);
 },
 procView:({tab,a,op}={})=>{
   if(!procLive())return;
   const p=PROC;p.notice='';
   if(op==='back')p.detail=null;
   else if(op==='more')p.limit+=24;
   else if(op==='fix'&&a){procFocusCity(a);return;}
   else if(op==='negotiate'&&a?.k==='ix'&&isDk(a.id)){
     if(procOfferChanged(p,a)){p.notice=tr('proc.changed');procDraw();return;}
     p.returnTo=a;
     if(S.dk?.q?.city===a.id&&S.dk.q.tier===a.tier)dkQuoteModal();
     else ACT.buyIx({city:a.id,tier:a.tier});
     return;
   }
   else if(op==='clear'){p.query=p.kind=p.size=p.goal=p.city=p.type=p.state='';p.limit=18;p.detail=null;p.comp=null;}
   else if(op==='compare'){
     const c=p.city||S.home;
     p.comp=procOptions(c,p.problem).map(item=>{const plan=procPlan([item],procBudget(p));return {item,q:plan.rows[0],m:procTrial(plan,c)};});
   }else if(op==='simulate'){
     const plan=procPlan([...p.cart.values()],procBudget(p));
     p.trial={key:plan.key,m:procTrial(plan,'')};
   }else if(op==='new'){procTab(p,'catalog');p.kind=p.size=p.state=p.query=p.type=p.city=p.goal='';}
   else if(op==='chase'&&a){const x=procService(a);if(x&&a.k==='p'&&(!pniOn(x)||x.up))ACT.pniChase({id:x.id});}
   else if(a&&procValid(a))p.detail=a;
   else if(tab)procTab(p,tab);
   procDraw();
 },
 procFilter:({key,v})=>{
   if(!procLive())return;const p=PROC;
   if(key==='monthly'||key==='upfront'){p[key]=v===''?null:clamp(Math.round(+v||0),0,1e14);p.trial=p.comp=null;}
   else if(key==='term'&&p.detail&&TERM_T.includes(+v))p.detail={...p.detail,term:+v};
   else if(key==='name')p.name=String(v).slice(0,40);
   else if(key==='size'){
     const w=procWantTier(v);p.size=w===null||p.tab==='orders'&&w<0||p.kind&&p.kind!=='p'&&w<0||p.kind==='c'||p.kind==='r'?'':String(w);
     p.detail=null;p.comp=null;p.limit=18;p.problem=null;
   }else if(key==='cartSize'){
     const want=v==='auto'?null:v==='lag'?'lag':procWantTier(v);
     if(v!=='auto'&&v!=='lag'&&want===null)return;
     for(const [,cur] of [...p.cart]){
       if(!['p','t','ix'].includes(cur.k)||!procValid(cur))continue;
       procSetCart(p,procApplySize(cur,want));
     }
     if(want!=='lag')p.size=want===null?'':String(want);
   }else if(typeof key==='string'&&key.startsWith('item:')){
     const cur=p.cart.get(key.slice(5));if(!cur||!procValid(cur))return;
     const [op,raw='']=String(v).split(':'),tier=raw===''?cur.tier:Number(raw);
     const match=procAvailable(cur).find(b=>b.op===op&&(!['buy','down'].includes(op)||b.tier===tier));
     if(!match)return;
     procSetCart(p,match);
   }else if(['kind','query','goal','state','type','city'].includes(key)){
     p[key]=String(v).slice(0,70);
     if(key==='kind'&&(p.kind==='c'||p.kind==='r'||p.kind&&p.kind!=='p'&&p.size==='-1'))p.size='';
     p.detail=null;p.comp=null;p.limit=18;p.problem=null;
   }else return;
   p.notice='';procDraw();
 },
 procSelect:({a,op,quote}={})=>{
   if(['citySpec','cityAdd','cityDrop','cityBuy'].includes(op))return procCityPick(a,op,quote);
   if(!procLive())return;
   const p=PROC;p.notice='';p.trial=null;
   if(op==='empty')p.cart.clear();
   else if(op==='all'||op==='top'){
     const rows=op==='top'?procSuggestions(p):procCatalog(p,p.tab==='orders');
     if(p.cash!==S.cash||p.route!==R||rows.some(r=>procOfferChanged(p,r.a)))p.notice=tr('proc.changed');
     else procSelectMany(p,rows.map(r=>r.a),procScope(p));
   }else if(a){
     const key=procKey(a),cur=p.cart.get(key);
     if(op==='drop'||op!=='add'&&cur&&(!p.size||procSamePick(cur,a)))p.cart.delete(key);
     else if(procOfferChanged(p,a))p.notice=tr('proc.changed');
     else if(procSetCart(p,a))p.notice=tr(cur?N_('proc.replace'):N_('proc.added'));else p.notice=tr('proc.list_limit',{n:PROC_LIMIT});
   }
   procDraw();
 },
 procBuy:({nonce,a}={})=>{if(procLive()&&nonce===PROC.nonce)procCommit(a);},
 procSnooze:({a,days,reset})=>{
   if(!procLive())return;const box=procLedger();
   if(reset)box.mute=[];
   else if(procValid(a)){box.mute.unshift({key:procKey(a),until:days?S.day+30:1e12});box.mute.length=Math.min(48,box.mute.length);}
   save();procDraw();
 },
 procPolicy:({op,i}={})=>{
   if(!procLive())return;
   const p=PROC,box=procLedger(),policy=box.policies[i];
   if(op==='save'&&box.policies.length<8&&own(PROC_GOALS,p.goal)){
     box.policies.push({name:p.name?.trim()||tr(PROC_GOALS[p.goal]),city:p.city,goal:p.goal,...(p.size?{size:p.size}:{}),...procBudget(p),runs:[]});p.name='';
   }else if(op==='apply'&&policy){
     const w=procWantTier(policy.size);
     Object.assign(p,{city:policy.city||'',goal:policy.goal,size:w===null?'':String(w),kind:'',state:'',type:'',query:'',policy:i,problem:null,...procBudget(policy)});
     procTab(p,'plan');p.notice=tr('proc.policy_on');
   }else if(op==='stop'){p.policy=null;p.upfront=p.monthly=null;p.goal='';p.size='';p.notice=tr('proc.policy_off');}
   else if(op==='delete'&&policy){box.policies.splice(i,1);p.policy=null;}
   save();procDraw();
 }
});
FREEZE_ACTS.push('procBuy');
// Long press complements the explicit checkbox. Moving the list cancels it, and its release
// must not also open details or toggle the checkbox a second time.
if(!RW_IN){
  let press=null,ignore=null;
  const cancel=()=>{if(press)clearTimeout(press.timer);press=null;};
  document.addEventListener('pointerdown',e=>{
    cancel();ignore=null;
    if(!procLive()||e.pointerType==='mouse')return;
    const row=e.target.closest('[data-proc-choice]');if(!row||!row.querySelector('.pc-check'))return;
    const a=JSON.parse(row.dataset.procChoice);
    press={x:e.clientX,y:e.clientY,timer:setTimeout(()=>{press=null;if(row.isConnected&&procLive()){
      ignore=performance.now()+700;ACT.procSelect({a});}},500)};
  });
  document.addEventListener('pointermove',e=>{if(press&&Math.hypot(e.clientX-press.x,e.clientY-press.y)>8)cancel();});
  for(const k of ['pointerup','pointercancel'])document.addEventListener(k,cancel);
  document.addEventListener('click',e=>{if(ignore&&performance.now()<ignore&&e.target.closest('.proc-modal')){ignore=null;e.preventDefault();e.stopImmediatePropagation();}},true);
  document.addEventListener('input',e=>{
    if(!procLive()||e.isComposing)return;
    const t=e.target;
    if(t.id==='procQuery')ACT.procFilter({key:'query',v:t.value});
    else if(t.id==='procName')PROC.name=t.value.slice(0,40);
    else if(t.dataset.procLimit){
      const v=t.value.replace(/[^0-9]/g,'');
      if(v!==t.value)t.value=v;
      ACT.procFilter({key:t.dataset.procLimit,v});
    }
  });
}
