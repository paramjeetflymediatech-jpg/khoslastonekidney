const IPV4_OR_IPV6_RE = /^[0-9a-fA-F:.]{3,45}$/;

function normalizeIp(raw: string): string {
  return raw.trim().replace(/^::ffff:/i, "");
}

function isLoopbackIp(ip: string): boolean {
  return ip === "127.0.0.1" || ip === "::1" || ip === "localhost";
}

/**
 * Extracts client IP safely without trusting user-spoofable left-most
 * X-Forwarded-For values (e.g. `X-Forwarded-For: 127.0.0.1`).
 * Works in both Edge middleware and Node route handlers.
 */
export function extractClientIpFromHeaders(headers: Headers): string {
  const cfIp = normalizeIp(headers.get("cf-connecting-ip") || "");
  if (cfIp && IPV4_OR_IPV6_RE.test(cfIp)) {
    return cfIp;
  }

  // Nginx sets X-Real-IP directly from $remote_addr
  const realIp = normalizeIp(headers.get("x-real-ip") || "");
  if (realIp && IPV4_OR_IPV6_RE.test(realIp)) {
    return realIp;
  }

  // Rightmost non-loopback IP appended by the closest trusted reverse proxy
  const xff = headers.get("x-forwarded-for") || "";
  if (xff) {
    const parts = xff
      .split(",")
      .map((part) => normalizeIp(part))
      .filter((part) => part && IPV4_OR_IPV6_RE.test(part));

    for (let i = parts.length - 1; i >= 0; i--) {
      if (!isLoopbackIp(parts[i])) {
        return parts[i];
      }
    }
    if (parts.length > 0) {
      return parts[parts.length - 1];
    }
  }

  return "unknown";
}

/**
 * Checks whether the extracted client IP satisfies a comma/space-separated allowlist.
 * Loopback is allowed only when no conflicting proxy header points to an external client.
 */
export function isIpInAllowlist(
  clientIp: string,
  allowlistRaw: string | undefined,
  headers?: Headers
): boolean {
  const raw = (allowlistRaw || "").trim();
  if (!raw) return true;

  const normalized = normalizeIp(clientIp);
  const hasRemoteForwardedHint = Boolean(
    headers &&
      (headers.get("cf-connecting-ip") ||
        (headers.get("x-real-ip") && !isLoopbackIp(normalizeIp(headers.get("x-real-ip") || ""))))
  );

  if (isLoopbackIp(normalized) && !hasRemoteForwardedHint) {
    return true;
  }

  if (!normalized || normalized === "unknown") {
    return false;
  }

  const allowList = raw
    .split(/[,\s]+/)
    .map((s) => normalizeIp(s))
    .filter(Boolean);

  return allowList.some((allowed) =>
    allowed.endsWith(".") ? normalized.startsWith(allowed) : normalized === allowed
  );
}
