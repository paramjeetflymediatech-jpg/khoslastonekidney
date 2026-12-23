import { NextResponse } from "next/server";
import {
  authenticateAdmin,
  buildSessionCookieHeader,
  checkLoginRateLimit,
  clearFailedLogins,
  getClientIp,
  isAdminIpAllowed,
  isTwoFactorEnabled,
  recordFailedLogin,
  signSessionToken,
  verifyTwoFactorCode,
} from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const clientIp = getClientIp(request);
    if (!isAdminIpAllowed(clientIp)) {
      return NextResponse.json(
        { error: "Access denied from this IP address." },
        { status: 403 }
      );
    }

    const rate = checkLoginRateLimit(clientIp);
    if (!rate.allowed) {
      return NextResponse.json(
        {
          error: `Too many failed login attempts. Try again in ${rate.retryAfterSec} seconds.`,
        },
        { status: 429 }
      );
    }

    const body = (await request.json()) as {
      username?: string;
      password?: string;
      twoFactorCode?: string;
    };
    const username = (body.username || "").trim();
    const password = body.password || "";
    const twoFactorCode = (body.twoFactorCode || "").trim();

    if (!username || !password) {
      return NextResponse.json(
        { error: "Username and password are required." },
        { status: 400 }
      );
    }

    const session = await authenticateAdmin(username, password);
    if (!session) {
      recordFailedLogin(clientIp);
      return NextResponse.json(
        { error: "Invalid username or password." },
        { status: 401 }
      );
    }

    if (isTwoFactorEnabled()) {
      if (!twoFactorCode) {
        return NextResponse.json(
          {
            requiresTwoFactor: true,
            error: "Enter your 2-step verification code to complete sign in.",
          },
          { status: 200 }
        );
      }
      if (!verifyTwoFactorCode(twoFactorCode)) {
        recordFailedLogin(clientIp);
        return NextResponse.json(
          {
            requiresTwoFactor: true,
            error: "Invalid 2-step verification code.",
          },
          { status: 401 }
        );
      }
    }

    clearFailedLogins(clientIp);
    const token = signSessionToken(session);
    const response = NextResponse.json({
      ok: true,
      user: { username: session.username, role: session.role },
    });
    response.cookies.set(buildSessionCookieHeader(token));
    return response;
  } catch (err) {
    console.error("Admin login error:", err);
    return NextResponse.json(
      { error: "Database connection failed. Check .env.local MySQL settings." },
      { status: 500 }
    );
  }
}
