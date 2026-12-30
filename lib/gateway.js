'use strict';

/**
 * 藍新 NewebPay MPG 2.0 商店封裝：讀環境變數，提供 buildForm / parseNotify。
 */

const nw = require('./newebpay');

const MERCHANT_ID = (process.env.NEWEBPAY_MERCHANT_ID || '').trim();
const HASH_KEY = (process.env.NEWEBPAY_HASH_KEY || '').trim();
const HASH_IV = (process.env.NEWEBPAY_HASH_IV || '').trim();
const RAW_TEST = String(process.env.NEWEBPAY_TEST_MODE || '1').trim().toLowerCase();
const TEST_MODE = !['0', 'false', 'no', 'off'].includes(RAW_TEST);

const ENDPOINT = TEST_MODE
  ? 'https://ccore.newebpay.com/MPG/mpg_gateway'
  : 'https://core.newebpay.com/MPG/mpg_gateway';

function isConfigured() {
  return Boolean(MERCHANT_ID && HASH_KEY.length === 32 && HASH_IV.length === 16);
}

function buildForm({ orderNo, amountNtd, itemDesc, email, returnUrl, notifyUrl, clientBackUrl }) {
  if (!isConfigured()) throw new Error('藍新金鑰未設定');
  const plain = nw.toQuery({
    MerchantID: MERCHANT_ID,
    RespondType: 'JSON',
    TimeStamp: String(Math.floor(Date.now() / 1000)),
    Version: '2.0',
    LangType: 'zh-Tw',
    MerchantOrderNo: orderNo,
    Amt: amountNtd,
    ItemDesc: itemDesc,
    Email: email,
    LoginType: 0,
    ReturnURL: returnUrl,
    NotifyURL: notifyUrl,
    ClientBackURL: clientBackUrl,
  });
  return {
    action: ENDPOINT,
    fields: nw.buildFormFields(plain, HASH_KEY, HASH_IV, MERCHANT_ID),
    test_mode: TEST_MODE,
  };
}

function parseResultString(raw) {
  const attempts = [raw];
  try { attempts.push(decodeURIComponent(raw)); } catch { /* 已解碼 */ }
  for (const cand of attempts) {
    try {
      const obj = JSON.parse(cand);
      if (obj && typeof obj === 'object') return obj;
    } catch { /* next */ }
  }
  if (raw.includes('=')) {
    const out = Object.fromEntries(new URLSearchParams(raw));
    if (out.MerchantOrderNo) return out;
  }
  return raw;
}

function parseNotify(body) {
  if (!isConfigured()) return { ok: false, reason: '金鑰未設定' };
  let payload;
  try {
    payload = nw.parseNotify(body, HASH_KEY, HASH_IV);
  } catch (e) {
    return { ok: false, reason: e.message };
  }
  let result = payload && payload.Result;
  if (typeof result === 'string') result = parseResultString(result);
  if (result && typeof result === 'object') {
    if (String(payload.Status || '').toUpperCase() !== 'SUCCESS') {
      return { ok: false, reason: `交易未成功：${payload.Status || 'UNKNOWN'}` };
    }
    return { ok: true, data: result };
  }
  return { ok: true, data: payload };
}

module.exports = { isConfigured, buildForm, parseNotify, parseResultString, ENDPOINT, TEST_MODE };
