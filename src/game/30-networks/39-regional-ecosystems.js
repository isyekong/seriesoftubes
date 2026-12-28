// Regional streaming, cloud, broadband, and multi-tier IDC ecosystems (2-4 level customer cones).
// Non-Chinese carriers keep their canonical English names; Chinese-region entities (TW/HK/MO/CN) may carry zh display names.
NETS.push(
 // Japan (JP): carriers -> IDC/cloud -> streaming/content (3-hop cone: dwg -> skr -> iij -> ntt)
 {id:'sbm',name:'SoftBank BB',asn:17676,type:'t2',cc:'JP',eco:1,pol:'selective',minIx:10,minPni:30,price:7,share:.00009,up:['ntt','tly'],col:'#7A869A',pops:['tok','osa','fuk','ngo','cts','sdi','hkg','sin','lax'],ix:['tok','osa','fuk','hkg','sin'],blurb:tr('networks.eco_sbm')},
 {id:'iij',name:'IIJ',asn:2497,type:'t2',cc:'JP',eco:1,pol:'selective',minIx:6,minPni:20,price:6,share:.00007,up:['ntt','cog'],col:'#004098',pops:['tok','osa','fuk','ngo','sjc','lax','lon','sin'],ix:['tok','osa','fuk','sjc','lax','lon','sin'],blurb:tr('networks.eco_iij')},
 {id:'skr',name:'SAKURA internet',asn:9370,type:'t2',cc:'JP',eco:1,pol:'open',price:7,share:.00004,up:['iij','ntt'],col:'#E64B7B',pops:['tok','osa','cts'],ix:['tok','osa'],blurb:tr('networks.eco_skr')},
 {id:'lyc',name:'LY Corp (LINE Yahoo)',asn:24282,type:'cdn',cc:'JP',eco:1,pol:'selective',minIx:5,minPni:20,share:.00007,up:['sbm','ntt'],col:'#06C755',pops:['tok','osa','fuk','sin'],ix:['tok','osa'],blurb:tr('networks.eco_lyc')},
 {id:'abm',name:'AbemaTV (CyberAgent)',asn:131915,type:'cdn',cc:'JP',eco:1,pol:'open',share:.00005,up:['iij','sbm'],cache:{name:'Abema Edge Node',min:6},col:'#10B981',pops:['tok','osa'],ix:['tok','osa'],blurb:tr('networks.eco_abm')},
 {id:'dwg',name:'Dwango (Niconico)',asn:131149,type:'cdn',cc:'JP',eco:1,pol:'open',share:.00003,up:['skr'],col:'#374151',pops:['tok'],ix:['tok'],blurb:tr('networks.eco_dwg')},
 // South Korea (KR): domestic cloud/streaming/IDC
 {id:'kix',name:'KINX',asn:9957,type:'t2',cc:'KR',eco:1,pol:'selective',minIx:4,minPni:15,price:8,share:.00004,up:['ntt','pcc'],col:'#1E40AF',pops:['icn','tok','hkg','lax'],ix:['icn','tok','hkg'],blurb:tr('networks.eco_kix')},
 {id:'nvr',name:'NAVER Cloud',asn:23576,type:'cdn',cc:'KR',eco:1,pol:'selective',minIx:6,minPni:20,share:.00007,up:['ktt','ntt'],col:'#03C75A',pops:['icn','tok','sin','hkg','fra','sjc'],ix:['icn','tok','sin','hkg'],blurb:tr('networks.eco_nvr')},
 {id:'kko',name:'Kakao',asn:38099,type:'cdn',cc:'KR',eco:1,pol:'selective',minIx:5,minPni:20,share:.00006,up:['skb','ktt'],col:'#FEE500',pops:['icn','tok','hkg'],ix:['icn','hkg'],blurb:tr('networks.eco_kko')},
 {id:'afv',name:'SOOP (AfreecaTV)',asn:38664,type:'cdn',cc:'KR',eco:1,pol:'open',share:.00003,up:['kix','ktt'],col:'#2563EB',pops:['icn','hkg','sin'],ix:['icn'],blurb:tr('networks.eco_afv')},
 // Taiwan (TW): broadband, carrier-neutral IDC (Chief), and streaming downstream (2-hop cone: bhm -> twn -> cht/ntt)
 {id:'twm',name:'Taiwan Mobile',asn:24158,type:'eye',cc:'TW',eco:1,pol:'selective',minIx:6,minPni:20,share:.00006,up:['cht','ntt'],col:'#FF6600',pops:['tpe','tao','tnn','hkg'],ix:['tpe','hkg'],blurb:tr('networks.eco_twm')},
 {id:'twn',name:'Chief Telecom',asn:17408,type:'t2',cc:'TW',eco:1,pol:'open',price:7,share:.00004,up:['ntt','pcc','cht'],col:'#0284C7',pops:['tpe','hkg','tok','sin','lax'],ix:['tpe','hkg','tok','sin'],blurb:tr('networks.eco_twn')},
 {id:'bhm',name:'Bahamut (Gamer.com.tw)',asn:131637,type:'cdn',cc:'TW',eco:1,pol:'open',share:.00003,up:['twn'],col:'#0EA5E9',pops:['tpe'],ix:['tpe'],blurb:tr('networks.eco_bhm')},
 // Southeast Asia (SG / ID / MY / TH / VN / PH)
 {id:'sea',name:'Sea Group (Shopee/Garena)',asn:138697,type:'cdn',cc:['SG','ID','MY','TH','VN','PH','TW'],eco:1,pol:'open',share:.00007,up:['sgt','ntt'],col:'#EE4D2D',pops:['sin','jkt','kul','bkk','sgn','mnl','tpe','hkg'],ix:['sin','jkt','kul','bkk','mnl','tpe','hkg'],blurb:tr('networks.eco_sea')},
 {id:'grb',name:'Grab',asn:137024,type:'cdn',cc:['SG','ID','MY','TH','VN','PH'],eco:1,pol:'open',share:.00004,up:['sgt','pcc'],col:'#00B14F',pops:['sin','jkt','kul','bkk','sgn','mnl'],ix:['sin','jkt','kul'],blurb:tr('networks.eco_grb')},
 {id:'m1s',name:'M1 Singapore',asn:4773,type:'eye',cc:'SG',eco:1,pol:'selective',minIx:5,minPni:15,share:.00003,up:['sgt','ntt'],col:'#F59E0B',pops:['sin','hkg'],ix:['sin'],blurb:tr('networks.eco_m1s')},
 {id:'biz',name:'Biznet Networks',asn:17451,type:'t2',cc:'ID',eco:1,pol:'open',price:7,share:.00004,up:['sgt','ntt','tat'],col:'#0054A6',pops:['jkt','sub','sin'],ix:['jkt','sin'],blurb:tr('networks.eco_biz')},
 {id:'vid',name:'Vidio (Emtek)',asn:138850,type:'cdn',cc:'ID',eco:1,pol:'open',share:.00003,up:['biz','tsf'],col:'#E11D48',pops:['jkt','sin'],ix:['jkt','sin'],blurb:tr('networks.eco_vid')},
 // Europe (DE / GB / FR / NL / FI): cloud, streaming & multi-tier IDC
 {id:'htz',name:'Hetzner Online',asn:24940,type:'t2',cc:['DE','FI'],eco:1,pol:'open',price:4.5,share:.00007,up:['tly','lvl','dtk'],col:'#D50C2D',pops:['fra','hel','ash','sjc','sin'],ix:['fra','hel','ash','sin'],blurb:tr('networks.eco_htz')},
 {id:'bbc',name:'BBC iPlayer',asn:2818,type:'cdn',cc:'GB',eco:1,pol:'open',share:.00005,up:['btt','tly'],cache:{name:'BBC iPlayer Edge',min:8},col:'#111827',pops:['lon','man','edi'],ix:['lon','man'],blurb:tr('networks.eco_bbc')},
 {id:'cpl',name:'Canal+ / myCANAL',asn:34729,type:'cdn',cc:'FR',eco:1,pol:'selective',minIx:5,minPni:15,share:.00004,up:['tng','sfe'],col:'#1E1E24',pops:['par','mrs','lys'],ix:['par','mrs'],blurb:tr('networks.eco_cnl')},
 {id:'ino',name:'IONOS / 1&1',asn:8560,type:'cdn',cc:'DE',eco:1,pol:'selective',minIx:5,minPni:18,share:.00004,up:['dtk','tly'],col:'#003D8F',pops:['fra','ber','lon','par','mad'],ix:['fra','lon','par'],blurb:tr('networks.eco_ino')},
 {id:'lsw',name:'Leaseweb',asn:60781,type:'t2',cc:['NL','DE','US','SG'],eco:1,pol:'open',price:4,share:.00005,up:['tly','cog','ntt'],col:'#10B981',pops:['ams','fra','lon','ash','dal','sjc','sin','tok','syd'],ix:['ams','fra','lon','ash','sjc','sin','tok','syd'],blurb:tr('networks.eco_lsw')},
 {id:'vls',name:'Velia Edge IDC',asn:29066,type:'cdn',cc:'DE',eco:1,pol:'open',share:.00003,up:['htz','lsw'],col:'#4F46E5',pops:['fra','ams'],ix:['fra'],blurb:tr('networks.eco_vls')},
 // India (IN), Brazil (BR), US/Global & Middle East (SA/AE/EG)
 {id:'hst',name:'JioStar (Hotstar)',asn:134963,type:'cdn',cc:'IN',eco:1,pol:'selective',minIx:6,minPni:20,share:.00007,up:['jio','atl'],cache:{name:'JioStar Sports Edge',min:8},col:'#1D4ED8',pops:['bom','del','maa','blr','hyd','sin'],ix:['bom','del','maa','blr'],blurb:tr('networks.eco_hst')},
 {id:'gbl',name:'Globoplay',asn:28604,type:'cdn',cc:'BR',eco:1,pol:'open',share:.00006,up:['viv','clr'],cache:{name:'Globo Edge Cache',min:6},col:'#0085FF',pops:['rio','sao','bsb','mia'],ix:['rio','sao','bsb'],blurb:tr('networks.eco_gbl')},
 {id:'dzy',name:'Disney+ / Hulu',asn:36408,type:'cdn',cc:['US','CA','GB','AU'],eco:1,pol:'selective',minIx:8,minPni:25,share:.00007,up:['lvl','tly'],col:'#113CCF',pops:['lax','sjc','nyc','ash','dal','chi','tor','lon','fra','ams','tok','syd','sin'],ix:['lax','nyc','ash','lon','fra','ams','tok','syd','sin'],blurb:tr('networks.eco_dzy')},
 {id:'ora',name:'Oracle Cloud (OCI)',asn:31898,type:'cdn',cc:'US',eco:1,pol:'open',share:.00007,up:['lvl','ntt'],col:'#C74634',pops:['ash','phx','sjc','chi','lon','fra','ams','par','zrh','tok','osa','icn','sin','bom','hyd','syd','mel','sao','dxb','jed'],ix:['ash','sjc','lon','fra','ams','tok','sin','syd','sao'],blurb:tr('networks.eco_ora')},
 {id:'shd',name:'Shahid (MBC)',asn:199180,type:'cdn',cc:['SA','AE','EG'],eco:1,pol:'open',share:.00004,up:['stc','ets'],col:'#0D9488',pops:['dxb','ruh','jed','cai'],ix:['dxb','ruh'],blurb:tr('networks.eco_shd')}
);

// Assign regional home country codes to existing local cloud/content networks so country traffic affinity includes them,
// and connect selected regional Chinese IDCs into 3-4 level customer cones (small IDC -> VNET/GDS/Dahuamao/WJY -> carrier -> intl).
{
 const ccMap={ovh:'FR',sca:'FR',mlv:['BR','AR','CO','CL','PE'],ydx:'RU',vkl:'RU'};
 for(const n of NETS)if(ccMap[n.id]&&!n.cc)n.cc=ccMap[n.id];
 const multiUp={idcbj2:['vnt','cun'],idcsh2:['gds','ctc'],idczj2:['dhm','ctc'],idchb2:['wjy','ctc'],idcgds2:['gds','ctc']};
 for(const n of NETS)if(multiUp[n.id])n.up=multiUp[n.id];
}
