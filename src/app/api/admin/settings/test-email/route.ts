import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/admin-auth";
import { getSiteSettings } from "@/lib/content";
import { sendTestSmtpEmail } from "@/lib/mailer";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const auth = await requireAdminApi();
  if (auth.error) return auth.error;

  try {
    const body = (await request.json().catch(() => ({}))) as {
      to_email?: string;
      settings?: Record<string, string>;
    };

    const dbSettings = await getSiteSettings().catch(() => ({} as Record<string, string>));
    const mergedSettings = { ...dbSettings, ...(body.settings || {}) };

    const result = await sendTestSmtpEmail({
      toEmail: body.to_email,
      settings: mergedSettings,
    });

    return NextResponse.json(result, { status: result.ok ? 200 : 400 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to send test email";
    return NextResponse.json({ ok: false, message }, { status: 500 });
  }
}
