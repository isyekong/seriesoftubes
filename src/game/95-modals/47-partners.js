// The first action depends on the current network, not on a one-time tour flag.
function fpHomeHub(f,st){
  const invitation=fpFriendCard();
  const now=fedNow(),rq=S.fedp?.rq||[],pending=f.deals.filter(d=>d.st==='wait'),live=f.deals.filter(d=>d.st==='run');
  const expiring=live.filter(d=>d.end!==null&&d.end-now<=7*FED_DAY&&!fedRenewal(f,d.id,d.key));
  const replies=f.deals.filter(d=>d.counter&&!d.counter.seen&&d.counter.until>now);
  const connect=st.state==='connected';
  let next='';
  if(rq.length)next=btn(tr('partners.answer',{n:rq.length}),'fpQueue',{id:rq[0].id},'pink sm');
  else if(replies.length)next=btn(tr('partners.counter_n',{n:replies.length}),'fuOpen',{v:'contracts'},'pink sm');
  else if(expiring.length)next=btn(tr('partners.renew_n',{n:expiring.length}),'fuOpen',{v:'contracts'},'pink sm');
  else if(pending.length)next=btn(tr('partners.pending_n',{n:pending.length}),'fuOpen',{v:'contracts'},'sm');
  else if(connect&&!live.length&&!invitation){
    const hint=fedSuggest().find(row=>{
      const at=row.ix[0]||row.pops[0];
      return !fedOffer(row.k,'peering',{at,via:row.ix.length?'ix':'pni'}).miss.length;
    }),n=hint?NET[hint.id]:fpPartnerNets().find(n=>{
      if(!FEDN.ann.has(n.fed))return false;
      const {ix,pops}=fedPair(n);
      return (ix.length||pops.length)&&!fedOffer(n.fed,'peering',{at:ix[0]||pops[0],via:ix.length?'ix':'pni'}).miss.length;
    });
    if(n){
      const {ix,pops}=hint||fedPair(n),at=ix[0]||pops[0];
      next=`<b>${tr('partners.first')}</b><p>${tr('partners.meet',{name:esc(n.name),city:esc(fpCity(at))})}</p>
        ${btn(tr('partners.view'),'fpNet',{key:n.fed,at,deal:'peering',via:ix.length?'ix':'pni'},'pink sm')}`;
    }else next=`<b>${tr('partners.first')}</b><p>${tr('partners.none')}</p>`;
  }else if(live.length)next=`<b>${tr('partners.running',{n:live.filter(d=>d.on).length,total:live.length})}</b>
    <p>${tr('partners.flow',{g:fmtG(live.filter(d=>d.on).reduce((a,d)=>a+fedExUse(d),0))})}</p>`;
  return `<section class="partner-hub">
    ${invitation}
    ${next?`<div class="partner-next">${next}</div>`:''}
    <div class="partner-grid">
      ${worldRosterButton()}${btn(tr('partners.contracts'),'fuOpen',{v:'contracts'},'ghost')}
      ${btn(tr('partners.invite'),'fpInvite',{},'ghost')}${btn(tr('partners.map'),'fpPartnerMap',{},'ghost')}
      ${btn(tr('partners.terms'),'fpTerms',{},'ghost')}${worldLeagueButton()}
    </div>
  </section>`;
}
function fpPartnerNets(){
  if(!S?.fed?.on)return [];
  return (S.fedn?.nets||[]).map(x=>fedNetOf(x.k)).filter(n=>n&&n.fst!=='dark'&&n.fed!==S.fed.key?.pub&&!S.fed.muted.includes(n.fed)&&!fedExcl1(n.fed));
}
// An invitation identifies a public network on a chosen server. Never join on page load.
var fpIncoming;
function fpInviteRead(){
  try{
    const hash=location.hash;
    if(!hash.startsWith('#join='))return null;
    const params=new URLSearchParams(hash.slice(1)),url=params.get('join'),key=params.get('friend'),city=params.get('city');
    if(FdUrl(url))return null;
    if(key&&!FdK(key))fpIncoming={url,key,city:city&&own(CITY,city)?city:''};
    return url;
  }catch(e){return null;}
}
// A short, case-insensitive reference. A prefix collision never selects a player.
function fpShortCode(key){
  if(!key||FdK(key))return '';
  return Array.from(fedUnb64(key).slice(0,8),v=>v.toString(16).padStart(2,'0')).join('').toUpperCase().match(/.{4}/g).join('-');
}
function fpInviteInput(){
  const code=fpIncoming?.code||'';
  return `<div class="partner-code">
    <label for="fpInviteCode">${tr('partners.code')}</label>
    <div><input class="t" id="fpInviteCode" type="text" spellcheck="false" autocomplete="off" placeholder="0123-4567-89AB-CDEF" maxlength="32" value="${esc(code)}">
      ${btn(tr('partners.locate'),'fpInviteUse',{},'ghost sm')}</div>
    <p id="fpInviteNote" class="meta" role="status">${tr(code?N_('partners.ready'):N_('partners.code_help'))}</p>
  </div>`;
}
function fpInviteHint(url){
  const x=fpIncoming;
  if(!x||x.url&&x.url!==url)return '';
  return `<p class="partner-next">${tr('partners.destination',{code:esc(x.code||fpShortCode(x.key))})}${x.city?' · '+esc(fpCity(x.city)):''}</p>`;
}
function fpFriendCard(){
  const x=fpIncoming;
  if(!x||x.url&&!S.fed.servers.includes(x.url))return '';
  const keys=new Set([...FU.nets.keys(),...FEDN.ann.keys(),...(S.fedn?.nets||[]).map(n=>n.k)]);
  const matches=[...keys].filter(k=>x.key?k===x.key:fpShortCode(k)===x.code);
  const key=matches.length===1?matches[0]:'',n=key&&fedNetOf(key);
  const code=x.code||fpShortCode(x.key),self=fpShortCode(S.fed.key.pub)===code;
  const city=n&&x.city&&n.fpops.includes(x.city)&&S.pops[x.city]?x.city:n?fedPair(n).pops[0]:'';
  const label=n?esc(n.name)+' · AS'+n.asn:key?fuName(key):'';
  return `<div class="partner-next" role="status"><b>${tr('partners.code')} · ${esc(code)}</b>
    <p>${self?tr('partners.self'):matches.length>1?tr('partners.ambiguous'):!key?tr('partners.absent'):label+(city?' · '+esc(fpCity(city)):'')}</p>
    <div class="btns">${!self&&key?btn(tr('partners.view'),'fpNet',{key,...(city?{at:city,deal:'peering',via:'pni'}:{})},'pink sm'):''}
      ${btn(tr('common.close'),'fpInviteDismiss',{},'ghost sm')}</div></div>`;
}
function fpInviteSheet(){
  const f=S?.fed,head=fuHead(fuIcon()+' '+tr('title.lobby'),tr('partners.invite'),{v:'home'});
  if(!f?.on||!f.key)return head+fpInviteInput();
  const url=f.servers.includes(UI.fu.inviteUrl)?UI.fu.inviteUrl:f.servers[0];
  const cities=Object.keys(S.pops),city=cities.includes(UI.fu.inviteCity)?UI.fu.inviteCity:cities.includes(S.home)?S.home:cities[0];
  const link=new URL(location.pathname,location.href);
  link.hash=new URLSearchParams({join:url,friend:f.key.pub,...(city?{city}:{})}).toString();
  const field=(id,label,value)=>`<div class="partner-code"><label for="${id}">${label}</label><div><input class="t" readonly id="${id}" value="${esc(value)}">${btn(tr('common.copy'),'fpInviteCopy',{id},'sm')}</div></div>`;
  return head+`<p class="meta">${tr('partners.invite_info')}</p>
    <div class="partner-next"><b>${esc(S.name)}</b> · ${esc(fuSrvOf(url)?.name||url)}${city?' · '+esc(fpCity(city)):''}
    <div class="trsel">${f.servers.length>1?fpSel(tr('partners.server'),'invite.url',f.servers.map(u=>[u,fuSrvOf(u)?.name||u]),url):''}
      ${cities.length>1?fpSel(tr('partners.city'),'invite.city',cities.map(c=>[c,fpCity(c)]),city):''}</div></div>
    ${field('fpInviteLink',tr('partners.link'),link.href)}
    ${field('fpCodeMine',tr('partners.my_code'),fpShortCode(f.key.pub))}
    <p id="fpCopyStatus" role="status" class="meta">${tr('partners.code_help')}</p>
    ${fpInviteInput()}`;
}
Object.assign(ACT,{
  fpInvite:({city}={})=>{
    if(!S?.fed?.on)return;
    ACT.fuOpen({v:'invite'});
    if(city&&S.pops[city]){UI.fu.inviteCity=city;fuRender();}
  },
  fpInviteUse:()=>{
    const el=$('fpInviteCode');if(!el)return;
    const c=el.value.replace(/[-\s]/g,'').toUpperCase(),msg=$('fpInviteNote');
    if(!/^[A-F0-9]{16}$/.test(c)){msg.textContent=tr('partners.invalid');return;}
    fpIncoming={code:c.match(/.{4}/g).join('-')};
    if(S?.fed?.on&&UI.started){ACT.fuOpen({v:'home'});return;}
    msg.textContent=tr('partners.ready');
  },
  fpInviteDismiss:()=>{fpIncoming=null;if(fuShown())fuRender();},
  fpInviteCopy:async({id}={})=>{
    if(!['fpInviteLink','fpCodeMine'].includes(id)||UI.fu?.v!=='invite')return;
    const el=$(id),msg=$('fpCopyStatus');if(!el||!msg)return;
    try{await navigator.clipboard.writeText(el.value);msg.textContent=tr('partners.copied');}
    catch(e){el.focus();el.select();msg.textContent=tr('partners.manual');}
  }
});
