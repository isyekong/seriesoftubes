// Ten active sites on a three-continent ring. All traffic is ordinary DIA,
// each carrier has real PNIs at its listed facilities. No injected routing.
module.exports = (ev, wholesale=true) => ev(`(()=>{
beginGame('Global','fra',{mode:'normal',preset:'oncall',rules:{mods:${wholesale?"['wholesale']":'[]'}}});if(UI.pendGame)ACT.pitchSkip();closeModal();
S.cash=1e11;S.lvl=6;S.nextFail=S.nextEvent=1e9;
for(const g of GOALS)S.done[g.id]=0;delete S.done.t1;
S.transit=[];S.pni=[];S.links=[];S.grace=null;S.biz=[];
const cities=['fra','ams','lon','par','nyc','ash','chi','lax','sin','dxb'];
for(const [i,c] of cities.entries()){
 S.pops[c]={day:0,bb:null,boost:0,down:0,routers:4,rgen:7,gen:true};
 const d=cities[(i+1)%cities.length];
 S.links.push({id:'l'+c,a:c,b:d,kind:'wave',tier:4,km:kmBetween(c,d),sub:false,cable:null,mo:0,trench:'l'+c,cut:0,day:0,ready:0});
 S.biz.push({id:'b'+c,name:'DIA'+c,type:'dia',city:c,bw:180,rate:600,reqs:[],mood:100,since:0,te:3650});
 for(const n of t1Need())if(n.pops.includes(c))S.pni.push({id:c+n.id,net:n.id,city:c,tier:3,site:'a'});
}
compute();
})()`);
