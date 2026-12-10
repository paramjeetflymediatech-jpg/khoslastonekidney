export interface TurnstileVerifyResult {
  success: boolean;
  errorCodes?: string[];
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
    secret: secretKey,
    response: token,
  });
  if (remoteIp) {
    body.set("remoteip", remoteIp);
  }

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
    "error-codes"?: string[];
  };
  return {
    success: Boolean(data.success),
    errorCodes: data["error-codes"],
  };
}
