// A repeatable regional slice with active IX, PNI and parallel carriers, for
// frequent measurements. Pass --huge to keep all 402 sites and 1,054 spans.
const huge=require('../../tests/fixtures/huge-network.json');
function regionalFixture(){
  const save=structuredClone(huge),cities=new Set([save.home]);
  const adj=new Map();
  for(const {a,b} of save.links)for(const [u,v] of [[a,b],[b,a]]){
    if(!adj.has(u))adj.set(u,new Set());
    adj.get(u).add(v);
  }
  const scores=new Map();
  const add=c=>{
    cities.add(c);scores.delete(c);
    for(const next of adj.get(c)||[])if(!cities.has(next)&&save.pops[next])scores.set(next,1+(scores.get(next)||0));
  };
  add(save.home);
  while(cities.size<160){
    let next,best=0;
    for(const [c,n] of scores)if(n>best){next=c;best=n;}
    add(next||Object.keys(save.pops).find(c=>!cities.has(c)));
  }
  for(const k of ['pops','ixp','rs','ixn','ixSite']){
    for(const c of Object.keys(save[k]||{}))if(!cities.has(c.split('~')[0]))delete save[k][c];
  }
  for(const k of ['transit','pni','caches','biz'])save[k]=save[k].filter(p=>cities.has(p.city)&&
    (!p.city2||cities.has(p.city2))&&(!Array.isArray(p.sites)||p.sites.every(c=>cities.has(c))));
  save.links=save.links.filter(l=>cities.has(l.a)&&cities.has(l.b));
  const lines=save.links.filter(l=>l.kind==='wave');
  for(let i=0;save.links.length<600;i++)save.links.push({...lines[i%lines.length],id:'regional'+i});
  return save;
}
module.exports=process.argv.includes('--huge')?huge:regionalFixture();
