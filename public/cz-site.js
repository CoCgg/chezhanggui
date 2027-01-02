/* 車掌櫃門面共用邏輯（多頁式官網）
 * 作用：把「登入／忘記密碼／申請帳號／登出」四顆按鈕接到既有後端 API，
 *      登入狀態存 localStorage，跨頁共用；庫存入口交給 stock-switch.js 決定環境。
 * API（皆為同網域相對路徑）：
 *   POST /api/account/login              {email, password}          → {token, user}
 *   POST /api/account/register           {name, email, password}    → {token, user}
 *   POST /api/account/password/forgot    {email}                    → {ok, message}
 *   POST /api/account/logout             （需 Authorization）       → {ok}
 *   GET  /api/account/me                 （需 Authorization）       → {user}
 */
(function () {
  'use strict';

  var TOKEN_KEY = 'cz_token';
  var REMEMBER_KEY = 'cz_remember';   // '1' = 記住帳號
  var EMAIL_KEY = 'cz_email';         // 記住的信箱
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  function isRemember() {
    try { return localStorage.getItem(REMEMBER_KEY) === '1'; } catch (e) { return false; }
  }
  function savedEmail() {
    try { return localStorage.getItem(EMAIL_KEY) || ''; } catch (e) { return ''; }
  }
  /* 勾選：存信箱；取消：一併清掉 */
  function applyRemember(on, email) {
    try {
      if (on && email) {
        localStorage.setItem(REMEMBER_KEY, '1');
        localStorage.setItem(EMAIL_KEY, email);
      } else {
        localStorage.removeItem(REMEMBER_KEY);
        localStorage.removeItem(EMAIL_KEY);
      }
    } catch (e) {}
  }
  /* 回到首頁時：有記住就把信箱填好、游標停在密碼欄 */
  function prefillRemembered() {
    var box = $('#czRemember');
    var mail = $('#czEmail');
    var pwd = $('#czPassword');
    if (!box || !mail) return;
    var saved = savedEmail();
    if (isRemember() && saved) {
      box.checked = true;
      if (!mail.value) mail.value = saved;
      mail.readOnly = true;
      mail.classList.add('is-locked');
      // 等版面排好再把游標放到密碼欄，否則有些瀏覽器會抓不到焦點
      if (pwd) {
        pwd.focus();
        requestAnimationFrame(function () { try { pwd.focus(); } catch (e) {} });
      }
    } else {
      box.checked = false;
    }
  }

  function getToken() {
    try { return localStorage.getItem(TOKEN_KEY) || ''; } catch (e) { return ''; }
  }
  function setToken(t) {
    try { if (t) localStorage.setItem(TOKEN_KEY, t); else localStorage.removeItem(TOKEN_KEY); } catch (e) {}
  }

  function api(path, body, method) {
    var opt = {
      method: method || (body ? 'POST' : 'GET'),
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      credentials: 'same-origin'
    };
    var t = getToken();
    if (t) opt.headers.Authorization = 'Bearer ' + t;
    if (body) opt.body = JSON.stringify(body);
    return fetch(path, opt).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (data) {
        return { ok: r.ok, status: r.status, data: data || {} };
      });
    });
  }

  function msg(el, text, kind) {
    if (!el) return;
    el.textContent = text;
    el.className = 'cz-msg show ' + (kind || 'info');
  }
  function hideMsg(el) { if (el) el.className = 'cz-msg'; }

  function errText(res, fallback) {
    var d = res && res.data;
    if (d && d.error && d.error.message) return d.error.message;
    if (d && d.message) return d.message;
    return fallback;
  }

  /* ── 登入狀態渲染 ─────────────────────────── */
  function paintAccount(user) {
    var card = $('#czAccount');
    var form = $('#czLoginForm');
    if (user) {
      if (card) {
        card.classList.add('show');
        var n = $('[data-bind="name"]', card), e = $('[data-bind="email"]', card);
        if (n) n.textContent = user.name || '—';
        if (e) e.textContent = user.email || '—';
      }
      if (form) form.style.display = 'none';
      var lh = $('#czLoginHead');
      if (lh) lh.style.display = 'none';
      // 讓 stock-switch.js 認得「進入庫存系統」並套用環境
      if (window.CZ_STOCK_REFRESH) window.CZ_STOCK_REFRESH();
    } else {
      if (card) card.classList.remove('show');
      if (form) form.style.display = '';
      var lh2 = $('#czLoginHead');
      if (lh2) lh2.style.display = '';
    }
  }

  function refreshMe() {
    if (!getToken()) { paintAccount(null); return Promise.resolve(null); }
    return api('/api/account/me').then(function (res) {
      if (res.ok && res.data.user) { paintAccount(res.data.user); return res.data.user; }
      setToken('');
      paintAccount(null);
      return null;
    }).catch(function () { paintAccount(null); return null; });
  }

  /* ── 登入 ────────────────────────────────── */
  function bindLogin() {
    var form = $('#czLoginForm');
    if (!form) return;
    var box = $('#czLoginMsg');
    var rem = $('#czRemember');
    var mail = $('#czEmail');
    if (rem && mail) {
      rem.addEventListener('change', function () {
        if (!rem.checked) {              // 取消記住：解除鎖定並清掉已存信箱
          mail.readOnly = false;
          mail.classList.remove('is-locked');
          applyRemember(false, '');
        }
      });
    }
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var email = ($('#czEmail') || {}).value || '';
      var pwd = ($('#czPassword') || {}).value || '';
      if (!email.trim() || !pwd) { msg(box, '請填寫信箱與密碼。', 'err'); return; }
      var btn = $('#czLoginBtn');
      if (btn) { btn.disabled = true; btn.textContent = '登入中…'; }
      api('/api/account/login', { email: email.trim(), password: pwd }).then(function (res) {
        if (btn) { btn.disabled = false; btn.textContent = '登入'; }
        if (res.ok && res.data.token) {
          setToken(res.data.token);
          applyRemember(!!(rem && rem.checked), email.trim());   // 記住帳號：下次只打密碼
          paintAccount(res.data.user || {});
          msg(box, '登入成功，已同步登入庫存系統。', 'ok');
        } else {
          msg(box, errText(res, '登入失敗，請確認信箱與密碼。'), 'err');
        }
      }).catch(function () {
        if (btn) { btn.disabled = false; btn.textContent = '登入'; }
        msg(box, '連線失敗，請稍後再試。', 'err');
      });
    });
  }

  /* ── 忘記密碼 ────────────────────────────── */
  function bindForgot() {
    var open = $('#czForgotOpen');
    var panel = $('#czForgotPanel');
    var form = $('#czForgotForm');
    if (open && panel) {
      open.addEventListener('click', function () {
        panel.style.display = panel.style.display === 'none' || !panel.style.display ? 'block' : 'none';
        var i = $('#czForgotEmail');
        if (i) i.focus();
      });
    }
    if (!form) return;
    var box = $('#czForgotMsg');
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var email = (($('#czForgotEmail') || {}).value || '').trim();
      if (!email) { msg(box, '請先填寫註冊時使用的信箱。', 'err'); return; }
      api('/api/account/password/forgot', { email: email }).then(function (res) {
        if (res.ok) msg(box, res.data.message || '已收到重設請求，請依客服指示辦理。', 'ok');
        else msg(box, errText(res, '送出失敗，請確認信箱是否已註冊。'), 'err');
      }).catch(function () { msg(box, '連線失敗，請稍後再試。', 'err'); });
    });
  }

  /* ── 登出 ────────────────────────────────── */
  function bindLogout() {
    var btn = $('#czLogout');
    if (!btn) return;
    btn.addEventListener('click', function () {
      api('/api/account/logout', {}).then(function () {
        setToken('');
        paintAccount(null);
        prefillRemembered();          // 登出後表單回來，記住的帳號要還在
        var box = $('#czLoginMsg');
        msg(box, '已登出。', 'info');
      }).catch(function () {
        setToken('');
        paintAccount(null);
        prefillRemembered();
      });
    });
  }

  /* ── 申請帳號 ────────────────────────────── */
  function bindApply() {
    var form = $('#czApplyForm');
    if (!form) return;
    var box = $('#czApplyMsg');
    var done = $('#czApplyDone');
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var name = (($('#czApplyName') || {}).value || '').trim();
      var email = (($('#czApplyEmail') || {}).value || '').trim();
      var pwd = ($('#czApplyPassword') || {}).value || '';
      var pwd2 = ($('#czApplyPassword2') || {}).value || '';
      if (!name) { msg(box, '請填寫稱呼（顯示名稱）。', 'err'); return; }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { msg(box, '請填寫有效的信箱格式。', 'err'); return; }
      if (pwd.length < 6) { msg(box, '密碼至少需要 6 個字元。', 'err'); return; }
      if (pwd !== pwd2) { msg(box, '兩次輸入的密碼不一致。', 'err'); return; }
      var btn = $('#czApplyBtn');
      if (btn) { btn.disabled = true; btn.textContent = '建立中…'; }
      api('/api/account/register', { name: name, email: email, password: pwd }).then(function (res) {
        if (btn) { btn.disabled = false; btn.textContent = '建立帳號'; }
        if (res.ok && res.data.token) {
          setToken(res.data.token);
          msg(box, '帳號已建立，並已同步登入庫存系統。', 'ok');
          if (done) {
            done.classList.add('show');
            var n = $('[data-bind="name"]', done), e = $('[data-bind="email"]', done);
            if (n) n.textContent = (res.data.user && res.data.user.name) || name;
            if (e) e.textContent = (res.data.user && res.data.user.email) || email;
            if (window.CZ_STOCK_REFRESH) window.CZ_STOCK_REFRESH();
          }
          form.reset();
        } else {
          msg(box, errText(res, '建立失敗，請稍後再試。'), 'err');
        }
      }).catch(function () {
        if (btn) { btn.disabled = false; btn.textContent = '建立帳號'; }
        msg(box, '連線失敗，請稍後再試。', 'err');
      });
    });
  }

  /* ── 啟動 ────────────────────────────────── */
  function boot() {
    // 導覽列標記當前頁
    var path = location.pathname.replace(/\/+$/, '') || '/';
    $$('.cz-nav a').forEach(function (a) {
      var href = a.getAttribute('href') || '';
      var norm = href.replace(/\/+$/, '') || '/';
      if (norm === path || (norm !== '/' && path.indexOf(norm) === 0)) a.classList.add('is-active');
    });
    bindLogin();
    prefillRemembered();
    bindForgot();
    bindLogout();
    bindApply();
    refreshMe();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
