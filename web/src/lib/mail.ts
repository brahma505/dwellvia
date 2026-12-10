import "server-only";
import nodemailer, { type Transporter } from "nodemailer";
import { env } from "@/lib/env";

// In local development and tests, mail goes to the Supabase stack's test inbox (Mailpit) through its
// HTTP API; open MAILPIT_URL to read it. Nothing leaves the machine. A real provider with
// bounce webhooks replaces this before any real HOA uses the app.

export type Mail = { to: string; subject: string; text: string; html: string };

let transport: Transporter | undefined;

/** "Dwellvia dues <dues@dwellvia.test>" → { Name, Email } */
function parseFrom(from: string): { Name?: string; Email: string } {
  const m = /^\s*(.*?)\s*<([^>]+)>\s*$/.exec(from);
  return m ? { Name: m[1] || undefined, Email: m[2] } : { Email: from.trim() };
}

async function sendViaMailpit(baseUrl: string, from: string, mail: Mail): Promise<{ messageId: string }> {
  const res = await fetch(new URL("/api/v1/send", baseUrl), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ From: parseFrom(from), To: [{ Email: mail.to }], Subject: mail.subject, Text: mail.text, HTML: mail.html }),
  });
  if (!res.ok) throw new Error(`Mailpit refused the message (HTTP ${res.status})`);
  const body = (await res.json()) as { ID?: string };
  return { messageId: body.ID ?? "" };
}

export async function sendMail(mail: Mail): Promise<{ messageId: string }> {
  const e = env();
  if (e.MAILPIT_URL) return sendViaMailpit(e.MAILPIT_URL, e.MAIL_FROM, mail);
  transport ??= nodemailer.createTransport({ host: e.SMTP_HOST, port: e.SMTP_PORT, secure: false });
  const info = await transport.sendMail({ from: e.MAIL_FROM, ...mail });
  return { messageId: String(info.messageId) };
}

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}
