import { NextResponse } from "next/server";
import { getSiteSettings } from "@/lib/content";
import { getPool } from "@/lib/db";
import { sendInquiryNotificationEmails } from "@/lib/mailer";
import { verifyTurnstileToken } from "@/lib/turnstile";

export async function POST(request: Request) {
  try {
    const contentType = request.headers.get("content-type") || "";
    const payload: Record<string, string> = {};

    if (contentType.includes("application/json")) {
      const json = (await request.json()) as Record<string, unknown>;
      for (const [k, v] of Object.entries(json)) {
        if (v !== undefined && v !== null) payload[k] = String(v).trim();
      }
    } else {
      const formData = await request.formData();
      for (const [k, v] of formData.entries()) {
        if (typeof v === "string") payload[k] = v.trim();
      }
    }

    const turnstileToken = payload["cf-turnstile-response"] || "";
    delete payload["cf-turnstile-response"];

    const settings = await getSiteSettings().catch(() => ({} as Record<string, string>));
    const turnstileEnabled = settings.turnstile_enabled !== "false";
    const turnstileSecret = (
      settings.turnstile_secret_key ||
      process.env.TURNSTILE_SECRET_KEY ||
      ""
    ).trim();

    if (turnstileEnabled && turnstileSecret) {
      if (!turnstileToken) {
        return NextResponse.json(
          {
            success: false,
            status: "error",
            message:
              "Please complete the Cloudflare security verification (CAPTCHA) and try again.",
          },
          { status: 400 }
        );
      }

      const forwardedFor = request.headers.get("x-forwarded-for");
      const remoteIp =
        forwardedFor?.split(",")[0]?.trim() ||
        request.headers.get("x-real-ip") ||
        null;

      const verify = await verifyTurnstileToken({
        token: turnstileToken,
        secretKey: turnstileSecret,
        remoteIp,
      });

      if (!verify.success) {
        return NextResponse.json(
          {
            success: false,
            status: "error",
            message:
              "Security verification failed or expired. Please complete the CAPTCHA again.",
          },
          { status: 400 }
        );
      }
    }

    const name =
      payload.name || payload.full_name || payload.patient_name || "";
    const rawPhone =
      payload.phone || payload.mobile || payload.contact_number || "";
    const cleanPhone = rawPhone.replace(/\D/g, "");

    if (
      !name ||
      name.length < 2 ||
      /^(test|testing|trial|dummy|asdf)$/i.test(name)
    ) {
      return NextResponse.json(
        {
          success: false,
          status: "error",
          message: "Please enter your valid full name.",
        },
        { status: 400 }
      );
    }

    if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
      return NextResponse.json(
        {
          success: false,
          status: "error",
          message:
            "Please enter a valid 10-digit mobile number starting with 6, 7, 8, or 9.",
        },
        { status: 400 }
      );
    }

    const inquiryId = `KH-${Date.now().toString(36).toUpperCase()}`;
    const formType =
      payload.form_type || payload.source || payload.page || "inquiry";
    const email = payload.email || null;
    const city = payload.city || payload.location || null;
    const service = payload.service || payload.treatment || payload.department || null;
    const preferredDate = payload.preferred_date || payload.date || null;
    const message = payload.message || payload.symptoms || payload.notes || null;

    const pool = getPool();
    await pool.execute(
      `INSERT INTO inquiries
        (inquiry_ref, form_type, name, phone, email, city, service, preferred_date, message, payload_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        inquiryId,
        formType,
        name,
        cleanPhone,
        email,
        city,
        service,
        preferredDate,
        message,
        JSON.stringify(payload),
      ]
    );

    const mailResult = await sendInquiryNotificationEmails({
      inquiryRef: inquiryId,
      formType,
      name,
      phone: cleanPhone,
      email,
      city,
      service,
      preferredDate,
      message,
      payload,
      settings,
    });

    const webhookUrl = process.env.INQUIRY_WEBHOOK_URL;
    if (webhookUrl) {
      await fetch(webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          inquiry_id: inquiryId,
          received_at: new Date().toISOString(),
          ...payload,
        }),
      }).catch(() => undefined);
    }

    return NextResponse.json({
      success: true,
      status: "success",
      inquiry_id: inquiryId,
      mail_sent: mailResult.sent,
      message: `Thank you, ${name}! Your request has been logged (Ref #${inquiryId}). Our hospital coordinator will call you shortly.`,
    });
  } catch (err) {
    console.error("submit-inquiry error:", err);
    return NextResponse.json(
      {
        success: false,
        status: "error",
        message:
          "Unable to process your request right now. Please call +91-98780-27290 directly.",
      },
      { status: 500 }
    );
  }
}
