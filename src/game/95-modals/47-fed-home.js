/* ================= MULTIPLAYER: the sheets =================
   The interface of the federation core (60-features/8x-fed-*.js, docs/FEDERATION-CLIENT.md): joining, the multiplayer
   settings, the quiet status dot, the leaderboards (48-fed-boards.js) and the looking glass with the operator panel
   (49-fed-glass.js). Every sheet is a modal, so on phones it is a bottom sheet. Nothing here runs in the game loop:
   sheets load what they show from the browser's cache when they open, and the core's events refresh them.
   Without WebCrypto Ed25519 nothing about multiplayer is shown at all. Names other people typed (networks, servers)
   are always escaped as text. */
// Data the open sheet shows (memory only); UI.fu is which sheet and its choices.
const FU={can:null,canP:null,srvs:[],gossip:[],netRanked:false,nets:new Map(),votes:[],opKey:null,shun:null,asn:null,chain:null,slice:null,facets:null,hideNames:new Set(),busy:false,loading:null,loadNext:null,msg:null,netInfo:null};
// Sheets that work with no game open (from the title screen's Settings).
const FU_NOS=['fuOpen','fuClose','fuQ','fuFilt','fuOpKeyGo','fuOpKeyDel','fuOpSign','fuOpHide','fuOpShun','fuJoinTyped','fuJoin','fuSiteLogin','fuUnbind','fpInviteUse','fpInviteDismiss'];
const FU_14D=14*86400;
// The page's own invite link (#join=<node URL>): taken out of the address bar at once, like a transfer link.
const FU_INVITE=(()=>{try{const h=location.hash||'';if(!h.startsWith('#join='))return null;
  const u=fpInviteRead();history.replaceState(null,'',location.pathname+location.search);return u;}catch(e){return null;}})();

