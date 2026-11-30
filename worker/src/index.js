// R J Rolin website: email Worker for projects@rjrolin.com
//
// email():  accepts mail only from ALLOWED_SENDERS, stores the raw message in KV (INBOX),
//           and starts the GitHub "Email update" workflow, which does all the real work.
// fetch():  GET/DELETE /raw/<id>  lets that workflow read and then delete the stored email.
//           POST /notify          lets it email a reply (preview link, "it's live", errors).
// Both HTTP routes need "Authorization: Bearer <INBOX_SECRET>".
import { EmailMessage } from "cloudflare:email";

const MAX_BYTES = 24 * 1024 * 1024; // Email Routing's own limit is 25 MiB

const allowed = (env) =>
  env.ALLOWED_SENDERS.toLowerCase().split(",").map((s) => s.trim()).filter(Boolean);

export default {
  async email(message, env, ctx) {
    const from = (message.from || "").toLowerCase();
    if (!allowed(env).includes(from)) {
      message.setReject("This address only accepts email from R J Rolin Contractors.");
      return;
    }
    const auth = (message.headers.get("authentication-results") || "").toLowerCase();
    if (/dmarc=fail/.test(auth)) {
      message.setReject("This message failed sender checks (DMARC).");
      return;
    }
    if (message.rawSize > MAX_BYTES) {
      message.setReject("That email is too big. Please send fewer photos per email (about 5).");
      return;
    }
    const id = crypto.randomUUID();
    const raw = await new Response(message.raw).arrayBuffer();
    await env.INBOX.put(id, raw, { expirationTtl: 7 * 86400 });
    const r = await fetch(`https://api.github.com/repos/${env.REPO}/dispatches`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.GITHUB_TOKEN}`,
        Accept: "application/vnd.github+json",
        "User-Agent": "rj-rolin-email-worker",
      },
      body: JSON.stringify({ event_type: "email", client_payload: { id } }),
    });
    if (!r.ok) {
      console.log("dispatch failed", r.status, await r.text());
      message.setReject("The website is having a problem right now. Please try again later.");
    }
  },

  async fetch(request, env) {
    if (request.headers.get("authorization") !== `Bearer ${env.INBOX_SECRET}`) {
      return new Response("Not found", { status: 404 });
    }
    const url = new URL(request.url);
    const m = url.pathname.match(/^\/raw\/([0-9a-f-]{36})$/);
    if (m && request.method === "GET") {
      const v = await env.INBOX.get(m[1], "arrayBuffer");
      return v ? new Response(v, { headers: { "content-type": "message/rfc822" } }) : new Response("gone", { status: 404 });
    }
    if (m && request.method === "DELETE") {
      await env.INBOX.delete(m[1]);
      return new Response("deleted");
    }
    if (url.pathname === "/notify" && request.method === "POST") {
      const { to, subject, text, in_reply_to } = await request.json();
      if (!allowed(env).includes(String(to).toLowerCase())) return new Response("recipient not allowed", { status: 400 });
      const raw = buildMime(env.FROM_ADDRESS, to, subject, text, in_reply_to);
      await env.MAILER.send(new EmailMessage(env.FROM_ADDRESS, to, raw));
      return new Response("sent");
    }
    return new Response("Not found", { status: 404 });
  },
};

function b64(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

function buildMime(from, to, subject, text, inReplyTo) {
  const lines = [
    `From: R J Rolin Website <${from}>`,
    `To: <${to}>`,
    `Subject: =?UTF-8?B?${b64(subject)}?=`,
    `Date: ${new Date().toUTCString()}`,
    `Message-ID: <${crypto.randomUUID()}@${from.split("@")[1]}>`,
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=utf-8",
    "Content-Transfer-Encoding: base64",
  ];
  if (inReplyTo && /^<[^<>\r\n]+>$/.test(inReplyTo)) lines.push(`In-Reply-To: ${inReplyTo}`, `References: ${inReplyTo}`);
  const body = b64(text).replace(/.{1,76}/g, "$&\r\n");
  return lines.join("\r\n") + "\r\n\r\n" + body;
}
