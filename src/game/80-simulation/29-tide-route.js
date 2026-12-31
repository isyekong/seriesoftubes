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
function maxArr(a){
  let m=-Infinity;
  for(let i=0;i<a.length;i++)if(a[i]>m)m=a[i];
  return m;
}
function makeTideArena(slots24){
  let buf=new Float64Array(Math.max(24*64,slots24*24)),off=0;
  return ()=>{
    if(off+24>buf.length){buf=new Float64Array(Math.max(buf.length,24*256));off=0;}
    const sub=buf.subarray(off,off+24);off+=24;return sub;
  };
}
function tideChannels(r,E,edges,L2C,NRES,NLOAD,HAS,PASS,NE,NC,NF,clients){
  const o=r.tide,s=o.series;
  if(r.hs)opsTideCloud(r);
  // Only cities that actually have upstream work get a second shape.
  // Reuse the client row index instead of adding another per-flow column.
  const groups=clients?.groups.length||0,origins=Object.keys(o.origins);
  const rows=NC+groups+origins.length,slots=groups?clients.slots:origins.length?new Int32Array(NF):null;
  const over=new Uint8Array(rows);
  const times=new Float64Array(rows*24),work=new Float64Array(rows);
  const demand=new Float64Array(NC*24),served=new Float64Array(NC*24);
  const init=new Uint8Array(NF),need=tideScratch(NF*24),open=new Int32Array(NF).fill(TIDE_ALL);
  const ex=E.length,nx=2*NE+NC,n=nx+2*ex,room=new Float64Array(n*24),floor=new Float64Array(n),ceiling=new Float64Array(n),mask=new Int32Array(n);
  const caps=new Float64Array(n);
  for(const k in edges){const e=edges[k];caps[e.i]=caps[NE+e.i]=e.cap;}
  const packet=new Float64Array(24),pathIds=new Int32Array(n+1),weights=new Float64Array(n+1);
  for(const c in r.cityDem){
    const ci=CIDX[c],i=ci*24,a=o.mix[c]?opsTideMix(c,o.mix[c]):null,peak=a?maxArr(a):0;
    s.cityDem[c]=demand.subarray(i,i+24);
    s.citySrv[c]=served.subarray(i,i+24);
    for(let h=0;h<24;h++){
      const f=peak>0?a[h]/peak:1;
      times[i+h]=f;work[ci]+=f;demand[i+h]=(r.cityDem[c]-(clients?.extra[ci]||0))*f;
    }
  }
  for(let j=0;j<origins.length;j++){
    const c=origins[j],u=o.origins[c],ci=CIDX[c],row=NC+groups+j;
    if(!(u.source>0))continue;
    const src=opsTideMix(c,u.mix),total=opsTideMix(c,o.mix[c]);
    u.row=row;
    slots.fill(row-NC+1,u.start,u.end);
    work[ci]=0;
    for(let h=0;h<24;h++){
      const a=u.access>1e-9?Math.max(0,total[h]-src[h])/u.access:0,b=src[h]/u.source;
      times[ci*24+h]=a;work[ci]+=a;
      times[row*24+h]=b;work[row]+=b;
      if(a>1)over[ci]=1;
      if(b>1)over[row]=1;
    }
  }
  if(groups)omRoutedShapes(clients,r,times,work,demand,NC);
  const rowMask=new Int32Array(rows),rowMinPos=new Float64Array(rows),rowCount=new Uint8Array(rows);
  for(let r0=0;r0<rows;r0++){
    const b0=r0*24;let m=0,minPos=Infinity,cnt=0;
    for(let h=0;h<24;h++){
      const v=times[b0+h];
      if(v>1)over[r0]=1;
      if(v>0){m|=1<<h;cnt++;if(v<minPos)minPos=v;}
    }
    rowMask[r0]=m;rowMinPos[r0]=cnt?minPos:0;rowCount[r0]=cnt;
  }
  const release=new Map(),base=new Float64Array(2*NE);
  for(const k in edges){
    const e=edges[k];
    base[e.i]=e.ld0;base[NE+e.i]=e.ld1;
    room.fill(e.res0,e.i*24,e.i*24+24);
    room.fill(e.res1,(NE+e.i)*24,(NE+e.i+1)*24);
  }
  for(let i=0;i<NC;i++)room.fill(NRES[i],(2*NE+i)*24,(2*NE+i+1)*24);
  for(const e of E){
    room.fill(e.cap-e.rx,(nx+e.xi)*24,(nx+e.xi+1)*24);
    room.fill(e.cap-e.tx,(nx+ex+e.xi)*24,(nx+ex+e.xi+1)*24);
  }
  // Static circuits, hauls and floods stay reserved. Dynamic jobs can
  // return room only on the actual links they got and never on L2-only
  // glass. A split path releases its allocation in the same proportions.
  for(const c of L2C)if(c.delivered){
    const peak=maxArr(c.delivered);
    if(!(peak>0))continue;
    const free=c.giveBack=new Float64Array(24);
    for(let h=0;h<24;h++)free[h]=1-c.delivered[h]/peak;
    for(const [path,a,,nodes] of c.parts){
      for(const i of nodes)if(HAS[i])addFree(2*NE+i,a,free);
      for(const e of path)if(e.links?.length===1){
        let v=release.get(e);if(!v)release.set(e,v=new Float64Array(24));
        opsTideAdd(v,free,a);
        if(!e.links[0].l2Only){addFree(e.i,a,free);addFree(NE+e.i,a,free);}
      }
    }
    for(const [e,x,a] of c.strands||[]){
      let v=release.get(x);if(!v)release.set(x,v=new Float64Array(24));
      opsTideAdd(v,free,a);
      if(!x.l.l2Only){addFree(e.i,a,free);addFree(NE+e.i,a,free);}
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
      const e=edges[k],j=e.i;
      e.res0=floor[j];e.res1=e.links.length?floor[NE+j]:e.res0;
      e.res=Math.min(e.res0,e.res1);
      let p=0,q=0;
      for(let h=0;h<24;h++){
        p=Math.max(p,initial[24*j+h]-room[24*j+h]);
        q=Math.max(q,initial[24*(NE+j)+h]-room[24*(NE+j)+h]);
      }
      e.ld0=base[j]+p;e.ld1=e.links.length?base[NE+j]+q:e.ld0;
      e.ld=Math.max(e.ld0,e.ld1);
    }
    for(const e of E){
      const j=nx+e.xi;
      e.rx=e.cap-floor[j];e.tx=e.cap-floor[ex+j];e.used=Math.max(e.rx,e.tx);
    }
    for(let i=0;i<NC;i++)if(HAS[i]){
      NRES[i]=floor[2*NE+i];NLOAD[i]=r.nodeCap[CITIES[i].id]-NRES[i];
    }
  }
  // At most one remembered walk per destination. This keeps the scratch
  // bounded by the city catalog, not the number of live origin pairs.
  const paths=new Array(NC),checked=new Int32Array(NC),lanes=new Int32Array(NC);
  return {revision:0,ex,over,rowMask,rowMinPos,rowCount,volume:0,caps,paths,checked,lanes,active:new Uint8Array(24),take:tideTake,record:tideRecord,commit,clients,room,initial,base,mask,ceiling,floor,nx,release,
    NE,NC,HAS,PASS,pathIds,weights,slots,served,open,packet,init,need,work,times};
}
// Path scratch is shared across calls. Only numeric resource and flow
// indices appear here. Masks skip hours already exhausted by an earlier
// flow and prevent an overflow from entering another port twice.
function tideTake(f,ci,x,P,want,remaining,keep,tx){
  const {mask,HAS,NE,nx,open}=this;
  const path=P.path,ni=P.ni,from=P.from||ni,last=ni.length-1;
  // Most attempts after a partial route have no remaining hour on
  // every resource. Check just the masks first. Path exhaustion must
  // still mark P.dead independently of the flow's open hours.
  const rx=1-tx,ex=this.ex,dst=ni[last],mixed=tx>0&&rx>0;
  let bits=this.lanes[dst];
  if(!mixed||this.paths[dst]!==P||this.checked[dst]!==this.revision){
    bits=TIDE_ALL;
    for(let i=0;i<path.length;i++){
      const l=path[i],j=l.i,ab=from[i]===l.ai?tx:rx;
      if(!l.links.length||ab>0)bits&=mask[j];
      if(l.links.length&&ab<1)bits&=mask[NE+j];
    }
    for(let i=0;i<=last;i++)if(HAS[ni[i]])bits&=mask[2*NE+ni[i]];
    if(!bits){if(mixed)P.dead=1;return 0;}
    if(mixed){this.paths[dst]=P;this.checked[dst]=this.revision;this.lanes[dst]=bits;}
  }
  const end=nx+x;
  bits&=open[f];
  if(rx>0)bits&=mask[end];if(tx>0)bits&=mask[end+ex];
  if(!bits)return 0;
  const {packet,pathIds,weights,floor,init,need,room,work,times,PASS,slots,NC,rowMask,rowMinPos,rowCount}=this;
  const b=f*24,row=slots&&slots[f]?NC+slots[f]-1:ci,src=row*24;
  const full=want>=remaining,take=full?remaining:want,hasRows=!!rowMask,rm=hasRows?rowMask[row]:TIDE_ALL;
  let count=0,whole=!init[f]&&!this.over?.[row]&&(hasRows?(full?open[f]===TIDE_ALL||(open[f]===rm&&take*work[row]>1e-8):
    take>0&&rowMinPos[row]>0&&take*work[row]>1e-8&&(remaining-take)*rowMinPos[row]>1e-8&&(open[f]===TIDE_ALL||open[f]===rm)):full);
  for(let i=0;i<path.length;i++){
    const l=path[i],j=l.i,ab=l.links.length?(from[i]===l.ai?tx:rx):1;
    if(ab>0){
      pathIds[count]=j;weights[count++]=ab;
      if(floor[j]<take*ab+keep*l.cap)whole=false;
    }
    if(ab<1){
      pathIds[count]=NE+j;weights[count++]=1-ab;
      if(floor[NE+j]<take*(1-ab)+keep*l.cap)whole=false;
    }
  }
  for(let i=0;i<=last;i++)if(HAS[ni[i]]){
    const j=2*NE+ni[i],w=i&&i<last?PASS[ni[i]]:1;
    pathIds[count]=j;weights[count++]=w;
    if(floor[j]<take*w)whole=false;
  }
  if(rx>0){
    pathIds[count]=end;weights[count++]=rx;
    if(floor[end]<take*rx)whole=false;
  }
  if(tx>0){
    pathIds[count]=end+ex;weights[count++]=tx;
    if(floor[end+ex]<take*tx)whole=false;
  }
  let total=0,next=0,n=24;
  // If even the smallest residual fits, all four windows get the entire
  // flow (or uniform ECMP slice). Avoid materialising need[] in that common case.
  if(whole){
    for(let h=0;h<24;h++)packet[h]=take*times[src+h];
    if(!full)next=rm;
    n=hasRows?rowCount[row]:24;
    if(n<14){
      n=0;const hits=this.active;
      for(let h=0;h<24;h++)if(packet[h]>0)hits[n++]=h;
    }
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
      const j=pathIds[i],at=j*24,coef=weights[i],reserve=keep?keep*this.caps[j]:0;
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
  this.volume=(whole?take*work[row]:total)/24;
  tideSpend(this,count,n);
  return whole?take:next?Math.min(remaining,total/work[row]):remaining;
}
function tideSpend(t,count,n){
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
    if(j>=t.nx){
      let max=0;
      for(let h=0;h<24;h++)if(room[at+h]>max)max=room[at+h];
      ceiling[j]=max;
    }
    if(active!==mask[j]){mask[j]=active;if(j<t.nx)changed=true;}
  }
  if(changed)t.revision++;
}
function tideRecord(ci,ratio,f,e,P){
  const {packet,clients,slots,served}=this;
  if(slots&&slots[f]&&clients&&slots[f]<=clients.groups.length)omRoutedTrace(clients.groups[slots[f]-1],packet,ratio,e,P);
  const off=ci*24;
  for(let h=0;h<24;h++)served[off+h]+=packet[h]*ratio;
}
// Split coincident edge load back over the exact ordered bundle. A hard
// circuit cannot migrate to a standby wave when time-varying IP traffic
// grows, nor can an L2-only member silently become a public route.
function tideBundle(r,e,t,L2K,alloc24){
  if(!e.links.length)return;
  const s=r.tide.series,peak=r.corridorDir[e.id]=[0,0];
  const list=e.links.length===1?null:L2K.get(e)||l2Links(e);
  const placed=list?.map(x=>t.release.get(x));
  for(const l of e.links)s.loadDir[l.id]=duplexHours(alloc24);
  for(let d=0;d<2;d++){
    const j=e.i+d*t.NE,at=j*24,before=t.floor[j]-(d?e.res1:e.res0);
    if(!list){
      const l=e.links[0],row=s.loadDir[l.id][l.a===e.a?d:1-d],released=t.release.get(e);
      let pk=0;
      for(let h=0;h<24;h++){
        const v=row[h]=Math.max(0,t.base[j]+before+t.initial[at+h]-t.room[at+h]-(released?.[h]||0));
        if(v>pk)pk=v;
      }
      peak[d]=pk;
      continue;
    }
    const rows=list.map(x=>s.loadDir[x.l.id][x.l.a===e.a?d:1-d]);
    let base=t.base[j];
    for(const x of list)base-=x.put;
    for(let h=0;h<24;h++){
      let left=Math.max(0,base+before+t.initial[at+h]-t.room[at+h]),sum=0;
      for(let i=0,k;i<list.length;i=k){
        let free=0;
        for(k=i;k<list.length&&list[k].ord===list[i].ord;k++){
          const x=list[k];
          sum+=rows[k][h]=Math.max(0,x.put-(placed[k]?.[h]||0));
          if(!x.l.l2Only)free+=Math.max(0,x.c-rows[k][h]);
        }
        if(free>0){
          const v=Math.min(left,free);left-=v;sum+=v;
          for(let m=i;m<k;m++)if(!list[m].l.l2Only)rows[m][h]+=v*Math.max(0,list[m].c-rows[m][h])/free;
        }
      }
      if(sum>peak[d])peak[d]=sum;
    }
  }
  for(const l of e.links)duplexPeak(r,'load',l.id,alloc24);
}
function duplexHours(alloc24){return alloc24?[alloc24(),alloc24()]:[new Float64Array(24),new Float64Array(24)];}
function duplexPeak(r,k,id,alloc24){
  const s=r.tide.series,[a,b]=s[k+'Dir'][id],row=s[k][id]=alloc24?alloc24():new Float64Array(24);
  let pa=0,pb=0;
  for(let h=0;h<24;h++){
    const va=a[h],vb=b[h];
    if(va>pa)pa=va;if(vb>pb)pb=vb;
    row[h]=va>vb?va:vb;
  }
  r[k+'Dir'][id]=[pa,pb];
  r[k][id]=pa>pb?pa:pb;
}
function duplexSample(a){
  const row=new Array(8);
  for(let j=0;j<8;j++)row[j]=(a[j*3]+a[j*3+1]+a[j*3+2])/3;
  return row;
}
function opsTideFinish(r,E,t,edges,L2K,L2C){
  const o=r.tide,s=o.series;
  let linkSlots=0;
  for(const k in edges)linkSlots+=edges[k].links.length;
  const alloc24=makeTideArena(Object.keys(r.nodeCap).length+3*(linkSlots+E.length)+32);
  for(const c in s.citySrv){
    const a=s.citySrv[c];let total=0;
    for(let h=0;h<24;h++)total+=a[h];
    // Post-routing filters and control-plane losses can only decrease the
    // delivered amount. Retain their effect on every observed hour.
    const expected=total*(r.citySrv[c]||0)/(t.before[CIDX[c]]||1);
    if(expected<total-1e-7){const f=expected/total;for(let h=0;h<24;h++)a[h]*=f;}
    opsTideAdd(o.total,a,1);
  }
  let fixed=r.egT.l2||0;
  for(const c of L2C)if(c.delivered){
    fixed-=maxArr(c.delivered);
    opsTideAdd(o.total,c.delivered,1);
  }
  for(let h=0;h<24;h++)o.total[h]+=Math.max(0,fixed);
  for(const c in r.nodeCap){
    const curve=s.nodeLoad[c]=alloc24(),i=2*t.NE+CIDX[c],peak=r.nodeLoad[c]||0;
    for(let h=0;h<24;h++)curve[h]=Math.max(0,peak+t.floor[i]-t.room[i*24+h]);
  }
  for(const k in edges)tideBundle(r,edges[k],t,L2K,alloc24);
  const uses=DUPLEX_PORTS;
  for(const e of E){
    if(e.k==='t'&&e.byC){
      const src=o.sources['$'+e.id]||={};
      for(const [i,[g]] of e.byC){const c=CITIES[i].id;src[c]=(src[c]||0)+g;}
    }
    const out=s[uses[e.kx]+'Dir'],[rx,tx]=out[e.id]||=duplexHours(alloc24),at=(t.nx+e.xi)*24;
    for(let h=0;h<24;h++){
      rx[h]+=clamp(e.cap-t.room[at+h]+e.J,0,e.cap);
      tx[h]+=clamp(e.cap-t.room[at+t.ex*24+h],0,e.cap);
    }
  }
  for(const k of uses)for(const id in s[k+'Dir'])duplexPeak(r,k,id,alloc24);
  if(t.clients)omRoutedMeter(t.clients,r,edges);
  omLanePlace(r);
  hubObserved(o);
  if(t.clients)omRoutedClose(t.clients,r);
  for(const id in s.useT){
    const pair=o.portsDir['$'+id]=s.useTDir[id].map(duplexSample);
    o.ports['$'+id]=pair[0].map((v,i)=>Math.max(v,pair[1][i]));
  }
}
