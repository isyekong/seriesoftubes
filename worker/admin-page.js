// Standalone Admin Console HTML & JS served by worker/index.js at /admin and /admin/app.js.
// Uses strict script-src 'self' CSP (zero inline scripts) and escapes all dynamic content.

export const ADMIN_HTML = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Series of Tubes · 云存档管理后台</title>
<style>
:root{
  --bg:#0f172a;--panel:#1e293b;--panel2:#273549;--line:#334155;
  --ink:#f1f5f9;--ink2:#94a3b8;--accent:#f472b6;--blue:#38bdf8;
  --ok:#34d399;--warn:#fbbf24;--bad:#fb7185;
}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:14px/1.5 system-ui,-apple-system,"PingFang SC","Microsoft YaHei",sans-serif}
a{color:var(--blue);text-decoration:none}
a:hover{text-decoration:underline}
.wrap{max-width:1200px;margin:0 auto;padding:20px 18px 48px}
.top{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;padding-bottom:16px;border-bottom:1px solid var(--line);margin-bottom:16px}
.tabs{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:18px}
.tab{padding:8px 14px;border-radius:10px;border:1px solid var(--line);background:var(--panel);color:var(--ink2);font-weight:700;cursor:pointer}
.tab.active{background:var(--panel2);border-color:var(--blue);color:var(--ink)}
.brand{display:flex;align-items:center;gap:10px}
.brand h1{margin:0;font-size:20px;font-weight:800}
.pill{display:inline-flex;align-items:center;gap:4px;font-size:11.5px;font-weight:700;padding:2px 8px;border-radius:999px;border:1px solid var(--line);background:var(--panel2);color:var(--ink2)}
.pill.ok{color:var(--ok);border-color:rgba(52,211,153,.4);background:rgba(52,211,153,.1)}
.pill.bad{color:var(--bad);border-color:rgba(251,113,133,.4);background:rgba(251,113,133,.1)}
.pill.warn{color:var(--warn);border-color:rgba(251,191,36,.4);background:rgba(251,191,36,.1)}
.pill.pink{color:var(--accent);border-color:rgba(244,114,182,.4);background:rgba(244,114,182,.1)}
.acts{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
button,.btn{display:inline-flex;align-items:center;justify-content:center;gap:5px;border:1px solid var(--line);background:var(--panel2);color:var(--ink);border-radius:8px;padding:6px 12px;font:700 13px/1.2 inherit;cursor:pointer;text-decoration:none;white-space:nowrap;flex-shrink:0}
button:hover,.btn:hover{border-color:var(--blue);text-decoration:none}
button:disabled{opacity:.45;cursor:not-allowed}
button.primary{background:var(--accent);border-color:var(--accent);color:#0f172a}
button.primary:hover{filter:brightness(1.06)}
button.danger{border-color:rgba(251,113,133,.5);color:var(--bad)}
button.danger:hover{background:rgba(251,113,133,.15)}
button.sm{padding:4px 8px;font-size:12px}
.card{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:16px}
.kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(175px,1fr));gap:12px;margin-bottom:18px}
.kpi .lbl{font-size:11.5px;color:var(--ink2);font-weight:700;text-transform:uppercase;letter-spacing:.04em}
.kpi .val{font-size:26px;font-weight:800;margin-top:4px;font-variant-numeric:tabular-nums}
.kpi .sub{font-size:12px;color:var(--ink2);margin-top:2px}
.toolbar{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;margin-bottom:12px}
.search{display:flex;gap:8px;flex:1;min-width:220px;max-width:460px}
input[type="text"],input[type="email"],input[type="password"],input[type="search"],select{width:100%;background:#0b1222;color:var(--ink);border:1px solid var(--line);border-radius:8px;padding:8px 10px;font:14px inherit}
select.sm-sel{width:auto;padding:5px 10px;font-size:13px}
input:focus,select:focus{outline:2px solid var(--blue);border-color:var(--blue)}
.tbl-wrap{overflow-x:auto}
table{width:100%;border-collapse:collapse;font-size:13px}
th,td{text-align:left;padding:9px 8px;border-bottom:1px solid var(--line);vertical-align:middle}
th{font-size:11.5px;text-transform:uppercase;letter-spacing:.04em;color:var(--ink2);white-space:nowrap}
tr:hover td{background:rgba(255,255,255,.02)}
.mono{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px}
.muted{color:var(--ink2);font-size:12px}
.bar{height:6px;background:#0b1222;border-radius:999px;overflow:hidden;width:110px;margin-top:4px}
.bar i{display:block;height:100%;background:var(--blue)}
.bar.warn i{background:var(--warn)}
.bar.bad i{background:var(--bad)}
.grid2{display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:16px;margin-top:18px}
.center-box{max-width:420px;margin:64px auto}
.field{margin-top:12px}
.field label{display:block;font-size:12px;font-weight:700;color:var(--ink2);margin-bottom:4px}
.err{background:rgba(251,113,133,.12);border:1px solid rgba(251,113,133,.4);color:#fecdd3;border-radius:8px;padding:8px 10px;font-size:13px;margin:10px 0}
.toast{position:fixed;right:18px;bottom:18px;background:var(--panel2);border:1px solid var(--blue);color:var(--ink);padding:10px 14px;border-radius:10px;font-weight:700;box-shadow:0 10px 28px rgba(0,0,0,.45);z-index:50;max-width:360px}
.toast.bad{border-color:var(--bad);color:#fecdd3}
.toast.ok{border-color:var(--ok);color:#bbf7d0}
.modal-bg{position:fixed;inset:0;background:rgba(2,6,23,.72);display:flex;align-items:center;justify-content:center;padding:16px;z-index:40}
.modal{background:var(--panel);border:1px solid var(--line);border-radius:14px;width:min(680px,100%);max-height:85vh;overflow:auto;padding:18px}
.modal-hd{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px}
.modal-hd h2{margin:0;font-size:18px}
.slot-card{border:1px solid var(--line);background:#0f172a;border-radius:10px;padding:10px 12px;margin-top:10px}
.slot-hd{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
[hidden]{display:none!important}
</style>
</head>
<body>
<div class="wrap" id="app">
  <div class="card center-box"><p class="muted" style="text-align:center">正在加载管理后台…</p></div>
</div>
<div class="modal-bg" id="modalBg" hidden><div class="modal" id="modalBox"></div></div>
<div class="toast" id="toast" hidden></div>
<script src="/admin/app.js" defer></script>
</body>
</html>
`;

export const ADMIN_JS = `(() => {
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtBytes = (n) => {
  const b = Number(n || 0);
  if (b < 1024) return b + ' B';
  if (b < 1024 * 1024) return (b / 1024).toFixed(1) + ' KB';
  return (b / (1024 * 1024)).toFixed(2) + ' MB';
};
const fmtTime = (ms) => {
  if (!ms) return '—';
  const d = new Date(Number(ms));
  const p = (x) => String(x).padStart(2, '0');
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
};

let toastTimer = null;
function showToast(msg, kind = 'ok') {
  const el = $('toast');
  el.textContent = msg;
  el.className = 'toast ' + kind;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 3200);
}

async function api(path, opts = {}) {
  if (path.startsWith('/api/admin/mp/') && STATE.ranked) path += '?ranked=1';
  const res = await fetch(path, { credentials: 'same-origin', ...opts });
  const ct = res.headers.get('content-type') || '';
  const data = ct.includes('application/json') ? await res.json().catch(() => ({})) : {};
  return { ok: res.ok, status: res.status, data };
}

const STATE = {
  tab: 'users',
  user: null,
  overview: null,
  users: [],
  total: 0,
  q: '',
  offset: 0,
  limit: 50,
  mp: null,
  mpQ: '',
  mpFilter: 'all',
  ranked: false,
  loginErr: '',
};
const REASON_LBL = { cheating: '作弊', offensive_name: '违规名称', spam: '刷屏骚扰', abuse: '滥用攻击', legal: '合规下架' };
const shortKey = (k) => (typeof k === 'string' && k.length > 14 ? k.slice(0, 8) + '…' + k.slice(-4) : String(k || ''));

function closeModal() { $('modalBg').hidden = true; $('modalBox').innerHTML = ''; }
function openModal(html) { $('modalBox').innerHTML = html; $('modalBg').hidden = false; }
$('modalBg').addEventListener('click', (e) => { if (e.target === $('modalBg')) closeModal(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('modalBg').hidden) closeModal(); });

function renderLogin() {
  $('app').innerHTML =
    '<div class="card center-box">' +
    '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px">' +
    '<h1 style="margin:0;font-size:20px">🛡️ 云存档与联机管理后台</h1>' +
    '<a class="btn sm" href="/">← 返回游戏</a></div>' +
    '<p class="muted">请使用管理员账号登录。</p>' +
    (STATE.loginErr ? '<div class="err">' + esc(STATE.loginErr) + '</div>' : '') +
    '<form id="admLoginForm">' +
    '<div class="field"><label for="admU">用户名</label><input id="admU" type="text" autocomplete="username" required></div>' +
    '<div class="field"><label for="admP">密码</label><input id="admP" type="password" autocomplete="current-password" required></div>' +
    '<div style="margin-top:16px;display:flex;gap:8px"><button type="submit" class="primary" style="flex:1">登录</button></div>' +
    '</form></div>';
  $('admLoginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    STATE.loginErr = '';
    const r = await api('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: $('admU').value.trim(), password: $('admP').value }),
    });
    if (!r.ok) {
      STATE.loginErr = r.data.error === 'account_disabled' ? '该账号已被禁用。' : r.data.error === 'rate_limited' ? '登录尝试过于频繁，请稍后再试。' : '用户名或密码错误。';
      renderLogin();
      return;
    }
    await boot();
  });
}

function renderForbidden() {
  $('app').innerHTML =
    '<div class="card center-box">' +
    '<h1 style="margin:0 0 8px;font-size:20px">⛔ 无管理员权限</h1>' +
    '<p class="muted">当前登录账号 <b class="mono">@' + esc(STATE.user.username) + '</b> 不是管理员。</p>' +
    '<div class="acts" style="margin-top:16px">' +
    '<a class="btn" href="/">← 返回游戏</a>' +
    '<button id="btnForbOut" class="danger">退出并切换账号</button></div></div>';
  $('btnForbOut').addEventListener('click', async () => {
    await api('/api/auth/logout', { method: 'POST' });
    STATE.user = null;
    renderLogin();
  });
}

function renderMpSection() {
  const mp = STATE.mp;
  if (!mp || !mp.configured) {
    return '<div class="card"><h2 style="margin:0 0 6px;font-size:16px">🌐 联机中继未启用</h2>' +
      '<p class="muted">尚未绑定 Durable Object <code>FED_RELAY</code>。请在 wrangler.jsonc 中配置 durable_objects 绑定后重新部署。</p></div>';
  }
  const q = STATE.mpQ.toLowerCase();
  const list = (mp.networks || []).filter((n) => {
    if (STATE.mpFilter === 'online' && !n.online) return false;
    if (STATE.mpFilter === 'excluded' && !n.excluded) return false;
    if (STATE.mpFilter === 'active' && !n.active) return false;
    if (!q) return true;
    return (n.netName || '').toLowerCase().includes(q) ||
      String(n.asn || '').includes(q) ||
      (n.username || '').toLowerCase().includes(q) ||
      (n.displayName || '').toLowerCase().includes(q) ||
      (n.pubKey || '').toLowerCase().includes(q);
  });

  const netRows = list.map((n) =>
    '<tr>' +
      '<td><b>' + esc(n.netName || '（未发布公告）') + '</b>' +
        '<div class="muted mono">AS' + Number(n.asn || 0) + ' · ' + esc(shortKey(n.pubKey)) + '</div></td>' +
      '<td><b>@' + esc(n.username) + '</b><div class="muted">' + esc(n.displayName) + '</div></td>' +
      '<td>' +
        (n.online ? '<span class="pill ok">在线</span> ' : '<span class="pill">离线</span> ') +
        (n.active ? '<span class="pill">占名额</span> ' : '<span class="pill warn">已释放</span> ') +
        (n.excluded ? '<span class="pill bad">已封禁 · ' + esc(REASON_LBL[n.excludeReason] || n.excludeReason) + '</span>' : '') +
      '</td>' +
      '<td class="muted"><div>绑: ' + fmtTime(n.boundAt * 1000) + '</div><div>活: ' + fmtTime(n.lastSeen * 1000) + '</div></td>' +
      '<td><div class="acts">' +
        (n.excluded
          ? '<button class="sm" data-mp="unexclude" data-key="' + esc(n.pubKey) + '">解封</button>'
          : '<button class="sm danger" data-mp="exclude" data-key="' + esc(n.pubKey) + '">封禁</button>') +
        (n.online ? '<button class="sm" data-mp="kick" data-key="' + esc(n.pubKey) + '">踢下线</button>' : '') +
        (n.active ? '<button class="sm" data-mp="unbind" data-key="' + esc(n.pubKey) + '">释放名额</button>' : '') +
      '</div></td>' +
    '</tr>'
  ).join('') || '<tr><td colspan="5" class="muted">暂无匹配的联机网络</td></tr>';

  const repRows = (mp.reports || []).map((r) =>
    '<tr>' +
      '<td><b>' + esc(r.targetName) + '</b>' + (r.targetUser ? ' <span class="muted">@' + esc(r.targetUser) + '</span>' : '') +
        '<div class="muted mono">' + esc(shortKey(r.targetKey)) + '</div></td>' +
      '<td><span class="pill warn">' + esc(REASON_LBL[r.reason] || r.reason) + '</span></td>' +
      '<td>' + esc(r.reporterName) + (r.reporterUser ? ' <span class="muted">@' + esc(r.reporterUser) + '</span>' : '') + '</td>' +
      '<td class="muted">' + fmtTime(r.t * 1000) + '</td>' +
      '<td>' + (r.targetExcluded
        ? '<span class="pill bad">已封禁</span>'
        : '<button class="sm danger" data-mp="exclude" data-key="' + esc(r.targetKey) + '" data-reason="' + esc(r.reason) + '">立即封禁</button>') +
      '</td>' +
    '</tr>'
  ).join('') || '<tr><td colspan="5" class="muted">暂无玩家举报记录</td></tr>';

  return '<div class="kpis">' +
      '<div class="card kpi"><div class="lbl">在线连接</div><div class="val">' + Number(mp.onlineSockets || 0) + '</div><div class="sub">在线账号 ' + Number(mp.onlineUsers || 0) + ' · 实时态 ' + Number(mp.liveStatesCount || 0) + '</div></div>' +
      '<div class="card kpi"><div class="lbl">已绑定网络</div><div class="val">' + Number(mp.activeNetworks || 0) + '</div><div class="sub">历史总计 ' + Number(mp.totalNetworks || 0) + ' · 每号上限 ' + Number(mp.maxNetsPerUser || 5) + '</div></div>' +
      '<div class="card kpi"><div class="lbl">已封禁网络</div><div class="val">' + Number(mp.excludedCount || 0) + '</div><div class="sub">待处理举报 ' + Number(mp.reportsCount || 0) + ' 条</div></div>' +
      '<div class="card kpi"><div class="lbl">DO SQLite 记录</div><div class="val">' + Number(mp.totalRecords || 0) + '</div><div class="sub">公告 ' + Number((mp.recordsByKind && mp.recordsByKind.announce) || 0) + ' · 统计 ' + Number((mp.recordsByKind && mp.recordsByKind.stats) || 0) + '</div></div>' +
      '<div class="card kpi"><div class="lbl">中继地址</div><div class="val mono" style="font-size:12.5px;line-height:1.4;overflow-wrap:anywhere;font-weight:700">' + esc(mp.url || '—') + '</div><div class="sub mono">ID: ' + esc(shortKey(mp.serverId)) + '</div></div>' +
    '</div>' +
    '<div class="card">' +
      '<div class="toolbar">' +
        '<h2 style="margin:0;font-size:16px">🌐 联机网络列表（' + list.length + ' / ' + Number(mp.totalNetworks || 0) + '）</h2>' +
        '<div class="acts">' +
          '<select id="mpRealm" class="sm-sel" aria-label="服务器"><option value="main">休闲服</option><option value="ranked"' + (STATE.ranked?' selected':'') + '>竞技服</option></select>' +
          '<select id="mpFilterSel" class="sm-sel">' +
            '<option value="all"' + (STATE.mpFilter === 'all' ? ' selected' : '') + '>全部网络</option>' +
            '<option value="online"' + (STATE.mpFilter === 'online' ? ' selected' : '') + '>仅在线</option>' +
            '<option value="active"' + (STATE.mpFilter === 'active' ? ' selected' : '') + '>仅占用名额</option>' +
            '<option value="excluded"' + (STATE.mpFilter === 'excluded' ? ' selected' : '') + '>仅已封禁</option>' +
          '</select>' +
          '<form class="search" id="mpSearchForm">' +
            '<input id="mpQIn" type="search" style="min-width:235px" placeholder="搜索网络名、ASN、用户名或公钥…" value="' + esc(STATE.mpQ) + '">' +
            '<button type="submit">搜索</button>' +
          '</form>' +
          '<button id="btnMpCleanup">🧹 清理过期联机记录</button>' +
        '</div>' +
      '</div>' +
      '<div class="tbl-wrap"><table><thead><tr>' +
        '<th>网络 / ASN / 公钥</th><th>所属账号</th><th>状态</th><th>时间</th><th>操作</th>' +
      '</tr></thead><tbody>' + netRows + '</tbody></table></div>' +
    '</div>' +
    '<div class="card" style="margin-top:16px">' +
      '<h3 style="margin:0 0 10px;font-size:15px">🚩 玩家举报记录（最近 50 条）</h3>' +
      '<div class="tbl-wrap"><table><thead><tr><th>被举报网络</th><th>原因</th><th>举报人</th><th>时间</th><th>处理</th></tr></thead><tbody>' + repRows + '</tbody></table></div>' +
    '</div>';
}

function renderUsersSection() {
  const ov = STATE.overview || {};
  const lim = ov.limits || {};
  const maxUser = Number(lim.maxUserBytes || 67108864);
  const rows = STATE.users.map((u) => {
    const pct = Math.min(100, Math.round((Number(u.usedBytes || 0) / maxUser) * 100));
    const barCls = pct >= 90 ? 'bar bad' : pct >= 70 ? 'bar warn' : 'bar';
    const isSelf = STATE.user && u.id === STATE.user.id;
    return '<tr>' +
      '<td><b>' + esc(u.username) + '</b>' + (isSelf ? ' <span class="pill pink">当前</span>' : '') + '<div class="muted">' + esc(u.displayName) + '</div></td>' +
      '<td class="mono">' + esc(u.email || '—') + '</td>' +
      '<td>' +
        (u.isAdmin ? '<span class="pill pink">管理员</span> ' : '<span class="pill">普通用户</span> ') +
        (u.disabled ? '<span class="pill bad">已禁用</span>' : '<span class="pill ok">正常</span>') +
      '</td>' +
      '<td class="mono">' + Number(u.slotCount || 0) + ' 槽 / ' + Number(u.snapCount || 0) + ' 快照</td>' +
      '<td><div class="mono">' + fmtBytes(u.usedBytes) + ' / ' + fmtBytes(maxUser) + '</div><div class="' + barCls + '"><i style="width:' + pct + '%"></i></div></td>' +
      '<td class="muted"><div>注: ' + fmtTime(u.createdAt) + '</div><div>活: ' + fmtTime(u.lastSeen) + '</div></td>' +
      '<td><div class="acts">' +
        '<button class="sm" data-op="saves" data-id="' + esc(u.id) + '">存档</button>' +
        '<button class="sm" data-op="pw" data-id="' + esc(u.id) + '">改密</button>' +
        '<button class="sm" data-op="edit" data-id="' + esc(u.id) + '">编辑</button>' +
        '<button class="sm" data-op="toggleDisable" data-id="' + esc(u.id) + '"' + (isSelf ? ' disabled' : '') + '>' + (u.disabled ? '启用' : '禁用') + '</button>' +
        '<button class="sm" data-op="toggleRole" data-id="' + esc(u.id) + '"' + (isSelf ? ' disabled' : '') + '>' + (u.role === 'admin' ? '撤管理' : '设管理') + '</button>' +
        '<button class="sm danger" data-op="delUser" data-id="' + esc(u.id) + '"' + (isSelf ? ' disabled' : '') + '>删除</button>' +
      '</div></td>' +
    '</tr>';
  }).join('');

  const topHtml = (ov.topUsers || []).map((u) =>
    '<tr><td><b>' + esc(u.username) + '</b> <span class="muted">' + esc(u.email || '') + '</span></td>' +
    '<td class="mono">' + Number(u.slotCount || 0) + ' 槽</td>' +
    '<td class="mono">' + fmtBytes(u.usedBytes) + '</td></tr>'
  ).join('') || '<tr><td colspan="3" class="muted">暂无存储数据</td></tr>';

  const rlHtml = (ov.rateLimits || []).map((r) =>
    '<tr><td class="mono">' + esc(r.k) + '</td><td class="mono">' + Number(r.count) + '</td><td class="muted">' + fmtTime(r.resetAt) + '</td></tr>'
  ).join('') || '<tr><td colspan="3" class="muted">当前无活跃频控记录</td></tr>';

  return '<div class="kpis">' +
      '<div class="card kpi"><div class="lbl">注册用户</div><div class="val">' + Number(ov.usersCount || 0) + '</div><div class="sub">管理员 ' + Number(ov.adminCount || 0) + ' · 已禁用 ' + Number(ov.disabledCount || 0) + '</div></div>' +
      '<div class="card kpi"><div class="lbl">活跃会话</div><div class="val">' + Number(ov.activeSessionsCount || 0) + '</div><div class="sub">近 24h 新注册 ' + Number(ov.newUsers24h || 0) + '</div></div>' +
      '<div class="card kpi"><div class="lbl">云端存档槽位</div><div class="val">' + Number(ov.slotsCount || 0) + '</div><div class="sub">近 24h 活跃更新 ' + Number(ov.activeSaves24h || 0) + '</div></div>' +
      '<div class="card kpi"><div class="lbl">历史快照总数</div><div class="val">' + Number(ov.snapshotsCount || 0) + '</div><div class="sub">每槽最多 ' + Number(lim.maxSnapshots || 5) + ' 个版本</div></div>' +
      '<div class="card kpi"><div class="lbl">R2 总占用</div><div class="val">' + fmtBytes(ov.totalBytes) + '</div><div class="sub">单档 ≤ ' + fmtBytes(lim.maxSaveBytes) + ' · 单人 ≤ ' + fmtBytes(lim.maxUserBytes) + '</div></div>' +
      '<div class="card kpi"><div class="lbl">安全防护</div><div class="val">' + Number(lim.powBits || 18) + '-bit PoW</div><div class="sub">活跃频控键 ' + Number(ov.activeRateLimits || 0) + '</div></div>' +
    '</div>' +
    '<div class="card">' +
      '<div class="toolbar">' +
        '<h2 style="margin:0;font-size:16px">用户管理（共 ' + Number(STATE.total || 0) + ' 人）</h2>' +
        '<form class="search" id="searchForm">' +
          '<input id="qIn" type="search" placeholder="搜索用户名、昵称或邮箱…" value="' + esc(STATE.q) + '">' +
          '<button type="submit">搜索</button>' +
        '</form>' +
      '</div>' +
      '<div class="tbl-wrap"><table><thead><tr>' +
        '<th>用户</th><th>邮箱</th><th>角色与状态</th><th>存档</th><th>配额使用</th><th>时间</th><th>操作</th>' +
      '</tr></thead><tbody>' + (rows || '<tr><td colspan="7" class="muted">没有匹配的用户</td></tr>') + '</tbody></table></div>' +
      (STATE.total > STATE.limit ? '<div class="acts" style="margin-top:12px;justify-content:flex-end">' +
        '<button id="btnPrev" class="sm"' + (STATE.offset <= 0 ? ' disabled' : '') + '>上一页</button>' +
        '<span class="muted">' + (STATE.offset + 1) + '–' + Math.min(STATE.total, STATE.offset + STATE.limit) + ' / ' + STATE.total + '</span>' +
        '<button id="btnNext" class="sm"' + (STATE.offset + STATE.limit >= STATE.total ? ' disabled' : '') + '>下一页</button>' +
      '</div>' : '') +
    '</div>' +
    '<div class="grid2">' +
      '<div class="card"><h3 style="margin:0 0 10px;font-size:15px">存储占用 Top 10</h3><div class="tbl-wrap"><table><thead><tr><th>用户</th><th>槽位</th><th>占用</th></tr></thead><tbody>' + topHtml + '</tbody></table></div></div>' +
      '<div class="card"><h3 style="margin:0 0 10px;font-size:15px">活跃频控记录（最近 25 条）</h3><div class="tbl-wrap"><table><thead><tr><th>频控键</th><th>计数</th><th>重置时间</th></tr></thead><tbody>' + rlHtml + '</tbody></table></div></div>' +
    '</div>';
}

function renderDashboard() {
  const mpBadge = STATE.mp && STATE.mp.configured ? ' <span class="pill ok">' + Number(STATE.mp.onlineSockets || 0) + ' 在线</span>' : '';
  const ver = STATE.ver || {};
  const verTxt = ver.build ? 'v' + ver.build : (ver.version ? 'v' + ver.version : '');
  const upTxt = ver.upstream && ver.upstream !== ver.version ? '（上游 v' + ver.upstream + '）' : '';
  $('app').innerHTML =
    '<div class="top">' +
      '<div class="brand"><h1>🛡️ Series of Tubes · 管理后台</h1><span class="pill pink mono">@' + esc(STATE.user.username) + '</span></div>' +
      '<div class="acts">' +
        '<a class="btn" href="/">← 返回游戏</a>' +
        '<button id="btnRefresh">刷新</button>' +
        '<button id="btnCleanup">🧹 清理过期数据</button>' +
        '<button id="btnLogout" class="danger">退出登录</button>' +
      '</div>' +
    '</div>' +
    '<div class="tabs">' +
      '<button class="tab' + (STATE.tab === 'users' ? ' active' : '') + '" data-tab="users">👥 用户与云存档</button>' +
      '<button class="tab' + (STATE.tab === 'mp' ? ' active' : '') + '" data-tab="mp">🌐 联机服管理' + mpBadge + '</button>' +
    '</div>' +
    (STATE.tab === 'mp' ? renderMpSection() : renderUsersSection()) +
    '<div class="muted" style="margin-top:18px;text-align:center">' +
      (verTxt ? 'Series of Tubes ' + esc(verTxt + upTxt) + ' · ' : '') +
      '<a href="https://github.com/isyekong/seriesoftubes" target="_blank" rel="noopener" style="color:var(--blue);text-decoration:none">isyekong/seriesoftubes</a> · ' +
      '基于原仓库 <a href="https://github.com/fjaeckel/seriesoftubes" target="_blank" rel="noopener" style="color:var(--ink2);text-decoration:none">fjaeckel/seriesoftubes</a>' +
    '</div>';

  $('btnRefresh').addEventListener('click', () => loadAll());
  $('btnCleanup').addEventListener('click', async () => {
    const r = await api('/api/admin/cleanup', { method: 'POST' });
    if (!r.ok) { showToast('清理失败：' + (r.data.error || r.status), 'bad'); return; }
    showToast('已清理：会话 ' + r.data.sessions + '、PoW ' + r.data.pow + '、频控 ' + r.data.rateLimits);
    loadAll();
  });
  $('btnLogout').addEventListener('click', async () => {
    await api('/api/auth/logout', { method: 'POST' });
    STATE.user = null;
    renderLogin();
  });
  $('app').querySelectorAll('button[data-tab]').forEach((b) => {
    b.addEventListener('click', () => {
      STATE.tab = b.dataset.tab;
      renderDashboard();
    });
  });

  if (STATE.tab === 'users') {
    $('searchForm').addEventListener('submit', (e) => {
      e.preventDefault();
      STATE.q = $('qIn').value.trim();
      STATE.offset = 0;
      loadUsers();
    });
    if ($('btnPrev')) $('btnPrev').addEventListener('click', () => { STATE.offset = Math.max(0, STATE.offset - STATE.limit); loadUsers(); });
    if ($('btnNext')) $('btnNext').addEventListener('click', () => { STATE.offset += STATE.limit; loadUsers(); });
    $('app').querySelectorAll('button[data-op]').forEach((b) => {
      b.addEventListener('click', () => handleOp(b.dataset.op, b.dataset.id));
    });
  } else if (STATE.mp && STATE.mp.configured) {
    if ($('mpRealm')) $('mpRealm').addEventListener('change', async e => {
      const ranked=e.target.value==='ranked';
      const res=await fetch('/api/admin/mp/overview'+(ranked?'?ranked=1':''),{credentials:'same-origin'}).catch(()=>null);
      if (!res?.ok) {showToast('服务器暂时无法访问','bad');renderDashboard();return;}
      STATE.ranked=ranked;STATE.mp=await res.json();renderDashboard();
    });
    if ($('mpFilterSel')) $('mpFilterSel').addEventListener('change', (e) => { STATE.mpFilter = e.target.value; renderDashboard(); });
    if ($('mpSearchForm')) $('mpSearchForm').addEventListener('submit', (e) => { e.preventDefault(); STATE.mpQ = $('mpQIn').value.trim(); renderDashboard(); });
    if ($('btnMpCleanup')) $('btnMpCleanup').addEventListener('click', async () => {
      const r = await api('/api/admin/mp/cleanup', { method: 'POST' });
      if (!r.ok) { showToast('清理失败：' + (r.data.error || r.status), 'bad'); return; }
      showToast('已清理联机过期记录：统计 ' + Number(r.data.prunedStats || 0) + '、交易 ' + Number(r.data.prunedDeals || 0) + '、旧公告 ' + Number(r.data.prunedAnnounces || 0));
      loadAll();
    });
    $('app').querySelectorAll('button[data-mp]').forEach((b) => {
      b.addEventListener('click', () => handleMpOp(b.dataset.mp, b.dataset.key, b.dataset.reason || ''));
    });
  }
}

async function handleMpOp(op, pubKey, defaultReason) {
  if (op === 'exclude') {
    const net = (STATE.mp && STATE.mp.networks || []).find((x) => x.pubKey === pubKey);
    const label = net ? ((net.netName || 'AS' + net.asn) + ' (@' + net.username + ')') : shortKey(pubKey);
    const sel = defaultReason || 'cheating';
    openModal(
      '<div class="modal-hd"><h2>⛔ 封禁联机网络</h2><button id="mClose" class="sm">关闭</button></div>' +
      '<p class="muted">目标网络：<b>' + esc(label) + '</b><br><span class="mono">' + esc(pubKey) + '</span></p>' +
      '<p class="muted">封禁后将立即断开其联机连接、从排行榜和广播中剔除，并向在线玩家同步封禁名单。</p>' +
      '<form id="exForm"><div class="field"><label for="exReason">封禁原因</label><select id="exReason">' +
        '<option value="cheating"' + (sel === 'cheating' ? ' selected' : '') + '>作弊（cheating）</option>' +
        '<option value="offensive_name"' + (sel === 'offensive_name' ? ' selected' : '') + '>违规名称（offensive_name）</option>' +
        '<option value="spam"' + (sel === 'spam' ? ' selected' : '') + '>刷屏骚扰（spam）</option>' +
        '<option value="abuse"' + (sel === 'abuse' ? ' selected' : '') + '>滥用攻击（abuse）</option>' +
      '</select></div>' +
      '<div class="acts" style="margin-top:14px;justify-content:flex-end"><button type="button" id="mCancel">取消</button><button type="submit" class="danger">确认封禁</button></div></form>'
    );
    $('mClose').addEventListener('click', closeModal);
    $('mCancel').addEventListener('click', closeModal);
    $('exForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const r = await api('/api/admin/mp/exclude', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pubKey, reason: $('exReason').value }),
      });
      if (!r.ok) { showToast('封禁失败：' + (r.data.error || r.status), 'bad'); return; }
      closeModal();
      showToast('已封禁该网络（踢下线 ' + Number(r.data.kicked || 0) + ' 个连接）');
      loadAll();
    });
    return;
  }
  if (op === 'unexclude') {
    if (!confirm('确认解封网络 ' + shortKey(pubKey) + '？')) return;
    const r = await api('/api/admin/mp/unexclude', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pubKey }),
    });
    if (!r.ok) { showToast('解封失败：' + (r.data.error || r.status), 'bad'); return; }
    showToast('已解封该网络');
    loadAll();
    return;
  }
  if (op === 'kick') {
    if (!confirm('确认踢下线该网络连接？')) return;
    const r = await api('/api/admin/mp/kick', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pubKey }),
    });
    if (!r.ok) { showToast('操作失败', 'bad'); return; }
    showToast('已断开 ' + Number(r.data.kicked || 0) + ' 个连接');
    loadAll();
    return;
  }
  if (op === 'unbind') {
    if (!confirm('确认释放网络 ' + shortKey(pubKey) + ' 占用的账号名额（并踢下线）？')) return;
    const r = await api('/api/admin/mp/unbind', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pubKey }),
    });
    if (!r.ok) { showToast('释放失败：' + (r.data.error || r.status), 'bad'); return; }
    showToast('已释放该网络名额');
    loadAll();
  }
}

