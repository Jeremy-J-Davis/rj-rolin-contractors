// R J Rolin website: phone upload page at upload.rjrolin.com
//
// Robert signs in with a 6-digit PIN (5 wrong tries locks it for an hour; his phone stays
// signed in for 30 days), picks photos, writes a name and a few lines, previews, and publishes.
// The page shrinks each photo in the browser (which also drops GPS data) and uploads it here;
// photos wait in KV until the GitHub "Site update" workflow fetches them and commits the change.
// After each change Jeremy gets an email with a one-tap undo link.
//
// Settings (Cloudflare dashboard, never in this public repo):
//   secrets  PIN            Robert's 6-digit PIN
//            GITHUB_TOKEN   fine-grained token, this repo only, Contents: read and write
//   vars     ADMIN_EMAIL    where alerts go (must be a verified Email Routing destination)
//   bindings KV  (KV namespace), MAILER (send_email)
// The workflow proves who it is with a GitHub OIDC token, so there is no shared secret.
import { EmailMessage } from "cloudflare:email";
import { PAGE } from "./page.js";
import { ICON_PNG } from "./icon.js";

const REPO = "Jeremy-J-Davis/rj-rolin-contractors";
const SITE = "https://rjrolin.com/";
const FROM = "website@rjrolin.com";
const SESSION_DAYS = 30;
const MAX_TRIES = 5;
const MAX_PHOTO_BYTES = 8 * 1024 * 1024;
const MAX_PHOTOS = 30;

export default {
  async fetch(request, env, ctx) {
    try {
      return await route(request, env, ctx);
    } catch (e) {
      console.log("error", e && e.stack);
      return json({ error: "Something went wrong. Please try again." }, 500);
    }
  },
};

async function route(request, env, ctx) {
  const url = new URL(request.url);
  const p = url.pathname;
  const m = request.method;

  if (p.startsWith("/api/gh/")) return ghRoute(request, env, p);

  if (m === "GET" && (p === "/" || p === "/index.html")) {
    return new Response(PAGE, { headers: { "content-type": "text/html; charset=utf-8", ...SECURITY_HEADERS } });
  }
  if (m === "GET" && p === "/manifest.json") return json(MANIFEST);
  if (m === "GET" && p === "/icon.png")
    return new Response(Uint8Array.from(atob(ICON_PNG), (c) => c.charCodeAt(0)), { headers: { "content-type": "image/png", "cache-control": "max-age=86400" } });
  if (m === "GET" && p === "/icon.svg") return new Response(ICON, { headers: { "content-type": "image/svg+xml" } });

  const um = p.match(/^\/undo\/([0-9a-z]{12})$/);
  if (um) return undoRoute(request, env, um[1], url);

  if (!p.startsWith("/api/")) return new Response("Not found", { status: 404 });

  // Everything below is called by the page itself: same-origin only.
  if (m !== "GET" && (request.headers.get("x-rj") !== "1" || !sameOrigin(request))) return json({ error: "bad request" }, 403);

  if (m === "POST" && p === "/api/login") return login(request, env);
  if (m === "POST" && p === "/api/logout") return json({ ok: true }, 200, { "set-cookie": cookie("", 0) });

  if (!(await signedIn(request, env))) return json({ error: "signin" }, 401);

  if (m === "GET" && p === "/api/state") return json(await siteState(env));
  if (m === "POST" && p === "/api/photo") return uploadPhoto(request, env);
  if (m === "POST" && p === "/api/publish") return publish(request, env);
  return json({ error: "not found" }, 404);
}

// ---------- sign-in ----------
async function login(request, env) {
  const tries = Number((await env.KV.get("pin_fails")) || 0);
  if (tries >= MAX_TRIES) return json({ error: "Too many wrong tries. Wait an hour and try again, or ask Jeremy." }, 429);
  const { pin } = await request.json();
  const ok = typeof pin === "string" && /^\d{6}$/.test(pin) && (await sameText(pin, String(env.PIN || "")));
  if (!ok) {
    await env.KV.put("pin_fails", String(tries + 1), { expirationTtl: 3600 });
    if (tries + 1 === MAX_TRIES) await alert(env, "Upload page locked", "Someone typed the wrong PIN 5 times on upload.rjrolin.com, so it is locked for an hour.\n\nIf it wasn't Robert, it may be worth changing the PIN (Cloudflare > Workers & Pages > rj-rolin-contractors > Settings > Variables and secrets).");
    const left = MAX_TRIES - tries - 1;
    return json({ error: left > 0 ? `That PIN isn't right. ${left} ${left === 1 ? "try" : "tries"} left.` : "Too many wrong tries. Wait an hour and try again, or ask Jeremy." }, 401);
  }
  await env.KV.delete("pin_fails");
  const exp = Date.now() + SESSION_DAYS * 86400e3;
  const token = `${exp}.${await mac(env, `session:${exp}:${env.PIN}`)}`;
  return json({ ok: true }, 200, { "set-cookie": cookie(token, SESSION_DAYS * 86400) });
}

