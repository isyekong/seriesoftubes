/* ---------- guided first game & player experience tiers ---------- */
/* Experience tiers ('beginner' vs 'bgp') and tour/tip flags live in localStorage so they never alter save schemas. */
const GUIDE_TIER_K='sot-guide-tier',GUIDE_TOUR_K='sot-guide-v22',GUIDE_TIPS_K='sot-guide-tips';
function guideTier(){try{return localStorage.getItem(GUIDE_TIER_K)==='bgp'?'bgp':'beginner';}catch(e){return 'beginner';}}
const guideIsBgp=()=>guideTier()==='bgp';
function guideSetTier(v){if(v!=='beginner'&&v!=='bgp')return false;try{localStorage.setItem(GUIDE_TIER_K,v);}catch(e){}return true;}
function guideTourSeen(){try{return localStorage.getItem(GUIDE_TOUR_K)==='1';}catch(e){return false;}}
function guideTourMark(on=true){try{if(on)localStorage.setItem(GUIDE_TOUR_K,'1');else localStorage.removeItem(GUIDE_TOUR_K);}catch(e){}}
function guideTipMap(){try{const j=JSON.parse(localStorage.getItem(GUIDE_TIPS_K)||'{}');return j&&typeof j==='object'&&!Array.isArray(j)?j:{};}catch(e){return {};}}
const guideTipSeen=k=>!!guideTipMap()[k];
function guideTipMark(k,on=true){const m=guideTipMap();if(on)m[k]=1;else delete m[k];try{localStorage.setItem(GUIDE_TIPS_K,JSON.stringify(m));}catch(e){}}
function guideReturningCheck(){
  if(window.__TUBES_TEST__||!S||pzOn()||S.scn||!hubEligible(S)||guideTourSeen())return;
  let tutDone=false;try{tutDone=!!localStorage.getItem('sot-tut')||!!localStorage.getItem('sot-tut-hs');}catch(e){}
  if(!(S.day>0||tutDone))return;
  if(UI._tourToast===S)return;UI._tourToast=S;
  toast(tr('guide.returning_toast'),'goal',[{l:tr('guide.new_tour_btn'),act:'guideOpen',args:{tab:'new'}},{l:hubLabel(),act:'hubOpen',args:{}}]);
}
function guideRegionCheck(city){
  if(window.__TUBES_TEST__||!S||pzOn()||S.scn)return;
  if(cnCity(city)&&!guideTipSeen('cn')){
    guideTipMark('cn');
    toast(guideIsBgp()?tr('guide.cn_entry_toast_bgp'):tr('guide.cn_entry_toast_beg'),'goal',[{l:tr('guide.cn_guide_btn'),act:'guideOpen',args:{tab:'china'}}]);
  }
}
function guideMilestoneCheck(){
  if(window.__TUBES_TEST__||!S||pzOn()||S.scn||S.lost)return;
  const bgp=guideIsBgp();
  if(typeof creditLimit==='function'&&creditLimit()>0&&!guideTipSeen('ms_credit')){
    guideTipMark('ms_credit');
    toast(bgp?tr('ux.ms_credit_bgp',{lim:fmt$(creditLimit())}):tr('ux.ms_credit_beg',{lim:fmt$(creditLimit())}),'goal',[{l:tr('common.bank'),act:'bank',args:{}}]);
  }else if(S.lvl>=10&&Object.values(S.pops||{}).some(p=>(p.sites||1)>=4)&&!guideTipSeen('ms_campus')){
    guideTipMark('ms_campus');
    toast(bgp?tr('ux.ms_campus_bgp'):tr('ux.ms_campus_beg'),'goal',[{l:tr('guide.nav_title'),act:'guideOpen',args:{tab:'new'}}]);
  }else if(pieOn()&&S.pie?.co&&!guideTipSeen('ms_space')){
    guideTipMark('ms_space');
    toast(bgp?tr('ux.ms_space_bgp'):tr('ux.ms_space_beg'),'goal',[{l:tr('ux.guide_tab_space'),act:'guideOpen',args:{tab:'space'}}]);
  }
}
/* sel: where the pink glow goes, most specific first; the first one that is on screen wins (the phone and desktop
   each hide the other's buttons). no(el): skip that button while a better one is on screen. idle(): done, waiting: no glow. */
