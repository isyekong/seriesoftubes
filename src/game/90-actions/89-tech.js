const TECH_DRAFT=new WeakMap();
function techDraft(){
  let a=TECH_DRAFT.get(S);
  if(!a){a={k:'router',region:'*',page:0};TECH_DRAFT.set(S,a);}
  return a;
}
const techManifest=rows=>hstr(rows.map(q=>q.stamp+'@'+q.price).join(','));
function techAct(action,d={}){
  if(!opsOn()||chFrozen())return false;
  const t=S.hub.tech,b=t.batch;
  if(action==='techSelect'){
    const a=techDraft();
    if(d.key==='k'&&TECH_WAYS.includes(d.v))a.k=d.v;
    else if(d.key==='region'&&(d.v==='*'||own(REG,d.v)))a.region=d.v;
    a.page=0;return false;
  }
  if(action==='techPage'){techDraft().page=int(d.page,0,10000,0);return false;}
  if(action==='techBudget'&&TECH_LIMITS.includes(+d.v)){t.budget=+d.v;return true;}
  if(action==='techStart'&&!b){
    const rows=techPreview(d.k,d.region,d.id);
    if(!rows.length||rows.length>10000||techManifest(rows)!==d.token)return false;
    t.batch={k:d.k,region:d.region||'*',paid:false,start:-1,paused:false,count:0,reason:'',
      queue:rows.map(({id,stamp,price})=>({id,stamp,price}))};
    return true;
  }
  if(!b)return false;
  if(action==='techPause'){b.paused=!b.paused;return true;}
  if(action==='techAbort'){t.batch=null;return true;}
  if(action==='techSkip'&&b.reason==='rollback'){
    b.paid=false;b.queue.shift();b.reason='';
    if(!b.queue.length)t.batch=null;
    return true;
  }
  return false;
}
