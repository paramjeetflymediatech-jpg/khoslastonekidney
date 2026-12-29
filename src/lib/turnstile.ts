export interface TurnstileVerifyResult {
  success: boolean;
  errorCodes?: string[];
  hostname?: string;
}

function isPublicRoutableIp(rawIp: string): boolean {
  const ip = rawIp.trim().replace(/^::ffff:/i, "").toLowerCase();
  if (!ip || ip === "unknown" || ip === "::1" || ip === "localhost") return false;
  if (ip.startsWith("127.") || ip.startsWith("10.") || ip.startsWith("192.168.") || ip.startsWith("169.254.")) {
    return false;
  }
  const m172 = /^172\.(\d+)\./.exec(ip);
  if (m172) {
    const second = Number(m172[1]);
    if (second >= 16 && second <= 31) return false;
  }
  if (ip.startsWith("fc") || ip.startsWith("fd") || ip.startsWith("fe80:")) {
    return false;
  }
  return true;
}

export async function verifyTurnstileToken(params: {
  token: string;
  secretKey: string;
  remoteIp?: string | null;
}): Promise<TurnstileVerifyResult> {
  const { token, secretKey, remoteIp } = params;
  if (!token || !secretKey) {
    return { success: false, errorCodes: ["missing-input"] };
  }

  const body = new URLSearchParams({
    secret: secretKey.trim(),
    response: token.trim(),
  });
  if (remoteIp && isPublicRoutableIp(remoteIp)) {
    body.set("remoteip", remoteIp.trim());
  }

  try {
    const res = await fetch(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: body.toString(),
        cache: "no-store",
      }
    );

    if (!res.ok) {
      return { success: false, errorCodes: [`http-${res.status}`] };
    }

    const data = (await res.json()) as {
      success?: boolean;
      hostname?: string;
      "error-codes"?: string[];
    };
    return {
      success: Boolean(data.success),
      hostname: data.hostname,
      errorCodes: data["error-codes"],
    };
  } catch {
    return { success: false, errorCodes: ["network-error"] };
  }
}
