// One graph, one policy walk. Each path admission solves four UTC windows,
// each with six hourly lanes. This also keeps both three-hour samples within
// a window exact, without assuming the busiest hour is the same everywhere.
// The scalar routing tables record peak-equivalent delivered work; the device
// counters and invoices use physical (coincident) loads. No clock or RNG here.
const TIDE_ALL=(1<<24)-1;
const TIDE_WORK={need:new Float64Array(0)};
function tideScratch(n){
  // A cell is only read after that flow's first push on this pass.
  if(TIDE_WORK.need.length<n)TIDE_WORK.need=new Float64Array(n);
  return TIDE_WORK.need;
}
function tideChannels(r,E,edges,L2C,NRES,NLOAD,HAS,PASS,NE,NC,NF,clients){
  const o=r.tide,s=o.series;
  if(r.hs)opsTideCloud(r);
  const rows=NC+(clients?.groups.length||0),slots=clients?.groups.length?clients.slots:null;
  const times=new Float64Array(rows*24),work=new Float64Array(rows);
  const demand=new Float64Array(NC*24),served=new Float64Array(NC*24);
  const init=new Uint8Array(NF),need=tideScratch(NF*24),open=new Int32Array(NF).fill(TIDE_ALL);
  const nx=NE+NC,n=nx+E.length,room=new Float64Array(n*24),floor=new Float64Array(n),ceiling=new Float64Array(n),mask=new Int32Array(n);
  const packet=new Float64Array(24),pathIds=new Int32Array(n+1),weights=new Float64Array(n+1);
  for(const c in r.cityDem){
    const ci=CIDX[c],i=ci*24,a=o.mix[c]?opsTideMix(c,o.mix[c]):null,peak=a?Math.max(...a):0;
    s.cityDem[c]=demand.subarray(i,i+24);
    s.citySrv[c]=served.subarray(i,i+24);
    for(let h=0;h<24;h++){
      const f=peak>0?a[h]/peak:1;
      times[i+h]=f;work[ci]+=f;demand[i+h]=(r.cityDem[c]-(clients?.extra[ci]||0))*f;
    }
  }
  if(slots)omRoutedShapes(clients,r,times,work,demand,NC);
  const release=new Map(),base=new Float64Array(NE);
  for(const k in edges){
    const e=edges[k];
    base[e.i]=e.ld;room.fill(e.res,e.i*24,e.i*24+24);
  }
  for(let i=0;i<NC;i++)room.fill(NRES[i],(NE+i)*24,(NE+i+1)*24);
  for(const e of E)room.fill(e.cap-e.used,(nx+e.xi)*24,(nx+e.xi+1)*24);
  // Static circuits, hauls and floods stay reserved. Dynamic jobs can
  // return room only on the actual links they got and never on L2-only
  // glass. A split path releases its allocation in the same proportions.
  for(const c of L2C)if(c.delivered){
    const peak=Math.max(...c.delivered);
    if(!(peak>0))continue;
    const free=c.giveBack=new Float64Array(24);
    for(let h=0;h<24;h++)free[h]=1-c.delivered[h]/peak;
    for(const [path,a,,nodes] of c.parts){
      for(const i of nodes)if(HAS[i])addFree(NE+i,a,free);
      for(const e of path)if(e.links?.length===1){
        let v=release.get(e);if(!v)release.set(e,v=new Float64Array(24));
        opsTideAdd(v,free,a);
        if(!e.links[0].l2Only)addFree(e.i,a,free);
      }
    }
    for(const [e,x,a] of c.strands||[]){
      let v=release.get(x);if(!v)release.set(x,v=new Float64Array(24));
      opsTideAdd(v,free,a);
      if(!x.l.l2Only)addFree(e.i,a,free);
    }
  }
  function addFree(j,g,ratio){
    const p=j*24;
    for(let h=0;h<24;h++)room[p+h]+=ratio[h]*g;
  }
  for(let j=0;j<n;j++){
    const a=j*24;let bits=0,min=Infinity,max=0;
    for(let h=0;h<24;h++){
      const x=room[a+h];
      if(x>1e-7)bits|=1<<h;
      if(x<min)min=x;if(x>max)max=x;
    }
    mask[j]=bits;floor[j]=min;ceiling[j]=max;
  }
  const initial=room.slice();
  function commit(){
    // Bulk replication runs last. It may take only room available throughout
    // the day, never evicting interactive traffic from an individual hour.
    for(const k in edges){
      const e=edges[k];e.res=floor[e.i];
      let peak=0;
      for(let h=0;h<24;h++)peak=Math.max(peak,initial[24*e.i+h]-room[24*e.i+h]);
      e.ld+=peak;
    }
    for(const e of E)e.used=e.cap-floor[nx+e.xi];
    for(let i=0;i<NC;i++)if(HAS[i]){
      NRES[i]=floor[NE+i];NLOAD[i]=r.nodeCap[CITIES[i].id]-NRES[i];
    }
  }
  // At most one remembered walk per destination. This keeps the scratch
  // bounded by the city catalog, not the number of live origin pairs.
  const paths=new Array(NC),checked=new Int32Array(NC),lanes=new Int32Array(NC);
  return {revision:0,paths,checked,lanes,active:new Uint8Array(24),take:tideTake,record:tideRecord,commit,clients,room,initial,base,mask,ceiling,floor,nx,release,
    NE,NC,HAS,PASS,pathIds,weights,slots,served,open,packet,init,need,work,times};
}
// Path scratch is shared across calls. Only numeric resource and flow
// indices appear here. Masks skip hours already exhausted by an earlier
// flow and prevent an overflow from entering another port twice.
function tideTake(f,ci,x,P,want,remaining,keep){
  const {mask,HAS,NE,nx,open}=this;
  const path=P.path,ni=P.ni,last=ni.length-1;
  // Most attempts after a partial route have no remaining hour on
  // every resource. Check just the masks first. Path exhaustion must
  // still mark P.dead independently of the flow's open hours.
  const dst=ni[0];
  let bits=this.lanes[dst];
  if(this.paths[dst]!==P||this.checked[dst]!==this.revision){
    bits=TIDE_ALL;
    for(let i=0;i<path.length;i++)bits&=mask[path[i].i];
    for(let i=0;i<=last;i++)if(HAS[ni[i]])bits&=mask[NE+ni[i]];
    if(!bits){P.dead=1;return 0;}
    this.paths[dst]=P;this.checked[dst]=this.revision;this.lanes[dst]=bits;
  }
  const end=nx+x;
  bits&=mask[end]&open[f];
  if(!bits)return 0;
  const {packet,pathIds,weights,floor,init,need,room,work,times,PASS,slots,NC}=this;
  let count=0,whole=!init[f]&&want>=remaining&&floor[end]>=remaining;
  for(let i=0;i<path.length;i++){
    const j=path[i].i;
    pathIds[count]=j;weights[count++]=1;
    if(floor[j]<remaining+keep*path[i].cap)whole=false;
  }
  for(let i=0;i<=last;i++)if(HAS[ni[i]]){
    const j=NE+ni[i],w=i&&i<last?PASS[ni[i]]:1;
    pathIds[count]=j;weights[count++]=w;
    if(floor[j]<remaining*w)whole=false;
  }
  pathIds[count]=end;weights[count++]=1;
  const b=f*24,row=slots&&slots[f]?NC+slots[f]-1:ci,src=row*24;
  let total=0,next=0,n=24;
  // If even the smallest residual fits, all four windows get the entire
  // flow. Avoid materialising the remaining demand in that common case.
  if(whole){
    for(let h=0;h<24;h++)packet[h]=remaining*times[src+h];
  }else{
    if(!init[f]){
      for(let h=0;h<24;h++)need[b+h]=remaining*times[src+h];
      init[f]=1;
    }
    const share=want<remaining?want/remaining:1;
    // Preserve the four six-hour windows. Restrict only on
    // resources whose smallest remaining lane could actually bind.
    let peak=0;
    for(let a=0;a<24;a+=6){
      const lanes=63<<a;
      if(!(bits&lanes)){
        next|=open[f]&lanes;
        for(let h=a;h<a+6;h++)packet[h]=0;
        continue;
      }
      for(let h=a;h<a+6;h++){
        const g=packet[h]=need[b+h]*share;
        if(g>peak)peak=g;
      }
    }
    for(let i=0;i<count;i++){
      const j=pathIds[i],at=j*24,coef=weights[i],reserve=i<path.length?keep*path[i].cap:0;
      if((floor[j]-reserve)/coef>=peak)continue;
      for(let h=0;h<24;h++){
        const cap=(room[at+h]-reserve)/coef;
        if(cap<packet[h])packet[h]=cap>0?cap:0;
      }
    }
    n=0;
    const hits=this.active;
    for(let h=0;h<24;h++){
      const pay=packet[h];total+=pay;
      if(pay>0)hits[n++]=h;
      if(need[b+h]-pay>1e-9)next|=1<<h;
    }
    if(!(total>1e-9))return 0;
    for(let h=0;h<24;h++)need[b+h]-=packet[h];
  }
  open[f]=next;
  tideSpend(this,count-1,end,n);
  return next?Math.min(remaining,total/work[row]):remaining;
}
function tideSpend(t,count,end,n){
  const {room,mask,floor,ceiling,pathIds,weights,packet,active:hits}=t;
  // The admission loop only subtracts non-negative packets. For routers
  // and spans, the floor is monotone and a lane cannot reopen during this
  // pass. Only an exit needs its exact maximum available capacity.
  let changed=false;
  for(let i=0;i<count;i++){
    const j=pathIds[i],at=j*24,coef=weights[i];
    let active=mask[j],min=floor[j];
    if(n<14){
      for(let k=0;k<n;k++){
        const h=hits[k],left=room[at+h]-=packet[h]*coef;
        if(left<=1e-7)active&=~(1<<h);
        if(left<min)min=left;
      }
    }else for(let h=0;h<24;h++){
      const left=room[at+h]-=packet[h]*coef;
      if(left<=1e-7)active&=~(1<<h);
      if(left<min)min=left;
    }
    floor[j]=min>0?min:0;
    if(active!==mask[j]){mask[j]=active;changed=true;}
  }
  if(changed)t.revision++;
  let active=0,min=Infinity,max=0;
  for(let h=0;h<24;h++){
    const left=room[end*24+h]-=packet[h];
    if(left>1e-7)active|=1<<h;
    if(left<min)min=left;if(left>max)max=left;
  }
  floor[end]=min>0?min:0;ceiling[end]=max;mask[end]=active;
}
function tideRecord(ci,ratio,f,e,P){
  const {packet,clients,slots,served}=this;
  if(slots&&slots[f])omRoutedTrace(clients.groups[slots[f]-1],packet,ratio,e,P);
  const off=ci*24;
  for(let h=0;h<24;h++)served[off+h]+=packet[h]*ratio;
}
// Split coincident edge load back over the exact ordered bundle. A hard
// circuit cannot migrate to a standby wave when time-varying IP traffic
// grows, nor can an L2-only member silently become a public route.
function tideBundle(r,e,t,L2K){
  const series=r.tide.series.load,at=e.i*24;
  if(!e.links?.length)return;
  const before=t.floor[e.i]-e.res; // bulk work placed after the IP pass
  if(e.links.length===1){
    const id=e.links[0].id,curve=series[id]=new Float64Array(24),released=t.release.get(e);
    for(let h=0;h<24;h++)curve[h]=Math.max(0,t.base[e.i]+before+t.initial[at+h]-t.room[at+h]-(released?.[h]||0));
    r.load[id]=Math.max(...curve);
    return;
  }
  const list=L2K.get(e)||l2Links(e);
  const rows=list.map(x=>series[x.l.id]=new Float64Array(24)),placed=list.map(x=>t.release.get(x));
  // Non-IP traffic on the physical edge before the IP pass.
  let base=t.base[e.i];
  for(const x of list)base-=x.put;
  for(let h=0;h<24;h++){
    let left=Math.max(0,base+before+t.initial[at+h]-t.room[at+h]);
    for(let i=0,j;i<list.length;i=j){
      let free=0;
      for(j=i;j<list.length&&list[j].ord===list[i].ord;j++){
        const x=list[j];
        rows[j][h]=Math.max(0,x.put-(placed[j]?.[h]||0));
        if(!x.l.l2Only)free+=Math.max(0,x.c-rows[j][h]);
      }
      if(free>0){
        const v=Math.min(left,free);left-=v;
        for(let k=i;k<j;k++)if(!list[k].l.l2Only)rows[k][h]+=v*Math.max(0,list[k].c-rows[k][h])/free;
      }
    }
  }
  for(let i=0;i<list.length;i++)r.load[list[i].l.id]=Math.max(...rows[i]);
}
function opsTideFinish(r,E,t,edges,L2K,L2C){
  const o=r.tide,s=o.series;
  for(const c in s.citySrv){
    const a=s.citySrv[c],d=s.cityDem[c],total=a.reduce((x,y)=>x+y,0);
    // Post-routing filters and control-plane losses can only decrease the
    // delivered amount. Retain their effect on every observed hour.
    const expected=t.clients?total*(r.citySrv[c]||0)/(t.clients.before[CIDX[c]]||1):
      d.reduce((x,y)=>x+y,0)*(r.citySrv[c]||0)/(r.cityDem[c]||1);
    if(expected<total-1e-7)for(let h=0;h<24;h++)a[h]*=expected/total;
    opsTideAdd(o.total,a,1);
  }
  let fixed=r.egT.l2||0;
  for(const c of L2C)if(c.delivered){
    fixed-=Math.max(...c.delivered);
    opsTideAdd(o.total,c.delivered,1);
  }
  for(let h=0;h<24;h++)o.total[h]+=Math.max(0,fixed);
  for(const c in r.nodeCap){
    const curve=s.nodeLoad[c]=new Float64Array(24),i=t.NE+CIDX[c],peak=r.nodeLoad[c]||0;
    for(let h=0;h<24;h++)curve[h]=Math.max(0,peak+t.floor[i]-t.room[i*24+h]);
  }
  for(const k in edges)tideBundle(r,edges[k],t,L2K);
  const uses=['useT','useIx','usePni','useCache'];
  for(const e of E){
    if(e.k==='t'&&e.byC){
      const src=o.sources['$'+e.id]||={};
      for(const [i,[g]] of e.byC){const c=CITIES[i].id;src[c]=(src[c]||0)+g;}
    }
    const out=s[uses[e.kx]],a=out[e.id]||(out[e.id]=new Float64Array(24)),at=(t.nx+e.xi)*24;
    for(let h=0;h<24;h++)a[h]+=Math.min(e.cap,Math.max(0,e.cap-t.room[at+h]+e.J));
  }
  for(const k of uses)for(const id in s[k])r[k][id]=Math.max(...s[k][id]);
  if(t.clients)omRoutedMeter(t.clients,r,edges);
  hubObserved(o);
  if(t.clients)omRoutedClose(t.clients,r);
  for(const id in s.useT){
    const a=s.useT[id],row=o.ports['$'+id]=new Array(8);
    for(let j=0;j<8;j++)row[j]=(a[j*3]+a[j*3+1]+a[j*3+2])/3;
  }
}
