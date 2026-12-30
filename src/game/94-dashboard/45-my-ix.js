/* ---------- Your self-run IXes: unified management, regional view & one-click upgrades ----------
   One place for every exchange you founded (both greenfield and rival ~you), with regional breakdown,
   fabric/member/traffic/P&L telemetry, single & batch fabric upgrades, egress preference & metro-site
   redundancy controls, plus a regional list of POPs where you can found a new exchange. */
const MYIX_F=['all','solo','riv','up','hot'];

function myIxRows(){
  const out=[];
  for(const x of Object.keys(S.myIx||{})){
    const m=S.myIx[x],c=ixCity(x),C=CITY[c];if(!m||!C)continue;
    const fabIdx=m.fab|0,fab=myFab(x),nextFab=MYIX_FAB[fabIdx+1]||null,riv=ixRiv(x),cn=!!C.cn;
    const dpi=cn?myIxDpiTier(x):null,dpiT=cn&&dpi>=0?CN_DPI_TIERS[dpi]:null,nextDpi=cn&&dpi<fabIdx?CN_DPI_TIERS[dpi+1]:null;
    const dpiOff=cn&&dpi<0,dpiNeed=cn&&dpi<fabIdx,dpiUpOk=!!(nextDpi&&nextDpi.lvl<=lvl()),dpiUpCost=nextDpi?nextDpi.cost:0;
    const members=m.members.length,max=myIxMaxMem(x),memPct=max?members/max:0;
    const remList=typeof myIxRemoteList==='function'?myIxRemoteList(x):[],remN=remList.length,remMax=typeof myIxRemoteMax==='function'?myIxRemoteMax(x):0,remInc=typeof myIxRemoteIncome==='function'?myIxRemoteIncome(x):0;
    const cands=myIxCands(x).length,use=R.useIx[x]||0,cap=ixCap(x),loadPct=cap>0?use/cap:0;
    const rev=txOn()?myIxBills(x).t:members*MYIX_FEE+remInc,mo=ixMo(x),net=rev-mo;
    const down=!popUp(c)||!myIxLive(x)||!!(S.ev.ixdown&&S.ev.ixdown[x]>S.day);
    const pref=(S.ixPref&&S.ixPref[x])||'normal';
    const p=S.pops[c],sites=p&&p.site2?((S.ixSite&&S.ixSite[x])||'a'):'a';
    const canSplit=!!(p&&p.site2&&sites.length<2);
    const upOk=!!(nextFab&&nextFab.lvl<=lvl()),upCost=nextFab?myFabCost(x,fabIdx+1):0;
    const hot=memPct>=0.85||loadPct>=0.8||dpiNeed;
    out.push({x,c,reg:C.reg,cn,name:m.name,riv,fabIdx,fab,nextFab,dpi,dpiT,nextDpi,dpiOff,dpiNeed,dpiUpOk,dpiUpCost,members,max,memPct,remN,remMax,remInc,cands,use,cap,loadPct,rev,mo,net,down,pref,sites,canSplit,upOk,upCost,hot,m});
  }
  return out;
}

function myIxMatch(r,F){
  if(F.reg&&r.reg!==F.reg)return false;
  if(F.f==='solo'&&r.riv)return false;
  if(F.f==='riv'&&!r.riv)return false;
  if(F.f==='up'&&!r.upOk&&!r.dpiUpOk)return false;
  if(F.f==='hot'&&!r.hot)return false;
  return true;
}

function myIxFoundable(reg){
  const out=[];
  for(const c of Object.keys(S.pops||{})){
    const C=CITY[c];if(!C||foundIxWhy(c))continue;
    if(reg&&C.reg!==reg)continue;
    const riv=ixStatic(c).length>0,cost=foundIxCost(c),mo=foundIxMo(c);
    const pool=NETS.filter(n=>!n.fed&&!merged(n.id)&&myIxReach(n,c)).length;
    out.push({c,reg:C.reg,cn:!!C.cn,riv,inc:riv?ixName(c):'',cost,mo,eye:eyeP(c),pool,max:(riv?MYIX_FAB_RIV:MYIX_FAB)[0].max});
  }
  return out.sort((a,b)=>(a.riv?1:0)-(b.riv?1:0)||b.eye-a.eye||b.pool-a.pool||cityName(a.c).localeCompare(cityName(b.c)));
}

