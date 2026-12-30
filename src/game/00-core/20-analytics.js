/* ================= ANALYTICS (ridiculytics) =================
   Off unless ANALYTICS.host is set. Fill in your collector when you self-host the game.
   Inside the claude.ai viewer outside requests are blocked, so it only reports from your own domain. */
const APP_VERSION='__VERSION__';
const APP_UPSTREAM='__UPSTREAM_VERSION__';
const APP_BRANCH='__BRANCH_VERSION__';
const APP_BUILD='__BUILD_ID__';
const APP_BUILD_TS=Number('__BUILD_TS__')||0;
const APP_REPO='https://github.com/isyekong/seriesoftubes';
const UPSTREAM_REPO='https://github.com/fjaeckel/seriesoftubes';
const APP_SITE='https://seriesoftubes.yuanli.moe/';
// Filled in by scripts/build.js from CHANGELOG.md for this version.
const RELEASE_PREVIEWS=/*__NOTE_PREVIEWS__*/[];
const RELEASE_REF=/*__NOTE_REF__*/'v2.0';
const RELEASE_TAGS=/*__RELEASE_TAGS__*/{};
const RELEASE_ARCHIVE=/*__NOTE_ARCHIVE__*/{};
const RELEASE_ANNOUNCE=/*__ANNOUNCE_NOTES__*/false;
const RELEASE_LOCALES=/*__LOCALE_NOTES__*/{};
const RELEASE_NOTES=/*__RELEASE_NOTES__*/[];
// A big release's story, shown in full in "What's new" (paragraphs; **bold** allowed). Empty for most releases.
const RELEASE_STORY=/*__RELEASE_STORY__*/[];
const IS_DEV=APP_VERSION.startsWith('__');
const appUpstreamVer=()=>APP_UPSTREAM&&!APP_UPSTREAM.startsWith('__')&&APP_UPSTREAM!==APP_VERSION?APP_UPSTREAM:'';
const appVerCore=()=>{
  if(IS_DEV)return `v${APP_VERSION}`;
  const b=APP_BUILD&&!APP_BUILD.startsWith('__')?APP_BUILD:'';
  if(!b||b===APP_VERSION)return `v${APP_VERSION}`;
  return b.startsWith(`${APP_VERSION}+`)?`v${b}`:`v${APP_VERSION} · ${b}`;
};
const appVerLabel=()=>{const base=appVerCore(),u=appUpstreamVer();return u?`${base} (${typeof tr==='function'?tr('release_notes.upstream_tag',{u}):'upstream v'+u})`:base;};
// Only report from the real site and from the iPhone/iPad app (LIVE, 15-live.js); previews, localhost and the Claude
// viewer stay silent. The app counts as a site of its own, app.seriesoftub.es, so its players show apart from the web's.
const ANALYTICS={host:LIVE||/(^|\.)seriesoftub\.es$/.test(location.hostname)&&!/[?&]noc=/.test(location.search)?'https://stats.seriesoftub.es':'',site:LIVE?'app.seriesoftub.es':'seriesoftub.es'};
(function(){
  try{
    window.ridiculytics=window.ridiculytics||function(){const q=window.ridiculytics.q=window.ridiculytics.q||[];if(q.length<100)q.push(arguments);};
    if(!ANALYTICS.host)return;
    const sc=document.createElement('script');sc.defer=true;sc.src='https://cdn.jsdelivr.net/npm/ridiculytics@1.0.1/web/counter.min.js';
    sc.setAttribute('data-host',ANALYTICS.host);if(ANALYTICS.site)sc.setAttribute('data-site',ANALYTICS.site);sc.setAttribute('data-spa','false');sc.integrity='sha384-uNCU8e2RB7Yn6lVNut2gupQsJwKwXPZu2i4t/Eg6Q59ki0kchBR4L4yoS3ZxxjEX';
    // The app loads no code from the internet: it ships this same file (same hash), site/ridiculytics-1.0.1.min.js.
    if(LIVE)sc.src='ridiculytics-1.0.1.min.js';sc.crossOrigin='anonymous';sc.referrerPolicy='no-referrer';
    document.head.appendChild(sc);
  }catch(e){}
})();
const TRACKED=new Set();
function track(name,once){if(!ANALYTICS.host)return;if(once){if(TRACKED.has(name))return;TRACKED.add(name);}try{window.ridiculytics(name);}catch(e){}}
const PLAY_MARKS=[1,5,15,30,60,120];
