// Independent provincial Broadnet (广电) operators across all remaining Mainland provinces
// (joining Beijing geh, Shanghai ocn, Guangdong gdcn/tpw, Zhejiang wsu, Jiangsu jsc, Chongqing cqb)
// plus 2-4 small regional IDC / hosting providers per Mainland province.
const CN_REG_ZH={},CN_REG_ALIAS={},CN_REG_W={};
{
 const cnIxOf=ps=>ps.filter(c=>CITY[c]&&CITY[c].ix);
 // [id, name, zh, asn, pops, col, alias] — all provincial Broadnets route upstream via China Broadnet backbone (cgb AS7641), never direct IX.
 const PROV_CBN=[
  ['tjb','Tianjin Broadnet','天津广电网络',141101,['tsn'],'#C62828','天津广电 天津有线'],
  ['heb','Hebei Broadnet','河北广电网络',141102,['sjw','zjk'],'#D84315','河北广电 河北有线'],
  ['sxb','Shanxi Broadnet','山西广电网络',141103,['tyn'],'#AD1457','山西广电 山西有线'],
  ['nmb','Inner Mongolia Broadnet','内蒙古广电网络',141104,['het'],'#2E7D32','内蒙古广电 蒙广电'],
  ['lnb','Liaoning North Broadnet','辽宁北方广电',141105,['she'],'#1565C0','辽宁广电 北方广电'],
  ['jlb','Jilin Jishi Media','吉林吉视传媒',141106,['cgq'],'#283593','吉林广电 吉视传媒'],
  ['hlb','Heilongjiang Longjiang Broadnet','黑龙江龙江网络',141107,['hrb'],'#0277BD','黑龙江广电 龙江网络'],
  ['ahb','Anhui Broadnet','安徽广电网络',141108,['hfe'],'#00695C','安徽广电 安广网络'],
  ['fjb','Fujian Broadnet','福建广电网络',141109,['foc','xmn'],'#00838F','福建广电 福建有线'],
  ['jxb','Jiangxi Broadnet','江西广电网络',141110,['khn'],'#558B2F','江西广电 江西有线'],
  ['sdb','Shandong Broadnet','山东广电网络',141111,['jin','qdo'],'#EF6C00','山东广电 享TV'],
  ['hnb','Henan Broadnet','河南广电网络',141112,['cgo'],'#F9A825','河南广电 河南有线'],
  ['hbb','Hubei Broadnet','湖北广电网络',141113,['wuh'],'#6A1B9A','湖北广电 楚天视讯'],
  ['hunb','Hunan Broadnet','湖南广电网络',141114,['csx'],'#E53935','湖南广电 电广传媒'],
  ['gxb','Guangxi Broadnet','广西广电网络',141115,['nng'],'#00897B','广西广电 广西有线'],
  ['hib','Hainan Broadnet','海南广电网络',141116,['hak'],'#039BE5','海南广电 海南有线'],
  ['scb','Sichuan Broadnet','四川广电网络',141117,['ctu'],'#D81B60','四川广电 四川有线'],
  ['gzb','Guizhou Broadnet (GZN)','贵州广电网络',141118,['kwe','gya'],'#43A047','贵州广电 贵广网络'],
  ['ynb','Yunnan Broadnet','云南广电网络',141119,['kmg'],'#7CB342','云南广电 云广网络'],
  ['xzb','Tibet Broadnet','西藏广电网络',141120,['lxa'],'#8E24AA','西藏广电 西藏有线'],
  ['snxb','Shaanxi Broadnet','陕西广电网络',141121,['xiy'],'#B71C1C','陕西广电 广电网络'],
  ['gsb','Gansu Broadnet','甘肃广电网络',141122,['lhw'],'#5D4037','甘肃广电 甘肃有线'],
  ['qhb','Qinghai Broadnet','青海广电网络',141123,['xnn'],'#0097A7','青海广电 青海有线'],
  ['nxb','Ningxia Broadnet','宁夏广电网络',141124,['inc','zhy'],'#3949AB','宁夏广电 宁夏有线'],
  ['xjb','Xinjiang Broadnet','新疆广电网络',141125,['urc'],'#F4511E','新疆广电 天山云'],
 ];
 for(const [id,name,zh,asn,pops,col,alias] of PROV_CBN){
  NETS.push({id,name,asn,type:'eye',cc:'CN',cn:true,pol:'open',up:['cgb'],share:0,col,pops,ix:[],blurb:tr('networks.cn_prov_cbn')});
  CN_REG_ZH[id]=zh;CN_REG_ALIAS[id]=alias;CN_REG_W[id]=.0016;
 }
 // 2-4 small regional IDCs per Mainland China province (73 total across all 31 provincial units).
 // [id, name, zh, pops, up, alias]
 const PROV_IDCS=[
  // Beijing
  ['idcbj1','Sinnet IDC','北京光环新网',['pek'],['ctc','cun'],'光环新网 sinnet 北京idc'],
  ['idcbj2','Dr.Peng Cloud IDC','鹏博士数据中心',['pek','zjk'],['cun','cmb'],'鹏博士 数据中心'],
  ['idcbj3','CapitalOnline IDC','首都在线 IDC',['pek','tsn'],['ctc','cun'],'首都在线 capitalonline'],
  // Tianjin
  ['idctj1','Jinyun Data IDC','天津津云数据',['tsn'],['cun','ctc'],'津云数据 天津idc'],
  ['idctj2','Binhai Interconnect IDC','滨海互联数据',['tsn'],['cun','cmb'],'滨海互联 天津数据中心'],
  // Hebei
  ['idche1','Yanzhao Data IDC','燕赵数据 IDC',['sjw'],['cun','ctc'],'燕赵数据 石家庄idc'],
  ['idche2','Huailai Cloud Valley IDC','怀来云谷数据',['zjk','sjw'],['cun','cmb'],'怀来云谷 张家口idc'],
  // Shanxi
  ['idcsx1','Jinyun Shanxi IDC','山西晋云互联',['tyn'],['cun','ctc'],'晋云互联 太原idc'],
  ['idcsx2','Taiyuan Zhongke Data','太原中科数据',['tyn'],['cun','cmb'],'太原中科 山西idc'],
  // Inner Mongolia
  ['idcnm1','Grassland Cloud Valley','呼和浩特草原云谷',['het'],['cun','ctc'],'草原云谷 呼和浩特idc'],
  ['idcnm2','Mengyun Data IDC','内蒙古蒙云数据',['het'],['cun','cmb'],'蒙云数据 内蒙古idc'],
  // Liaoning
  ['idcln1','Shenyang Northeast Cloud','沈阳东北云 IDC',['she'],['cun','ctc'],'东北云 沈阳idc'],
  ['idcln2','Liaohai Interconnect IDC','辽宁辽海互联',['she'],['cun','cmb'],'辽海互联 辽宁idc'],
  // Jilin
  ['idcjl1','Changchun Jingyue Data','长春净月数据',['cgq'],['cun','ctc'],'净月数据 长春idc'],
  ['idcjl2','Jiwang Data IDC','吉林吉网数据',['cgq'],['cun','cmb'],'吉网数据 吉林idc'],
  // Heilongjiang
  ['idchl1','Harbin IceCity Data','哈尔滨冰城数据',['hrb'],['cun','ctc'],'冰城数据 哈尔滨idc'],
  ['idchl2','Longyun Interconnect IDC','黑龙江龙云互联',['hrb'],['cun','cmb'],'龙云互联 黑龙江idc'],
  // Shanghai
  ['idcsh1','Yovole Networks IDC','上海有孚网络',['sha'],['ctc','cun'],'有孚网络 yovole 上海idc'],
  ['idcsh2','Baosight Data IDC','上海宝信数据',['sha'],['ctc','cmb'],'宝信数据 baosight 上海idc'],
  ['idcsh3','UCloud Regional IDC','上海优刻得 IDC',['sha'],['ctc','cun'],'优刻得 ucloud 上海idc'],
  // Jiangsu
  ['idcjs1','Nanjing Bangning IDC','南京邦宁科技',['nkg'],['ctc','cun'],'邦宁科技 南京idc'],
  ['idcjs2','Jiangsu San-Ai IDC','江苏三艾网络',['nkg'],['ctc','cmb'],'三艾网络 江苏idc'],
  ['idcjs3','Suyun Data Center','江苏苏云数据',['nkg'],['ctc','cun'],'苏云数据 江苏idc'],
  // Zhejiang
  ['idczj1','Shunwang Cloud IDC','杭州顺网科技',['hgh'],['ctc','cun'],'顺网科技 杭州idc'],
  ['idczj2','Cndns Zhejiang IDC','浙江美橙互联',['hgh','ngb'],['ctc','cmb'],'美橙互联 cndns 浙江idc'],
  ['idczj3','Ningbo Port Cloud IDC','宁波港云数据',['ngb'],['ctc','cun'],'港云数据 宁波idc'],
  // Anhui
  ['idcah1','Hefei Shenggu Data','合肥声谷数据',['hfe'],['ctc','cun'],'声谷数据 合肥idc'],
  ['idcah2','Huiyun Interconnect IDC','安徽徽云互联',['hfe'],['ctc','cmb'],'徽云互联 安徽idc'],
  // Fujian
  ['idcfj1','35.com Xiamen IDC','厦门三五互联',['xmn','foc'],['ctc','cun'],'三五互联 35.com 厦门idc'],
  ['idcfj2','ZZY Xiamen Cloud IDC','厦门中资源数据',['xmn'],['ctc','cmb'],'中资源 厦门idc'],
  ['idcfj3','Fuzhou Haixi Cloud','福州海西云数据',['foc'],['ctc','cun'],'海西云 福州idc'],
  // Jiangxi
  ['idcjx1','Ganyun Data IDC','江西赣云数据',['khn'],['ctc','cun'],'赣云数据 南昌idc'],
  ['idcjx2','Hongcheng Interconnect','南昌洪城互联',['khn'],['ctc','cmb'],'洪城互联 江西idc'],
  // Shandong
  ['idcsd1','Jinan Qilu Cloud IDC','山东齐鲁云数',['jin'],['cun','ctc'],'齐鲁云数 济南idc'],
  ['idcsd2','Qingdao BlueSea Data','青岛蓝海数据',['qdo'],['cun','cmb'],'蓝海数据 青岛idc'],
  ['idcsd3','Shandong Luyun IDC','山东鲁云互联',['jin','qdo'],['cun','ctc'],'鲁云互联 山东idc'],
  // Henan
  ['idchn1','ZZIDC (JingAn Net)','郑州景安网络',['cgo'],['ctc','cun','cmb'],'景安 景安网络 zzidc 郑州idc'],
  ['idchn2','Henan Duoxiantong IDC','河南多线通数据',['cgo'],['cun','ctc'],'多线通 郑州idc'],
  ['idchn3','Zhongyuan Data Harbor','中原数港 IDC',['cgo'],['ctc','cmb'],'中原数港 河南idc'],
  // Hubei
  ['idchb1','Wuhan Optics Valley Cloud','武汉光谷云 IDC',['wuh'],['ctc','cun'],'光谷云 武汉idc'],
  ['idchb2','Yucheng Data Wuhan','武汉誉成云创',['wuh'],['ctc','cmb'],'誉成云创 武汉idc'],
  ['idchb3','Chutian Data Center','湖北楚天数据',['wuh'],['ctc','cun'],'楚天数据 湖北idc'],
  // Hunan
  ['idchun1','Changsha Xiangjiang Data','长沙湘江数据',['csx'],['ctc','cun'],'湘江数据 长沙idc'],
  ['idchun2','Hunan Jingwang IDC','湖南竞网互联',['csx'],['ctc','cmb'],'竞网互联 湖南idc'],
  // Guangdong
  ['idcgd1','TodayNIC Guangdong IDC','广东时代互联',['gzh','szx'],['ctc','cun'],'时代互联 todaynic 广东idc'],
  ['idcgd2','Qunying Network IDC','广东群英网络',['gzh','swa'],['ctc','cmb'],'群英网络 广东idc'],
  ['idcgd3','Aofei Data IDC','广东奥飞数据',['gzh','szx'],['ctc','cun'],'奥飞数据 aofei 广州idc'],
  ['idcgd4','Qishang Online Shenzhen','深圳企商在线',['szx'],['ctc','cmb'],'企商在线 深圳idc'],
  // Guangxi
  ['idcgx1','Nanning ASEAN Cloud','南宁东盟云 IDC',['nng'],['ctc','cmb'],'东盟云 南宁idc'],
  ['idcgx2','Guiyun Data IDC','广西桂云数据',['nng'],['ctc','cun'],'桂云数据 广西idc'],
  // Hainan
  ['idchi1','Haikou Coconut Cloud','海口椰云数据',['hak'],['ctc','cmb'],'椰云数据 海口idc'],
  ['idchi2','Qiongdao Interconnect','海南琼岛互联',['hak'],['ctc','cun'],'琼岛互联 海南idc'],
  // Chongqing
  ['idccq1','Liangjiang Cloud IDC','重庆两江云数据',['ckg'],['ctc','cun'],'两江云 重庆idc'],
  ['idccq2','Bayu Data Center','重庆巴渝数据',['ckg'],['ctc','cmb'],'巴渝数据 重庆idc'],
  // Sichuan
  ['idcsc1','West.cn Chengdu IDC','成都西部数码',['ctu'],['ctc','cun'],'西部数码 west.cn 成都idc'],
  ['idcsc2','Xiwei Digital IDC','成都西维数码',['ctu'],['ctc','cmb'],'西维数码 成都idc'],
  ['idcsc3','Shuyun Interconnect IDC','四川蜀云互联',['ctu'],['ctc','cun'],'蜀云互联 四川idc'],
  // Guizhou
  ['idcgz1','Gui\'an Data Valley IDC','贵州贵安数谷',['gya','kwe'],['ctc','cmb'],'贵安数谷 贵州idc'],
  ['idcgz2','Qianyun Interconnect','贵州黔云互联',['kwe'],['ctc','cun'],'黔云互联 贵阳idc'],
  // Yunnan
  ['idcyn1','Kunming Dianyun Data','昆明滇云数据',['kmg'],['ctc','cun'],'滇云数据 昆明idc'],
  ['idcyn2','Caiyun Interconnect IDC','云南彩云互联',['kmg'],['ctc','cmb'],'彩云互联 云南idc'],
  // Tibet
  ['idcxz1','Lhasa Plateau Data IDC','拉萨高原数据',['lxa'],['ctc','cmb'],'高原数据 拉萨idc'],
  ['idcxz2','Xueyu Cloud IDC','西藏雪域云互联',['lxa'],['ctc','cun'],'雪域云 西藏idc'],
  // Shaanxi
  ['idcsn1','Xi\'an Qinyun Data','西安秦云数据',['xiy'],['ctc','cun'],'秦云数据 西安idc'],
  ['idcsn2','SilkRoad Data Center','陕西丝路数港',['xiy'],['ctc','cmb'],'丝路数港 陕西idc'],
  // Gansu
  ['idcgs1','Lanzhou Longyun Data','兰州陇云数据',['lhw'],['ctc','cun'],'陇云数据 兰州idc'],
  ['idcgs2','SilkValley Cloud IDC','甘肃丝绸云谷',['lhw'],['ctc','cmb'],'丝绸云谷 甘肃idc'],
  // Qinghai
  ['idcqh1','Xining Kunlun Cloud','西宁昆仑云 IDC',['xnn'],['ctc','cmb'],'昆仑云 西宁idc'],
  ['idcqh2','Qinghai Green Power DC','青海绿电数据',['xnn'],['ctc','cun'],'绿电数据 青海idc'],
  // Ningxia
  ['idcnx1','Meili Cloud Zhongwei','中卫美利云 IDC',['zhy','inc'],['ctc','cun'],'美利云 中卫idc 宁夏idc'],
  ['idcnx2','Saishang Data IDC','宁夏塞上数据',['inc'],['ctc','cmb'],'塞上数据 银川idc'],
  // Xinjiang
  ['idcxj1','Urumqi Tianshan Cloud','乌鲁木齐天山云',['urc'],['ctc','cmb'],'天山云 乌鲁木齐idc'],
  ['idcxj2','Eurasia Data Valley','新疆亚欧数谷',['urc'],['ctc','cun'],'亚欧数谷 新疆idc'],
 ];
 PROV_IDCS.forEach(([id,name,zh,pops,up,alias],i)=>{
  const h=hstr(id);
  NETS.push({id,name,asn:141201+i,type:'cdn',cn:true,pol:'open',up,share:0,col:`hsl(${h%360} 52% 45%)`,pops,ix:cnIxOf(pops),blurb:tr('networks.cn_prov_idc')});
  CN_REG_ZH[id]=zh;CN_REG_ALIAS[id]=alias;CN_REG_W[id]=.00045;
 });
}
