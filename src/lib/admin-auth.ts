import crypto from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import type { RowDataPacket } from "mysql2";
import { getPool } from "@/lib/db";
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

function getSessionSecret(): string {
  const secret = getEnvValue("ADMIN_SESSION_SECRET");
  if (secret) return secret;
  const fallbackSeed = `${getEnvValue("MYSQL_PASSWORD") || "khosla"}:${getEnvValue("ADMIN_PASSWORD") || "local-dev-secret"}`;
  return crypto.createHash("sha256").update(fallbackSeed).digest("hex");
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

  // Bootstrap fallback if admin_users table is empty and env credentials match
  const envUser = process.env.ADMIN_USER || "admin";
  const envPass = process.env.ADMIN_PASSWORD;
  if (envPass && username === envUser && password === envPass) {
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
