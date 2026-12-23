import crypto from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import type { RowDataPacket } from "mysql2";
import { getPool } from "@/lib/db";
import { extractClientIpFromHeaders, isIpInAllowlist } from "@/lib/ip-utils";
import fs from "node:fs";
import path from "node:path";

export const ADMIN_COOKIE_NAME = "khosla_admin_session";
const SESSION_TTL_SECONDS = 60 * 60 * 12; // 12 hours

export interface AdminSession {
  sub: number;
  username: string;
  role: "admin" | "editor";
  exp: number;
}

function getEnvValue(key: string): string | undefined {
  if (process.env[key]) return process.env[key];
  for (const fname of [".env", ".env.local"]) {
    const filePath = path.join(process.cwd(), fname);
    if (!fs.existsSync(filePath)) continue;
    for (const line of fs.readFileSync(filePath, "utf-8").split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq === -1) continue;
      if (trimmed.slice(0, eq).trim() === key) {
        return trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
      }
    }
  }
  return undefined;
}

let warnedWeakSecret = false;

function getSessionSecret(): string {
  const secret = (getEnvValue("ADMIN_SESSION_SECRET") || "").trim();
  if (secret && secret !== "change_this" && secret.length >= 24) {
    return secret;
  }
  if (!warnedWeakSecret && process.env.NODE_ENV === "production") {
    warnedWeakSecret = true;
    console.warn(
      "[security] ADMIN_SESSION_SECRET is missing or weak; set a random 32+ char value in .env."
    );
  }
  const fallbackSeed = `${getEnvValue("MYSQL_PASSWORD") || "khosla"}:${getEnvValue("ADMIN_PASSWORD") || "local-dev-secret"}`;
  return crypto.createHash("sha256").update(`khosla-session:${fallbackSeed}`).digest("hex");
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, hexKey] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(hexKey, "hex");
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

export function signSessionToken(payload: AdminSession): string {
  const data = Buffer.from(JSON.stringify(payload), "utf-8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(data)
    .digest("base64url");
  return `${data}.${sig}`;
}

export function verifySessionToken(token: string): AdminSession | null {
  const dot = token.indexOf(".");
  if (dot === -1) return null;
  const data = token.slice(0, dot);
  const sig = token.slice(dot + 1);

  const expectedSig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(data)
    .digest("base64url");

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(data, "base64url").toString("utf-8")
    ) as AdminSession;
    if (!parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export async function getAdminSession(): Promise<AdminSession | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(ADMIN_COOKIE_NAME)?.value;
  if (!token) return null;
  return verifySessionToken(token);
}

export async function requireAdminApi(): Promise<
  { session: AdminSession; error: null } | { session: null; error: NextResponse }
> {
  const session = await getAdminSession();
  if (!session) {
    return {
      session: null,
      error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }
  return { session, error: null };
}

export function requireAdminRole(
  session: AdminSession,
  role: "admin"
): NextResponse | null {
  if (session.role !== role) {
    return NextResponse.json(
      { error: "Forbidden: administrator privileges required." },
      { status: 403 }
    );
  }
  return null;
}

export function buildSessionCookieHeader(token: string) {
  return {
    name: ADMIN_COOKIE_NAME,
    value: token,
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  };
}

interface AdminUserRow extends RowDataPacket {
  id: number;
  username: string;
  password_hash: string;
  role: "admin" | "editor";
}

const LOGIN_ATTEMPT_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_ATTEMPTS_IP = 10;
const LOGIN_MAX_ATTEMPTS_USER = 5;

declare global {
  var __khoslaAdminLoginAttempts:
    | Map<string, { count: number; resetAt: number }>
    | undefined;
}

function getAttemptMap() {
  if (!globalThis.__khoslaAdminLoginAttempts) {
    globalThis.__khoslaAdminLoginAttempts = new Map();
  }
  return globalThis.__khoslaAdminLoginAttempts;
}

export function getClientIp(request: Request): string {
  return extractClientIpFromHeaders(request.headers);
}

export function isAdminIpAllowed(clientIp: string, headers?: Headers): boolean {
  return isIpInAllowlist(clientIp, getEnvValue("ADMIN_ALLOWED_IPS"), headers);
}

function checkBucket(key: string, limit: number): { allowed: boolean; retryAfterSec?: number } {
  const map = getAttemptMap();
  const now = Date.now();
  const rec = map.get(key);
  if (!rec || now >= rec.resetAt) {
    return { allowed: true };
  }
  if (rec.count >= limit) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((rec.resetAt - now) / 1000)),
    };
  }
  return { allowed: true };
}

function bumpBucket(key: string): void {
  const map = getAttemptMap();
  const now = Date.now();
  if (map.size > 2000) {
    for (const [k, v] of map.entries()) {
      if (v.resetAt <= now) map.delete(k);
    }
  }
  const rec = map.get(key);
  if (!rec || now >= rec.resetAt) {
    map.set(key, { count: 1, resetAt: now + LOGIN_ATTEMPT_WINDOW_MS });
  } else {
    rec.count += 1;
  }
}