async function signedIn(request, env) {
  const c = (request.headers.get("cookie") || "").match(/(?:^|;\s*)rj_s=([0-9]+)\.([0-9a-f]{64})/);
  if (!c || Number(c[1]) < Date.now()) return false;
  return sameText(c[2], await mac(env, `session:${c[1]}:${env.PIN}`));
}

function cookie(v, maxAge) {
  return `rj_s=${v}; Max-Age=${maxAge}; Path=/; HttpOnly; Secure; SameSite=Strict`;
}

function sameOrigin(request) {
  const o = request.headers.get("origin");
  return !o || o === new URL(request.url).origin;
}

// ---------- the page's data ----------
async function siteState(env) {
  const [site, cfg] = await Promise.all([ghFile(env, "data/site.json"), ghFile(env, "tools/config.json")]);
  const list = (arr, section) => arr.map((b) => ({ id: b.id, name: b.name, section, photos: b.photos.length }));
  return {
    projects: [...list(site.homes, "homes"), ...list(site.other, "other")],
    contact: { phone: cfg.phone || "", email: cfg.email || "", service_area: cfg.service_area || "" },
  };
}

async function ghFile(env, path) {
  const r = await fetch(`${env.GH_API || "https://api.github.com"}/repos/${REPO}/contents/${path}?ref=main`, {
    headers: { Authorization: `Bearer ${env.GITHUB_TOKEN}`, Accept: "application/vnd.github.raw+json", "User-Agent": "rj-rolin-upload" },
  });
  if (!r.ok) throw new Error(`github ${path} ${r.status}`);
  return r.json();
}

async function uploadPhoto(request, env) {
  const type = request.headers.get("content-type") || "";
  if (!/^image\/(jpeg|png|webp)$/.test(type)) return json({ error: "Only photos can be uploaded." }, 415);
  const body = await request.arrayBuffer();
  if (body.byteLength < 1000 || body.byteLength > MAX_PHOTO_BYTES) return json({ error: "That photo is too big or empty." }, 413);
  const id = crypto.randomUUID();
  await env.KV.put(`photo:${id}`, body, { expirationTtl: 2 * 86400 });
  return json({ id });
}

async function publish(request, env) {
  const job = await request.json();
  const cid = randomId();
  const ids = (job.photos || []).filter((x) => /^[0-9a-f-]{36}$/.test(x)).slice(0, MAX_PHOTOS);
  let clean;
  if (job.kind === "project") {
    if (!String(job.name || "").trim() || !ids.length) return json({ error: "Add a name and at least one photo." }, 400);
    clean = { kind: "project", section: job.section === "other" ? "other" : "homes", name: s(job.name, 80), text: s(job.text, 1500),
      details: Object.fromEntries(["beds", "baths", "sqft", "town", "finished"].map((k) => [k, s((job.details || {})[k], 60)]).concat([["progress", !!(job.details || {}).progress]])),
      photos: ids };
  } else if (job.kind === "add") {
    if (!/^[a-z0-9]{1,20}$/.test(job.target || "") || !ids.length) return json({ error: "Pick a project and at least one photo." }, 400);
    clean = { kind: "add", target: job.target, photos: ids };
  } else if (job.kind === "contact") {
    const c = job.contact || {};
    clean = { kind: "contact", contact: { phone: s(c.phone, 40), email: s(c.email, 80), service_area: s(c.service_area, 120) } };
  } else return json({ error: "bad request" }, 400);
  clean.change_id = cid;
  if (clean.kind === "project") clean.pid = "u" + cid.slice(0, 10);
  await env.KV.put(`change:${cid}`, JSON.stringify({ state: "running", at: Date.now() }), { expirationTtl: 30 * 86400 });
  await dispatch(env, clean);
  // text the page looks for on the live site to know the change is up
  const needle = clean.kind === "project" ? `"${clean.pid}"` : clean.kind === "add" ? `_${cid.slice(0, 6)}_` : null;
  return json({ ok: true, change_id: cid, pid: clean.pid, needle });
}

