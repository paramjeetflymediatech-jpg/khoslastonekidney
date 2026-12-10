import fs from "node:fs";
import path from "node:path";
import nodemailer from "nodemailer";

export interface SmtpConfig {
  enabled: boolean;
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  from: string;
  notifyTo: string;
  sendPatientConfirmation: boolean;
}

export interface InquiryEmailPayload {
  inquiryRef: string;
  formType: string;
  name: string;
  phone: string;
  email: string | null;
  city: string | null;
  service: string | null;
  preferredDate: string | null;
  message: string | null;
  payload?: Record<string, string>;
  settings?: Record<string, string>;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function getEnvValue(key: string): string {
  if (process.env[key] !== undefined && process.env[key] !== "") {
    return process.env[key] as string;
  }
  for (const fname of [".env", ".env.local"]) {
    const filePath = path.join(process.cwd(), fname);
    if (!fs.existsSync(filePath)) continue;
    for (const line of fs.readFileSync(filePath, "utf-8").split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq === -1) continue;
      if (trimmed.slice(0, eq).trim() === key) {
        return trimmed
          .slice(eq + 1)
          .trim()
          .replace(/^["']|["']$/g, "");
      }
    }
  }
  return "";
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

export function resolveSmtpConfig(
  settings: Record<string, string> = {}
): SmtpConfig {
  const enabledFlag = (settings.smtp_enabled ?? getEnvValue("SMTP_ENABLED") ?? "true")
    .trim()
    .toLowerCase();
  const host = (
    settings.smtp_host ||
    getEnvValue("SMTP_HOST") ||
    getEnvValue("MAIL_HOST")
  ).trim();
  const portRaw = Number(
    (
      settings.smtp_port ||
      getEnvValue("SMTP_PORT") ||
      getEnvValue("MAIL_PORT") ||
      "587"
    ).trim()
  );
  const port = Number.isFinite(portRaw) && portRaw > 0 ? portRaw : 587;
  const secureStr = (
    settings.smtp_secure ||
    getEnvValue("SMTP_SECURE") ||
    getEnvValue("MAIL_SECURE")
  )
    .trim()
    .toLowerCase();
  const secure = secureStr ? secureStr === "true" || secureStr === "1" : port === 465;
  const user = (
    settings.smtp_user ||
    getEnvValue("SMTP_USER") ||
    getEnvValue("MAIL_USER")
  ).trim();
  const pass = (
    settings.smtp_pass ||
    getEnvValue("SMTP_PASS") ||
    getEnvValue("MAIL_PASS")
  ).trim();
  const from = (
    settings.smtp_from ||
    getEnvValue("SMTP_FROM") ||
    getEnvValue("MAIL_FROM") ||
    user
  ).trim();
  const notifyTo = (
    settings.inquiry_notify_email ||
    settings.mail_to ||
    getEnvValue("MAIL_TO") ||
    getEnvValue("INQUIRY_NOTIFY_EMAIL") ||
    user
  ).trim();
  const sendPatientConfirmation =
    (settings.smtp_send_patient_confirmation ?? "true").trim().toLowerCase() !==
    "false";

  return {
    enabled: enabledFlag !== "false" && enabledFlag !== "0",
    host,
    port,
    secure,
    user,
    pass,
    from: from || user,
    notifyTo,
    sendPatientConfirmation,
  };
}

function createTransporter(cfg: SmtpConfig) {
  return nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    auth: {
      user: cfg.user,
      pass: cfg.pass,
    },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
  });
}

function buildRowsHtml(rows: Array<[string, string | null | undefined]>): string {
  return rows
    .filter(([, val]) => Boolean(val && val.trim()))
    .map(
      ([label, val]) => `
        <tr>
          <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;font-weight:600;color:#334155;width:170px;background:#f8fafc;">${escapeHtml(label)}</td>
          <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;color:#0f172a;">${escapeHtml(String(val))}</td>
        </tr>`
    )
    .join("");
}

export async function sendInquiryNotificationEmails(
  data: InquiryEmailPayload
): Promise<{
  sent: boolean;
  skipped?: boolean;
  reason?: string;
  messageId?: string;
  error?: string;
}> {
  const cfg = resolveSmtpConfig(data.settings);
  if (!cfg.enabled) {
    return { sent: false, skipped: true, reason: "smtp_disabled" };
  }
  if (!cfg.host || !cfg.user || !cfg.pass || !cfg.notifyTo) {
    return { sent: false, skipped: true, reason: "smtp_not_configured" };
  }

  const isBooking =
    /book|appointment/i.test(data.formType) || Boolean(data.preferredDate);
  const requestKind = isBooking ? "Appointment Booking" : "Contact / Inquiry";
  const siteName =
    data.settings?.site_name?.trim() || "Khosla Stone Kidney & Surgical Centre";
  const submittedAt = new Date().toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    dateStyle: "medium",
    timeStyle: "short",
  });
  const sourcePage = data.payload?.source_page || data.payload?.page_url || "";
  const validPatientEmail =
    data.email && EMAIL_RE.test(data.email.trim()) ? data.email.trim() : undefined;

  const subject = `[${requestKind} #${data.inquiryRef}] ${data.name} (${data.phone})`;
  const detailRows: Array<[string, string | null | undefined]> = [
    ["Reference ID", data.inquiryRef],
    ["Request Type", `${requestKind} (${data.formType})`],
    ["Patient Name", data.name],
    ["Phone / Mobile", data.phone],
    ["Email", validPatientEmail || data.email],
    ["Preferred Date", data.preferredDate],
    ["Service / Treatment", data.service],
    ["City / Location", data.city],
    ["Message / Notes", data.message],
    ["Source Page", sourcePage],
    ["Submitted (IST)", submittedAt],
  ];

  const html = `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:620px;margin:0 auto;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;background:#ffffff;">
      <div style="background:#0f766e;color:#ffffff;padding:18px 22px;">
        <p style="margin:0;font-size:12px;text-transform:uppercase;letter-spacing:0.06em;opacity:0.9;">${escapeHtml(siteName)}</p>
        <h2 style="margin:4px 0 0;font-size:20px;">New ${escapeHtml(requestKind)} Received</h2>
      </div>
      <div style="padding:18px 22px;">
        <table style="width:100%;border-collapse:collapse;border:1px solid #e2e8f0;border-radius:8px;">
          <tbody>
            ${buildRowsHtml(detailRows)}
          </tbody>
        </table>
      </div>
      <div style="padding:12px 22px;background:#f8fafc;border-top:1px solid #e2e8f0;font-size:12px;color:#64748b;">
        Logged in MySQL &amp; Admin Panel → Inquiries (${escapeHtml(data.inquiryRef)}).
      </div>
    </div>`;

  const text = [
    `${siteName} — New ${requestKind}`,
    ...detailRows
      .filter(([, val]) => Boolean(val && val.trim()))
      .map(([label, val]) => `${label}: ${val}`),
  ].join("\n");

  try {
    const transporter = createTransporter(cfg);
    const info = await transporter.sendMail({
      from: cfg.from,
      to: cfg.notifyTo,
      replyTo: validPatientEmail,
      subject,
      text,
      html,
    });

    if (validPatientEmail && cfg.sendPatientConfirmation) {
      await transporter
        .sendMail({
          from: cfg.from,
          to: validPatientEmail,
          subject: `We received your ${requestKind.toLowerCase()} (#${data.inquiryRef}) — ${siteName}`,
          text: `Dear ${data.name},\n\nThank you for contacting ${siteName}. Your ${requestKind.toLowerCase()} has been logged with Reference #${data.inquiryRef}.\n\nOur coordinator will call you shortly on ${data.phone}. For urgent assistance, please call +91-98780-27290.\n\nRegards,\n${siteName}`,
          html: `
            <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;max-width:580px;margin:0 auto;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;background:#ffffff;">
              <div style="background:#0f766e;color:#ffffff;padding:18px 22px;">
                <h2 style="margin:0;font-size:19px;">${escapeHtml(requestKind)} Confirmed</h2>
              </div>
              <div style="padding:20px 22px;color:#0f172a;line-height:1.6;font-size:14.5px;">
                <p style="margin-top:0;">Dear <strong>${escapeHtml(data.name)}</strong>,</p>
                <p>Thank you for reaching out to <strong>${escapeHtml(siteName)}</strong>. Your ${escapeHtml(requestKind.toLowerCase())} has been received under reference <strong>#${escapeHtml(data.inquiryRef)}</strong>.</p>
                <p>Our hospital coordinator will contact you shortly on <strong>${escapeHtml(data.phone)}</strong>.</p>
                <p style="margin-bottom:0;color:#475569;font-size:13px;">Need urgent assistance? Call <strong>+91-98780-27290</strong>.</p>
              </div>
            </div>`,
        })
        .catch((err) => {
          console.error("Patient confirmation email failed:", err);
        });
    }

    return { sent: true, messageId: info.messageId };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : "Failed to send email";
    console.error("Admin inquiry email failed:", errMsg);
    return { sent: false, error: errMsg };
  }
}

