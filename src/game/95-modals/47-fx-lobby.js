// The lobby never infers an account, a wallet, or a lease from local time.
// Render a proved view, then send one command; only fxReceive settles it.
let FX_DESK=null;
const fxLobbyActive=()=>!!(S?.fed?.on&&!S.fed.ranked&&UI.started&&!S.lost&&fedEligible()&&
  typeof fxSession==='function'&&fxSession()&&fxMine());
function fxDesk(){
  if(!fxLobbyActive())return null;
  const key=fxMine(),srv=fxSession().srv;
  if(!FX_DESK||FX_DESK.fed!==S.fed||FX_DESK.key!==key||FX_DESK.srv!==srv||FX_DESK.slot!==UI.slot){
    FX_DESK={fed:S.fed,key,srv,slot:UI.slot,tab:'market',fields:Object.create(null),push:null,actions:[],generation:0,
      busy:false,notice:'',error:false,page:0,legs:2,owners:2};
  }
  return FX_DESK;
}
const fxTabs=()=>({market:tr('ops.fx.market'),alliance:tr('ops.fx.alliance'),jobs:tr('ops.fx.tender'),
  assets:tr('ops.fx.joint'),ledger:tr('ops.fx.ledger')});
const fxClock=t=>Number.isSafeInteger(t)&&t>0&&t<=1e11?new Date(t*1000).toISOString().slice(0,16).replace('T',' ')+' UTC':'—';
const fxSpan=n=>n%288===0?n/288+tr('ops.map.days'):n%12===0?n/12+' h':n*5+' min';
const fxPlaces=k=>omRouteOk(k)?k.split('|').map(cityName).join(' ↔ '):'—';
const fxRoute=k=>esc(fxPlaces(k));
const fxAmountText=n=>fmt$(Math.round(Number(n)||0));
const fxMe=(v,key)=>v.key===key;
function fxPerson(v,key){
  const i=v.players.findIndex(x=>x.key===key),p=v.players[i];
  if(i===-1)return tr('common.member_fef5');
  const name=FU.hideNames.has(key)?'':maName(p.name);
  return (name||'AS')+' · '+(i+1)+(fxMe(v,key)?' ★':'');
}
const fxActor=(v,key)=>esc(fxPerson(v,key));
const fxAlliance=v=>v.alliances.find(a=>a.members.some(m=>m.key===v.key));
const fxMyPart=(v,a)=>a?.members?.find(m=>m.key===v.key);
const fxActiveItem=(v,x)=>x.from>0&&x.until>v.slot;
const fxPendingItem=(v,x)=>!x.from&&x.deadline>v.slot;
const fxBadge=(v,x)=>fxActiveItem(v,x)?tr('proc.live'):fxPendingItem(v,x)?tr('partners.waiting'):tr('common.closed');
const fxNum=(s,lo=1,hi=100000)=>Number.isSafeInteger(+s)&&+s>=lo&&+s<=hi?+s:NaN;
const fxRow=(title,value)=>`<div class="fx-row"><span>${title}</span><b>${value}</b></div>`;
const fxNote=s=>`<p class="meta">${s}</p>`;
const fxEmpty=()=>fxNote(tr('common.nothing_yet'));
const fxCard=(title,body)=>`<section class="fx-card"><h3>${title}</h3>${body}</section>`;
const fxFields=(...items)=>`<div class="fx-fields">${items.join('')}</div>`;
const fxReference=(v,k)=>v.refs?.[k]||fxRef(k);
const fxRateOk=(v,k,r)=>Number.isSafeInteger(r)&&r>=fxReference(v,k)*.5&&r<=fxReference(v,k)*2;
const fxTerms=()=>[1,12,288,8640,25920].map(n=>[String(n),fxSpan(n)]);
function fxField(d,key,label,value,min=1,max=100000){
  if(d.fields[key]===undefined)d.fields[key]=String(value);
  const text=min===null;
  return `<label><span>${label}</span><input data-fx="${esc(key)}" autocomplete="off" ${text?'type="text" maxlength="36"':
    `type="number" inputmode="numeric" step="1" min="${min}" max="${max}"`} value="${esc(d.fields[key])}"></label>`;
}
function fxPick(d,key,label,rows){
  const f=d.fields;
  if(!rows.some(r=>r[0]===f[key]))f[key]=rows[0]?.[0]??'';
  d.options[key]=rows;
  return `<label><span>${label}</span><select data-chg="fxEdit" data-args="${esc(JSON.stringify({key}))}"${rows.length?'':' disabled'}>
    ${rows.map(([value,title],i)=>`<option value="${i}"${value===f[key]?' selected':''}>${esc(title)}</option>`).join('')}</select></label>`;
}
function fxBtn(d,label,build,disabled=false,cls='sm'){
  const i=d.actions.push({label,build})-1;
  return btn(label,'fxSend',{i,generation:d.generation},cls,disabled||d.busy||!!chFrozen());
}
function fxLobbyEntry(){
  if(!fxLobbyActive())return '';
  const v=fxView(),a=v&&fxAlliance(v);
  return `<div class="fu-box fx-entry">${btn(tr('ops.fx.title'),'fxHall',{},'sun sm')}
    ${v?`<span>${tr('common.offers')} ${v.orders.length} · ${a?esc(maName(a.name)):tr('ops.fx.alliance')}</span>`:fxNote(tr('ops.fx.clock'))}</div>`;
}
function fxLobbyError(reason){
  return ({market_full:tr('ops.fx.market_full'),latency:tr('ops.fx.latency'),sites:tr('ops.fx.sites'),stale:tr('ops.fx.stale'),permission:tr('ops.fx.permission'),same_account:tr('ops.fx.same'),
    conflict:tr('ops.fx.conflict'),funds:tr('ops.policy.cash'),stock:tr('ops.fx.stock'),price:tr('ops.fx.range'),
    version:tr('ops.fx.version'),invalid:tr('ops.fx.invalid'),ranked:tr('ops.fx.ranked')})[reason]||tr('ops.fx.offline');
}
// A reconnect gets one fresh list automatically. Keep the filters but never
// bring back a confirmation or expose the previous connection's orders.
function fxLobbyStatus(){
  const d=fxDesk(),visible=!!$('modalCard').querySelector('.fx-panel');
  if(visible===!!d)return;
  if(FX_DESK){FX_DESK.push=null;FX_DESK.waiting=true;FX_DESK.notice='';}
  fuRender();
}
function fxLobbyReady(){
  if(!FX_DESK?.waiting||FX_DESK!==fxDesk())return;
  FX_DESK.waiting=false;fxLobbyDraw(FX_DESK);
}
function fxLobbyDraw(d,reset=false){
  if(!fuShown()||UI.fu?.v!=='economy'||d!==FX_DESK)return;
  fuRender();
  if(reset)$('modalCard').scrollTop=0;
}
async function fxPost(d,cmd){
  if(d.busy||fxDesk()!==d||cmd.op!=='list'&&chFrozen())return;
  d.busy=true;d.notice='';d.push=null;fxLobbyDraw(d);
  let reply;
  try{reply=await fxRequest(cmd);}catch(_){}
  d.busy=false;
  if(d!==FX_DESK)return;
  if(!reply?.ok){
    d.error=true;d.notice=fxLobbyError(reply?.error);
  }else{
    d.error=false;d.waiting=false;
    if(cmd.op!=='list'){
      d.notice=tr('ops.fx.confirmed');d.page=0;d.editor=false;
      if(['post','tender','venture','found'].includes(cmd.op))d.fields=Object.create(null);
    }
  }
  fxLobbyDraw(d,cmd.op!=='list');
}
function fxReview(v,d){
  const {label,cmd,rev,slot}=d.push;
  const stale=rev!==v.rev||slot!==v.slot;
  let h=fxRow(tr('fedplay.review'),label);
  if(cmd.name)h+=fxRow(tr('common.name'),esc(cmd.name));
  if(cmd.dues!==undefined)h+=fxRow(tr('ops.fx.dues'),fxAmountText(cmd.dues));
  if(cmd.who)h+=fxRow(tr('common.member_fef5'),fxActor(v,cmd.who)+(cmd.role?' · '+fxRole(cmd.role):''));
  if(cmd.k||cmd.c)h+=fxRow(tr('common.route'),cmd.k?fxRoute(cmd.k):hubEscCity(cmd.c));
  const item=v.orders.concat(v.leases,v.jobs,v.assets,v.alliances).find(x=>x.id===cmd.id);
  if(item?.name)h+=fxRow(tr('ops.fx.alliance'),esc(maName(item.name)));
  if(item?.k)h+=fxRow(tr('common.route'),fxRoute(item.k));
  if(item?.seller)h+=fxRow(tr('fedplay.sell'),fxActor(v,item.seller));
  if(cmd.pref)h+=fxRow(tr('common.egress'),PREF[cmd.pref]);
  const g=cmd.g??item?.g;
  if(Number.isFinite(g))h+=fxRow(tr('common.capacity'),fmtG(g));
  if(cmd.rate){
    h+=fxRow(tr('fedplay.per_gbps'),fxAmountText(cmd.rate));
    const term=cmd.term||item?.term||((item?.until-item?.from)/FED_SLOT);
    if(term>0&&cmd.op!=='reprice')h+=fxRow(fxSpan(term),fxAmountText(cmd.rate*g*term/8640));
  }
  if(cmd.op==='venture'){
    const price=cmd.g*(cmd.c?600:fxReference(v,cmd.k)*(cmd.kind==='estate'?2:3));
    h+=fxRow(fxAssetKind(cmd.kind)+' · '+fxSpan(25920),fxAmountText(price))+fxNote(tr('ops.fx.stake'));
  }
  if(cmd.op==='invest'||cmd.op==='divest'){
    const share=item?.parts.find(x=>x.key===v.key);
    if(share)h+=fxRow(share.share+'%',fxAmountText(share.amount));
    if(share&&cmd.op==='divest')h+=fxRow(tr('ops.fx.refund'),fxAmountText(fxRefund(v,item,share)));
  }
  if(cmd.op==='leave'||cmd.op==='disband')h+=fxNote(tr('ops.fx.exit_note'));
  if(cmd.op==='join')h+=fxRow(tr('ops.fx.dues'),fxAmountText(item.dues));
  if(cmd.parts)for(const owner of cmd.parts)h+=fxRow(fxActor(v,owner.key),owner.share+'%');
  const legs=cmd.legs||item?.legs;
  if(legs){
    h+=fxRow(fxSpan(cmd.term||item.term),'≤ '+(cmd.ms||item.ms)+' ms');
    for(const [i,l] of legs.entries()){
      const rate=cmd.op==='reprice'&&i===cmd.leg?cmd.rate:l.rate;
      h+=fxRow(fxRoute(l.k)+' · '+fxActor(v,l.seller),fxAmountText(rate));
      if(l.backup)h+=fxRow(tr('common.backup'),fxActor(v,l.backup));
    }
    h+=fxNote(tr('ops.fx.approval'));
  }
  if(stale)h+=`<p class="why">${tr('ops.fx.stale')}</p>`;
  return fxCard(tr('fedplay.review'),h+`<div class="fx-actions">
    ${btn(tr('world.accept'),'fxConfirm',{generation:d.generation},'pink sm',stale||d.busy||!!chFrozen())}
    ${btn(tr('common.cancel'),'fxNav',{op:'cancel'},'ghost sm')}</div>`);
}
function fxLobbyHtml(){
  const h=fuHead(fuIcon()+' '+tr('title.lobby'),tr('ops.fx.title'),{v:'home'});
  const d=fxDesk();
  if(!d)return h+fxNote(tr('ops.fx.offline'));
  const v=d.waiting?null:fxView();
  d.generation++;d.version=v?.rev;d.time=v?.slot;d.actions=[];d.options=Object.create(null);
  const status=`<div class="fx-status"><span>${v?fxClock(v.slot):tr('ops.fx.clock')}</span>
    ${btn(d.busy?tr('fedui.loading'):tr('world.refresh'),'fxSync',{},'sm ghost',d.busy)}</div>`;
  const tabs=`<nav class="fx-tabs">${Object.entries(fxTabs()).map(([tab,t])=>segB(t,'fxNav',{tab},d.tab===tab)).join('')}</nav>`;
  const note=d.notice?`<p role="status" class="${d.error?'why':'note'}">${esc(d.notice)}</p>`:'';
  let page='';
  if(v){
    if(d.push)page=fxReview(v,d);
    else if(d.tab==='market')page=fxMarketPage(v,d);
    else if(d.tab==='alliance')page=fxMembersPage(v,d);
    else if(d.tab==='jobs')page=fxJobsPage(v,d);
    else if(d.tab==='assets')page=fxAssetsPage(v,d);
    else page=fxLedgerPage(v,d);
  }
  return h+`<div class="fx-panel">${status}${tabs}${fxNote(tr('ops.fx.clock'))}${note}${page}</div>`;
}
document.addEventListener('input',e=>{
  const el=e.target;
  if(el.dataset?.fx&&UI.fu?.v==='economy'&&FX_DESK&&el.closest('.fx-panel')){
    FX_DESK.fields[el.dataset.fx]=el.value;
  }
});
Object.assign(ACT,{
  fxHall:()=>{
    const d=fxDesk();if(!d)return;
    UI.fu={v:'economy'};d.notice='';d.push=null;fuRender();
    return fxPost(d,{op:'list'});
  },
  fxSync:()=>{const d=fxDesk();if(d&&UI.fu?.v==='economy')return fxPost(d,{op:'list'});},
  fxNav:({tab,op,delta,k})=>{
    const d=fxDesk();if(!d||d.busy||UI.fu?.v!=='economy')return;
    d.notice='';d.push=null;
    if(tab&&own(fxTabs(),tab)){d.tab=tab;d.page=0;d.editor=false;}
    if(op==='build')d.editor=!d.editor;
    if(op==='page')d.page=Math.max(0,d.page+(delta===1?1:-1));
    if(op==='section'&&['buy','sell','rent'].includes(k)){d.section=k;d.page=0;}
    if(op==='legs'||op==='owners')d[op]=clamp(d[op]+(delta===1?1:-1),2,4);
    if(op==='reset'){d.fields=Object.create(null);d.page=0;}
    fxLobbyDraw(d,!!tab||op==='page');
  },
  fxEdit:({key,v})=>{
    const d=fxDesk(),row=d?.options?.[key]?.[v];
    if(!Array.isArray(row)||d.busy||UI.fu?.v!=='economy')return;
    d.fields[key]=row[0];d.notice='';d.page=0;d.push=null;
    fxLobbyDraw(d);
  },
  fxSend:({i,generation})=>{
    const d=fxDesk(),v=d&&fxView(),a=d?.actions[i];
    if(!a||!v||d.busy||chFrozen()||generation!==d.generation||UI.fu?.v!=='economy')return;
    if(d.version!==v.rev||d.time!==v.slot){d.error=true;d.notice=tr('ops.fx.stale');fxLobbyDraw(d,true);return;}
    const cmd=a.build();
    if(!cmd||cmd.error){d.error=true;d.notice=fxLobbyError(cmd?.error||'invalid');}
    else{d.notice='';d.push={cmd,label:a.label,slot:v.slot,rev:v.rev};}
    fxLobbyDraw(d,true);
  },
  fxConfirm:({generation})=>{
    const d=fxDesk(),q=d?.push,v=d&&fxView();
    if(!q||!v||generation!==d.generation||d.busy||chFrozen()||UI.fu?.v!=='economy')return;
    if(q.rev!==v.rev||q.slot!==v.slot){fxLobbyDraw(d);return;}
    return fxPost(d,q.cmd);
  }
});