const s = (v, n) => String(v ?? "").replace(/[\u0000-\u0008\u000b-\u001f]/g, "").slice(0, n);

async function dispatch(env, job) {
  const r = await fetch(`${env.GH_API || "https://api.github.com"}/repos/${REPO}/dispatches`, {
    method: "POST",
    headers: { Authorization: `Bearer ${env.GITHUB_TOKEN}`, Accept: "application/vnd.github+json", "User-Agent": "rj-rolin-upload" },
    body: JSON.stringify({ event_type: "site-update", client_payload: { job } }),
  });
  if (!r.ok) throw new Error(`dispatch ${r.status} ${await r.text()}`);
}

// ---------- undo (link in Jeremy's alert email) ----------
async function undoRoute(request, env, cid, url) {
  const k = request.method === "POST" ? (await request.formData()).get("k") : url.searchParams.get("k");
  const good = typeof k === "string" && (await sameText(k, await mac(env, `undo:${cid}`)));
  const rec = good ? JSON.parse((await env.KV.get(`change:${cid}`)) || "null") : null;
  const page = (title, body) =>
    new Response(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><style>body{font:18px/1.5 system-ui,sans-serif;max-width:560px;margin:40px auto;padding:0 16px;color:#1f2a33;background:#f6f3ee}button{font:inherit;font-weight:700;padding:14px 22px;border:0;border-radius:8px;background:#9a5b2e;color:#fff}</style><h1>${title}</h1>${body}`,
      { headers: { "content-type": "text/html; charset=utf-8", ...SECURITY_HEADERS } });
  if (!rec || !rec.undo) return page("Can't undo", "<p>This link is not valid any more, or the change is still being made. Try again in a few minutes.</p>");
  if (rec.undone) return page("Already undone", `<p>${esc(rec.summary)} was already undone.</p>`);
  if (request.method !== "POST") {
    return page("Undo this change?", `<p>${esc(rec.summary)}</p><form method="post"><input type="hidden" name="k" value="${esc(k)}"><button>Undo it</button></form>`);
  }
  await dispatch(env, { kind: "undo", change_id: randomId(), undo: rec.undo });
  rec.undone = true;
  await env.KV.put(`change:${cid}`, JSON.stringify(rec), { expirationTtl: 30 * 86400 });
  return page("Undoing", `<p>${esc(rec.summary)} is being taken off the website. It will be gone in a minute or two.</p><p><a href="${SITE}">Open the website</a></p>`);
}

// ---------- calls from the GitHub workflow (OIDC-authenticated) ----------
async function ghRoute(request, env, p) {
  if (!(await verifyGithubOidc(request))) return json({ error: "forbidden" }, 403);
  const pm = p.match(/^\/api\/gh\/photo\/([0-9a-f-]{36})$/);
  if (pm && request.method === "GET") {
    const v = await env.KV.get(`photo:${pm[1]}`, "arrayBuffer");
    return v ? new Response(v, { headers: { "content-type": "image/jpeg" } }) : json({ error: "gone" }, 404);
  }
  if (p === "/api/gh/done" && request.method === "POST") {
    const r = await request.json();
    const cid = String(r.change_id || "");
    if (r.undo) {
      await env.KV.put(`change:${cid}`, JSON.stringify({ state: "done", summary: r.summary, undo: r.undo, link: r.link }), { expirationTtl: 30 * 86400 });
      const undoUrl = `${new URL(request.url).origin}/undo/${cid}?k=${await mac(env, `undo:${cid}`)}`;
      await alert(env, `Website updated: ${r.summary}`,
        `Robert just changed the website:\n\n  ${r.summary}\n\nSee it: ${r.link}\n${r.live ? "" : "(It may take a few more minutes to show up.)\n"}\nIf this is wrong, undo it with one tap:\n${undoUrl}\n\n(The undo link works for 30 days.)`);
    } else {
      await alert(env, `Website: ${r.summary}`, `${r.summary}. ${r.link}`);
    }
    return json({ ok: true });
  }
  if (p === "/api/gh/failed" && request.method === "POST") {
    const r = await request.json();
    await alert(env, "Website update failed", `A change from the upload page could not be made, so the website did not change.\n\nDetails: ${r.run_url}`);
    return json({ ok: true });
  }
  return json({ error: "not found" }, 404);
}

let jwksCache = null;
async function verifyGithubOidc(request) {
  const t = (request.headers.get("authorization") || "").replace(/^Bearer /, "");
  const parts = t.split(".");
  if (parts.length !== 3) return false;
  const dec = (x) => JSON.parse(new TextDecoder().decode(b64urlBytes(x)));
  const head = dec(parts[0]), claims = dec(parts[1]);
  if (head.alg !== "RS256") return false;
  if (claims.iss !== "https://token.actions.githubusercontent.com" || claims.aud !== "rj-rolin-upload") return false;
  if (claims.repository !== REPO || claims.ref !== "refs/heads/main" || claims.event_name !== "repository_dispatch") return false;
  if (!(claims.exp * 1000 > Date.now())) return false;
  if (!jwksCache) jwksCache = await (await fetch("https://token.actions.githubusercontent.com/.well-known/jwks")).json();
  let jwk = jwksCache.keys.find((k) => k.kid === head.kid);
  if (!jwk) {
    jwksCache = await (await fetch("https://token.actions.githubusercontent.com/.well-known/jwks")).json();
    jwk = jwksCache.keys.find((k) => k.kid === head.kid);
    if (!jwk) return false;
  }
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  return crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64urlBytes(parts[2]), new TextEncoder().encode(parts[0] + "." + parts[1]));
}

