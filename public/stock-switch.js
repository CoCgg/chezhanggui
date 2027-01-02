/* 車掌櫃門面 — 庫存系統環境切換（正式 NAS／雲端試走）
 * 用途：門面已建置好的前端產物不動，用這支獨立腳本把「進入庫存系統」按鈕接上後端 /api/stock-target，
 *      並提供「正式（NAS）／雲端試走」切換；雲端 8 秒無回應自動回退正式。
 * 依賴：無（純 vanilla JS）。由 /index.html 以 <script defer> 載入。
 */
(function () {
  'use strict';

  var ENV_KEY = 'cz_stock_env';
  var PROBE_TIMEOUT = 8000;          // 使用者拍板：門面回退逾時 8 秒
  var DEFAULT_TARGETS = {
    nas: 'https://app.lazypersonbag.tw/',
    cloud: 'https://carstock-cloud.onrender.com/'
  };

  var targets = { nas: DEFAULT_TARGETS.nas, cloud: DEFAULT_TARGETS.cloud };
  var current = readEnv();
  var panel = null;
  var statusEl = null;

  function readEnv() {
    try { return localStorage.getItem(ENV_KEY) === 'cloud' ? 'cloud' : 'nas'; } catch (e) { return 'nas'; }
  }

  function saveEnv(v) {
    try { localStorage.setItem(ENV_KEY, v); } catch (e) { /* 忽略無痕模式錯誤 */ }
  }

  // 把後端回報的位址補上結尾斜線，避免 href 變成 //api 相對路徑
  function normalize(u, fallback) {
    var s = typeof u === 'string' && u.trim() ? u.trim() : fallback;
    return s.replace(/\/+$/, '') + '/';
  }

  function loadTargets() {
    if (typeof fetch !== 'function') return Promise.resolve();
    return fetch('/api/stock-target', { headers: { Accept: 'application/json' } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        if (!d) return;
        targets.nas = normalize(d.nas, DEFAULT_TARGETS.nas);
        targets.cloud = normalize(d.cloud, DEFAULT_TARGETS.cloud);
        if (d['default'] === 'cloud' || d['default'] === 'nas') {
          if (!localStorage.getItem(ENV_KEY)) current = d['default'];
        }
      })
      .catch(function () { /* 後端不可用時沿用預設位址 */ });
  }

  // 找出「進入庫存系統」的錨點：先比對文字，再退回比對已知網域
  function findStockLinks() {
    var nodes = document.querySelectorAll('a[href]');
    var found = [];
    for (var i = 0; i < nodes.length; i++) {
      var a = nodes[i];
      var text = (a.textContent || '').replace(/\s+/g, '');
      var href = a.getAttribute('href') || '';
      if (text.indexOf('進入庫存系統') !== -1 ||
          href.indexOf('app.lazypersonbag.tw') !== -1 ||
          href.indexOf('carstock-cloud.onrender.com') !== -1) {
        found.push(a);
      }
    }
    return found;
  }

  function applyHref() {
    var links = findStockLinks();
    for (var i = 0; i < links.length; i++) {
      var a = links[i];
      a.setAttribute('href', targets[current]);
      a.setAttribute('data-cz-env', current);
      // 已掛過就不再重複掛監聽
      if (a.getAttribute('data-cz-bound') !== '1') {
        a.setAttribute('data-cz-bound', '1');
        a.addEventListener('click', onStockClick);
      }
    }
    renderPanel();
    return links;
  }

  function probe(url) {
    if (typeof fetch !== 'function' || typeof AbortController !== 'function') {
      return Promise.resolve(false);
    }
    var ctrl = new AbortController();
    var timer = setTimeout(function () { ctrl.abort(); }, PROBE_TIMEOUT);
    return fetch(url, { mode: 'no-cors', cache: 'no-store', signal: ctrl.signal })
      .then(function () { return true; })
      .catch(function () { return false; })
      .then(function (ok) { clearTimeout(timer); return ok; });
  }

  function onStockClick(e) {
    if (current !== 'cloud') return;            // 正式環境照原始行為開新視窗
    e.preventDefault();
    setStatus('雲端試走環境連線中…');
    probe(targets.cloud).then(function (ok) {
      if (ok) {
        window.open(targets.cloud, '_blank', 'noopener');
        setStatus('已開啟雲端試走環境。');
        return;
      }
      switchEnv('nas', true);
      setStatus('雲端試走無回應（逾時 ' + (PROBE_TIMEOUT / 1000) + ' 秒或連不上），已自動切回正式（NAS）。');
      window.open(targets.nas, '_blank', 'noopener');
    });
  }

  function switchEnv(v, silent) {
    current = v === 'cloud' ? 'cloud' : 'nas';
    saveEnv(current);
    applyHref();
    if (!silent) {
      setStatus('目前指向' + (current === 'cloud' ? '雲端試走環境' : '正式環境（NAS）') + '。');
    }
  }

  function setStatus(msg) {
    if (statusEl) statusEl.textContent = msg;
  }

  function buildPanel() {
    if (panel) return panel;

    var wrap = document.createElement('div');
    wrap.id = 'cz-env-panel';
    wrap.style.cssText = [
      'position:fixed', 'right:12px', 'bottom:12px', 'z-index:2147483000',
      'display:none', 'flex-direction:column', 'gap:6px',
      'padding:10px 12px', 'border-radius:12px',
      'background:rgba(15,81,50,.94)', 'color:#fff',
      'font:13px/1.45 -apple-system,"Segoe UI","Noto Sans TC",sans-serif',
      'box-shadow:0 8px 24px rgba(0,0,0,.28)', 'max-width:260px'
    ].join(';');

    var title = document.createElement('div');
    title.textContent = '庫存系統環境';
    title.style.cssText = 'font-weight:700;opacity:.85;font-size:12px';
    wrap.appendChild(title);

    var row = document.createElement('div');
    row.style.cssText = 'display:flex;gap:6px';

    function mkBtn(label, key) {
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.setAttribute('data-env', key);
      b.style.cssText = [
        'flex:1 1 auto', 'padding:6px 10px', 'border-radius:8px', 'cursor:pointer',
        'border:1px solid rgba(255,255,255,.35)', 'background:transparent',
        'color:#fff', 'font:inherit'
      ].join(';');
      b.addEventListener('click', function () { switchEnv(key); });
      return b;
    }

    row.appendChild(mkBtn('正式（NAS）', 'nas'));
    row.appendChild(mkBtn('雲端試走', 'cloud'));
    wrap.appendChild(row);

    var st = document.createElement('div');
    st.style.cssText = 'font-size:11px;opacity:.85;min-height:1.2em';
    wrap.appendChild(st);
    statusEl = st;

    document.body.appendChild(wrap);
    panel = wrap;
    return wrap;
  }

  function renderPanel() {
    var links = findStockLinks();
    // 只有「已登入、看得到庫存按鈕」時才顯示切換列，訪客不受打擾
    if (!links.length) {
      if (panel) panel.style.display = 'none';
      return;
    }
    buildPanel();
    panel.style.display = 'flex';
    var btns = panel.querySelectorAll('button[data-env]');
    for (var i = 0; i < btns.length; i++) {
      var on = btns[i].getAttribute('data-env') === current;
      btns[i].style.background = on ? 'rgba(255,255,255,.92)' : 'transparent';
      btns[i].style.color = on ? '#0f5132' : '#fff';
      btns[i].style.fontWeight = on ? '700' : '400';
    }
    if (!statusEl || !statusEl.textContent) {
      setStatus('目前指向' + (current === 'cloud' ? '雲端試走環境' : '正式環境（NAS）') + '。');
    }
  }

  function boot() {
    applyHref();
    loadTargets().then(function () { applyHref(); });
    // React 重繪會換掉節點，用 MutationObserver 重新接線（節流 300ms）
    if (typeof MutationObserver === 'function') {
      var pending = null;
      var ob = new MutationObserver(function () {
        if (pending) return;
        pending = setTimeout(function () { pending = null; applyHref(); }, 300);
      });
      ob.observe(document.body, { childList: true, subtree: true });
    }
  }

  // 供其他腳本（cz-site.js 登入／註冊成功後）主動重新接線
  window.CZ_STOCK_REFRESH = applyHref;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
