'use strict';

const express = require('express');
const crypto = require('node:crypto');
const path = require('node:path');
const { store, hashPassword, verifyPassword, USE_PG } = require('./store');
const { renderPage } = require('./page');
const newebpay = require('./lib/gateway');

const PORT = Number(process.env.PORT || 3000);
const APP_URL = (process.env.APP_URL || process.env.RENDER_EXTERNAL_URL || `http://localhost:${PORT}`).replace(/\/$/, '');
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const COOKIE = 'cz_sid';
const SESSION_TTL = 30 * 24 * 3600 * 1000;

const PLANS = {
  starter_monthly: { code: 'starter_monthly', name: '入門版（月繳）', amount_ntd: 1000, days: 30 },
  starter_yearly: { code: 'starter_yearly', name: '入門版（年繳）', amount_ntd: 10000, days: 365 },
};

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '32kb' }));
app.use(express.urlencoded({ extended: false, limit: '32kb' }));

// ── cookie 簽章 ──────────────────────────────────────────
function sign(sid) {
  return crypto.createHmac('sha256', SESSION_SECRET).update(sid).digest('base64url');
}
function parseCookies(req) {
  const raw = req.headers.cookie || '';
  const out = {};
  for (const part of raw.split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}
function setSid(res, sid) {
  const secure = APP_URL.startsWith('https') ? '; Secure' : '';
  res.setHeader('Set-Cookie',
    `${COOKIE}=${sid}.${sign(sid)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_TTL / 1000}${secure}`);
}
function clearSid(res) {
  res.setHeader('Set-Cookie', `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
}

// ── 認證 middleware ─────────────────────────────────────
async function currentUser(req) {
  const raw = parseCookies(req)[COOKIE];
  if (!raw) return null;
  const [sid, mac] = raw.split('.');
  if (!sid || !mac) return null;
  const expect = sign(sid);
  if (mac.length !== expect.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(mac), Buffer.from(expect))) return null;
  const s = await store.getSession(sid);
  if (!s || Number(s.expires_at) < Date.now()) return null;
  return store.findUserById(s.user_id);
}
function requireAuth(handler) {
  return async (req, res, next) => {
    try {
      const user = await currentUser(req);
      if (!user) return res.status(401).json({ error: { message: '請先登入' } });
      req.user = user;
      await handler(req, res, next);
    } catch (e) { next(e); }
  };
}
function requireAdmin(handler) {
  return requireAuth(async (req, res, next) => {
    if (!req.user.is_admin) return res.status(403).json({ error: { message: '需要管理員權限' } });
    await handler(req, res, next);
  });
}
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

function subscriptionView(sub) {
  if (!sub) return { state: 'none', plan: null, expires_at: null, days_left: 0 };
  const days = Math.max(0, Math.ceil((new Date(sub.expires_at).getTime() - Date.now()) / 86400000));
  return { state: 'active', plan: sub.plan_code, expires_at: sub.expires_at, days_left: days };
}

// ── 頁面 ────────────────────────────────────────────────
const SITE = (process.env.APP_URL || 'https://chezhanggui.onrender.com').replace(/\/+$/, '');

app.use(express.static(path.join(__dirname, 'public'), { index: 'index.html', maxAge: '7d' }));
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));
// 多頁式官網：第二頁功能介紹、第三頁付費方案、第四頁申請帳號
app.get('/features', (req, res) => res.sendFile(path.join(__dirname, 'public', 'features.html')));
app.get('/pricing', (req, res) => res.sendFile(path.join(__dirname, 'public', 'pricing.html')));
app.get('/apply', (req, res) => res.sendFile(path.join(__dirname, 'public', 'apply.html')));
app.get('/paid', (req, res) => res.redirect('/?paid=1'));

// ── SEO：讓搜尋引擎抓得到 ──────────────────────────────
app.get('/robots.txt', (req, res) => {
  res.type('text/plain').send(
    'User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /admin\n\nSitemap: ' + SITE + '/sitemap.xml\n'
  );
});

app.get('/sitemap.xml', (req, res) => {
  const today = new Date().toISOString().slice(0, 10);
  const pages = [
    { p: '/', pr: '1.0' },
    { p: '/features', pr: '0.9' },
    { p: '/pricing', pr: '0.9' },
    { p: '/apply', pr: '0.8' },
  ];
  res.type('application/xml').send(
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
      pages.map((x) => '  <url><loc>' + SITE + x.p + '</loc><lastmod>' + today + '</lastmod>' +
        '<changefreq>weekly</changefreq><priority>' + x.pr + '</priority></url>').join('\n') + '\n' +
      '</urlset>\n'
  );
});
app.get('/healthz', (req, res) => res.json({ ok: true, storage: USE_PG ? 'postgres' : 'json', ts: new Date().toISOString() }));
// 版本標記：用來確認線上是否已換成多頁版（部署後打這個就知道）
const BUILD_TAG = process.env.BUILD_TAG || 'multi-page-20270102';
app.get('/api/version', (req, res) => res.json({
  ok: true,
  build: BUILD_TAG,
  pages: ['/', '/features', '/pricing', '/apply'],
  sso: { share_cookie: SHARE_STOCK_COOKIE, cookie_domain: STOCK_COOKIE_DOMAIN, target: CARSTOCK_URL },
  ts: new Date().toISOString(),
}));

// 門面環境切換：回報兩個庫存系統位址，預設 nas（正式）
app.get('/api/stock-target', (req, res) => res.json({ ok: true, default: 'nas', nas: CARSTOCK_URL, cloud: CARSTOCK_CLOUD_URL }));

// ── 帳號 ────────────────────────────────────────────────
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// ── 與庫存系統（NAS carstock）共用登入 ──────────────────
// 門面與 app.* 同屬 lazypersonbag.tw，carstock 的 cookie 網域是 .lazypersonbag.tw，
// 因此在這裡代為登入後，把它的 Set-Cookie 轉發給瀏覽器，使用者就免再登入一次。
const CARSTOCK_URL = (process.env.CARSTOCK_URL || 'https://app.lazypersonbag.tw').replace(/\/+$/, '');
// 雲端試走環境（Render carstock-cloud）；試走期 NAS 仍為正式，預設 nas
const CARSTOCK_CLOUD_URL = (process.env.CARSTOCK_CLOUD_URL || 'https://carstock-cloud.onrender.com').replace(/\/+$/, '');
const STOCK_TARGETS = { nas: CARSTOCK_URL, cloud: CARSTOCK_CLOUD_URL };
function stockBase(target) { return STOCK_TARGETS[target === 'cloud' ? 'cloud' : 'nas']; }

// 把庫存系統回傳的 Set-Cookie 改成「跨子網域可用」再轉給瀏覽器。
// 沒做這一步，cookie 只會留在 www.*，點進 app.* 還是被要求再登入一次。
const STOCK_COOKIE_DOMAIN = (process.env.STOCK_COOKIE_DOMAIN || '.lazypersonbag.tw').trim();

// 只有門面本身也掛在同一個註冊網域下才允許改寫（例如掛在 *.onrender.com 時不行，瀏覽器會拒收）
function stockCookieShareable() {
  try {
    const base = STOCK_COOKIE_DOMAIN.replace(/^\./, '');
    const host = new URL(APP_URL).hostname;
    return host === base || host.endsWith('.' + base);
  } catch {
    return false;
  }
}
const SHARE_STOCK_COOKIE = stockCookieShareable();

function shareStockCookie(raw) {
  if (!raw || typeof raw !== 'string') return null;
  if (!SHARE_STOCK_COOKIE) return raw;                     // 網域不同就原樣轉，不亂改
  const parts = raw.split(';').map((s) => s.trim()).filter(Boolean);
  if (!parts.length) return null;
  const out = [parts.shift()];                             // name=value
  let hasPath = false;
  let hasDomain = false;
  let samesiteNone = false;
  let hasSecure = false;
  for (const p of parts) {
    const key = p.split('=')[0].toLowerCase();
    if (key === 'domain') { hasDomain = true; out.push('Domain=' + STOCK_COOKIE_DOMAIN); continue; }
    if (key === 'path') { hasPath = true; out.push(p); continue; }
    if (key === 'samesite' && /none/i.test(p)) { samesiteNone = true; out.push('SameSite=None'); continue; }
    if (key === 'secure') { hasSecure = true; out.push('Secure'); continue; }
    out.push(p);
  }
  if (!hasPath) out.push('Path=/');
  if (!hasDomain) out.push('Domain=' + STOCK_COOKIE_DOMAIN);
  // SameSite=None 沒搭 Secure 會被瀏覽器直接丟掉
  if (samesiteNone && !hasSecure) out.push('Secure');
  return out.join('; ');
}

async function ssoCarstock(email, password, target) {
  try {
    const r = await fetch(stockBase(target) + '/api/auth/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: SITE,
        Referer: SITE + '/',
      },
      body: JSON.stringify({ email, password }),
      signal: AbortSignal.timeout(9000),
    });
    if (!r.ok) {
      let msg = '';
      try { msg = (await r.json()).error?.message || ''; } catch (_) {}
      return { ok: false, status: r.status, message: msg };
    }
    const cookies = typeof r.headers.getSetCookie === 'function'
      ? r.headers.getSetCookie()
      : (r.headers.raw ? r.headers.raw()['set-cookie'] || [] : []);
    return { ok: true, cookies: cookies.map(shareStockCookie).filter(Boolean), shared: SHARE_STOCK_COOKIE };
  } catch (e) {
    return { ok: false, status: 0, message: String(e && e.message || e) };
  }
}


app.post('/api/register', wrap(async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  const name = String(req.body.name || '').trim() || email.split('@')[0];
  if (!EMAIL_RE.test(email)) return res.status(400).json({ error: { message: 'Email 格式不正確' } });
  if (password.length < 8) return res.status(400).json({ error: { message: '密碼至少 8 碼' } });
  if (await store.findUserByEmail(email)) return res.status(409).json({ error: { message: '這個 Email 已註冊' } });
  const user = { id: crypto.randomUUID(), email, password_hash: hashPassword(password), name, is_admin: false };
  await store.createUser(user);
  res.json({ ok: true, user: { id: user.id, email, name } });
}));

app.post('/api/login', wrap(async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  const user = await store.findUserByEmail(email);
  if (!user || !verifyPassword(password, user.password_hash)) {
    return res.status(401).json({ error: { message: 'Email 或密碼錯誤' } });
  }
  const sid = crypto.randomBytes(24).toString('base64url');
  await store.createSession(sid, user.id, Date.now() + SESSION_TTL);
  setSid(res, sid);

  // 同時代登入庫存系統：成功就把它發的 cookie 一併送回瀏覽器，
  // 使用者在 www 登入後直接點「進入庫存系統」即可，免第二次登入。
  const sso = await ssoCarstock(email, password, req.body && req.body.env);
  if (sso.ok && sso.cookies && sso.cookies.length) {
    res.setHeader('Set-Cookie', [].concat(res.getHeader('Set-Cookie') || [], sso.cookies));
  }

  res.json({
    ok: true,
    user: { id: user.id, email: user.email, name: user.name, is_admin: !!user.is_admin },
    stock: { ok: !!sso.ok, status: sso.status || 0, message: sso.message || '' },
  });
}));

app.post('/api/logout', wrap(async (req, res) => {
  const raw = parseCookies(req)[COOKIE];
  if (raw) {
    const [sid] = raw.split('.');
    if (sid) await store.deleteSession(sid);
  }
  clearSid(res);
  res.json({ ok: true });
}));

// ── 前端門面（React）用的帳號 API ───────────────────────
// 對應 client 的 /api/account/*，token 走 X-App-Auth-Token（格式：sid.簽章）
function viewUser(u) {
  return {
    id: u.id,
    email: u.email,
    name: u.name || String(u.email || '').split('@')[0],
    createdAt: u.created_at || u.createdAt || new Date().toISOString(),
  };
}

function bearerToken(req) {
  const h = req.headers['x-app-auth-token'] || req.headers.authorization || '';
  const raw = String(h).replace(/^Bearer\s+/i, '').trim();
  if (!raw) return null;
  const [sid, mac] = raw.split('.');
  if (!sid || !mac) return null;
  const expect = sign(sid);
  if (mac.length !== expect.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(mac), Buffer.from(expect))) return null;
  return sid;
}

async function userFromBearer(req) {
  const sid = bearerToken(req);
  if (!sid) return null;
  const s = await store.getSession(sid);
  if (!s || Number(s.expires_at) < Date.now()) return null;
  return store.findUserById(s.user_id);
}

const accountFail = (res, status, code, message) =>
  res.status(status).json({ error: { code, message } });

app.post('/api/account/register', wrap(async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  const name = String(req.body.name || '').trim() || email.split('@')[0];
  if (!EMAIL_RE.test(email)) return accountFail(res, 400, 'email_invalid', '請輸入有效的信箱格式');
  if (password.length < 6) return accountFail(res, 400, 'password_too_short', '密碼至少需要 6 個字元');
  if (await store.findUserByEmail(email)) return accountFail(res, 409, 'email_taken', '此信箱已註冊，請直接登入');
  const user = { id: crypto.randomUUID(), email, password_hash: hashPassword(password), name, is_admin: false };
  await store.createUser(user);
  const sid = crypto.randomBytes(24).toString('base64url');
  await store.createSession(sid, user.id, Date.now() + SESSION_TTL);
  setSid(res, sid);
  const sso = await ssoCarstock(email, password, req.body && req.body.env);
  if (sso.ok && sso.cookies && sso.cookies.length) {
    res.setHeader('Set-Cookie', [].concat(res.getHeader('Set-Cookie') || [], sso.cookies));
  }
  res.json({ token: `${sid}.${sign(sid)}`, user: viewUser(user) });
}));

app.post('/api/account/login', wrap(async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const password = String(req.body.password || '');
  const user = await store.findUserByEmail(email);
  if (!user || !verifyPassword(password, user.password_hash)) {
    return accountFail(res, 401, 'credentials_invalid', '信箱或密碼錯誤');
  }
  const sid = crypto.randomBytes(24).toString('base64url');
  await store.createSession(sid, user.id, Date.now() + SESSION_TTL);
  setSid(res, sid);
  const sso = await ssoCarstock(email, password, req.body && req.body.env);
  if (sso.ok && sso.cookies && sso.cookies.length) {
    res.setHeader('Set-Cookie', [].concat(res.getHeader('Set-Cookie') || [], sso.cookies));
  }
  res.json({ token: `${sid}.${sign(sid)}`, user: viewUser(user) });
}));

app.post('/api/account/logout', wrap(async (req, res) => {
  const sid = bearerToken(req);
  if (sid) await store.deleteSession(sid);
  clearSid(res);
  res.json({ ok: true, message: '已登出' });
}));

app.get('/api/account/me', wrap(async (req, res) => {
  const user = await userFromBearer(req);
  if (!user) return accountFail(res, 401, 'unauthorized', '請先登入');
  res.json({ user: viewUser(user) });
}));

app.post('/api/account/password/forgot', wrap(async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  if (!EMAIL_RE.test(email)) return accountFail(res, 400, 'email_invalid', '請輸入有效的信箱格式');
  const user = await store.findUserByEmail(email);
  if (!user) return accountFail(res, 404, 'email_not_found', '此信箱尚未註冊');
  // 安全考量：站上沒有寄信服務，不把驗證碼回給瀏覽器（否則任何人都能改別人密碼）
  console.log('[forgot] 重設請求：', email, new Date().toISOString());
  res.json({
    ok: true,
    verificationCode: '',
    expiresInMinutes: 0,
    message: '已收到重設請求。目前請透過客服（Line 99835）由專人協助重設密碼。',
  });
}));

app.post('/api/account/password/reset', wrap(async (req, res) => {
  return accountFail(res, 503, 'reset_not_available', '線上自助重設尚未開放，請洽客服（Line 99835）由專人協助。');
}));

app.get('/api/me', wrap(async (req, res) => {
  const user = await currentUser(req);
  if (!user) return res.status(401).json({ error: { message: '未登入' } });
  const sub = await store.getActiveSubscription(user.id);
  res.json({
    user: { id: user.id, email: user.email, name: user.name, is_admin: !!user.is_admin },
    subscription: subscriptionView(sub),
  });
}));

// ── 申請 ────────────────────────────────────────────────
app.post('/api/applications', wrap(async (req, res) => {
  const company_name = String(req.body.company_name || '').trim();
  const contact_name = String(req.body.contact_name || '').trim();
  const email = String(req.body.email || '').trim().toLowerCase();
  const phone = String(req.body.phone || '').trim();
  if (!company_name) return res.status(400).json({ error: { message: '請填車商名稱' } });
  if (!contact_name) return res.status(400).json({ error: { message: '請填聯絡人' } });
  if (!EMAIL_RE.test(email)) return res.status(400).json({ error: { message: 'Email 格式不正確' } });
  if (await store.hasPendingApplication(email)) {
    return res.status(409).json({ error: { message: '這個 Email 已有待處理的申請' } });
  }
  await store.createApplication({
    id: crypto.randomUUID(), company_name, contact_name, email, phone, status: 'pending',
  });
  res.json({ ok: true, message: '申請已送出，我們會在 1 個工作天內與你聯繫。' });
}));

// ── 方案與金流 ──────────────────────────────────────────
app.get('/api/plans', (req, res) => {
  res.json({ ok: true, plans: Object.values(PLANS).map(({ code, name, amount_ntd, days }) => ({ code, name, amount_ntd, days })) });
});

app.post('/api/billing/orders', requireAuth(async (req, res) => {
  const plan = PLANS[String(req.body.plan_code || 'starter_monthly')];
  if (!plan) return res.status(400).json({ error: { message: '方案不存在' } });
  if (!newebpay.isConfigured()) {
    return res.status(503).json({ error: { message: '金流尚未設定（缺少藍新商店金鑰）' } });
  }
  const orderNo = `CZ${Date.now()}${Math.floor(Math.random() * 900 + 100)}`;
  await store.createOrder({
    order_no: orderNo, user_id: req.user.id, plan_code: plan.code,
    amount_ntd: plan.amount_ntd, status: 'pending',
  });
  const form = newebpay.buildForm({
    orderNo,
    amountNtd: plan.amount_ntd,
    itemDesc: `車掌櫃 ${plan.name}`,
    email: req.user.email,
    returnUrl: `${APP_URL}/api/billing/return`,
    notifyUrl: `${APP_URL}/api/billing/notify`,
    clientBackUrl: `${APP_URL}/`,
  });
  res.json({ ok: true, order_no: orderNo, form });
}));

app.post('/api/billing/notify', wrap(async (req, res) => {
  const payload = req.body || {};
  const result = newebpay.parseNotify(payload);
  if (!result.ok) {
    console.warn('[notify] 驗簽失敗', result.reason);
    return res.type('text/plain').send('FAIL');
  }
  const d = result.data;
  const order = await store.findOrder(d.MerchantOrderNo);
  if (!order) {
    console.warn('[notify] 找不到訂單', d.MerchantOrderNo);
    return res.type('text/plain').send('FAIL');
  }
  if (Number(order.amount_ntd) !== Number(d.Amt)) {
    console.warn('[notify] 金額不符', order.amount_ntd, d.Amt);
    return res.type('text/plain').send('FAIL');
  }
  if (order.status === 'paid') return res.type('text/plain').send('OK'); // 冪等
  await store.updateOrderPaid(order.order_no, d.TradeNo);
  const plan = PLANS[order.plan_code];
  const active = await store.getActiveSubscription(order.user_id);
  const now = Date.now();
  if (active) {
    const base = Math.max(now, new Date(active.expires_at).getTime());
    await store.extendSubscription(active.id, new Date(base + plan.days * 86400000).toISOString(), order.order_no);
  } else {
    await store.addSubscription({
      id: crypto.randomUUID(), user_id: order.user_id, plan_code: plan.code, status: 'active',
      started_at: new Date(now).toISOString(),
      expires_at: new Date(now + plan.days * 86400000).toISOString(),
      order_no: order.order_no, source: 'gateway',
    });
  }
  res.type('text/plain').send('OK');
}));

app.get('/api/billing/return', wrap(async (req, res) => {
  const orderNo = req.query.MerchantOrderNo || req.query.order_no;
  res.redirect(`/?paid=1${orderNo ? `&order=${encodeURIComponent(orderNo)}` : ''}`);
}));

app.get('/api/billing/orders/:orderNo', requireAuth(async (req, res) => {
  const o = await store.findOrder(req.params.orderNo);
  if (!o || (o.user_id !== req.user.id && !req.user.is_admin)) {
    return res.status(404).json({ error: { message: '訂單不存在' } });
  }
  res.json({ ok: true, order: o });
}));

// ── 管理員 ──────────────────────────────────────────────
app.get('/api/admin/overview', requireAdmin(async (req, res) => {
  const [users, apps, orders] = await Promise.all([
    store.listUsers(), store.listApplications(50), store.listOrders(50),
  ]);
  res.json({
    ok: true,
    counts: { users: users.length, applications: apps.length, orders: orders.length },
    applications: apps,
    orders,
  });
}));

app.post('/api/admin/grant', requireAdmin(async (req, res) => {
  const email = String(req.body.email || '').trim().toLowerCase();
  const days = Math.max(1, Math.min(730, Number(req.body.days || 30)));
  const user = await store.findUserByEmail(email);
  if (!user) return res.status(404).json({ error: { message: '查無此帳號' } });
  const active = await store.getActiveSubscription(user.id);
  const now = Date.now();
  if (active) {
    const base = Math.max(now, new Date(active.expires_at).getTime());
    await store.extendSubscription(active.id, new Date(base + days * 86400000).toISOString());
  } else {
    await store.addSubscription({
      id: crypto.randomUUID(), user_id: user.id, plan_code: 'manual_grant', status: 'active',
      started_at: new Date(now).toISOString(),
      expires_at: new Date(now + days * 86400000).toISOString(), source: 'admin_grant',
    });
  }
  res.json({ ok: true, message: `已開通 ${days} 天（${email}）` });
}));

// ── 錯誤處理 ────────────────────────────────────────────
app.use((req, res) => res.status(404).json({ error: { message: 'Not found' } }));
app.use((err, req, res, next) => {
  console.error('[error]', err);
  res.status(500).json({ error: { message: '伺服器錯誤' } });
});

// ── 啟動 ────────────────────────────────────────────────
async function boot() {
  await store.init();
  const adminEmail = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const adminPwd = process.env.ADMIN_PASSWORD || '';
  if (adminEmail && adminPwd) {
    const exist = await store.findUserByEmail(adminEmail);
    if (!exist) {
      await store.createUser({
        id: crypto.randomUUID(), email: adminEmail, password_hash: hashPassword(adminPwd),
        name: '管理員', is_admin: true,
      });
      console.log('[boot] 已建立管理員', adminEmail);
    } else if (!exist.is_admin) {
      console.log('[boot] 管理員帳號已存在但非 admin 旗標，請手動確認');
    }
  }
  app.listen(PORT, () => {
    console.log(`[boot] 車掌櫃 running on :${PORT}  storage=${USE_PG ? 'postgres' : 'json'}  newebpay=${newebpay.isConfigured() ? '設定完成' : '未設定'}`);
  });
}

boot().catch((e) => {
  console.error('[boot] 啟動失敗', e);
  process.exit(1);
});
