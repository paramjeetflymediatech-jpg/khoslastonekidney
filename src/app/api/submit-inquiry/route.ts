import { NextResponse } from "next/server";
import { getSiteSettings } from "@/lib/content";
import { getPool } from "@/lib/db";
import { extractClientIpFromHeaders } from "@/lib/ip-utils";
import { sendInquiryNotificationEmails } from "@/lib/mailer";
import { normalizeIndianMobile } from "@/lib/phone";
import {
  checkRateLimit,
  detectInquirySpam,
  verifySameOriginRequest,
} from "@/lib/security";
import { verifyTurnstileToken } from "@/lib/turnstile";

let warnedMissingTurnstileSecret = false;

export async function POST(request: Request) {
  const originError = verifySameOriginRequest(request);
  if (originError) return originError;

  const clientIp = extractClientIpFromHeaders(request.headers);
  const ipRate = checkRateLimit(`inquiry:ip:${clientIp}`, 15, 15 * 60 * 1000);
  if (!ipRate.allowed) {
    return NextResponse.json(
      {
        success: false,
        status: "error",
        message: `Too many submissions from your connection. Please wait ${ipRate.retryAfterSec} seconds or call +91-98780-27290.`,
      },
      {
        status: 429,
        headers: { "Retry-After": String(ipRate.retryAfterSec) },
      }
    );
  }

  try {
    const contentType = request.headers.get("content-type") || "";
    const payload: Record<string, string> = {};

    if (contentType.includes("application/json")) {
      const json = (await request.json()) as Record<string, unknown>;
      for (const [k, v] of Object.entries(json)) {
        if (v !== undefined && v !== null) payload[k] = String(v).trim().slice(0, 2000);
      }
    } else {
      const formData = await request.formData();
      for (const [k, v] of formData.entries()) {
        if (typeof v === "string") payload[k] = v.trim().slice(0, 2000);
      }
    }

    const honeypot =
      payload.ks_hp_website || payload.website_url || payload.company_website || "";
    const rawElapsedMs = Number(payload.ks_elapsed_ms ?? "");
    const elapsedMs =
      Number.isFinite(rawElapsedMs) && rawElapsedMs >= 0 ? rawElapsedMs : null;
    delete payload.ks_hp_website;
    delete payload.website_url;
    delete payload.company_website;
    delete payload.ks_form_ts;
    delete payload.ks_elapsed_ms;

    const turnstileToken = payload["cf-turnstile-response"] || "";
    delete payload["cf-turnstile-response"];

    const settings = await getSiteSettings().catch(() => ({} as Record<string, string>));
    const turnstileEnabled = settings.turnstile_enabled !== "false";
    const turnstileSecret = (
      settings.turnstile_secret_key ||
      process.env.TURNSTILE_SECRET_KEY ||
      ""
    ).trim();

    if (turnstileEnabled && !turnstileSecret && !warnedMissingTurnstileSecret) {
      warnedMissingTurnstileSecret = true;
      console.warn(
        "[security] Turnstile is enabled but TURNSTILE_SECRET_KEY is empty. Configure it in Admin -> Settings or .env."
      );
    }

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

      // Pass remoteip only when Cloudflare Edge supplied cf-connecting-ip to avoid IPv4/IPv6 proxy mismatches
      const cfEdgeIp = (request.headers.get("cf-connecting-ip") || "").trim() || null;
      const verify = await verifyTurnstileToken({
        token: turnstileToken,
        secretKey: turnstileSecret,
        remoteIp: cfEdgeIp,
      });

      if (!verify.success) {
        const codes = verify.errorCodes || [];
        console.warn("[turnstile] Verification failed:", {
          errorCodes: codes,
          hostname: verify.hostname || null,
        });
        const isConfigError =
          codes.includes("invalid-input-secret") ||
          codes.includes("missing-input-secret");
        const isExpiredOrUsed = codes.includes("timeout-or-duplicate");
        const isNetworkError =
          codes.includes("network-error") ||
          codes.some((c) => c.startsWith("http-"));
        const codeSuffix = codes.length > 0 ? ` (${codes.join(", ")})` : "";
        return NextResponse.json(
          {
            success: false,
            status: "error",
            captcha_error: codes[0] || "verification-failed",
            message: isConfigError
              ? `Cloudflare Turnstile server key mismatch${codeSuffix}. Please verify Site Key and Secret Key in Admin -> Settings.`
              : isExpiredOrUsed
                ? `Security check expired or already submitted${codeSuffix}. Please wait for the checkmark and try again.`
                : isNetworkError
                  ? `Could not reach Cloudflare verification servers${codeSuffix}. Please try again.`
                  : `Security verification failed${codeSuffix}. Please complete the CAPTCHA again.`,
          },
          { status: 400 }
        );
      }
    }

    const name = (
      payload.name || payload.full_name || payload.patient_name || ""
    )
      .trim()
      .slice(0, 120);
    const rawPhone =
      payload.phone || payload.mobile || payload.contact_number || "";
    const cleanPhone = normalizeIndianMobile(rawPhone);

    if (!name || name.length < 2) {
      return NextResponse.json(
        {
          success: false,
          status: "error",
          message: "Please enter your valid full name (at least 2 characters).",
        },
        { status: 400 }
      );
    }

    if (!cleanPhone) {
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

    const phoneRate = checkRateLimit(`inquiry:phone:${cleanPhone}`, 5, 60 * 60 * 1000);
    if (!phoneRate.allowed) {
      return NextResponse.json(
        {
          success: false,
          status: "error",
          message:
            "An inquiry for this mobile number was recently received. Our team will reach out shortly or call +91-98780-27290.",
        },
        { status: 429 }
      );
    }

    if (payload.privacy_consent !== "accepted") {
      return NextResponse.json(
        {
          success: false,
          status: "error",
          message: "Please accept the privacy consent notice before submitting.",
        },
        { status: 400 }
      );
    }

    const inquiryId = `KH-${Date.now().toString(36).toUpperCase()}`;
    const formType = (
      payload.form_type || payload.source || payload.page || "inquiry"
    ).slice(0, 64);
    const email = payload.email ? payload.email.slice(0, 160) : null;
    const city = payload.city || payload.location ? (payload.city || payload.location).slice(0, 128) : null;
    const service =
      payload.service || payload.treatment || payload.department
        ? (payload.service || payload.treatment || payload.department).slice(0, 200)
        : null;
    const preferredDate =
      payload.preferred_date || payload.date
        ? (payload.preferred_date || payload.date).slice(0, 64)
        : null;
    const message =
      payload.message || payload.symptoms || payload.notes
        ? (payload.message || payload.symptoms || payload.notes).slice(0, 1500)
        : null;

    const spamReason = detectInquirySpam({
      name,
      email,
      city,
      service,
      message,
      honeypot,
      elapsedMs,
    });
    if (spamReason) {
      return NextResponse.json(
        {
          success: false,
          status: "error",
          message: spamReason,
        },
        { status: 400 }
      );
    }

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