export function checkLoginRateLimit(
  clientIp: string,
  username?: string
): {
  allowed: boolean;
  retryAfterSec?: number;
} {
  const ipCheck = checkBucket(`ip:${clientIp}`, LOGIN_MAX_ATTEMPTS_IP);
  if (!ipCheck.allowed) return ipCheck;

  const cleanUser = (username || "").trim().toLowerCase();
  if (cleanUser) {
    const userCheck = checkBucket(`user:${clientIp}:${cleanUser}`, LOGIN_MAX_ATTEMPTS_USER);
    if (!userCheck.allowed) return userCheck;
  }
  return { allowed: true };
}

export function recordFailedLogin(clientIp: string, username?: string): void {
  bumpBucket(`ip:${clientIp}`);
  const cleanUser = (username || "").trim().toLowerCase();
  if (cleanUser) {
    bumpBucket(`user:${clientIp}:${cleanUser}`);
  }
}

export function clearFailedLogins(clientIp: string, username?: string): void {
  const map = getAttemptMap();
  map.delete(`ip:${clientIp}`);
  const cleanUser = (username || "").trim().toLowerCase();
  if (cleanUser) {
    map.delete(`user:${clientIp}:${cleanUser}`);
  }
}

function decodeBase32(base32: string): Buffer {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const cleaned = base32.toUpperCase().replace(/=+$/, "").replace(/[^A-Z2-7]/g, "");
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const ch of cleaned) {
    const idx = alphabet.indexOf(ch);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

function computeHotp(secretBuf: Buffer, counter: number): string {
  const buf = Buffer.alloc(8);
  let val = counter;
  for (let i = 7; i >= 0; i--) {
    buf[i] = val & 0xff;
    val = Math.floor(val / 256);
  }
  const hmac = crypto.createHmac("sha1", secretBuf).update(buf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const code =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(code % 1_000_000).padStart(6, "0");
}

export function isTwoFactorEnabled(): boolean {
  return Boolean(
    (getEnvValue("ADMIN_TOTP_SECRET") || "").trim() ||
      (getEnvValue("ADMIN_LOGIN_PIN") || "").trim()
  );
}

export function verifyTwoFactorCode(code: string): boolean {
  const cleanCode = (code || "").replace(/\s+/g, "");
  const pin = (getEnvValue("ADMIN_LOGIN_PIN") || "").trim();
  const totpSecret = (getEnvValue("ADMIN_TOTP_SECRET") || "").trim();

  if (!pin && !totpSecret) return true;
  if (!cleanCode) return false;

  if (pin) {
    const a = Buffer.from(cleanCode);
    const b = Buffer.from(pin);
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) return true;
  }

  if (totpSecret && /^\d{6}$/.test(cleanCode)) {
    const keyBuf = decodeBase32(totpSecret);
    if (keyBuf.length > 0) {
      const step = Math.floor(Date.now() / 1000 / 30);
      for (const delta of [-1, 0, 1]) {
        const expected = computeHotp(keyBuf, step + delta);
        if (
          crypto.timingSafeEqual(
            Buffer.from(cleanCode),
            Buffer.from(expected)
          )
        ) {
          return true;
        }
      }
    }
  }
  return false;
}

export async function authenticateAdmin(
  username: string,
  password: string
): Promise<AdminSession | null> {
  const pool = getPool();
  const [rows] = await pool.query<AdminUserRow[]>(
    `SELECT id, username, password_hash, role FROM admin_users WHERE username = ? LIMIT 1`,
    [username]
  );

  if (rows && rows.length > 0) {
    const user = rows[0];
    if (!verifyPassword(password, user.password_hash)) return null;
    await pool.execute(
      `UPDATE admin_users SET last_login_at = CURRENT_TIMESTAMP WHERE id = ?`,
      [user.id]
    );
    return {
      sub: user.id,
      username: user.username,
      role: user.role,
      exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
    };
  }

  // Bootstrap fallback if admin_users table is empty and strong env credentials match
  const envUser = process.env.ADMIN_USER || "admin";
  const envPass = process.env.ADMIN_PASSWORD;
  const isWeakDefaultPass = envPass === "123456" || envPass === "admin123" || envPass === "password";
  if (
    envPass &&
    envPass.length >= 8 &&
    !(process.env.NODE_ENV === "production" && isWeakDefaultPass) &&
    username === envUser &&
    password === envPass
  ) {
    const [countRows] = await pool.query<Array<RowDataPacket & { cnt: number }>>(
      `SELECT COUNT(*) AS cnt FROM admin_users`
    );
    if (Number(countRows[0]?.cnt || 0) === 0) {
      const hashed = hashPassword(password);
      const [res] = await pool.execute(
        `INSERT INTO admin_users (username, email, password_hash, role, last_login_at)
         VALUES (?, ?, ?, 'admin', CURRENT_TIMESTAMP)`,
        [username, `${username}@khoslastonekidney.com`, hashed]
      );
      const insertId = Number((res as { insertId?: number }).insertId || 1);
      return {
        sub: insertId,
        username,
        role: "admin",
        exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
      };
    }
  }

  return null;
}