export async function sendTestSmtpEmail(params: {
  toEmail?: string;
  settings?: Record<string, string>;
}): Promise<{ ok: boolean; message: string; messageId?: string }> {
  const cfg = resolveSmtpConfig(params.settings);
  if (!cfg.host || !cfg.user || !cfg.pass) {
    return {
      ok: false,
      message: "Please configure SMTP Host, SMTP Username, and SMTP Password first.",
    };
  }
  const recipient = (params.toEmail || cfg.notifyTo).trim();
  if (!recipient) {
    return {
      ok: false,
      message: "Please provide a Notification / Recipient Email address.",
    };
  }

  try {
    const transporter = createTransporter(cfg);
    await transporter.verify();
    const info = await transporter.sendMail({
      from: cfg.from,
      to: recipient,
      subject: "SMTP Test Email — Khosla Stone Kidney CMS",
      text: `SMTP email notifications are working cleanly via ${cfg.host}:${cfg.port}.`,
      html: `<p><strong>Success!</strong> Nodemailer SMTP notifications are configured and working via <code>${escapeHtml(cfg.host)}:${cfg.port}</code>.</p>`,
    });
    return {
      ok: true,
      message: `Test email sent to ${recipient}.`,
      messageId: info.messageId,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "SMTP test failed";
    return { ok: false, message: msg };
  }
}