/* ---------- small helpers ---------- */
// Multiplayer is offered only where the browser has Ed25519; asked once, the first time a sheet or menu wants to know.
function fuCan(){if(S&&S.fed&&S.fed.on)return true;if(FU.can===null&&!FU.canP)FU.canP=fedCan().then(v=>{FU.can=!!v;refreshSettings();fsPaint();},()=>{FU.can=false;});return FU.can===true;}
const fuShown=()=>!$('modal').hidden&&!!$('modalCard').querySelector('.fedui');
const fuShort=k=>typeof k==='string'?k.slice(0,6)+'…'+k.slice(-4):'';
const fuNow=()=>FED.now();
// A time the player reads: the clock for today, the date and clock otherwise.
function fuWhen(t){if(!Number.isFinite(t))return '—';const d=new Date(t*1000),n=new Date(fuNow()*1000);
  try{return d.toDateString()===n.toDateString()?d.toLocaleTimeString(LANG,{hour:'2-digit',minute:'2-digit'}):d.toLocaleString(LANG,{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'});}
  catch(e){return d.toISOString().slice(0,16).replace('T',' ');}}
const fuDate=day=>{try{return new Date(day*86400000).toLocaleDateString(LANG,{year:'numeric',month:'short',day:'numeric'});}catch(e){return String(day);}};
const fuHead=(eyebrow,title,back)=>`<div style="display:flex;align-items:center;gap:8px">${back?`<button class="x fu-back" data-act="${back.act||'fuOpen'}" data-args="${esc(JSON.stringify(back.act?{}:back))}" aria-label="${tr('common.back')}">‹</button>`:''}<div class="grow" style="min-width:0">${eyebrow?`<div class="eyebrow">${eyebrow}</div>`:''}<h2 style="font-size:24px">${title}</h2></div><button class="x" data-act="fuClose" aria-label="${tr('common.close')}">×</button></div>`;
// Multimode's own icon: an orange tube in the logo's style (orange like OM1/OM2 multimode fiber jackets). A constant.
const FU_ICON='<svg class="mm-ico" viewBox="0 0 32 32" aria-hidden="true" focusable="false"><path d="M5 26V20C5 13 10 9 17 9H23" fill="none" stroke="#1E2640" stroke-width="9" stroke-linecap="round"/><path d="M5 26V20C5 13 10 9 17 9H23" fill="none" stroke="#FF8C2E" stroke-width="5" stroke-linecap="round"/><circle cx="25" cy="9" r="4.6" fill="#C9541A" stroke="#1E2640" stroke-width="2.2"/><circle cx="5" cy="21" r="1.4" fill="#fff"/><circle cx="14.5" cy="9.4" r="1.4" fill="#fff"/></svg>';
const fuIcon=()=>FU_ICON;
const fuAi=()=>`<span class="fu-bot" role="img" aria-label="${tr('fedui.ai_player')}" title="${tr('fedui.ai_player')}">🤖</span>`;
// A network's name as others see it: as typed (escaped), or only its ASN where a server hides the name.
function fuName(key){const a=FU.nets.get(key),b=a&&a.rec&&a.rec.body;if(!b)return esc(fuShort(key));if(FU.hideNames.has(key))return 'AS'+b.asn;return esc(fedSafeName(b.name));}
// The key's short fingerprint, next to an ASN wherever who is who matters (an ASN alone can be ground out).
// This helper returns markup. Only the six hex digits and the escaped tooltip belong inside it.
const fuFp=k=>{const x=fedFp(k);return x?`<span class="fu-fp" title="${esc(tr('fedui.key_fingerprint'))}">#${x}</span>`:'';};
/* Networks whose names read alike (fedLook): those this browser knows, the rows of the board shown, and this player's
   own. Worked out again only when one of them changed. */
function fuLookNets(){const f=S&&S.fed,sl=FU.slice,me=f&&f.key?f.key.pub:'',nm=S?S.name:'';
  const c=FU.lookN;if(c&&c.nets===FU.nets&&c.sl===sl&&c.me===me&&c.nm===nm)return c.set;
  const l=[...FU.nets.values()].filter(n=>n.rec&&n.rec.body&&!FU.hideNames.has(n.key)).map(n=>[n.key,n.rec.body.name]);
  if(sl&&Array.isArray(sl.rows))for(const r of sl.rows)if(r.name&&!FU.nets.has(r.key))l.push([r.key,r.name]);if(me&&nm)l.push([me,nm]);
  const set=fedLookDups(l);FU.lookN={nets:FU.nets,sl,me,nm,set};return set;}
const fuLookTag=k=>fuLookNets().has(k)?` <span class="fu-tag look">${tr('fedui.same_name_as_another_network')}</span>`:'';
// A server only heard of whose name reads like another known server's: says which (the registry's first).
function fuSrvLook(s,srvs=FU.srvs){if(!s||s.source==='registry')return '';const f=fedLook(s.name);if(!f)return '';
  const o=srvs.filter(x=>x.id!==s.id&&fedLook(x.name)===f).sort((a,b)=>(a.source==='registry'?0:1)-(b.source==='registry'?0:1))[0];
  return o?` <span class="fu-tag look">${tr('fedui.same_name_as_server',{server:esc(o.name)})}</span>`:'';}
const fuSrvName=id=>{const s=FU.srvs.find(x=>x.id===id);return s?esc(s.name):esc(fuShort(id));};
// The server a joined node URL belongs to (from the status, or the catalog's node lists).
function fuSrvOf(url){const st=FED.st[url];if(st&&st.server)return FU.srvs.find(x=>x.id===st.server)||{id:st.server,name:fuShort(st.server),nodes:[],operators:[],source:'gossip'};
  return FU.srvs.find(s=>(s.nodes||[]).some(n=>n.url===url))||null;}
// Server ids of the joined servers, known now or from the catalog (the boards are cached per server, also offline).
function fuSrvIds(){const f=S&&S.fed;if(!f)return [];return [...new Set(f.servers.map(u=>{const s=fuSrvOf(u);return s&&s.id;}).filter(Boolean))];}
function fuWhyMode(){if(!S||!UI.started)return tr('fedui.open_a_normal_network_first');if(S.lost)return tr('fedui.this_network_s_game_is_over');
  if(challengeModsOn(S)){const modes=GAME_MODS.filter(modeOn).map(id=>GAME_MOD_NAME[id]).join(', ');return tr('fedui.challenge_modes_are_played_alone',{modes});}
  const m=fedMode(S);return m==='sandbox'||m==='open_gates'?tr('fedui.sandbox_and_open_gates_networks_play'):tr('fedui.puzzles_scenarios_and_the_weekly_challenge');}
const fuPolicy=s=>s.sync==='open'?tr('fedui.policy_open'):s.sync==='selective'?tr('fedui.policy_selective'):s.sync==='standalone'?tr('fedui.policy_standalone'):tr('fedui.policy_unknown');
const fuErrText=code=>({rank_blocked:tr('mpentry.rank_blocked'),rank_exclusive:tr('mpentry.rank_exclusive'),rank_retry:tr('mpentry.rank_retry'),mode:fuWhyMode(),url:tr('fedui.that_is_not_a_server_address'),full:tr('fedui.you_are_on_four_servers_already'),crypto:tr('fedui.this_browser_cannot_sign'),
  offline:tr('fedui.not_connected_to_this_server_now'),timeout:tr('fedui.the_server_did_not_answer_in'),no_key:tr('fedui.no_operator_key_on_this_device'),
  not_operator:tr('fedui.the_server_says_this_key_is'),no_majority:tr('fedui.needs_more_operators_signatures'),too_many:tr('fedui.report_enough_for_today')}[code]||(fedCodeKnown(code)?tr('fedui.the_server_said_no_code',{code:esc(code)}):tr('fedui.the_server_said_no')));
// An error code in the operator panel: as it is when this game knows it, else as an unknown error.
const fuCode=x=>fedCodeKnown(x)?`<span class="mono">${esc(x)}</span>`:tr('fedui.unknown_error');
// Queued actions (offers and answers) say they are queued; stats and announcements are not the player's actions.
const fuQueued=()=>S&&S.fed?S.fed.out.filter(r=>r.kind!=='stats'&&r.kind!=='announce').length:0;

/* ---------- the status dot: quiet, never a modal or a red toast ---------- */
function fuStatusText(st=fedStatus()){
  if(st.state==='connected')return tr('fedui.connected');if(st.state==='connecting')return tr('fedui.connecting');
  if(st.state==='offline')return st.since?tr('fedui.offline_since_time',{time:fuWhen(st.since)}):tr('fedui.offline');return tr('fedui.not_joined');}
function fuDot(){fuRankChip();const el=$('hFed');if(!el)return;const st=fedStatus(),on=st.state!=='off'&&!!(S&&S.fed&&S.fed.on);el.hidden=!on;if(!on)return;
  el.className='fed-dot '+st.state;const q=fuQueued(),t=tr('fedui.multiplayer')+': '+fuStatusText(st)+(q&&st.state!=='connected'?' · '+trn('fedui.n_actions_queued',q):'');
  el.title=t;el.setAttribute('aria-label',t);}
// When this network last reached a server (per device, outside the save): for the one suggestion after 14 days.
function fuSeen(pub,patch){let m={};try{m=JSON.parse(localStorage.getItem('sot-fed-seen')||'{}')||{};}catch(e){}
  const o=m[pub]&&typeof m[pub]==='object'?m[pub]:{t:0,told:0};if(!patch)return o;m[pub]={...o,...patch};
  try{localStorage.setItem('sot-fed-seen',JSON.stringify(m));}catch(e){}return m[pub];}
// Unreachable for 14 days (counted from the last connection, or from joining): one gentle suggestion, then quiet.
function fuLongGone(){const f=S&&S.fed;if(!f||!f.on||!f.key||fedStatus().state==='connected')return false;const o=fuSeen(f.key.pub),from=o&&o.t?o.t:f.joined*86400;
  return !!from&&fuNow()-from>=FU_14D;}
function fuOnStatus(st){
  if(FU.msg?.joinedUrl&&FED.st[FU.msg.joinedUrl]?.state!=='connected')FU.msg=null;
  const connected=(st.servers||[]).filter(s=>s.state==='connected').map(s=>s.url);
  const fresh=connected.filter(url=>!FU.connected?.includes(url));
  if(fresh.length)fuUrls('sot-fed-recent',[...fresh,...fuUrls('sot-fed-recent')]);
  FU.connected=connected;
  fuCheckJoin();fuDot();const f=S&&S.fed;if(f&&f.key&&st.state==='connected')fuSeen(f.key.pub,{t:fuNow(),told:0});
  if(fuLongGone()&&!fuSeen(f.key.pub).told){fuSeen(f.key.pub,{told:1});
    toast(tr('fedui.your_server_has_not_answered_for'),'',[{l:tr('fedui.see_other_servers'),act:'fuOpen',args:{v:'join'}}]);}
  if(fuShown()&&UI.fu?.v==='economy')fxLobbyStatus();
  if(fuShown()&&['home','join','boards','server'].includes(UI.fu&&UI.fu.v))fuRender();}
// After boot: listen (memory only: no socket, no timer), and an invite link opens the join sheet.
function fuBoot(){fuCan();// the capability check is async: start it now, so the menu has its tile from the first look
  fedOn('fxready',fxLobbyReady);fedOn('status',fuOnStatus);fedOn('catalog',()=>{if(fuShown())fuLoad();});fedOn('excluded',()=>{if(fuShown())fuLoad();});fedOn('mute',()=>{if(fuShown())fuRender();});
  fedOn('board',()=>{if(fuShown()&&UI.fu.v==='boards')fuLoad();});fedOn('update',()=>{if(fuShown()&&UI.fu.v==='server')fuRender();});fuRankBoot();fuDot();
  if(FU_INVITE){UI.fedInvite=FU_INVITE;if(S&&UI.started&&fedEligible())ACT.fuOpen({v:'join'});}}
/* The title screen mentions a waiting invite in one line (it is drawn before fuBoot, so the link itself counts until
   then); a new game started from it opens the join sheet once its charter is signed (fuInviteGo). */
const fuInv=()=>UI.fedInvite!==undefined?UI.fedInvite:FU_INVITE;
const fuInviteNote=()=>fuInv()&&!(S&&UI.started)?`<p class="note fu-invite">${fuIcon()} ${tr('fedui.you_were_invited_to_server',{url:`<b>${esc(fuInv())}</b>`})}</p>`:'';
// A game started with the title's switch shown joins its pick (47-fed-start.js), or, switched off, opens nothing.
function fuInviteGo(){const g=UI.fedGo;if(g&&g.s===S){UI.fedGo=null;if(!g.url||!fedEligible()||S.fed?.on)return;
    if(!g.approval)return fsJoin(g.url);
    if(fedIsSiteUrl(g.url)&&(!cloudCurrent(g.approval)||!CLOUD.user))return fuAskJoin(g.url);
    UI.fu={v:'confirm',url:g.url,slot:UI.slot,account:CLOUD.user?.id};return fuConnect(g.url);
  }
  if(UI.fedInvite&&S&&UI.started&&fedEligible()&&!(S.fed&&S.fed.on))ACT.fuOpen({v:'join'});}
// A line in Settings, and a tile in the network menu, only where multiplayer can work.
function fuSettingsRow(){if(!fuCan())return '';const f=S&&S.fed,st=f&&f.on?fuStatusText():tr('fedui.not_joined');
  return `<h3 class="sub4">${fuIcon()} ${tr('fedui.multiplayer')}</h3><div class="setline"><span class="fu-st">${st}</span>${btn(tr('fedui.open_multiplayer'),'fuOpen',{v:'home'},'ghost sm')}</div><p class="meta" style="margin:0 0 6px">${tr('fedui.join_a_server_to_meet_other')}</p>`;}
// A joined save also gets the leaderboards, next to Multimode.
const fuMenuTile=()=>fuCan()?[[fuIcon(),tr('fedui.multiplayer'),'fuOpen'],...(fuRankOn()?[['🏆',tr('fedui.leaderboards'),'fuBoards']]:[])]:[];

/* ---------- loading what a sheet shows, then drawing it ---------- */
/* Loads run one after another: events (status, catalog, board) and buttons ask for loads that overlap, and an older
   one finishing last would draw what it read before the newer one (an empty catalog, no operator key). A request while
   one runs queues a single next load, which reads everything afresh. */
function fuLoad(){if(FU.loadNext)return FU.loadNext;
  const p=FU.loadNext=(FU.loading||Promise.resolve()).then(()=>{FU.loadNext=null;return fuLoadRun();}).finally(()=>{if(FU.loading===p)FU.loading=null;});FU.loading=p;return p;}
async function fuLoadRun(){const v=UI.fu&&UI.fu.v;if(!v)return;
  try{FU.srvs=await fedServers();FU.opKey=await fedOpKey();
    if(v==='glass'||v==='server'||v==='net'||v==='home'||v==='join'||v==='boards'||v==='filters'||v==='report'){FU.gossip=(await fedGet('kv','gossip'))||[];FU.votes=FU.opKey?(await fedGet('kv','votes'))||[]:(await fedVotesTidy(),[]);
      const ranked=!!S?.fed?.ranked,nets=await fedNetworks(fuNow(),ranked);
      if(ranked!==!!S?.fed?.ranked)return;
      FU.netRanked=ranked;FU.nets=new Map(nets.map(n=>[n.key,n]));FU.hideNames=new Set();FU.excl=new Set(await fedShunned());
      // Names are hidden only as the servers this save joined ask: any other server's list is not this player's.
      for(const id of fuSrvIds()){const h=await fedHides(id,FU.srvs);if(h)for(const k of h.rec.body.names)FU.hideNames.add(k);}}
    if(v==='home'){const f=S&&S.fed;FU.shun=f&&f.key?await fedExclInfo(f.key.pub):null;FU.asn=f&&f.key?await fedAsn(f.key.pub):null;}
    if(CLOUD.user){
      if(v==='confirm')await fuFetchQuota(UI.fu?.url);
      if(v==='bindings')await fuFetchQuota(UI.fu?.bindingUrl);
      if(v==='home'||v==='join')await Promise.all(fuRoomUrls().map(fuFetchQuota));
    }
    if(v==='glass'||v==='server'||v==='join')await fuGlassLoad();
    if(v==='server'&&UI.fu?.id&&FU.opKey&&fuOpOf(UI.fu.id)){await fuOpReportsLoad(UI.fu.id);FU.chain=await fedOpChain(UI.fu.id);}
    if(v==='report'&&UI.fu?.key)await fuRepLoad(UI.fu.key);
    if(v==='net'&&UI.fu?.key)await fuNetLoad(UI.fu.key);
    if(v==='boards'||v==='filters')await fuBoardsLoad();}
  catch(e){console.error('[tubes] multiplayer sheet',e);}
  if(UI.fu&&UI.fu.v===v&&fuShown())fuRender();}
function fuRender(){if(!UI.fu)return;
  if(FU.netRanked!==!!S?.fed?.ranked)Object.assign(FU,{netRanked:!!S?.fed?.ranked,nets:new Map(),netInfo:null});
  const h=`<div class="fedui" data-fu="${UI.fu.v}">${fuHtml()}</div>`;
  const card=$('modalCard'),prev=fuShown()&&card.querySelector('.fedui').dataset.fu;
  if(prev)morph(card,h);else openModal(h);
  if(prev!==UI.fu.v){card.scrollTop=0;nameModal();}
  if(UI.fu.v==='net')fnmDraw();}
function fuHtml(){const v=UI.fu.v;
  if(v==='economy')return fxLobbyHtml();
  if(['pause','paused','blocked','saves'].includes(v))return fuEntryHtml(v);
  if(v==='invite')return fpInviteSheet();
  if(v==='contracts')return fpContractsSheet();
  if(v==='bindings')return fuMyNetsHtml();
  if(v==='confirm')return fuJoinConfirm();
  if(v==='join')return fuJoinHtml();if(v==='move')return fuMoveHtml();if(v==='quit')return fuQuitHtml();if(v==='opkey')return fuOpKeyHtml();
  if(v==='boards')return fuBoardsHtml();if(v==='filters')return fuFiltersHtml();if(v==='glass')return fuGlassHtml();
  if(v==='server')return fuServerHtml();if(v==='net')return fuNetHtml();if(v==='report')return fuRepHtml();return fuHomeHtml();}
const fuMsg=()=>FU.msg?`<p class="${FU.msg.bad?'why':'note'} fu-msg" role="status">${FU.msg.html}</p>`:'';

/* ---------- the multiplayer sheet (settings) ---------- */
/* The Multimode sheet. Joined, it says where you stand first: the rank, what waits for your answer (one Accept and one
   Decline per request, its terms on a tap) and what waits for theirs, the servers and their state. Settings, privacy
   and devices fold behind one button; the long explanations are for players who have not joined yet. */
const fuOpenK=k=>!!(UI.fu&&UI.fu.o&&UI.fu.o[k]);
const fuFoldBtn=(k,label,n)=>{const o=fuOpenK(k);return `<button class="fu-fold${o?' on':''}" data-act="fuFold" data-args="${esc(JSON.stringify({k}))}" aria-expanded="${o}"><span class="psa" aria-hidden="true">${o?'▾':'▸'}</span><span class="grow">${label}</span>${n?`<span class="fu-cnt2 num">${n}</span>`:''}</button>`;};
const fuHasRanked=()=>!!(FED_SITE.info?.ranked||S?.fed?.ranked||FU.srvs.some(s=>s.nodes?.some(n=>fedIsRankedUrl(n.url))));
const fuRoomUrls=()=>fuHasRanked()?[fedSiteUrl(),fedRankedUrl()]:[fedSiteUrl()];
const fuRoomName=url=>fedIsRankedUrl(url)?tr('mpentry.ranked'):tr('mpentry.casual');
function fuAccount(url){
  const store=fuQuotaStore(url);
  return CLOUD.user&&store.owner===CLOUD.user?store.myNets:null;
}
function fuSlotMax(url=fedSiteUrl()){return Number(fuAccount(url)?.maxNetsPerUser||fedSiteInfoFor(url)?.maxNetsPerUser||(fedIsRankedUrl(url)?1:5));}
function fuFullText(url){return fedIsRankedUrl(url)?tr('mpentry.rank_full'):tr('fedui.site_limit',{max:fuSlotMax(url)});}
function fuSlotsFull(fresh=false,url){
  const m=fuAccount(url);
  return !!m&&m.activeCount>=fuSlotMax(url)&&(fresh||!m.networks?.some(n=>n.active&&n.pubKey===S?.fed?.key?.pub));
}
const fuCutText=(cut,url)=>cut==='banned'?tr('fedui.cut_banned'):cut==='login_required'?tr('fedui.cut_login_required'):cut==='max_nets'?tr('fedui.cut_max_nets',{max:fuSlotMax(url)}):cut==='key_taken'?tr('fedui.cut_key_taken'):cut==='paused'||cut==='unbound'?tr('fedui.site_paused'):tr('fedui.cut_outdated');
const fuAllQuotas=back=>fuRoomUrls().map(url=>fuQuota(back,url)).join('');
function fuQuota(back,url){
  const mn=fuAccount(url),store=fuQuotaStore(url);if(!CLOUD.user||!mn&&!(CLOUD.user===store.owner&&store.accountError))return '';
  const count=Number(mn?.activeCount||0),max=fuSlotMax(url),ranked=fedIsRankedUrl(url);
  return `<div class="fu-quota"><div class="grow fu-txt"><b>${ranked||fuHasRanked()?fuRoomName(url)+' · ':''}${mn?tr('fedui.site_my_nets_title',{cur:count,max}):tr('fedui.site_unavailable')}</b>
    ${mn?`<div class="fu-meter" aria-hidden="true"><i style="width:${Math.min(100,100*count/max)}%"></i></div>`:''}</div>
    ${btn(tr('fedui.site_manage'),'fuOpen',{v:'bindings',back,ranked},'ghost sm')}</div>`;
}
function fuMyNetsHtml(){
  const url=UI.fu.bindingUrl,ranked=fedIsRankedUrl(url),store=fuQuotaStore(url),mn=fuAccount(url),back=UI.fu.back||'home';
  let h=fuHead(fuIcon()+' '+fuRoomName(url),tr('fedui.site_manage'),{v:back})+fuMsg();
  if(!mn)return h+`<p class="meta">${store.accountError?tr('fedui.site_unavailable'):tr('fedui.connecting')}</p>`+
    (store.accountError?btn(tr('fedui.site_retry'),'fuOpen',{v:'bindings',back,ranked},'ghost sm'):'');
  const me=S?.fed?.key?.pub,max=fuSlotMax(url);
  const rows=(mn.networks||[]).map(n=>{
    const cur=me&&n.pubKey===me,asking=UI.fu.release===n.pubKey,local=n.active&&fuBoundSlot(n.pubKey,url);
    return `<div class="fu-net-slot${asking?' asking':''}"><div class="fu-item"><span class="fed-dot ${n.online?'connected':'offline'}" aria-hidden="true"></span>
      <div class="grow fu-txt"><b>${esc(n.netName||('AS'+n.asn))}${cur?` <span class="fu-tag on">${tr('fedui.site_current_save')}</span>`:''}${n.excluded?` <span class="fu-tag look">${tr('fedui.site_excluded_tag')}</span>`:''}</b>
      <span class="meta mono">AS${Number(n.asn||0)} · ${esc(fuShort(n.pubKey))} · ${!n.active?tr('fedui.site_unbound_tag'):n.online?tr('fedui.connected'):tr('fedui.offline')}</span></div>
      ${local&&!asking?btn(tr('mpentry.resume'),'fuUseSlot',{pubKey:n.pubKey},'sm',FU.busy):''}
      ${n.active&&!asking?btn(tr('fedui.site_unbind_btn'),'fuUnbind',{pubKey:n.pubKey},'ghost sm',FU.busy):''}</div>
      ${asking?`<p class="meta"><b>${esc(n.netName||'AS'+n.asn)}</b> · ${tr('fedui.site_unbind_confirm')} ${tr('mpentry.unbind')} ${tr('fedui.site_release_note')}</p><div class="btns">${btn(tr('fedui.site_unbind_btn'),'fuUnbind',{pubKey:n.pubKey},'red sm',FU.busy)}${btn(tr('common.cancel'),'fuUnbind',{cancel:true},'ghost sm',FU.busy)}</div>`:''}</div>`;
  }).join('');
  return h+`<h3 class="sub4">${tr('fedui.site_my_nets_title',{cur:Number(mn.activeCount||0),max})}</h3><p class="meta">${tr('fedui.site_my_nets_desc',{max})}</p>
    ${rows?`<div class="fu-list">${rows}</div>`:`<p class="meta">${tr('fedui.site_my_nets_empty')}</p>`}
    <div class="btns">${btn(tr('common.back'),'fuOpen',{v:back},'ghost',FU.busy)}</div>`;
}
function fuWaitHtml(url){
  const st=FED.st[url],name=fuSrvOf(url)?.name||url;
  return fuHead(fuIcon()+' '+tr('title.lobby'),st?.state==='offline'?tr('fedui.offline'):tr('fedui.site_pending'))+
    `<div class="fu-site-panel" role="status"><b>${esc(S.name)}</b><p class="fu-status"><span class="fed-dot ${st?.state||'connecting'}" aria-hidden="true"></span>${esc(name)}</p>
     <p class="meta">${st?.cut?fuCutText(st.cut,url):fuStatusText(st)}</p></div>
     <div class="btns">${st?.state==='offline'?btn(tr('common.try_again'),'fuRetry',{url},'pink'):''}
      ${btn(tr('mpentry.cancel_attempt'),'fuLeave',{url},'ghost big')}
      ${btn(tr('mpentry.map'),'fuClose',{},'ghost')}</div>
     ${fuQueued()?`<p class="note">${trn('fedui.n_actions_queued_they_go_out',fuQueued())}</p>`:''}`;
}
function fuHomeHtml(){const f=S&&S.fed,ok=S&&UI.started&&fedEligible(),on=!!(f&&f.on),st=fedStatus(),play=ok&&on&&!!f.key;
  const j=FU.attempt;
  if(j&&j.game===S&&j.slot===UI.slot&&FED.st[j.url]&&!FED.st[j.url].cut)return fuWaitHtml(j.url);
  let h=fuHead(fuIcon()+' '+tr('fedui.multiplayer'),tr('title.lobby'))+hubBackButton('lobby');
  if(ok&&opsOn()&&hubUnlocked('alliance'))h+=btn(hubSections().alliance,'hubJump',{to:'hub',tab:'alliance'},'ghost sm');
  if(!play)h+=`<p class="tagline">${tr('fedui.other_players_networks_become_places_to')}</p>`;h+=fuMsg();
  if(!ok)h+=`<p class="note fu-why">${fuWhyMode()}</p>`+(S&&UI.started?btn(tr('mpentry.options'),'fuOpen',{v:'blocked'},'pink'):'');
  // Excluded by the federation: why, and that solo play goes on.
  // Banned by the authority (§11.5): said first, with its reason; the shun box is then not needed.
  if(on&&FU.shun&&FU.shun.banned)h+=`<div class="fu-box bad"><b>${tr('fedui.seriesoftubes_banned_your_network')}</b><ul class="fu-reasons"><li>${fuReason(FU.shun.banned)}</li></ul><p class="meta">${tr('fedui.your_game_plays_on_as_always')}</p></div>`;
  else if(on&&FU.shun&&FU.shun.shunned)h+=`<div class="fu-box bad"><b>${tr('fedui.the_federation_excluded_your_network')}</b><p class="meta">${FU.shun.reasons.length?tr('fedui.enough_servers_voted_to_shun_it'):tr('fedui.enough_servers_voted_to_exclude_it')}</p>${FU.shun.reasons.length?`<ul class="fu-reasons">${FU.shun.reasons.map(r=>`<li>${fuReason(r)}</li>`).join('')}</ul>`:''}${FU.shun.servers&&FU.shun.servers.length?`<p class="meta">${tr('fedui.listed_by_servers',{servers:[...new Set(FU.shun.servers.map(x=>FU.srvs.some(s=>s.id===x.srv)?fuSrvName(x.srv):esc(fedUrlHost(x.url))))].join(', ')})}</p>`:''}<p class="meta">${tr('fedui.your_game_plays_on_as_always')}</p></div>`;
  // Where you stand: connected or not, as whom, what is queued meanwhile.
  if(on){const q=fuQueued();h+=`<div class="fu-where"><div class="fu-status ${st.state}"><span class="fed-dot ${st.state}" aria-hidden="true"></span><span>${fuStatusText(st)}</span></div>`;
    if(f.key)h+=fpSession(f,st)+`<p class="meta fu-id">${tr('fedui.you_are_asn_to_everyone',{asn:FU.asn?'AS'+FU.asn:'AS…',name:esc(S.name)})}</p>`;
    if(q&&st.state!=='connected')h+=`<p class="note">${trn('fedui.n_actions_queued_they_go_out',q)}</p>`;
    else if(st.state==='offline')h+=`<p class="meta">${tr('fedui.your_game_plays_on_as_always')}</p>`;
    if(fuLongGone())h+=`<div class="fu-box"><p>${tr('fedui.your_server_has_not_answered_for')}</p>${btn(tr('fedui.see_other_servers'),'fuOpen',{v:'join'},'ghost sm')}</div>`;
    h+='</div>';}
  if(!on&&ok){
    h+=fuSaveBadge();
    if(f?.pausedAt)h+=fuPausedHtml()+`<p class="meta">${tr('coop.cutoff',{time:new Date(f.pausedAt*1000).toISOString().slice(0,16).replace('T',' ')+' UTC'})}</p>`+fpWeek();
  }
  if(play)h+=fxLobbyEntry();
  if(!on)h+=fuAllQuotas('home');
  // Joined: the leaderboards come first, as a card with this network's rank.
  if(ok&&on){const m=fuMyRank();h+=`<button class="plug fu-lb" data-act="fuOpen" data-args='{"v":"boards"}'><span class="pi" aria-hidden="true">🏆</span><span class="grow"><b>${tr('fedui.leaderboards')}</b><span class="meta">${m?'#'+m.rank+' · ':''}${fuBoardName(fuDefQ().board)}</span></span><span class="go" aria-hidden="true">›</span></button>`;}
  if(play){
    if(st.state!=='connected')h+=fuRecoveryHtml();
    h+=fpHomeHub(f,st);
  }
  // Requests keep their reading order during player-to-player review.
  if(play)h+=fpWaiting();
  // Then who is worth peering with (89-fedplay-suggest.js): the nudge towards working with other players.
  if(play)h+=fedSuggestHtml()+`<div class="btns">${btn(tr('pm.title'),'pmOpen',{f:'fed'},'ghost sm')}</div>`;
  // Exchanges other players run, and where founding one would gather players (89-fedplay-ix.js).
  if(play)h+=fedIxListHtml(FU.nets)+fedFoundHtml();
  if(on)h+=fuAllQuotas('home');
  // Joined servers: one line each.
  if(f&&f.servers.length){h+=`<h3 class="sub4">${tr('fedui.your_servers')}</h3><div class="fu-list">${f.servers.map(u=>{const s=fuSrvOf(u),x=FED.st[u],xs=x?x.state:'offline';
      const needLogin=x&&x.cut==='login_required'&&xs==='offline';
      const retry=fedIsSiteUrl(u)&&['paused','unbound','max_nets'].includes(x?.cut);
      return `<div class="fu-item"><span class="fed-dot ${xs}" aria-hidden="true"></span><div class="grow fu-txt"><b>${s?esc(s.name):esc(u)}</b><span class="meta">${x&&x.cut&&xs==='offline'?fuCutText(x.cut,u):fuStatusText({state:xs==='waiting'||xs==='idle'?'offline':xs,since:x&&xs==='offline'?x.since:null})}${s?' · '+fuPolShort(s):''}</span></div>${needLogin?btn(tr('cloud.login_submit'),'fuSiteLogin',{},'pink sm'):retry?btn(tr('fedui.join'),'fuJoin',{url:u},'pink sm',FU.busy):''}${btn(tr('fedui.leave'),'fuLeave',{url:u},'ghost sm')}</div>`;}).join('')}</div>`;}
  if(ok&&!f?.ranked){const full=f&&f.servers.length>=FED_MAX_SERVERS;h+=`<div class="btns">${btn(f&&f.servers.length?tr('fedui.join_another_server'):tr('fedui.join_a_server'),'fuOpen',{v:'join'},f&&f.servers.length?'ghost':'pink',full)}${btn(tr('fedui.looking_glass'),'fuOpen',{v:'glass'},'ghost')}</div>`;
    if(full)h+=`<p class="meta">${tr('fedui.you_are_on_four_servers_already')}</p>`;}
  else h+=`<div class="btns">${btn(tr('fedui.looking_glass'),'fuOpen',{v:'glass'},'ghost')}</div>`;
  h+=`<div class="btns fu-info">${btn(tr('mphelp.how_multiplayer_works'),'helpMp',{from:'fed'},'ghost sm')}${btn(tr('fedui.privacy'),'privacy',{from:'fed'},'ghost sm')}</div>`;
  // Settings, privacy and devices: folded once joined (they are set once), open before.
  const set=()=>{let x='';
    if(f){x+=`<h3 class="sub4">${tr('fedui.privacy')}</h3><div class="setline"><span>${tr('fedui.share_my_country')}</span><div class="seg">${btn(tr('common.on'),'fuShare',{on:true},f.share?'pink sm':'ghost sm')}${btn(tr('common.off'),'fuShare',{on:false},f.share?'ghost sm':'pink sm')}</div></div><p class="meta" style="margin:0 0 6px">${tr('fedui.only_your_country_never_anything_finer')}</p>`;
      x+=`<h3 class="sub4">${tr('fedui.muted_networks')}</h3>`+(f.muted.length?`<div class="fu-list">${f.muted.map(k=>`<div class="fu-item"><div class="grow fu-txt"><b>${fuName(k)}</b></div>${btn(tr('fedui.unmute'),'fuMute',{key:k,on:false},'ghost sm')}</div>`).join('')}</div>`:`<p class="meta">${tr('fedui.none_muted_networks_vanish_from_your')}</p>`);
      if(fedHasPriv(f)){x+=`<h3 class="sub4">${tr('fedui.move_to_another_device')}</h3><p class="meta">${tr('fedui.carry_this_network_s_identity_over')}</p><div class="btns">${btn(tr('fedui.move_to_another_device'),'fuOpen',{v:'move'},'ghost sm')}${btn(tr('common.import_a_save'),'importPick',{},'ghost sm')}</div>`;}}
    // The operator key belongs to the device, not to a save.
    x+=`<h3 class="sub4">${tr('fedui.operating_a_server')}</h3>`+(FU.opKey?`<div class="fu-item"><div class="grow fu-txt"><b>${tr('fedui.operator_key_on_this_device')}</b><span class="meta mono">${esc(fuShort(FU.opKey.pub))}</span></div>${btn(tr('fedui.remove'),'fuOpKeyDel',{},'ghost sm')}</div>`
      :`<p class="meta">${tr('fedui.run_a_relay_import_your_operator')}</p><div class="btns">${btn(tr('fedui.import_operator_key'),'fuOpen',{v:'opkey'},'ghost sm')}</div>`);
    if(f&&fedHasPriv(f))x+=`<h3 class="sub4">${tr('fedui.leave_for_good')}</h3><p class="meta">${tr('fedui.says_goodbye_to_every_server')}</p><div class="btns">${btn(tr('fedui.quit_multiplayer'),'fuOpen',{v:'quit'},'ghost sm red')}</div>`;
    return x;};
  if(on)h+=fuFoldBtn('set','⚙️ '+tr('common.settings')+' · '+tr('fedui.privacy'))+(fuOpenK('set')?`<div class="fu-set">${set()}</div>`:'');
  else h+=set();
  return h;}
const fuReason=r=>({cheating:tr('fedui.reason_cheating'),offensive_name:tr('fedui.reason_offensive_name'),spam:tr('fedui.reason_spam'),abuse:tr('fedui.reason_abuse'),legal:tr('fedui.reason_legal')}[r]||esc(r));

/* ---------- joining: the catalog, policy first; a typed address; an invite ---------- */
/* A server as a compact card: its policy first (where your network will be seen), then the name (a tap: its details)
   with Join beside it, and the facts that matter: languages, players seen there, operators, no address logs. */
const fuIsSiteSrv=s=>!!(s&&(s.site||(s.nodes||[]).some(n=>n&&typeof fedIsSiteUrl==='function'&&fedIsSiteUrl(n.url))));
function fuSrvCard(s,f,at,rec){const joined=f?.servers.find(u=>(s.nodes||[]).some(n=>n.url===u)),url=at||fedJoinUrl(s),ok=S&&UI.started&&fedEligible(),np=FU.players&&FU.players.get(s.id);
  const state=joined&&FED.st[joined],online=state?.state==='connected',retry=['paused','unbound','max_nets'].includes(state?.cut);
  const isSite=fedIsSiteUrl(url),loggedIn=!(typeof CLOUD==='object'&&CLOUD&&!CLOUD.user),onN=fedSiteInfoFor(url)?.online??null;
  const joinLbl=ok&&fedRoomWhy(url)?tr('mpentry.options'):isSite&&!loggedIn?tr('fedui.site_login_and_join'):tr('fedui.join');
  const login=joined&&isSite&&!loggedIn;
  const action=login?btn(tr('cloud.login_submit'),'fuSiteLogin',{},'pink sm',FU.busy):
    ok&&url&&(!joined||retry)?btn(joinLbl,'fuJoin',{url},'pink sm',FU.busy):'';
  return `<div class="fu-srv${s.source==='registry'?' reg':''}${isSite?' site':''}${rec?' rec':''}"><p class="fu-pol">${fuPolicy(s)}</p><div class="fu-srvh"><button class="lnk fu-sn" data-act="fuOpen" data-args="${esc(JSON.stringify({v:'server',id:s.id,back:'join'}))}" aria-label="${esc(s.name)}: ${tr('fedui.details')}"><b>${esc(s.name)}</b></button>${isSite?`<span class="fu-tag site">🏛️ ${tr('fedui.site_official_badge')}</span>`:''}${isSite&&!loggedIn?`<span class="fu-tag">${tr('fedui.site_login_badge')}</span>`:''}${!isSite&&rec?`<span class="fu-tag on">⭐ ${tr('fedui.recommended')}</span>`:''}${!isSite&&s.source==='registry'?`<span class="fu-tag reg">${tr('fedui.in_the_registry')}</span>`:!isSite?`<span class="fu-tag">${tr('fedui.only_heard_of')}</span>`:''}${fuSrvLook(s)}
  <span class="grow"></span>${joined?`<span class="fu-tag ${online?'reg':'on'}">${online?'✓ '+tr('fedui.joined'):fuStatusText(state||{state:'offline'})}</span>`:''}${action}</div>
  ${isSite?`<p class="meta"><b>${fuRoomName(url)}</b> · ${fedIsRankedUrl(url)?tr('mpentry.rank_rules'):tr('fedui.visible_here')}</p>`:''}
  ${s.desc&&!isSite?`<p class="meta fu-desc">${esc(s.desc)}</p>`:''}<p class="meta">${onN!==null?'🟢 '+tr('fedui.site_online_n',{n:onN})+' · ':''}${s.langs&&s.langs.length?'🗣 '+esc(s.langs.join(', ').toUpperCase())+' · ':''}${np?trn('fedui.n_players',np)+' · ':''}${trn('fedui.n_operators',(s.operators||[]).length)}${s.noLogs?' · '+tr('fedui.no_address_logs'):''}</p></div>`;}
function fuSaveBadge(){
  return `<div class="fu-current"><div class="grow fu-txt"><span class="meta">${tr('fedui.site_current_save')}</span><b>${esc(S.name)}</b><span class="meta">AS${esc(S.asn)} ${S.fed?.key?fuFp(S.fed.key.pub):esc((UI.slot||'').slice(-6))}</span></div>
    ${CLOUD.user?`<span class="fu-user">@${esc(CLOUD.user.username||CLOUD.user.displayName||'')}</span>`:''}</div>`;
}
function fuJoinConfirm(){
  const url=UI.fu.url,site=fedIsSiteUrl(url),login=site&&!CLOUD.user;
  const builtIn=fedSiteInfoFor(url),ranked=fedIsRankedUrl(url);
  const s=builtIn?.sum||fuSrvOf(url)||fsOf(url);
  const cut=UI.fu.cut,full=site&&!login&&(fuSlotsFull(false,url)||cut==='max_nets');
  const blocked=cut==='rank_blocked'||ranked&&cut==='key_taken'?'rank_blocked':fedRoomWhy(url);
  const reason=blocked?fuErrText(blocked):full?fuFullText(url):cut?fuCutText(cut,url):'';
  const name=s?.name||builtIn?.name||(site?fuRoomName(url):url);
  const waiting=site&&CLOUD.user&&!fuAccount(url);
  const label=login?tr('mpentry.login'):ranked?tr('mpentry.rank_login'):site?tr('fedui.confirm_official'):tr('fedui.confirm_join');
  return fuHead(fuIcon()+' '+tr('title.lobby'),tr('mpentry.current'),{v:'join'})+fuMsg()+
    `<div class="entry-ticket">${fuSaveBadge()}
      <p>${titleEntrySummary(slotMeta(S,null))}</p>${btn(tr('mpentry.switch'),'fuOpen',{v:'saves'},'ghost sm')}</div>
     <div class="entry-ticket">
      <h3>${esc(name)} ${site?`<span class="fu-tag site">${tr('fedui.site_official_badge')}</span>`:''}</h3>
      ${!site?`<p class="meta mono">${esc(url)}</p><p class="fu-pol">${s?fuPolicy(s):tr('fedui.policy_unknown')}</p>`:''}
      ${builtIn?`<p class="meta">${tr('fedui.site_online_n',{n:builtIn.online})}</p>`:''}
      ${S.fed?.ranked?'':btn(tr('mpentry.servers'),'fuOpen',{v:'join'},'ghost sm')}
      ${site?fuQuota('confirm',url):''}</div>
      ${ranked?`<p class="entry-hint">${tr('mpentry.rank_rules')}</p>`:''}
      ${fpInviteHint(url)}
      <p class="${reason?'why':'entry-hint'}" role="status">${reason||tr('mpentry.progress')}</p>
      ${fuVisibility()}
      <div class="btns">${blocked==='rank_blocked'?btn(tr('mpentry.rank_start'),'titleRanked',{},'pink big'):''}
      ${!reason?btn(label,'fuJoin',{url,confirm:true},'pink big',FU.busy||!!waiting):''}
      ${btn(tr('fedui.cancel_join'),'fuClose',{},'ghost big',FU.busy)}</div>`;
}
function fuUrlCard(url,f,ok){
  const s=FU.srvs.find(x=>(x.nodes||[]).some(n=>n.url===url));
  if(s)return fuSrvCard(s,f,url);
  const login=fedIsSiteUrl(url)&&!CLOUD.user;
  return `<div class="fu-srv"><p class="fu-pol">${tr('fedui.policy_unknown')}</p><p class="meta mono">${esc(url)}</p>
    ${ok&&!f?.servers.includes(url)?`<div class="btns">${btn(login?tr('fedui.site_login_and_join'):tr('fedui.join'),'fuJoin',{url},'pink sm',FU.busy)}</div>`:''}</div>`;
}
function fuJoinHtml(){
  const f=S&&S.fed,ok=S&&UI.started&&fedEligible(),inv=UI.fedInvite;
  let h=fuHead(fuIcon()+' '+tr('title.lobby'),tr('fedui.join_a_server'),{v:'home'});
  h+=(ok?fuSaveBadge():`<p class="note fu-why">${fuWhyMode()}</p>`)+`<p class="tagline">${tr('fedui.names_are_public')}</p><p class="meta">${tr('fedui.visible_here')} ${tr('coop.leave')}</p>`+fuMsg();
  if(ok&&f?.ranked){
    const url=fedRankedUrl();
    return h+`<p class="entry-hint">${tr('mpentry.rank_exclusive')}</p>`+fuUrlCard(url,f,ok)+fuQuota('join',url);
  }
  if(ok)h+=fpInviteInput();
  const shown=new Set(),show=url=>{shown.add(url);return fuUrlCard(url,f,ok);};
  if(inv)h+=`<div class="fu-box"><b>${tr('fedui.you_were_invited')}</b>${show(inv)}</div>`;
  const restored=fuRestored().filter(u=>!shown.has(u)&&!f?.servers.includes(u));
  if(restored.length)h+=`<h3 class="sub4">${tr('fedui.restored_servers')}</h3>${f?.on?'':`<p class="meta">${tr('fedui.restore_note')}</p>`}<div class="fu-srvs">${restored.map(show).join('')}</div>`;
  const rooms=FU.srvs.filter(fuIsSiteSrv).flatMap(s=>s.nodes.filter(n=>fedIsSiteUrl(n.url)).map(n=>n.url));
  const siteUrl=rooms[0];
  for(const url of rooms.sort((a,b)=>Number(fedIsRankedUrl(a))-Number(fedIsRankedUrl(b)))){
    if(!shown.has(url))h+=show(url);
  }
  h+=fuAllQuotas('join');
  const recent=fuUrls('sot-fed-recent').filter(u=>!shown.has(u)&&!f?.servers.includes(u));
  if(recent.length)h+=`<h3 class="sub4">${tr('fedui.recent_servers')}</h3><div class="fu-srvs">${recent.map(show).join('')}</div>`;
  // A listed server already shown above does not need a second entry in the catalog.
  const catalog=FU.srvs.filter(s=>!(s.nodes||[]).some(n=>shown.has(n.url)));
  const joined=s=>!!f&&f.servers.some(u=>(s.nodes||[]).some(n=>n.url===u));
  const du=fsDefault(catalog.filter(s=>!joined(s))),rec=catalog.find(s=>s.source==='registry'&&(s.nodes||[]).some(n=>n.url===du));
  const by=(a,b)=>(a===rec?0:1)-(b===rec?0:1)||(joined(a)?1:0)-(joined(b)?1:0)||a.name.localeCompare(b.name);
  const reg=catalog.filter(s=>s.source==='registry').sort(by),heard=catalog.filter(s=>s.source!=='registry').sort(by);
  const phase=UI.fu?.catalog?.state||'ready';
  if(phase!=='ready'){
    const msg=phase==='loading'?tr('fedui.looking_for_servers'):phase==='offline'?tr('fedui.multiplayer_needs_a_connection'):tr('fedui.couldn_t_reach_the_server_list');
    h+=`<div class="btns" role="status"><span class="meta">${msg}</span>${phase==='loading'?'':btn(tr('common.try_again'),'fuOpen',{v:'join'},'sm ghost')}</div>`;
  }
  if(siteUrl){
    h+=fuFoldBtn('others',tr('fedui.other_servers'),catalog.length);
    if(!fuOpenK('others'))return h;
  }
  if(catalog.length)h+=`<h3 class="sub4">${tr('fedui.servers_we_know')}</h3><div class="fu-srvs">${reg.map(s=>fuSrvCard(s,f,null,s===rec)).join('')}</div>`;
  else if(!shown.size&&phase==='ready')h+=`<p class="meta">${tr('fedui.no_servers_known_yet')}</p>`;
  if(heard.length)h+=(reg.length?fuFoldBtn('heard',tr('fedui.only_heard_of'),heard.length):'')+(!reg.length||fuOpenK('heard')?`<div class="fu-srvs">${heard.map(s=>fuSrvCard(s,f)).join('')}</div>`:'');
  if(ok)h+=`<label class="f" for="fuUrl">${tr('fedui.or_type_a_server_address')}</label><div class="fu-typed"><input class="t" id="fuUrl" type="url" inputmode="url" placeholder="wss://…" autocomplete="off" autocapitalize="off" spellcheck="false" value="${esc(UI.fu.typed||'')}">${btn(tr('fedui.join'),'fuJoinTyped',{},'',FU.busy)}</div><p class="meta">${tr('fedui.a_server_you_type_shows_its')}</p>`;
  return h;
}
/* ---------- move, quit, operator key ---------- */
function fuMoveHtml(){return fuHead(fuIcon()+' '+tr('fedui.multiplayer'),tr('fedui.move_to_another_device'),{v:'home'})+
  `<div class="fu-box bad"><b>⚠️ ${tr('fedui.anyone_with_this_file_can_post')}</b><p>${tr('fedui.never_attach_it_to_a_bug')}</p></div>
  <p class="tagline">${tr('fedui.on_the_new_device_use_import')}</p>
  <div class="btns cta">${btn(tr('fedui.i_understand_download_the_file'),'fuMoveGo',{},'pink big')}${btn(tr('common.cancel'),'fuOpen',{v:'home'},'ghost')}</div>`;}
function fuQuitHtml(){return fuHead(fuIcon()+' '+tr('fedui.multiplayer'),tr('fedui.leave_multiplayer_for_good'),{v:'home'})+
  `<p class="tagline">${tr('fedui.your_network_says_goodbye_to_every')}</p><p class="note">${tr('fedui.your_game_plays_on_as_always')}</p>
  <div class="btns cta">${btn(tr('fedui.leave_for_good'),'fuQuit',{},'red big',FU.busy)}${btn(tr('fedui.keep_playing_together'),'fuOpen',{v:'home'},'ghost')}</div>`;}
function fuOpKeyHtml(){return fuHead(fuIcon()+' '+tr('fedui.operating_a_server'),tr('fedui.import_operator_key'),{v:'home'})+
  `<p class="tagline">${tr('fedui.paste_the_private_seed_of_your')}</p>${fuMsg()}
  <label class="f" for="fuOpIn">${tr('fedui.operator_key')}</label><textarea class="t" id="fuOpIn" rows="2" autocomplete="off" autocapitalize="off" spellcheck="false"></textarea>
  <p class="meta">${tr('fedui.kept_only_in_this_browser')}</p><div class="btns cta">${btn(tr('fedui.import_operator_key'),'fuOpKeyGo',{},'pink')}${btn(tr('common.cancel'),'fuOpen',{v:'home'},'ghost')}</div>`;}