// ---------- helpers ----------
async function hmacKey(env) {
  let raw = await env.KV.get("hmac_key");
  if (!raw) {
    raw = [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, "0")).join("");
    await env.KV.put("hmac_key", raw);
  }
  return crypto.subtle.importKey("raw", hexBytes(raw), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
}

async function mac(env, msg) {
  const sig = await crypto.subtle.sign("HMAC", await hmacKey(env), new TextEncoder().encode(msg));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function sameText(a, b) {
  const h = async (x) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(x)));
  const [x, y] = await Promise.all([h(a), h(b)]);
  let d = 0;
  for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i];
  return d === 0 && b.length > 0;
}

function randomId() {
  return [...crypto.getRandomValues(new Uint8Array(12))].map((b) => "0123456789abcdefghijklmnopqrstuvwxyz"[b % 36]).join("");
}
const hexBytes = (h) => new Uint8Array(h.match(/../g).map((x) => parseInt(x, 16)));
function b64urlBytes(s) {
  const b = atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
}
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...headers } });
}

const SECURITY_HEADERS = {
  "cache-control": "no-store",
  "x-frame-options": "DENY",
  "referrer-policy": "no-referrer",
  "x-robots-tag": "noindex, nofollow",
  "content-security-policy": "default-src 'self'; img-src 'self' blob: data: https://rjrolin.com; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; connect-src 'self' https://rjrolin.com; frame-ancestors 'none'; form-action 'self'",
};

async function alert(env, subject, text) {
  if (!env.ADMIN_EMAIL || !env.MAILER) return console.log("alert (no mailer):", subject);
  const b64 = (str) => btoa(String.fromCharCode(...new TextEncoder().encode(str)));
  const raw = [
    `From: R J Rolin Website <${FROM}>`,
    `To: <${env.ADMIN_EMAIL}>`,
    `Subject: =?UTF-8?B?${b64(subject)}?=`,
    `Date: ${new Date().toUTCString()}`,
    `Message-ID: <${crypto.randomUUID()}@rjrolin.com>`,
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=utf-8",
    "Content-Transfer-Encoding: base64",
    "",
    b64(text).replace(/.{1,76}/g, "$&\r\n"),
  ].join("\r\n");
  try {
    await env.MAILER.send(new EmailMessage(FROM, env.ADMIN_EMAIL, raw));
  } catch (e) {
    console.log("alert failed", e && e.message);
  }
}

const ICON = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="12" fill="#1f2a33"/><path d="M10 34 32 14l22 20" fill="none" stroke="#d9a77a" stroke-width="6" stroke-linejoin="round"/><text x="32" y="54" font-family="Arial,sans-serif" font-weight="700" font-size="20" fill="#f4efe8" text-anchor="middle">RJ</text></svg>`;
const MANIFEST = { name: "R J Rolin uploads", short_name: "RJ Upload", start_url: "/", display: "standalone", background_color: "#f6f3ee", theme_color: "#1f2a33", icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }] };