async function handleOp(op, id) {
  const u = STATE.users.find((x) => x.id === id);
  if (!u) return;

  if (op === 'saves') {
    openModal('<div class="modal-hd"><h2>🗂️ ' + esc(u.username) + ' 的云存档</h2><button id="mClose" class="sm">关闭</button></div><p class="muted">加载中…</p>');
    $('mClose').addEventListener('click', closeModal);
    const r = await api('/api/admin/users/' + encodeURIComponent(id) + '/saves');
    if (!r.ok) { closeModal(); showToast('加载失败', 'bad'); return; }
    const slots = r.data.slots || [];
    const html = slots.map((s) =>
      '<div class="slot-card"><div class="slot-hd"><div><b>' + esc(s.name || '未命名网络') + '</b> <span class="pill mono">' + esc(s.slotId) + '</span> <span class="pill">v' + s.rev + '</span></div>' +
      '<button class="sm danger" data-delslot="' + esc(s.slotId) + '">删除槽位</button></div>' +
      '<div class="muted" style="margin-top:4px">AS' + Number(s.asn || 0) + ' · 第 ' + Number(s.day || 0) + ' 天 · ' + fmtBytes(s.sizeBytes) + ' · 快照 ' + Number(s.snapCount || 0) + ' 个 · 更新于 ' + fmtTime(s.updatedAt) + '</div>' +
      (s.snapshots && s.snapshots.length ? '<div class="muted mono" style="margin-top:6px">' + s.snapshots.map((sn) => 'v' + sn.rev + ' (' + fmtBytes(sn.sizeBytes) + ', 第' + sn.day + '天)').join(' · ') + '</div>' : '') +
      '</div>'
    ).join('') || '<p class="muted">该用户暂无云存档。</p>';
    openModal('<div class="modal-hd"><h2>🗂️ ' + esc(u.username) + ' 的云存档（' + slots.length + '）</h2><button id="mClose" class="sm">关闭</button></div>' + html);
    $('mClose').addEventListener('click', closeModal);
    $('modalBox').querySelectorAll('button[data-delslot]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const sid = btn.dataset.delslot;
        if (!confirm('确认删除 ' + u.username + ' 的槽位 ' + sid + ' 及其所有 R2 快照？')) return;
        const dr = await api('/api/admin/users/' + encodeURIComponent(id) + '/saves/' + encodeURIComponent(sid), { method: 'DELETE' });
        if (!dr.ok) { showToast('删除失败', 'bad'); return; }
        showToast('已删除槽位 ' + sid);
        await loadAll();
        handleOp('saves', id);
      });
    });
    return;
  }

  if (op === 'pw') {
    openModal(
      '<div class="modal-hd"><h2>🔑 重置密码 · @' + esc(u.username) + '</h2><button id="mClose" class="sm">关闭</button></div>' +
      '<p class="muted">重置后会立即吊销该用户的所有活跃登录会话并断开其联机连接。</p>' +
      '<form id="pwForm"><div class="field"><label for="newPw">新密码（8–128 位）</label><input id="newPw" type="password" minlength="8" maxlength="128" required></div>' +
      '<div class="acts" style="margin-top:14px;justify-content:flex-end"><button type="button" id="mCancel">取消</button><button type="submit" class="primary">确认重置</button></div></form>'
    );
    $('mClose').addEventListener('click', closeModal);
    $('mCancel').addEventListener('click', closeModal);
    $('pwForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const r = await api('/api/admin/users/' + encodeURIComponent(id) + '/reset-password', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ newPassword: $('newPw').value }),
      });
      if (!r.ok) { showToast('重置失败：' + (r.data.error || r.status), 'bad'); return; }
      closeModal();
      showToast('已重置 @' + u.username + ' 的密码');
      loadAll();
    });
    return;
  }

  if (op === 'edit') {
    openModal(
      '<div class="modal-hd"><h2>✏️ 编辑用户 · @' + esc(u.username) + '</h2><button id="mClose" class="sm">关闭</button></div>' +
      '<form id="editForm">' +
      '<div class="field"><label for="edDisp">显示昵称</label><input id="edDisp" type="text" maxlength="24" value="' + esc(u.displayName) + '" required></div>' +
      '<div class="field"><label for="edEmail">邮箱</label><input id="edEmail" type="email" maxlength="120" value="' + esc(u.email || '') + '"></div>' +
      '<div class="acts" style="margin-top:14px;justify-content:flex-end"><button type="button" id="mCancel">取消</button><button type="submit" class="primary">保存</button></div></form>'
    );
    $('mClose').addEventListener('click', closeModal);
    $('mCancel').addEventListener('click', closeModal);
    $('editForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const r = await api('/api/admin/users/' + encodeURIComponent(id) + '/update', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ displayName: $('edDisp').value.trim(), email: $('edEmail').value.trim() }),
      });
      if (!r.ok) { showToast('保存失败：' + (r.data.error || r.status), 'bad'); return; }
      closeModal();
      showToast('已更新 @' + u.username);
      loadAll();
    });
    return;
  }

  if (op === 'toggleDisable') {
    const next = !u.disabled;
    if (!confirm((next ? '禁用账号 @' + u.username + '（将同步踢下线并封禁其联机网络）' : '启用账号 @' + u.username) + '？')) return;
    const r = await api('/api/admin/users/' + encodeURIComponent(id) + '/update', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ disabled: next }),
    });
    if (!r.ok) { showToast('操作失败：' + (r.data.error || r.status), 'bad'); return; }
    showToast(next ? '已禁用 @' + u.username : '已启用 @' + u.username);
    loadAll();
    return;
  }

  if (op === 'toggleRole') {
    const nextRole = u.role === 'admin' ? 'user' : 'admin';
    if (!confirm('将 @' + u.username + ' 设为 ' + (nextRole === 'admin' ? '管理员' : '普通用户') + '？')) return;
    const r = await api('/api/admin/users/' + encodeURIComponent(id) + '/update', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ role: nextRole }),
    });
    if (!r.ok) { showToast('操作失败：' + (r.data.error || r.status), 'bad'); return; }
    showToast('已更新角色');
    loadAll();
    return;
  }

  if (op === 'delUser') {
    if (!confirm('危险操作：永久删除账号 @' + u.username + ' 及其所有云存档、R2 快照与联机身份？此操作不可恢复！')) return;
    const r = await api('/api/admin/users/' + encodeURIComponent(id), { method: 'DELETE' });
    if (!r.ok) { showToast('删除失败：' + (r.data.error || r.status), 'bad'); return; }
    showToast('已删除 @' + u.username);
    loadAll();
  }
}