const TUT=[
 {t:()=>guideIsBgp()?tr('guide.tut_bgp_0'):tr('tutorial.your_router_is_live_press_launch')+' '+tr('guide.tut_beg_0_ext'),sel:['[data-act="launchBB"]'],ok:()=>S.pops[S.home]&&S.pops[S.home].bb},
 {t:()=>(guideIsBgp()?tr('guide.tut_bgp_1'):tr('tutorial.your_customers_want_the_whole')+' '+tr('guide.tut_beg_1_ext'))+(cnCity(S.home)?' '+(guideIsBgp()?tr('guide.tut_cn_bgp'):tr('guide.tut_cn_beg')):''),sel:['[data-act="buyTransit"]','[data-act="tab"][data-args*=\'"up"\']'],ok:()=>S.transit.length>0,skip:()=>!NETS.some(n=>sellsAt(n,S.home))},
 // DE-KICKS ports are "price on request": a first-timer is better off on a challenger with a price list.
 {t:()=>guideIsBgp()?tr('guide.tut_bgp_2'):tr('tutorial.transit_costs_money_peering_only_port')+' '+tr('guide.tut_beg_2_ext'),sel:['[data-act="rs"]','[data-act="buyIx"]','[data-act="tab"][data-args*=\'"peer"\']'],no:b=>b.dataset.act==='buyIx'&&tutDk(b),ok:()=>Object.keys(S.rs).length>0,skip:()=>modeOn('outcast')||!ixName(S.home)},
 {t:()=>guideIsBgp()?tr('guide.tut_bgp_3'):tr('tutorial.the_clock_runs_at_half_speed')+' '+tr('guide.tut_beg_3_ext'),sel:['#sp1','[data-act="phoneSpeed"]'],idle:()=>UI.speed>=1,ok:()=>S.day>=5},
 {t:()=>guideIsBgp()?tr('guide.tut_bgp_4'):tr('tutorial.grow_lay_fiber_users_go_out')+' '+tr('guide.tut_beg_4_ext'),sel:['[data-act="findLink"]','#panel [data-act="tab"][data-args*=\'"links"\']'],ok:()=>S.links.length>0},
 {t:()=>guideIsBgp()?tr('guide.tut_bgp_5'):tr('tutorial.businesses_pop_up_as_bubbles_on')+' '+tr('guide.tut_beg_5_ext'),sel:['#left [data-act="accept"]','[data-act="leftTab"][data-args*=\'"deals"\']','[data-act="phoneTab"][data-args*=\'"deals"\']'],ok:()=>S.biz.length>0},
];
const TUT_BROKER=[
 {t:()=>tr('ux.tut_bk_0'),sel:['#hFind','[data-act="findCity"]'],ok:()=>Object.keys(S.pops).length>=2},
 {t:()=>tr('ux.tut_bk_1'),sel:['[data-act="findLink"]','#panel [data-act="tab"][data-args*=\'"links"\']'],ok:()=>S.links.some(l=>l.kind==='df')},
 {t:()=>tr('ux.tut_bk_2'),sel:['[data-act="addOpt"]','[data-act="selLink"]'],ok:()=>S.links.some(l=>l.kind==='df'&&dfCap(l)>0)},
 {t:()=>tr('ux.tut_bk_3'),sel:['[data-act="sellWave"]','[data-act="leftTab"][data-args*=\'"deals"\']','[data-act="phoneTab"][data-args*=\'"deals"\']'],ok:()=>S.biz.some(b=>CAP_TYPES.includes(b.type))||S.day>=25},
];
const TUT_BOUTIQUE=[
 {t:()=>tr('ux.tut_bt_0'),sel:['[data-act="launchBB"]','#hFind'],ok:()=>(S.pops[S.home]&&S.pops[S.home].bb)||FIN.filter(c=>S.pops[c]).length>=2},
 {t:()=>tr('ux.tut_bt_1'),sel:['[data-act="findLink"]','[data-act="buyTransit"]','[data-act="tab"][data-args*=\'"up"\']'],ok:()=>S.links.length>0||S.transit.length>0},
 {t:()=>tr('ux.tut_bt_2'),sel:['#left [data-act="accept"]','[data-act="leftTab"][data-args*=\'"deals"\']','[data-act="phoneTab"][data-args*=\'"deals"\']'],ok:()=>S.biz.some(b=>!b.scripted)},
 {t:()=>tr('ux.tut_bt_3'),sel:['[data-act="leftTab"][data-args*=\'"goals"\']'],ok:()=>S.links.some(l=>l.kind==='df'&&l.own)||S.day>=30},
];
const tutList=()=>broker()?TUT_BROKER:charter()==='boutique'?TUT_BOUTIQUE:TUT;
let coachT=null;
const tutDk=b=>{try{return isDk(JSON.parse(b.dataset.args).city);}catch(e){return false;}};
function tutorialStart(force=false){let done=false;try{done=!!localStorage.getItem('sot-tut');}catch(e){}if(!force&&(done||window.__TUBES_TEST__&&!window.__TUBES_TUT__))return;S.tut=0;const want=broker()?'links':'cust';if(UI.tab!==want){UI.tab=want;renderPanel();}renderCoach();}
function renderCoach(){const el=$('coach');if(!el)return;document.querySelectorAll('.coach-glow').forEach(x=>x.classList.remove('coach-glow'));
  const prev=el.dataset.step;
  if(S&&hsCoach(el)){delete el.dataset.step;return;}
  if(!S||S.tut===undefined||S.tut===null||S.lost){delete el.dataset.step;el.hidden=true;return;}
  const list=tutList();
  while(S.tut<list.length){const st=list[S.tut];let ok=false;try{ok=st.ok()||(st.skip&&st.skip());}catch(e){}if(!ok)break;S.tut++;}
  if(S.tut>=list.length){S.tut=null;el.hidden=true;try{localStorage.setItem('sot-tut','1');}catch(e){}toast(tr('tutorial.you_know_the_basics_your_goals'),'goal',[{l:tr('entry.practice'),act:'entryPractice',args:{}},{l:tr('guide.nav_title'),act:'guideOpen',args:{}}]);return;}
  if(prev!==String(S.tut))el.dataset.step=String(S.tut);
  if(prev==='0'&&S.tut>0)$('panel').classList.remove('full');
  const bb=!broker()&&S.tut===1&&S.pops[S.home]?.bb,bgp=guideIsBgp();
  const next=bb?`<b class="entry-effect">${esc(cityName(S.home))} · ${tr('common.home_broadband')} ${fmtG(bb.d)} · −${fmt$(bbCost(S.home))}</b>`:'';
  const tierBtn=`<button class="coach-pill" data-act="guideTier" data-args='${JSON.stringify({v:bgp?'beginner':'bgp'})}' title="${esc(tr('guide.switch_tier_tip'))}">${bgp?'⚡ '+tr('guide.tier_bgp_short'):'🌱 '+tr('guide.tier_beginner_short')} ⇄</button>`;
  const regBtn=cnCity(S.home)?`<button class="coach-pill" data-act="guideOpen" data-args='{"tab":"china"}'>🇨🇳 ${tr('guide.cn_short_btn')}</button>`:'';
  const st=list[S.tut],txt=typeof st.t==='function'?st.t():st.t;
  el.innerHTML=`<div class="ct"><span class="cs">${tr('tutorial.step_n_of_total',{n:S.tut+1,total:list.length})} ${tierBtn}${regBtn}</span>${next}${esc(txt)}</div>${btn(tr('common.skip_tutorial'),'tutSkip',{},'ghost sm')}`;el.hidden=false;coachGlow();if(prev!==el.dataset.step)coachFrame();}
