'use strict';

/** 藍新 NewebPay MPG 2.0 加解密（純函式）。 */

const crypto = require('node:crypto');

function aesEncrypt(plain, hashKey, hashIv) {
  const cipher = crypto.createCipheriv('aes-256-cbc', hashKey, hashIv);
  return Buffer.concat([cipher.update(String(plain), 'utf8'), cipher.final()]).toString('hex');
}

function aesDecrypt(hex, hashKey, hashIv) {
  const decipher = crypto.createDecipheriv('aes-256-cbc', hashKey, hashIv);
  return Buffer.concat([decipher.update(Buffer.from(String(hex), 'hex')), decipher.final()]).toString('utf8');
}

function tradeSha(tradeInfo, hashKey, hashIv) {
  return crypto.createHash('sha256').update(`HashKey=${hashKey}&${tradeInfo}&HashIV=${hashIv}`).digest('hex').toUpperCase();
}

function toQuery(obj) {
  return Object.entries(obj)
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `${k}=${encodeURIComponent(String(v))}`)
    .join('&');
}

function buildFormFields(tradeInfoPlain, hashKey, hashIv, merchantId) {
  const tradeInfo = aesEncrypt(tradeInfoPlain, hashKey, hashIv);
  return {
    MerchantID: merchantId,
    TradeInfo: tradeInfo,
    TradeSha: tradeSha(tradeInfo, hashKey, hashIv),
    Version: '2.0',
  };
}

function parsePlain(plain) {
  try {
    return JSON.parse(plain);
  } catch {
    const out = {};
    const idx = plain.indexOf('Result=');
    const head = idx >= 0 ? plain.slice(0, idx) : plain;
    for (const [k, v] of new URLSearchParams(head)) out[k] = v;
    if (idx >= 0) out.Result = plain.slice(idx + 'Result='.length);
    return out;
  }
}

function parseNotify(body, hashKey, hashIv) {
  const tradeInfo = String(body?.TradeInfo ?? '');
  const sha = String(body?.TradeSha ?? '').toUpperCase();
  if (!tradeInfo || !sha) throw new Error('缺少 TradeInfo/TradeSha');
  if (tradeSha(tradeInfo, hashKey, hashIv) !== sha) throw new Error('TradeSha 驗簽失敗');
  return parsePlain(aesDecrypt(tradeInfo, hashKey, hashIv));
}

module.exports = { aesEncrypt, aesDecrypt, tradeSha, toQuery, buildFormFields, parseNotify, parsePlain };
