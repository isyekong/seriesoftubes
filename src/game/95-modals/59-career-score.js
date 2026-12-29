// Only include public metrics. Player names, account details, server IDs and contract partners
// are deliberately absent. Both the text export and image start without the network identity.
function careerCityMargin(){
  // Use the same average cost per Gbps as the capacity desk. Split multi-site contracts evenly.
  const by=new Map(),cpg=caiCpg(),add=(c,v)=>by.set(c,(by.get(c)||0)+v);
  for(const {b,m} of caiCust()){
    const cities=bCities(b).filter(c=>S.pops[c]);
    for(const c of cities)add(c,m/cities.length);
  }
  if(!hyper())for(const c in S.pops)if(S.pops[c].bb){
    const served=(R.cityEye[c]||0)*sfOf(R,c)*(R.bbF[c]??1);
    if(served>0)add(c,served*(EYE_RATE*arpuOf(c)-cpg));
  }
  return [...by].sort((a,b)=>b[1]-a[1])[0];
}
function careerScoreItems(){
  const c=S.career||{},hist=S.hist||[],rows=[];
  const item=(d,label,value='')=>rows.push({d,label,value});
  let abroad=c.abroad,best=c.best||0,bestDay=c.bestDay,recovered=c.recovered,duration=c.duration;
  // Older saves can still show records found in their retained daily history.
  if(!abroad&&CITY[S.home])for(const x in S.pops){
    const d=S.pops[x].day||0;
    if(CITY[x].cc!==CITY[S.home].cc&&(!abroad||d<abroad.d))abroad={d,city:x};
  }
  let run=0,out=0,prev=-1;
  for(const s of hist){
    const ratio=careerRatio(s.srv,s.dem);
    if(s.d!==prev+1){run=0;out=0;}prev=s.d;
    run=ratio>=.995?run+1:0;
    if(run>best){best=run;bestDay=s.d;}
    if(!out&&s.dem>1&&ratio<.85)out=s.d;
    if(out&&ratio>=.95){if(!recovered||s.d>recovered){duration=s.d-out;recovered=s.d;}out=0;}
  }
  item(abroad?.d,tr('career.abroad'),abroad?cityName(abroad.city):'—');
  item(recovered,tr('career.recovered'),recovered?tr('career.days',{n:duration}):'—');
  item(bestDay,tr('career.record'),best?tr('career.days',{n:best}):'—');
  for(const k of CAREER_TRACKS)if(c.wins?.[k])item(c.wins[k],tr('career.earned',{name:careerTitle(k)}));
  if(S.won)item(S.done?.t1,tr('common.tier_1'));
  if(S.baronWon)item(S.baronWon,tr('broker.glass_baron'));
  if(S.hs?.won)item(S.hs.won,tr('hyper_win.cloud_nine'));
  if(S.solWon)item(S.solWon,tr('specialist.speed_of_light'));
  if(S.scn?.done)item(S.scn.done,tr('common.scenario_complete'));
  const bestCity=careerCityMargin();
  item(S.day,tr('career.top_city'),bestCity?cityName(bestCity[0])+' · '+careerDelta(bestCity[1]):'—');
  const coop=hist.slice(-7).map(d=>d.coop?.g).filter(Number.isFinite);
  item(S.day,tr('career.coop',{n:coop.length}),coop.length?fmtG(coop.reduce((a,b)=>a+b,0)/coop.length):'—');
  item(S.day,tr('career.partner'),fmtG(S.links.filter(l=>l.fwv).reduce((v,l)=>v+(R.load[l.id]||0),0)));
  item(S.day,tr('common.peak_traffic'),fmtG(S.stats.peak||0));
  return rows.sort((a,b)=>(a.d??Infinity)-(b.d??Infinity));
}
function careerScoreModal(show=false){
  const id=show?esc(S.name)+' · AS'+S.asn:tr('career.anonymous');
  const entries=careerScoreItems().map(({d,label,value})=>`<li>
    <span>${Number.isFinite(d)?esc(dateStr(d)):'—'}</span> <b>${esc(label)}</b> ${esc(value)}</li>`).join('');
  careerDialog(tr('career.score'),`<div id="careerScore">
    <h3>${id}</h3>
    <ol class="career-time">${entries}</ol>
    <p class="note">${tr('career.margin_note')}</p>
    </div>
    <div class="btns">${btn(show?tr('career.hide_name'):tr('career.show_name'),'careerScore',{show:show?0:1},'ghost')}
      ${btn(tr('career.export'),'careerExport',{},'pink')}
      ${btn(tr('share_card.your_network_card'),'careerScore',{photo:1,show:show?1:0})}</div>
    <div class="btns">${btn(tr('common.keep_playing'),'keepPlaying',{},'pink')}
      ${btn(tr('title.build_a_network'),'newgame',{},'ghost',false,tr('slots.new_keeps_current'))}</div>`);
}
