// The title screen's "Play with others" switch and its server picker (95-modals/47-fed-start.js).
Object.assign(ACT,{
 // Turning it on is what fetches the registry: nothing is requested before the player asks. Offline it stays off.
 fsSet:({on}={})=>{if(!fsCan()||!fsOnline()){fsPaint();return;}const f=fsUI();f.on=on===true;f.note=null;if(f.on)fsLoad(true);fsPaint();},
 fsPick:({url}={})=>{if(typeof url!=='string'||!UI.fs)return;UI.fs.url=url;UI.fs.picked=true;UI.fs.typed='';fsPaint(false);},
});
Object.assign(ACT,{
 titleLobby,titleOnlineNew:()=>titleOnlineNew(),titleNetwork:({id})=>titleNetwork(id),
 titleRanked:()=>{
   if(UI.onlineSetup&&$('titleServerNext')&&titleRankBlocked()){
     UI.onlineSetup.ranked=true;UI.tco='global';tLvl('normal');homeRefresh();return titleStep('server');
   }
   if($('lobbyNetworks'))return titleOnlineNew(null,true);
   if(!fuShown())return;
   if(UI.fu?.v==='blocked'&&UI.fu.entry)return titleOnlineNew(UI.fu.entry,true);
   if(S&&UI.started&&UI.fu?.v==='confirm'&&fedIsRankedUrl(UI.fu.url))titleOnlineNew({...slotMeta(S,null),id:UI.slot},true);
 },
 titleCopy:()=>{if(UI.fu?.v==='blocked'&&UI.fu.entry)titleOnlineNew(UI.fu.entry);},
 titleSoloStart:()=>{if(UI.tstep==='server'&&UI.onlineSetup)ACT.start({solo:true});},
 titleRetryServers:()=>{if($('lobbySite'))return titleLobbySite(true);if(FS.busy)return;FS.fetched=false;fsLoad(true);},
});
