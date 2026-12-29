Object.assign(ACT,{
  empireChoose:({y,v,career})=>{
    if(!opsOn())return;
    EMPIRE_SELECTION.set(S.hub.empire,{y:+(v??y),career:!!career});
    hubOpen({tab:'report'},true);
  },
  empireShare:({y,career,json})=>{
    if(!opsOn()||!S.hub.empire.years.some(a=>a.y===y))return;
    const name='network-'+(career?'history-':'year-')+y;
    if(json)return saveDl(JSON.stringify(empirePublic(y,career),null,2),'',name+'.json');
    // Use the exact local preview, including its reporting period. No
    // secondary request or re-render if the simulation advances mid-click.
    const img=document.querySelector('.empire-preview img');
    const error=()=>toast(tr('ops.empire.error'),'bad');
    if(!img||+img.dataset.year!==y||+img.dataset.story!==+!!career)return error();
    img.decode().then(()=>{
      const canvas=document.createElement('canvas');
      canvas.width=1920;canvas.height=1200;
      canvas.getContext('2d').drawImage(img,0,0,1920,1200);
      canvas.toBlob(b=>{
        if(!b)return error();
        const a=document.createElement('a');a.href=URL.createObjectURL(b);
        a.download=name+'.png';document.body.appendChild(a);a.click();
        a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
      },'image/png');
    }).catch(error);
  }
});
