Object.assign(ACT,{
 custGo:({id})=>{const b=S.biz.find(x=>x.id===id);if(!b){toast(tr('desk.gone'),'');return;}$('dash').hidden=true;if($('modal').className==='rivals')closeModal();// from the rivals' scoreboard
  // An orbit terminal far from your POPs opens the POP whose dish lands it.
  {const L=!S.pops[b.city]&&pieLandOf(b);if(L){UI.tab='cust';ACT.focusCity({city:L});return;}}
  UI.tab='cust';ACT.focusCity({city:b.city});
  const visible=S.biz.filter(x=>bCities(x).includes(b.city));
  pnState().n.biz=visible.length;renderPanel();
  const target=[...$('panelBody').querySelectorAll('[data-account]')].find(el=>el.dataset.account===id);
  deskScrollTo(target);},
 dashRow:({k})=>{if(typeof k!=='string'||k.length>80)return;UI.dashOpen=UI.dashOpen===k?null:k;UI.confirm=null;renderDash();},
 listMore:({k})=>{if(!['traffic','lease','conn','cust','nets','pni','pops','bb','links','routers','ddos','myix','myixNew'].includes(k))return;UI.listN=UI.listN||{};UI.listN[k]=listN(k)+listPg(k);if(k==='nets'){renderLeft();return;}if(k==='pni'){renderPanel();return;}renderDash();},
 custF:({v})=>{UI.kf=UI.kf||{};UI.kf.f=v==='sad'?'sad':'';listReset('cust');renderDash();},
 custCity:({v})=>{UI.kf=UI.kf||{};UI.kf.city=isCity(v)?v:'';listReset('cust');renderDash();},
 custSort:({k})=>{if(!['mood','mo','bw','name','city','risk','due','trend'].includes(k))return;listReset('cust');if(k==='risk')UI.kf={...UI.kf,f:'sad'};if(UI.custSort===k)UI.custDir=-(UI.custDir||1);else{UI.custSort=k;UI.custDir=['mo','bw','risk','trend'].includes(k)?-1:1;}renderDash();},
 custOpen:({sad}={})=>{if(!S)return;UI.kf=sad?{f:'sad'}:{};if(UI.deskQuery)UI.deskQuery.cust='';if(sad){UI.custSort='risk';UI.custDir=-1;}UI.custHi=null;listReset('cust');UI.dtab='cust';const d=$('dash');d.hidden=false;renderDash();d.scrollTop=0;},
 popGo:({city})=>{if(!isCity(city)||!cityOn(city))return;$('dash').hidden=true;ACT.focusCity({city});},
 popsReg:({v})=>{UI.popF=UI.popF||{};UI.popF.reg=own(REG,v)?v:'';listReset('pops');renderDash();},
 popsSort:({k})=>{if(!['eye','cost','name'].includes(k))return;listReset('pops');const sk=UI.popSort||'eye',d0=k==='eye'?-1:1;UI.popDir=sk===k?-(UI.popDir||d0):d0;UI.popSort=k;renderDash();},
 goConn:({city,k,id})=>{if(!isCity(city)||!own(CONN_K,k))return;
   if(!id){$('dash').hidden=true;ACT.goEgress({city,k});return;}
   if(k==='c')id=S.caches.find(x=>x.id===id&&x.city===city)?.net;
   if(!id){toast(tr('desk.gone'),'');return;}
   $('dash').hidden=true;ACT.inspectHot({city,k,id});
 },
 connF:({f,v})=>{const F=UI.cf=UI.cf||{};listReset('conn');if(f==='all'){UI.cf={};}else if(f==='k'){F.k=own(CONN_K,v)?v:'';}renderDash();},
 connHot:()=>{const F=UI.cf=UI.cf||{};listReset('conn');F.hot=!F.hot;renderDash();},
 connCity:({v})=>{UI.cf=UI.cf||{};listReset('conn');UI.cf.city=isCity(v)?v:'';renderDash();},
 connNet:({v})=>{UI.cf=UI.cf||{};listReset('conn');UI.cf.net=NET[v]?v:'';renderDash();},
 connSort:({k})=>{if(!['k','city','name','use','mo'].includes(k))return;listReset('conn');if(UI.connSort===k)UI.connDir=-(UI.connDir||1);else{UI.connSort=k;UI.connDir=k==='use'||k==='mo'?-1:1;}renderDash();},
 infraF:({v})=>{if(v!==''&&!LK.includes(v))return;UI.infraF=v;listReset('links');renderDash();},
 infraHot:({w,v})=>{if((w!=='links'&&w!=='routers')||(v!==''&&!own(LH,v))||(w==='routers'&&v==='down'))return;listReset(w);UI.infraHot={...UI.infraHot,[w]:(UI.infraHot||{})[w]===v?'':v};renderDash();},
 rtrCity:({v})=>{UI.rtrF={...UI.rtrF,city:S.pops[v]?v:''};listReset('routers');renderDash();},
 rtrFs:({v})=>{UI.rtrF={...UI.rtrF,fs:['use','has','none'].includes(v)?v:''};listReset('routers');renderDash();},
 rtrReg:({v})=>{UI.rtrF={...UI.rtrF,reg:own(REG,v)?v:''};listReset('routers');renderDash();},
 infraCity:({v})=>{UI.infraCity=isCity(v)?v:'';listReset('links');renderDash();},
 infraSort:({w,k})=>{if((w!=='links'&&w!=='routers')||!['use','cap','name','route','ports','type','n','fs'].includes(k)||(w!=='routers'&&['ports','type','n','fs'].includes(k))||(w!=='links'&&k==='route'))return;listReset(w);const I=UI.infraSort=UI.infraSort||{},o=I[w]||{},d0=k==='name'||k==='route'?1:-1;I[w]={k,d:(o.k||'use')===k?-(o.d||d0):d0};renderDash();},
 connFor:({net})=>{if(!NET[net])return;UI.cf={net};ACT.connOpen();},
 connCancel:({k,id})=>{const r=conns().find(x=>x.k===k&&x.id===id);if(!r||r.mine)return;const key='cc:'+k+':'+id;if(UI.confirm!==key){UI.confirm=key;renderDash();return;}UI.confirm=null;
   if(k==='t')ACT.cancelTransit({id,ok:1});else if(k==='p')ACT.cancelPni({id,ok:1});else if(k==='ix')ACT.cancelIx({city:id,ok:1});else if(k==='c')ACT.rmCache({id});else{const [city,prov]=id.split('|');ACT.rmNni({city,prov});}renderDash();},
 // The DDoS tab: from a toast, the NOC tab's attack card or the finder; its history filtered by outcome.
 ddosOpen:()=>{if(!S||pzOn())return;UI.dtab='ddos';const d=$('dash');if(d.hidden){d.hidden=false;winIn($('dashCard'));}renderDash();d.scrollTop=0;},
 ddosF:({v})=>{UI.ddF=DDOS_O.includes(v)&&UI.ddF!==v?v:'';listReset('ddos');renderDash();},
 connOpen:()=>{if(!S)return;UI.dtab='conn';listReset('conn');const d=$('dash');d.hidden=false;renderDash();d.scrollTop=0;},
 myIxOpen:()=>{if(!S||pzOn())return;UI.dtab='myix';listReset('myix');listReset('myixNew');const d=$('dash');const was=d.hidden;d.hidden=false;renderDash();if(was)winIn($('dashCard'));d.scrollTop=0;},
 myIxReg:({v})=>{UI.myIxF=UI.myIxF||{};UI.myIxF.reg=own(REG,v)&&UI.myIxF.reg!==v?v:'';listReset('myix');listReset('myixNew');renderDash();},
 myIxF:({v})=>{UI.myIxF=UI.myIxF||{};UI.myIxF.f=MYIX_F.includes(v)?v:'all';listReset('myix');renderDash();},
 myIxReset:()=>{UI.myIxF={};listReset('myix');listReset('myixNew');renderDash();},
 myIxSort:({k})=>{if(!['reg','name','fab','mem','use','net','up'].includes(k))return;listReset('myix');const sk=UI.myIxSort||'net',d0=k==='reg'||k==='name'?1:-1;UI.myIxDir=sk===k?-(UI.myIxDir||d0):d0;UI.myIxSort=k;renderDash();},
 myIxUpAll:({mode}={})=>{if(!S)return;const F=UI.myIxF||{},reg=own(REG,F.reg)?F.reg:'',f=MYIX_F.includes(F.f)?F.f:'all';
   const cands=myIxRows().filter(r=>myIxMatch(r,{reg,f})&&r.upOk&&(mode!=='hot'||r.hot))
     .sort((a,b)=>(b.hot?1:0)-(a.hot?1:0)||b.memPct-a.memPct||b.loadPct-a.loadPct||a.upCost-b.upCost);
   if(!cands.length)return;
   let n=0,spent=0;
   for(const r of cands){const m=S.myIx[r.x],fi=(m.fab|0)+1,N=MYIX_FAB[fi];if(!N||N.lvl>lvl())continue;const cost=myFabCost(r.x,fi);if(S.cash<cost)continue;S.cash-=cost;m.fab=fi;m.next=Math.min(m.next,S.day+3);n++;spent+=cost;}
   if(!n){toast(tr('interface.not_enough_cash_wait_for_revenue'),'bad');sfx('err');return;}
   const left=cands.length-n;sfx('build');after();
   toast(left?tr('myix.up_partial_toast',{n,cost:fmt$(spent),left}):tr('myix.up_done_toast',{n,cost:fmt$(spent)}),'good');},
 myIxDpiAll:()=>{if(!S)return;const F=UI.myIxF||{},reg=own(REG,F.reg)?F.reg:'',f=MYIX_F.includes(F.f)?F.f:'all';
   const cands=myIxRows().filter(r=>myIxMatch(r,{reg,f})&&r.dpiUpOk)
     .sort((a,b)=>(a.dpi<0?0:1)-(b.dpi<0?0:1)||a.dpiUpCost-b.dpiUpCost);
   if(!cands.length)return;
   let n=0,spent=0;
   for(const r of cands){const m=S.myIx[r.x],nd=myIxDpiTier(r.x)+1,T=CN_DPI_TIERS[nd];if(!T||nd>(m.fab|0)||T.lvl>lvl()||S.cash<T.cost)continue;S.cash-=T.cost;m.dpi=nd;m.next=Math.min(m.next,S.day+(nd===0?4:3));n++;spent+=T.cost;}
   if(!n){toast(tr('interface.not_enough_cash_wait_for_revenue'),'bad');sfx('err');return;}
   const left=cands.length-n;sfx('build');after();
   toast(left?tr('myix.dpi_partial_toast',{n,cost:fmt$(spent),left}):tr('myix.dpi_done_toast',{n,cost:fmt$(spent)}),'good');},
 myIxBatchPref:({v})=>{if(!S||!own(PREF,v))return;const F=UI.myIxF||{},reg=own(REG,F.reg)?F.reg:'',f=MYIX_F.includes(F.f)?F.f:'all';
   const rows=myIxRows().filter(r=>myIxMatch(r,{reg,f}));if(!rows.length)return;
   S.ixPref=S.ixPref||{};let n=0;for(const r of rows){S.ixPref[r.x]=v;n++;}
   if(n){sfx('click');after();toast(tr('batch.done_n',{n}),'good');}},
 myIxBatchSite:()=>{if(!S)return;const F=UI.myIxF||{},reg=own(REG,F.reg)?F.reg:'',f=MYIX_F.includes(F.f)?F.f:'all';
   const rows=myIxRows().filter(r=>myIxMatch(r,{reg,f})&&r.canSplit);if(!rows.length)return;
   S.ixSite=S.ixSite||{};let n=0;for(const r of rows){const p=S.pops[r.c];if(p&&p.site2){S.ixSite[r.x]=siteTwo(r.sites,p);n++;}}
   if(n){sfx('build');after();toast(tr('myix.split_done_toast',{n}),'good');}},
});
