'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const USE_PG = Boolean((process.env.DATABASE_URL || '').trim());

function hashPassword(pwd) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(pwd, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(pwd, stored) {
  const [salt, hash] = String(stored).split(':');
  if (!salt || !hash) return false;
  const calc = crypto.scryptSync(pwd, salt, 64).toString('hex');
  return crypto.timingSafeEqual(Buffer.from(calc, 'hex'), Buffer.from(hash, 'hex'));
}

function createJsonStore() {
  const dir = process.env.DATA_DIR || path.join(__dirname, 'data');
  const file = path.join(dir, 'db.json');
  fs.mkdirSync(dir, { recursive: true });
  let db;
  try {
    db = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    db = { users: [], sessions: {}, applications: [], orders: [], subscriptions: [] };
  }
  const save = () => fs.writeFileSync(file, JSON.stringify(db, null, 2));

  return {
    mode: 'json',
    async init() {},
    async findUserByEmail(email) { return db.users.find((u) => u.email === email) || null; },
    async findUserById(id) { return db.users.find((u) => u.id === id) || null; },
    async createUser(u) { db.users.push(u); save(); return u; },
    async listUsers() { return db.users; },
    async createSession(sid, userId, expiresAt) { db.sessions[sid] = { user_id: userId, expires_at: expiresAt }; save(); },
    async getSession(sid) { return db.sessions[sid] || null; },
    async deleteSession(sid) { delete db.sessions[sid]; save(); },
    async hasPendingApplication(email) { return db.applications.some((a) => a.email === email && a.status === 'pending'); },
    async createApplication(a) { db.applications.push(a); save(); return a; },
    async listApplications(limit = 200) { return db.applications.slice(-limit).reverse(); },
    async createOrder(o) { db.orders.push(o); save(); return o; },
    async findOrder(orderNo) { return db.orders.find((o) => o.order_no === orderNo) || null; },
    async updateOrderPaid(orderNo, tradeNo) {
      const o = db.orders.find((x) => x.order_no === orderNo);
      if (!o) return null;
      o.status = 'paid'; o.trade_no = tradeNo || null; o.paid_at = new Date().toISOString(); save(); return o;
    },
    async listOrders(limit = 200) { return db.orders.slice(-limit).reverse(); },
    async getActiveSubscription(userId) {
      const now = Date.now();
      const rows = db.subscriptions
        .filter((s) => s.user_id === userId && s.status === 'active' && new Date(s.expires_at).getTime() > now)
        .sort((a, b) => new Date(b.expires_at) - new Date(a.expires_at));
      return rows[0] || null;
    },
    async addSubscription(s) { db.subscriptions.push(s); save(); return s; },
    async extendSubscription(id, expiresAt, orderNo) {
      const s = db.subscriptions.find((x) => x.id === id);
      if (!s) return null;
      s.expires_at = expiresAt; if (orderNo) s.order_no = orderNo; save(); return s;
    },
  };
}

function createPgStore() {
  const { Pool } = require('pg');
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: /sslmode=require|render\.com|neon\.tech/.test(process.env.DATABASE_URL) ? { rejectUnauthorized: false } : undefined,
    max: 5,
  });
  const q = (sql, params) => pool.query(sql, params);

  return {
    mode: 'pg',
    async init() {
      await q(`
        CREATE TABLE IF NOT EXISTS cz_users (
          id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL,
          name TEXT NOT NULL, is_admin BOOLEAN NOT NULL DEFAULT false,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now());
        CREATE TABLE IF NOT EXISTS cz_sessions (
          sid TEXT PRIMARY KEY, user_id TEXT NOT NULL, expires_at BIGINT NOT NULL);
        CREATE TABLE IF NOT EXISTS cz_applications (
          id TEXT PRIMARY KEY, company_name TEXT NOT NULL, contact_name TEXT NOT NULL,
          email TEXT NOT NULL, phone TEXT, status TEXT NOT NULL DEFAULT 'pending',
          created_at TIMESTAMPTZ NOT NULL DEFAULT now());
        CREATE TABLE IF NOT EXISTS cz_orders (
          order_no TEXT PRIMARY KEY, user_id TEXT NOT NULL, plan_code TEXT NOT NULL,
          amount_ntd INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'pending',
          trade_no TEXT, paid_at TIMESTAMPTZ, created_at TIMESTAMPTZ NOT NULL DEFAULT now());
        CREATE TABLE IF NOT EXISTS cz_subscriptions (
          id TEXT PRIMARY KEY, user_id TEXT NOT NULL, plan_code TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'active', started_at TIMESTAMPTZ NOT NULL,
          expires_at TIMESTAMPTZ NOT NULL, order_no TEXT, source TEXT);
      `);
    },
    async findUserByEmail(email) { const r = await q('SELECT * FROM cz_users WHERE email = $1', [email]); return r.rows[0] || null; },
    async findUserById(id) { const r = await q('SELECT * FROM cz_users WHERE id = $1', [id]); return r.rows[0] || null; },
    async createUser(u) {
      await q('INSERT INTO cz_users (id,email,password_hash,name,is_admin) VALUES ($1,$2,$3,$4,$5)',
        [u.id, u.email, u.password_hash, u.name, Boolean(u.is_admin)]);
      return u;
    },
    async listUsers() { const r = await q('SELECT * FROM cz_users ORDER BY created_at'); return r.rows; },
    async createSession(sid, userId, expiresAt) { await q('INSERT INTO cz_sessions (sid,user_id,expires_at) VALUES ($1,$2,$3)', [sid, userId, expiresAt]); },
    async getSession(sid) { const r = await q('SELECT * FROM cz_sessions WHERE sid = $1', [sid]); return r.rows[0] || null; },
    async deleteSession(sid) { await q('DELETE FROM cz_sessions WHERE sid = $1', [sid]); },
    async hasPendingApplication(email) {
      const r = await q("SELECT 1 FROM cz_applications WHERE email=$1 AND status='pending' LIMIT 1", [email]);
      return r.rowCount > 0;
    },
    async createApplication(a) {
      await q('INSERT INTO cz_applications (id,company_name,contact_name,email,phone,status) VALUES ($1,$2,$3,$4,$5,$6)',
        [a.id, a.company_name, a.contact_name, a.email, a.phone, a.status]);
      return a;
    },
    async listApplications(limit = 200) {
      const r = await q('SELECT * FROM cz_applications ORDER BY created_at DESC LIMIT $1', [limit]);
      return r.rows;
    },
    async createOrder(o) {
      await q('INSERT INTO cz_orders (order_no,user_id,plan_code,amount_ntd,status) VALUES ($1,$2,$3,$4,$5)',
        [o.order_no, o.user_id, o.plan_code, o.amount_ntd, o.status]);
      return o;
    },
    async findOrder(orderNo) { const r = await q('SELECT * FROM cz_orders WHERE order_no = $1', [orderNo]); return r.rows[0] || null; },
    async updateOrderPaid(orderNo, tradeNo) {
      const r = await q("UPDATE cz_orders SET status='paid', trade_no=$2, paid_at=now() WHERE order_no=$1 RETURNING *", [orderNo, tradeNo || null]);
      return r.rows[0] || null;
    },
    async listOrders(limit = 200) {
      const r = await q('SELECT * FROM cz_orders ORDER BY created_at DESC LIMIT $1', [limit]);
      return r.rows;
    },
    async getActiveSubscription(userId) {
      const r = await q("SELECT * FROM cz_subscriptions WHERE user_id=$1 AND status='active' AND expires_at > now() ORDER BY expires_at DESC LIMIT 1", [userId]);
      return r.rows[0] || null;
    },
    async addSubscription(s) {
      await q('INSERT INTO cz_subscriptions (id,user_id,plan_code,status,started_at,expires_at,order_no,source) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)',
        [s.id, s.user_id, s.plan_code, s.status, s.started_at, s.expires_at, s.order_no || null, s.source || null]);
      return s;
    },
    async extendSubscription(id, expiresAt, orderNo) {
      const r = await q('UPDATE cz_subscriptions SET expires_at=$2, order_no=COALESCE($3, order_no) WHERE id=$1 RETURNING *',
        [id, expiresAt, orderNo || null]);
      return r.rows[0] || null;
    },
  };
}

const store = USE_PG ? createPgStore() : createJsonStore();
module.exports = { store, hashPassword, verifyPassword, USE_PG };