function myIxUpBtn(r){
  if(!r.nextFab)return `<span class="tag st">${tr('myix.max_fabric')}</span>`;
  if(!r.upOk)return btn(tr('link_panels.name_fabric_level_lv',{name:r.nextFab.n,lv:r.nextFab.lvl}),'myIxUp',{city:r.x},'ghost sm',true);
  return btn(tr('myix.up_btn',{name:r.nextFab.n,cost:fmt$(r.upCost)}),'myIxUp',{city:r.x},r.hot&&!r.dpiNeed?'pink sm':'sm',S.cash<r.upCost);
}

function myIxDpiBtn(r){
  if(!r.cn||!r.nextDpi)return '';
  if(!r.dpiUpOk)return btn(tr('china.dpi_lvl_btn',{name:r.nextDpi.n,lv:r.nextDpi.lvl}),'myIxDpi',{city:r.x},'ghost sm',true);
  return btn(r.dpiOff?tr('myix.dpi_deploy_btn',{name:r.nextDpi.n,cost:fmt$(r.dpiUpCost)}):tr('myix.dpi_up_btn',{name:r.nextDpi.n,cost:fmt$(r.dpiUpCost)}),'myIxDpi',{city:r.x},r.dpiOff||r.dpiNeed?'pink sm':'sm',S.cash<r.dpiUpCost);
}

function myIxExtra(r){
  const p=S.pops[r.c],m=r.m,memList=m.members.slice().sort((a,b)=>(netShare(b)||0)-(netShare(a)||0));
  const topMem=memList.slice(0,8).map(id=>esc(netName(id))).join(', ')+(memList.length>8?' …':'');
  return `<div class="btns rmore" style="flex-wrap:wrap;gap:6px;align-items:center">
    <span class="meta">${tr('common.egress')}</span>${Object.keys(PREF).map(v=>segB(PREF[v],'setPref',{kind:'ix',id:r.x,v},r.pref===v)).join('')}
    ${btn(tr('links.rename_your_ix'),'ixRename',{city:r.x},'ghost sm')}
    ${r.canSplit?btn(tr('site_plan.split_it'),'siteSet',{k:'ix',id:r.x,s:siteTwo(r.sites,p)},'ghost sm'):''}
  </div>
  <div class="meta" style="margin-top:4px">${tr('myix.detail_line',{rev:fmt$(r.rev),mo:fmt$(r.mo),cands:r.cands,sites:r.sites.length>1?[...r.sites].map(s=>esc(siteName(r.c,s))).join(' + '):esc(siteName(r.c,'a'))})}${r.cn?` · ${tr('china.dpi_label')}: ${r.dpiT?`${r.dpiT.n} (${tr('china.dpi_ddos_short',{drop:Math.round(CN_DPI_DROP*100)})})`:tr('china.dpi_none')}`:''}${topMem?` · ${tr('myix.members_sample',{list:topMem})}`:''}</div>`;
}

