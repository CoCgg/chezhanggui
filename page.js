'use strict';

/** 車掌櫃官網單頁（伺服器端直出，無建置步驟）。 */

function renderPage(site) {
  const base = String(site || 'https://chezhanggui.onrender.com').replace(/\/+$/, '');
  return `<!DOCTYPE html>
<html lang="zh-Hant">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>車掌櫃｜中古車行庫存管理＆FB自動發文程式（台灣）</title>
<meta name="description" content="車掌櫃把車行的庫存車變成一篇篇寫實、合理的 FB 銷售貼文。庫存管理、AI 文案、FB 社團自動發文，一支手機就能完成。台灣中古車行專用，月付 NT$1,000。">
<link rel="canonical" href="${base}/">
<meta property="og:type" content="website">
<meta property="og:site_name" content="車掌櫃">
<meta property="og:locale" content="zh_TW">
<meta property="og:title" content="車掌櫃｜中古車行庫存管理＆FB自動發文程式">
<meta property="og:description" content="把庫存車變成一篇篇會成交的貼文：庫存管理、AI 文案、FB 社團自動發文。">
<meta property="og:url" content="${base}/">
<meta name="twitter:card" content="summary">
<script type="application/ld+json">
{"@context":"https://schema.org","@type":"SoftwareApplication","name":"車掌櫃","alternateName":"CheZhanGui","applicationCategory":"BusinessApplication","operatingSystem":"Web","url":"${base}/","inLanguage":"zh-Hant-TW","description":"台灣中古車行的庫存管理與 FB 自動發文託管服務：庫存車轉 AI 銷售文案、一鍵發到 FB 社團。","offers":{"@type":"Offer","price":"1000","priceCurrency":"TWD","name":"入門方案（月付）"}}
</script>
<style>
:root{--ink:#111827;--sub:#6b7280;--line:#e5e7eb;--brand:#0f5132;--brand2:#157347;--bg:#fafaf9}
*{box-sizing:border-box}body{margin:0;font-family:-apple-system,"Noto Sans TC","PingFang TC",sans-serif;color:var(--ink);background:var(--bg);line-height:1.7}
a{color:inherit;text-decoration:none}
.wrap{max-width:960px;margin:0 auto;padding:0 20px}
header{background:#fff;border-bottom:1px solid var(--line);position:sticky;top:0;z-index:9}
header .wrap{display:flex;align-items:center;justify-content:space-between;height:64px}
.logo{font-weight:800;font-size:20px;letter-spacing:.5px}.logo span{color:var(--brand)}
nav a{margin-left:22px;font-size:15px;color:var(--sub)}
nav a:hover{color:var(--brand)}
.hero{padding:72px 0 56px;text-align:center}
.hero h1{font-size:38px;line-height:1.35;margin:0 0 16px}
.hero p{font-size:17px;color:var(--sub);max-width:620px;margin:0 auto 28px}
.btn{display:inline-block;padding:13px 28px;border-radius:10px;font-weight:700;cursor:pointer;border:0;font-size:16px}
.btn-primary{background:var(--brand);color:#fff}.btn-primary:hover{background:var(--brand2)}
.btn-ghost{background:#fff;border:1px solid var(--line);color:var(--ink)}
section{padding:56px 0;border-top:1px solid var(--line)}
h2{font-size:26px;margin:0 0 28px;text-align:center}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:18px}
.card{background:#fff;border:1px solid var(--line);border-radius:14px;padding:22px}
.card h3{margin:0 0 8px;font-size:17px}.card p{margin:0;color:var(--sub);font-size:14px}
.price{text-align:center;background:#fff;border:2px solid var(--brand);border-radius:16px;padding:32px;max-width:420px;margin:0 auto}
.price .amt{font-size:44px;font-weight:800;color:var(--brand)}
.price ul{text-align:left;color:var(--sub);font-size:14px;margin:18px 0;padding-left:20px}
.form{background:#fff;border:1px solid var(--line);border-radius:14px;padding:22px;max-width:460px;margin:0 auto}
label{display:block;font-size:13px;color:var(--sub);margin:12px 0 5px}
input{width:100%;padding:10px 12px;border:1px solid var(--line);border-radius:9px;font-size:15px;font-family:inherit}
.msg{margin-top:12px;font-size:14px;padding:10px 12px;border-radius:9px;display:none}
.msg.ok{display:block;background:#ecfdf5;color:#065f46}.msg.err{display:block;background:#fef2f2;color:#991b1b}
footer{padding:36px 0;text-align:center;color:var(--sub);font-size:13px;border-top:1px solid var(--line)}
.tabs{display:flex;gap:8px;justify-content:center;margin-bottom:18px}
.tabs button{padding:8px 18px;border-radius:9px;border:1px solid var(--line);background:#fff;cursor:pointer;font-size:14px}
.tabs button.on{background:var(--brand);color:#fff;border-color:var(--brand)}
</style>
</head>
<body>
<header><div class="wrap">
  <div class="logo">車<span>掌櫃</span></div>
  <nav><a href="#features">功能</a><a href="#pricing">付費方案</a><a href="#account">帳號中心</a><a href="#apply">申請</a></nav>
</div></header>

<div class="wrap hero">
  <h1>把庫存車，變成一篇篇會成交的貼文</h1>
  <p>庫存管理、AI 文案、FB 社團自動發文，一支手機就能完成。集中託管、免自架，車行專屬的營運助手。</p>
  <a class="btn btn-primary" href="#pricing">查看付費方案</a>
  <a class="btn btn-ghost" href="#apply" style="margin-left:10px">免費申請體驗</a>
</div>

<section id="features"><div class="wrap">
  <h2>三個核心功能</h2>
  <div class="grid">
    <div class="card"><h3>庫存管理</h3><p>進車、改價、上架、下架一次搞定，照片依車身透視自動換背景，告別醜圖。</p></div>
    <div class="card"><h3>AI 文案</h3><p>依車款、里程、配備生成寫實合理的銷售文案，避開廣告法風險字眼。</p></div>
    <div class="card"><h3>FB 自動發文</h3><p>社團同步、拍賣格式、排程發文，貼文狀態一目了然。</p></div>
  </div>
</div></section>

<section id="pricing"><div class="wrap">
  <h2>付費方案</h2>
  <div class="price">
    <div style="color:var(--sub);font-size:14px">入門版・月繳</div>
    <div class="amt">NT$1,000<span style="font-size:16px;color:var(--sub);font-weight:400">／月</span></div>
    <ul>
      <li>庫存管理（無限車輛）</li>
      <li>AI 文案生成</li>
      <li>換背景修圖</li>
      <li>FB 社團自動發文</li>
      <li>1 個帳號席位</li>
    </ul>
    <button class="btn btn-primary" id="buyBtn" style="width:100%">立即訂閱</button>
    <div class="msg" id="buyMsg"></div>
    <p style="font-size:13px;color:var(--sub);margin:14px 0 0">年繳 NT$10,000（省兩個月），需要多席位請洽客服。</p>
  </div>
</div></section>

<section id="apply"><div class="wrap">
  <h2>免費申請體驗</h2>
  <div class="form">
    <label>車商名稱</label><input id="apCompany" placeholder="例如：大發汽車">
    <label>聯絡人</label><input id="apContact" placeholder="例如：陳先生">
    <label>Email</label><input id="apEmail" type="email" placeholder="you@example.com">
    <label>手機</label><input id="apPhone" placeholder="09xx-xxx-xxx">
    <button class="btn btn-primary" id="apBtn" style="width:100%;margin-top:18px">送出申請</button>
    <div class="msg" id="apMsg"></div>
  </div>
</div></section>

<section id="account"><div class="wrap">
  <h2>帳號中心</h2>
  <div class="tabs">
    <button id="tabLogin" class="on">登入</button>
    <button id="tabReg">註冊</button>
  </div>
  <div class="form" id="authBox">
    <label>Email</label><input id="auEmail" type="email" placeholder="you@example.com">
    <label>密碼</label><input id="auPwd" type="password" placeholder="至少 8 碼">
    <div id="regNameWrap" style="display:none"><label>稱呼</label><input id="auName" placeholder="例如：陳先生"></div>
    <button class="btn btn-primary" id="auBtn" style="width:100%;margin-top:18px">登入</button>
    <div class="msg" id="auMsg"></div>
  </div>
  <div class="form" id="meBox" style="display:none;margin-top:18px">
    <div id="meInfo"></div>
    <a class="btn btn-primary" id="goStock" href="https://app.lazypersonbag.tw/" target="_blank" rel="noopener" style="width:100%;margin-top:16px;display:block;text-align:center">進入庫存系統 →</a>
    <div id="stockMsg" style="font-size:13px;color:#6b7280;margin-top:10px;line-height:1.6"></div>
    <button class="btn btn-ghost" id="logoutBtn" style="width:100%;margin-top:16px">登出</button>
  </div>
</div></section>

<footer><div class="wrap">車掌櫃・中古車行庫存管理與自動發文託管服務｜客服 Line 99835</div></footer>

<script>
let mode='login';
const q=id=>document.getElementById(id);
function show(el,text,ok){el.className='msg '+(ok?'ok':'err');el.textContent=text}
q('tabLogin').onclick=()=>{mode='login';q('tabLogin').classList.add('on');q('tabReg').classList.remove('on');q('regNameWrap').style.display='none';q('auBtn').textContent='登入'};
q('tabReg').onclick=()=>{mode='register';q('tabReg').classList.add('on');q('tabLogin').classList.remove('on');q('regNameWrap').style.display='block';q('auBtn').textContent='註冊'};

q('apBtn').onclick=async()=>{
  const body={company_name:q('apCompany').value,contact_name:q('apContact').value,email:q('apEmail').value,phone:q('apPhone').value};
  const r=await fetch('/api/applications',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  const d=await r.json();
  show(q('apMsg'), r.ok?d.message:((d.error&&d.error.message)||'送出失敗'), r.ok);
};

q('auBtn').onclick=async()=>{
  const url=mode==='login'?'/api/login':'/api/register';
  const body=mode==='login'?{email:q('auEmail').value,password:q('auPwd').value}:{email:q('auEmail').value,password:q('auPwd').value,name:q('auName').value};
  const r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  const d=await r.json();
  if(!r.ok){return show(q('auMsg'),(d.error&&d.error.message)||'操作失敗',false)}
  if(mode==='register'){show(q('auMsg'),'註冊成功，請登入。',true);return}
  const st=d.stock||{};
  show(q('auMsg'), st.ok?'登入成功（庫存系統已同步）':'登入成功',true);
  if(q('stockMsg')) q('stockMsg').innerHTML = st.ok
    ? '✓ 已同步登入庫存系統，點上面按鈕直接進去，不必再打一次帳密。'
    : '庫存系統未同步'+(st.message?('（'+st.message+'）'):'')+'，進去後請再登入一次；用同一個 Email 與密碼即可。';
  refreshMe();
};

async function refreshMe(){
  const r=await fetch('/api/me');
  if(!r.ok){q('meBox').style.display='none';return}
  const d=await r.json();
  const s=d.subscription;
  const txt=s.state==='active'
    ? '訂閱中：'+(s.plan==='starter_yearly'?'年繳':s.plan==='starter_monthly'?'月繳':s.plan)+'，剩 '+s.days_left+' 天（至 '+new Date(s.expires_at).toLocaleDateString('zh-TW')+'）'
    : '尚未訂閱，請選擇方案。';
  q('meInfo').innerHTML='<div style="font-weight:700">'+d.user.name+'（'+d.user.email+'）</div><div style="color:#6b7280;margin-top:6px;font-size:14px">'+txt+'</div>';
  q('meBox').style.display='block';
}

q('logoutBtn').onclick=async()=>{await fetch('/api/logout',{method:'POST'});q('meBox').style.display='none';show(q('auMsg'),'已登出',true)};

q('buyBtn').onclick=async()=>{
  const r=await fetch('/api/billing/orders',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({plan_code:'starter_monthly'})});
  const d=await r.json();
  if(!r.ok){return show(q('buyMsg'),(d.error&&d.error.message)||'無法建立訂單',false)}
  const f=d.form, form=document.createElement('form');
  form.method='POST';form.action=f.action;
  Object.entries(f.fields).forEach(([k,v])=>{const i=document.createElement('input');i.type='hidden';i.name=k;i.value=v;form.appendChild(i)});
  document.body.appendChild(form);
  show(q('buyMsg'),'正在前往藍新付款頁…',true);
  form.submit();
};

if(location.search.includes('paid=1')) show(q('buyMsg'),'付款完成，系統正在開通訂閱（最慢 1 分鐘）。',true);
refreshMe();
</script>
</body></html>`;
}

module.exports = { renderPage };