// Keep the first router between the phone HUD and the tutorial. Leave subsequent pans alone.
function coachFrame(){
  if(!S||S.tut==null||S.tut>1||!isPhone()||UI.sel?.id!==S.home||$('panel').hidden)return;
  const c=CITY[S.home],box=$('coach').getBoundingClientRect(),[l,r,t,b]=spFree();
  if(!box.width||!c)return;
  const top=Math.max(t,Math.min(130,CH*.22)),edge=Math.min(b,box.top);
  if(edge-top<50)return;
  cam.x=c.x-(l+r-CW)/2/cam.z;cam.y=c.y-(top+edge-CH)/2/cam.z;wrapCam();
}
addEventListener('resize',()=>{if(S?.tut===0||S?.tut===1)requestAnimationFrame(coachFrame);});
/* The glow follows the UI: re-rendering a panel drops the class, so renderLeft and renderPanel call this again. Only
   while the tutorial runs. A glowing button scrolled out of its panel is brought into view, once per button. */
function coachGlow(){document.querySelectorAll('.coach-glow').forEach(x=>x.classList.remove('coach-glow'));
  const list=S?tutList():TUT,st=S&&(S.tut!=null?list[S.tut]:hsGuideStep());if(!st||!st.sel||$('coach').hidden||st.idle&&st.idle())return;
  // Passes: on screen and not skipped, then loosened (a page without layout, like the tests', has nothing "on screen").
  let t=null;for(const [v,n] of [[1,1],[0,1],[1,0],[0,0]])for(const q of st.sel){if(t)break;for(const x of document.querySelectorAll(q))if((!v||x.getClientRects().length)&&!(n&&st.no&&st.no(x))){t=x;break;}}
  if(!t)return;t.classList.add('coach-glow');if(coachT===t)return;coachT=t;
  const sc=t.closest('.scroll,#leftBody');if(sc){const r=t.getBoundingClientRect(),q=sc.getBoundingClientRect();if(r.top<q.top||r.bottom>q.bottom)sc.scrollTop+=r.top-q.top-q.height/3;}}