function myIxSection(){
  const all=myIxRows(),F=UI.myIxF||{},reg=own(REG,F.reg)?F.reg:'',f=MYIX_F.includes(F.f)?F.f:'all';
  const foundAll=myIxFoundable(''),foundReg=reg?foundAll.filter(x=>x.reg===reg):foundAll;
  const tile=(l,v,sub)=>`<div class="tile"><div class="lbl">${l}</div><div class="val">${v}</div>${sub?`<div class="sub">${sub}</div>`:''}</div>`;
  const soloN=all.filter(r=>!r.riv).length,rivN=all.length-soloN;
  const totMem=all.reduce((a,r)=>a+r.members,0),totMax=all.reduce((a,r)=>a+r.max,0);
  const totUse=all.reduce((a,r)=>a+r.use,0),totCap=all.reduce((a,r)=>a+r.cap,0);
  const totRev=all.reduce((a,r)=>a+r.rev,0),totMo=all.reduce((a,r)=>a+r.mo,0),totNet=totRev-totMo;
  const regsHave=new Set(all.map(r=>r.reg));
  const upAllGlobal=all.filter(r=>r.upOk),upCostGlobal=upAllGlobal.reduce((a,r)=>a+r.upCost,0);
  const dpiAllGlobal=all.filter(r=>r.dpiUpOk),dpiCostGlobal=dpiAllGlobal.reduce((a,r)=>a+r.dpiUpCost,0);
  const totUpN=upAllGlobal.length+dpiAllGlobal.length,totUpCost=upCostGlobal+dpiCostGlobal;

  let h=`<div class="dgrid" style="margin-top:12px">
    ${tile(tr('myix.kpi_total'),String(all.length),all.length?tr('myix.kpi_total_sub',{solo:soloN,riv:rivN,regs:regsHave.size}):tr('myix.kpi_none_sub',{n:foundAll.length}))}
    ${tile(tr('myix.kpi_members'),`${totMem} / ${totMax}`,totMax?tr('myix.kpi_fill',{p:pct(totMem/totMax)}):tr('common.none'))}
    ${tile(tr('myix.kpi_traffic'),fmtG(totUse),totCap?tr('dashboard.used_of',{used:fmtG(totUse),cap:fmtCap(Math.round(totCap))}):tr('common.none'))}
    ${tile(tr('myix.kpi_net'),`<span style="color:${totNet>=0?'var(--eye)':'var(--bad)'}">${totNet>=0?'+':''}${fmt$(totNet)}</span>`,tr('dashboard.in_in_out_out',{in:fmt$(totRev),out:fmt$(totMo)}))}
    ${tile(tr('myix.kpi_upgrades'),String(totUpN),totUpN?tr('myix.kpi_up_cost',{cost:fmt$(totUpCost)}):all.length?tr('myix.all_maxed'):tr('common.none'))}
  </div>`;

  // Region summary & quick regional filter strip
  const regKeys=Object.keys(REG).filter(r=>all.some(x=>x.reg===r)||foundAll.some(x=>x.reg===r));
  h+=`<div class="panel2" id="myIxSec" style="margin-top:12px">
    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap">
      <h3 style="margin:0">${tr('myix.title')}</h3>
      ${txOn()&&all.length?btn(`🚇 ${tr('transit_authority.title')}`,'taOpen',{},'ghost sm'):''}
    </div>
    <p class="note" style="margin-top:4px">${tr('myix.lead')}</p>`;

  if(regKeys.length){
    h+=`<div class="seg" style="margin-bottom:6px;flex-wrap:wrap">
      ${segB(tr('myix.all_regions_n',{n:all.length}),'myIxReg',{v:''},!reg)}
      ${regKeys.map(rk=>{
        const rs=all.filter(x=>x.reg===rk),fn=foundAll.filter(x=>x.reg===rk).length;
        const mSum=rs.reduce((a,x)=>a+x.members,0),netSum=rs.reduce((a,x)=>a+x.net,0);
        const sub=rs.length?` (${rs.length} · ${mSum} · ${netSum>=0?'+':''}${fmt$(netSum)})`:` (+${fn})`;
        return segB(`${REG[rk]}${sub}`,'myIxReg',{v:rk},reg===rk);
      }).join('')}
    </div>`;
  }

  if(!all.length){
    h+=`<p class="empty">${tr('myix.empty')}</p></div>`;
  }else{
    const byReg=all.filter(r=>!reg||r.reg===reg);
    const cnt=k=>byReg.filter(r=>myIxMatch(r,{reg:'',f:k})).length;
    const FL={all:tr('pm.f_all'),solo:tr('myix.f_solo'),riv:tr('myix.f_riv'),up:tr('myix.f_up'),hot:tr('myix.f_hot')};
    h+=`<div class="seg" style="margin-bottom:6px;flex-wrap:wrap">${MYIX_F.map(k=>segB(`${FL[k]} (${cnt(k)})`,'myIxF',{v:k},f===k)).join('')}${reg||f!=='all'?btn(tr('common.clear_filters'),'myIxReset',{},'ghost sm'):''}</div>`;

    const sk=UI.myIxSort||'net',dir=UI.myIxDir||-1;
    const val=r=>sk==='reg'?REG[r.reg]+'|'+cityName(r.c):sk==='name'?r.name.toLowerCase():sk==='fab'?r.fabIdx:sk==='mem'?r.memPct:sk==='use'?r.loadPct:sk==='up'?(r.upOk||r.dpiUpOk?1:0):r.net;
    const cmp=connCmp(),rows=byReg.filter(r=>myIxMatch(r,{reg:'',f})).sort((a,b)=>{
      const A=val(a),B=val(b);
      return (A<B?-1:A>B?1:0)*dir||b.net-a.net||cmp(cityName(a.c),cityName(b.c));
    });

    const upHot=rows.filter(r=>r.upOk&&r.hot),upHotCost=upHot.reduce((a,r)=>a+r.upCost,0);
    const upAny=rows.filter(r=>r.upOk),upAnyCost=upAny.reduce((a,r)=>a+r.upCost,0);
    const dpiAny=rows.filter(r=>r.dpiUpOk),dpiAnyCost=dpiAny.reduce((a,r)=>a+r.dpiUpCost,0);
    const splitAny=rows.filter(r=>r.canSplit);
    if(dpiAny.length||upHot.length||upAny.length||splitAny.length||rows.length>1){
      h+=`<div class="bbar">
        ${dpiAny.length?btn(`🛡️ ${tr('myix.dpi_all_btn',{n:dpiAny.length,cost:fmt$(dpiAnyCost)})}`,'myIxDpiAll',{},'pink sm',S.cash<Math.min(...dpiAny.map(r=>r.dpiUpCost))):''}
        ${upHot.length?btn(`🔥 ${tr('myix.up_hot_btn',{n:upHot.length,cost:fmt$(upHotCost)})}`,'myIxUpAll',{mode:'hot'},dpiAny.length?'sm':'pink sm',S.cash<Math.min(...upHot.map(r=>r.upCost))):''}
        ${upAny.length?btn(`🚀 ${tr('myix.up_all_btn',{n:upAny.length,cost:fmt$(upAnyCost)})}`,'myIxUpAll',{mode:'all'},dpiAny.length||upHot.length?'sm':'pink sm',S.cash<Math.min(...upAny.map(r=>r.upCost))):''}
        ${splitAny.length?btn(`🏢 ${tr('myix.split_all_btn',{n:splitAny.length})}`,'myIxBatchSite',{},'ghost sm'):''}
        ${rows.length>1?`<span class="blab">${tr('batch.pref_label')}</span>${Object.keys(PREF).map(v=>btn(PREF[v],'myIxBatchPref',{v},'ghost sm')).join('')}`:''}
      </div>`;
    }

    if(!rows.length){
      h+=`<p class="empty">${tr('myix.none_match')}</p></div>`;
    }else{
      const rMem=rows.reduce((a,r)=>a+r.members,0),rMax=rows.reduce((a,r)=>a+r.max,0);
      const rUse=rows.reduce((a,r)=>a+r.use,0),rCap=rows.reduce((a,r)=>a+r.cap,0);
      const rNet=rows.reduce((a,r)=>a+r.net,0);
      const ck=r=>'mx:'+r.x;
      const badges=r=>(r.riv?` <span class="tag st">${tr('common.challenger')}</span>`:` <span class="tag open">${tr('myix.solo_tag')}</span>`)
        +(r.remMax?` <span class="v23-remtag">📡 ${r.remN}/${r.remMax}</span>`:'')
        +(r.dpiOff?` <span class="tag restrictive">${tr('china.dpi_offline_tag')}</span>`:r.dpiNeed?` <span class="tag paid">${tr('china.dpi_capped_tag')}</span>`:r.cn?` <span class="tag open">${tr('china.dpi_ok_tag')}</span>`:'')
        +(r.down?` <span class="tag restrictive">${tr('common.down')}</span>`:'')+(r.pref==='low'?` <span class="tag st">${tr('common.backup')}</span>`:'')+(r.sites.length>1?` <span class="tag st">${tr('myix.dual_site')}</span>`:'');

      if(isPhone()){
        h+=`<div class="seg" style="margin-bottom:4px;flex-wrap:wrap">${[['reg',tr('unbuilt_pops.region')],['fab',tr('myix.col_fabric')],['mem',tr('myix.col_members')],['use',tr('common.load')],['net',tr('myix.col_net')]].map(([k,l])=>segB(l+(sk===k?(dir>0?' ▲':' ▼'):''),'myIxSort',{k},sk===k)).join('')}</div>`;
        h+=rows.slice(0,listN('myix')).map(r=>`<div class="row"${r.down?' style="opacity:.55"':''}>
          <div class="grow">
            <div class="nm">${esc(r.name)}${badges(r)}</div>
            <div class="meta">${esc(REG[r.reg])} · ${esc(cityName(r.c))} · ${esc(r.fab.n)}${r.cn?` · ${r.dpiT?esc(r.dpiT.n):tr('china.dpi_none')}`:''} · <span style="color:${r.net>=0?'var(--eye)':'var(--bad)'}">${tr('common.price_mo',{price:(r.net>=0?'+':'')+fmt$(r.net)})}</span></div>
            <div class="kv"><span>${tr('myix.col_members')}</span><b>${r.members} / ${r.max}${r.remN?` (+${r.remN} 📡)`:''}${r.cands?` · +${r.cands}`:''}</b></div>
            <div class="bar ${r.dpiOff?'bad':barCls(r.memPct)}"><i style="width:${r.dpiOff?0:Math.min(100,r.memPct*100)}%"></i></div>
            <div class="kv"><span>${tr('common.load')}</span><b>${fmtG(r.use)} / ${fmtCap(Math.round(r.cap))}</b></div>
            <div class="bar ${r.dpiOff?'bad':barCls(r.loadPct)}"><i style="width:${r.dpiOff?0:Math.min(100,r.loadPct*100)}%"></i></div>
            <div class="btns" style="margin-top:4px">${myIxDpiBtn(r)}${myIxUpBtn(r)}${r.remMax?btn('📡 '+tr('world3.rem_short'),'myIxRemoteOpen',{city:r.x},'ghost sm'):''}${btn(tr('common.open'),'goConn',{city:r.c,k:'ix'},'ghost sm')}${rowTog(ck(r),tr('connections.change'),tr('common.change_name',{name:r.name}))}</div>
            ${rowOpen(ck(r))?myIxExtra(r):''}
          </div>
        </div>`).join('');
        h+=listMore('myix',rows.length,n=>trn('myix.n_more',n))+`<div class="kv" style="margin-top:6px"><span><b>${trn('myix.n_exchanges',rows.length)}</b></span><b>${rMem}/${rMax} · ${rNet>=0?'+':''}${fmt$(rNet)}</b></div></div>`;
      }else{
        const th=(k,l,cls)=>`<th class="${cls||''}">${k?`<button class="thb" data-act="myIxSort" data-args="${esc(JSON.stringify({k}))}">${l}${sk===k?(dir>0?' ▲':' ▼'):''}</button>`:l}</th>`;
        h+=`<div class="tscroll"><table class="tbl"><thead><tr>
          ${th('reg',tr('myix.col_region'))}${th('name',tr('myix.col_name'))}${th('fab',tr('myix.col_fabric'))}${th('mem',tr('myix.col_members'),'r')}${th('use',tr('common.load'),'r')}${th('net',tr('myix.col_net'),'r')}<th></th>
        </tr></thead><tbody>`;
        h+=rows.slice(0,listN('myix')).map(r=>`<tr${r.down?' style="opacity:.55"':''}>
          <td><span class="meta">${esc(REG[r.reg])}</span><br><b>${esc(cityName(r.c))}</b></td>
          <td><b>${esc(r.name)}</b>${badges(r)}</td>
          <td><b>${esc(r.fab.n)}</b>${r.cn?`<br><span class="meta">${r.dpiT?esc(r.dpiT.n):`<span style="color:var(--bad)">${tr('china.dpi_none')}</span>`}</span>`:''}</td>
          <td class="r">${r.members} / ${r.max}${r.remN?`<br><span class="meta">+${r.remN} 📡</span>`:''}${r.cands?`<br><span class="meta">+${r.cands}</span>`:''}<div class="bar ${r.dpiOff?'bad':barCls(r.memPct)}" style="margin-top:3px"><i style="width:${r.dpiOff?0:Math.min(100,r.memPct*100)}%"></i></div></td>
          <td class="r">${fmtG(r.use)} / ${fmtCap(Math.round(r.cap))}<div class="bar ${r.dpiOff?'bad':barCls(r.loadPct)}" style="margin-top:3px"><i style="width:${r.dpiOff?0:Math.min(100,r.loadPct*100)}%"></i></div></td>
          <td class="r"><b style="color:${r.net>=0?'var(--eye)':'var(--bad)'}">${r.net>=0?'+':''}${fmt$(r.net)}</b><br><span class="meta">${fmt$(r.rev)} / −${fmt$(r.mo)}</span></td>
          <td><div class="cact">${myIxDpiBtn(r)}${myIxUpBtn(r)}${r.remMax?btn('📡','myIxRemoteOpen',{city:r.x},'ghost sm',false,tr('world3.rem_title'),` aria-label="${esc(tr('world3.rem_title'))}"`):''}${btn(tr('common.open'),'goConn',{city:r.c,k:'ix'},'ghost sm')}${rowTog(ck(r),tr('connections.change'),tr('common.change_name',{name:r.name}))}</div></td>
        </tr>${rowOpen(ck(r))?`<tr class="rmtr"><td colspan="7">${myIxExtra(r)}</td></tr>`:''}`).join('');
        h+=`</tbody><tfoot><tr><td colspan="3"><b>${trn('myix.n_exchanges',rows.length)}</b></td><td class="r"><b>${rMem} / ${rMax}</b></td><td class="r"><b>${fmtG(rUse)} / ${fmtCap(Math.round(rCap))}</b></td><td class="r"><b style="color:${rNet>=0?'var(--eye)':'var(--bad)'}">${rNet>=0?'+':''}${fmt$(rNet)}</b></td><td></td></tr></tfoot></table></div>`;
        h+=listMore('myix',rows.length,n=>trn('myix.n_more',n))+`</div>`;
      }
    }
  }

  // Foundable POPs section: quick region-filtered founding of new greenfield or rival IXes
  h+=`<div class="panel2" id="myIxFoundSec" style="margin-top:12px"><h3>${tr('myix.found_title',{n:foundReg.length})}</h3><p class="note" style="margin-top:0">${tr('myix.found_lead')}</p>`;
  if(Object.keys(S.pops||{}).some(cnCity)){
    if(!cnOk())h+=`<p class="note" style="margin-top:0">${tr('link_panels.running_an_exchange_in_mainland')}</p>`;
    else if(!cnIxOk())h+=`<div style="margin-bottom:8px">${cnIxLicUi()}</div>`;
    else h+=`<p class="note" style="margin-top:0">${tr('china.ix_dpi_found_note',{cost:fmt$(CN_DPI_TIERS[0].cost),mo:fmt$(CN_DPI_TIERS[0].mo)})}</p>`;
  }
  if(!foundReg.length){
    h+=`<p class="empty">${tr('myix.found_none')}</p></div>`;
  }else{
    h+=foundReg.slice(0,listN('myixNew')).map(x=>`<div class="row">
      <div class="grow">
        <div class="nm">${esc(cityName(x.c))} <span class="meta">${esc(REG[x.reg])}</span> ${x.riv?`<span class="tag st">${tr('myix.rival_of',{ix:esc(x.inc)})}</span>`:`<span class="tag open">${tr('myix.greenfield')}</span>`}${x.cn?` <span class="tag paid">${tr('china.dpi_req_tag')}</span>`:''}</div>
        <div class="meta">${tr('myix.found_row',{eye:fmtG(x.eye),pool:x.pool,max:x.max,cost:fmt$(x.cost),mo:fmt$(x.mo)})}</div>
      </div>
      ${btn(tr('myix.found_btn',{cost:fmt$(x.cost)}),'foundIx',{city:x.c},x.riv?'sm':'pink sm',S.cash<x.cost)}
      ${btn(tr('common.open'),'goConn',{city:x.c,k:'ix'},'ghost sm')}
    </div>`).join('');
    h+=listMore('myixNew',foundReg.length,n=>trn('unbuilt_pops.n_more_city',n))+`</div>`;
  }
  return h;
}