async function loadUsers() {
  const qs = '?q=' + encodeURIComponent(STATE.q) + '&limit=' + STATE.limit + '&offset=' + STATE.offset;
  const r = await api('/api/admin/users' + qs);
  if (!r.ok) { showToast('加载用户列表失败', 'bad'); return; }
  STATE.users = r.data.users || [];
  STATE.total = Number(r.data.total || 0);
  renderDashboard();
}

async function loadAll() {
  const [ov, us, mp, vr] = await Promise.all([
    api('/api/admin/overview'),
    api('/api/admin/users?q=' + encodeURIComponent(STATE.q) + '&limit=' + STATE.limit + '&offset=' + STATE.offset),
    api('/api/admin/mp/overview'),
    api('/version.json'),
  ]);
  if (ov.status === 401 || us.status === 401) { STATE.user = null; renderLogin(); return; }
  if (ov.status === 403 || us.status === 403) { renderForbidden(); return; }
  STATE.overview = ov.data;
  STATE.users = us.data.users || [];
  STATE.total = Number(us.data.total || 0);
  STATE.mp = mp.ok ? mp.data : { configured: false };
  STATE.ver = vr.ok ? vr.data : null;
  renderDashboard();
}

async function boot() {
  const me = await api('/api/auth/me');
  if (!me.ok || !me.data.configured) {
    $('app').innerHTML = '<div class="card center-box"><h1>云服务未配置</h1><p class="muted">请先在 wrangler.jsonc 中绑定 D1 和 R2。</p></div>';
    return;
  }
  STATE.user = me.data.user;
  if (!STATE.user) { renderLogin(); return; }
  if (!STATE.user.isAdmin) { renderForbidden(); return; }
  await loadAll();
}

boot();
})();
`;
