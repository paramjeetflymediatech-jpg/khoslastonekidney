import { NextResponse } from "next/server";
import {
  authenticateAdmin,
  buildSessionCookieHeader,
  signSessionToken,
} from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      username?: string;
      password?: string;
    };
    const username = (body.username || "").trim();
    const password = body.password || "";

    if (!username || !password) {
      return NextResponse.json(
        { error: "Username and password are required." },
        { status: 400 }
      );
    }

    const session = await authenticateAdmin(username, password);
    if (!session) {
      return NextResponse.json(
        { error: "Invalid username or password." },
        { status: 401 }
      );
    }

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
