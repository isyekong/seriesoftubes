function ocnAwardPanel(){
  const a=S.hub.cnAwards,f=ocnAwardFacts(R),names=ocnBadges();
  const notes=[tr('ops.badge.carriers'),tr('ops.badge.markets'),f.metro?tr('ops.badge.metro'):tr('ops.badge.west'),
    tr('ops.badge.hours'),tr('ops.badge.week'),tr('ops.badge.exits'),tr('ops.badge.cache'),tr('ops.badge.regions')];
  return `<section class="hub-card"><h3>${tr('ops.badge.head')} · ${Object.keys(a.won).length} / 8</h3>
    ${f.rows.map(([v,n],i)=>{
      const k=OCN_BADGES[i],won=own(a.won,k);
      return hubKv(names[i]+'<br><small>'+notes[i]+'</small>',won?'✓ '+dateStr(a.won[k]):Math.min(n,v)+' / '+n);
    }).join('')}</section>`;
}
