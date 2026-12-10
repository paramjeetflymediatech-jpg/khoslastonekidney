import fs from "node:fs";
import path from "node:path";
import mysql from "mysql2/promise";

declare global {
  var __khoslaMysqlPool: mysql.Pool | undefined;
  var __khoslaMysqlPoolKey: string | undefined;
}

function readEnvFallback(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const fname of [".env", ".env.local"]) {
    const filePath = path.join(process.cwd(), fname);
    if (!fs.existsSync(filePath)) continue;
    for (const line of fs.readFileSync(filePath, "utf-8").split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq === -1) continue;
      const key = trimmed.slice(0, eq).trim();
      let val = trimmed.slice(eq + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      out[key] = val;
    }
  }
  return out;
}

export function getPool(): mysql.Pool {
  let host = process.env.MYSQL_HOST;
  let port = process.env.MYSQL_PORT;
  let user = process.env.MYSQL_USER;
  let password = process.env.MYSQL_PASSWORD;
  let database = process.env.MYSQL_DATABASE;
  let ssl = process.env.MYSQL_SSL;
  let sslRejectUnauthorized = process.env.MYSQL_SSL_REJECT_UNAUTHORIZED;
  let allowPublicKeyRetrieval = process.env.MYSQL_ALLOW_PUBLIC_KEY_RETRIEVAL;

  // Fallback for running dev servers started before .env/.env.local was saved
  if (!password) {
    const fileEnv = readEnvFallback();
    host = host || fileEnv.MYSQL_HOST;
    port = port || fileEnv.MYSQL_PORT;
    user = user || fileEnv.MYSQL_USER;
    password = password || fileEnv.MYSQL_PASSWORD;
    database = database || fileEnv.MYSQL_DATABASE;
    ssl = ssl || fileEnv.MYSQL_SSL;
    sslRejectUnauthorized =
      sslRejectUnauthorized || fileEnv.MYSQL_SSL_REJECT_UNAUTHORIZED;
    allowPublicKeyRetrieval =
      allowPublicKeyRetrieval || fileEnv.MYSQL_ALLOW_PUBLIC_KEY_RETRIEVAL;
  }

  const useSsl = ssl === "true" || ssl === "1";
  const useAllowPublicKeyRetrieval = !useSsl && allowPublicKeyRetrieval !== "false";

  const cfg: mysql.PoolOptions = {
    host: host || "127.0.0.1",
    port: Number(port || "3306"),
    user: user || "root",
    password: password || "",
    database: database || "khoslastonekidney",
    ...(useSsl
      ? { ssl: { rejectUnauthorized: sslRejectUnauthorized !== "false" } }
      : { allowPublicKeyRetrieval: useAllowPublicKeyRetrieval }),
  };

  const poolKey = `${cfg.user}@${cfg.host}:${cfg.port}/${cfg.database}:${Boolean(cfg.password)}:${useSsl}:${useAllowPublicKeyRetrieval}`;

  if (!globalThis.__khoslaMysqlPool || globalThis.__khoslaMysqlPoolKey !== poolKey) {
    if (globalThis.__khoslaMysqlPool) {
      globalThis.__khoslaMysqlPool.end().catch(() => undefined);
    }
    globalThis.__khoslaMysqlPool = mysql.createPool({
      ...cfg,
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0,
      charset: "utf8mb4",
    });
    globalThis.__khoslaMysqlPoolKey = poolKey;
  }

  return globalThis.__khoslaMysqlPool;
}
