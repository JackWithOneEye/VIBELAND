/** @import { GuestbookEntry } from "./types" */
import { Database } from "bun:sqlite";
import { readdirSync } from "node:fs";
import { resolve, sep } from "node:path";

const db = new Database("vibeland.db", { create: true });

// Pages start with their <head> contents, then hold what goes inside the window (see layout()).
const PAGE = /^<head>\r?\n([\s\S]*?)<\/head>\r?\n([\s\S]*)$/;

// A broken page stops the server here instead of failing for visitors.
for (const name of pageNames()) await checkPage(`./pages/${name}.html`, ["category", "label"]);
for (const name of ["guestbook-view", "guestbook-add"]) await checkPage(`./templates/${name}.template.html`, []);

Bun.serve({
  port: 3000,
  // Errors show a plain 500 instead of Bun's development page with stack traces and file paths.
  development: false,
  routes: {
    "/": Response.redirect("/home"),
    ...Object.fromEntries(pageNames().map(name => [`/${name}`, () => pageHTML(name)])),
    // After the pages, so a page file cannot take over the home page.
    "/home": async () => html(await homeHTML()),

    "/guestbook": {
      GET: async req => {
        const url = new URL(req.url);
        const entries = db.prepare("SELECT * FROM guestbook WHERE approved = 1 ORDER BY submitted_at DESC LIMIT 100").all();
        const hasSuccess = url.searchParams.has("success");

        const acceptLanguage = req.headers.get('Accept-Language') || 'en-US';
        const locale = acceptLanguage.split(',')[0]?.split(';')[0] || 'en-US';

        const html = await generateGuestbookViewHTML(entries, hasSuccess, locale);
        return new Response(html, {
          headers: { "Content-Type": "text/html" }
        });
      }
    },
    "/guestbook/add": {
      GET: async req => {
        const url = new URL(req.url);
        const hasError = url.searchParams.has("error");

        const html = await generateGuestbookAddHTML(hasError);
        return new Response(html, {
          headers: { "Content-Type": "text/html" }
        });
      },
      POST: async (req, server) => {
        const formData = await req.formData();
        const name = formData.get("name");
        const message = formData.get("message");

        if (typeof name !== 'string' || typeof message !== 'string' || !name.trim() || !message.trim()) {
          return Response.redirect("/guestbook/add?error=missing", 302);
        }

        let email = formData.get("email");
        if (typeof email !== 'string' || !email.trim()) {
          email = null;
        }

        const reqIp = server.requestIP(req);
        const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || reqIp?.address || null;
        const userAgent = req.headers.get("user-agent") || null;
        const acceptLanguage = req.headers.get("accept-language") || null;
        const locale = acceptLanguage?.split(",")[0]?.split(";")[0] || null;

        db.prepare("INSERT INTO guestbook (name, email, message, ip, user_agent_id, locale) VALUES (?, ?, ?, ?, ?, ?)")
          .run(name.trim(), email?.trim() ?? null, message.trim(), ip, getUserAgentId(userAgent), locale);

        return Response.redirect("/guestbook?success=1", 302);
      }
    },
    "/assets/:file": req => serveFrom("assets", req.params.file),
    "/assets/img/:file": req => serveFrom("assets/img", req.params.file),
    "/api/hit": {
      POST: async (req, server) => {
        const reqIp = server.requestIP(req);
        const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
          || req.headers.get("x-real-ip")
          || reqIp?.address
          || null;
        const ua = req.headers.get("user-agent") || "";
        const dnt = req.headers.get("dnt") || "0";
        const today = new Date().toISOString().slice(0, 10);

        if (dnt !== "1") {
          const ipHash = await hashVisitor(ip, ua, process.env.VIBELAND_SALT);
          if (ipHash) {
            db.prepare(`
              INSERT INTO visitors (date, ip_hash, user_agent_id)
              VALUES (?, ?, ?)
              ON CONFLICT(date, ip_hash) DO NOTHING
            `).run(today, ipHash, getUserAgentId(ua));
          }
        }

        const row = db.prepare("SELECT COUNT(*) AS c FROM visitors").get();
        const count = row?.c ?? 0;

        return new Response(count, {
          headers: { "Content-Type": "text/plain", "Cache-Control": "no-store" }
        });
      }
    }
  }
});

/**
 * @param entries {GuestbookEntry[]}
 * @param hasSuccess {boolean}
 */
async function generateGuestbookViewHTML(entries, hasSuccess, locale = 'en-US') {
  let formatter;
  try {
    formatter = new Intl.DateTimeFormat(locale, { year: 'numeric', month: 'short', day: 'numeric' });
  } catch {
    // Accept-Language values such as "*" are not valid locales
    formatter = new Intl.DateTimeFormat('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
  }
  const entriesHTML = entries.length === 0
    ? '<div class="loading-message">No entries yet. Be the first to sign!</div>'
    : entries.map(entry => {
      const date = formatter.format(new Date(entry.submitted_at));
      return `
          <div class="entry">
            <div class="entry-header">
              <span class="entry-name">${escapeHtml(entry.name)}</span>
              <span class="entry-date">${date}</span>
            </div>
            <div class="entry-message">${escapeHtml(entry.message)}</div>
          </div>
        `;
    }).join('');

  const successMessage = hasSuccess ? '<div class="success-message">✅ Your entry has been submitted successfully!</div>' : '';

  const tmpl = await Bun.file("./templates/guestbook-view.template.html").text();
  return layout(tmpl)
    .replace("{{ entries }}", () => entriesHTML)
    .replace("{{ successMessage }}", () => successMessage);
}

/**
 * @param hasError {boolean}
 */
async function generateGuestbookAddHTML(hasError) {
  const errorMessage = hasError ? '<div class="error-message">⚠️ Please fill in both name and message fields.</div>' : '';

  const tmpl = await Bun.file("./templates/guestbook-add.template.html").text();
  return layout(tmpl).replace("{{ errorMessage }}", () => errorMessage);
}

/**
 * Serves a file only if it resolves inside `dir`, so encoded "../" in the URL cannot escape it.
 * @param dir {string}
 * @param name {string}
 */
async function serveFrom(dir, name) {
  const root = resolve(dir);
  const path = resolve(root, name);
  const file = Bun.file(path);
  if (!path.startsWith(root + sep) || !(await file.exists())) {
    return new Response(null, { status: 404 });
  }
  return new Response(file);
}

/**
 * Throws when the file at path lacks the page structure or one of the metas the layout and home page need.
 * @param path {string}
 * @param required {string[]}
 */
async function checkPage(path, required) {
  const page = await Bun.file(path).text();
  if (!PAGE.test(page)) throw new Error(`${path} must start with <head> and its contents, as described in layout()`);
  for (const name of ["heading", "tagline", "ticker", ...required]) {
    if (!meta(page, name)) throw new Error(`${path} has no <meta name="${name}" content="...">`);
  }
}

/**
 * @param name {string}
 */
async function pageHTML(name) {
  const file = Bun.file(`./pages/${name}.html`);
  if (!(await file.exists())) return new Response(null, { status: 404 });
  return html(layout(await file.text()));
}

function pageNames() {
  return readdirSync("pages").filter(f => f.endsWith(".html")).map(f => f.slice(0, -5)).sort();
}

/**
 * @param page {string}
 * @param name {string}
 */
function meta(page, name) {
  return page.match(new RegExp(`<meta name="${name}" content="([^"]*)">`))?.[1];
}

/**
 * @param body {string}
 */
function html(body) {
  return new Response(body, { headers: { "Content-Type": "text/html" } });
}

/**
 * Wraps a page in the site layout. A page is its <head> contents (title, styles, and the metas
 * heading, tagline, ticker, and optionally width and back) followed by the contents of its window.
 * @param page {string}
 */
function layout(page) {
  const [, head, body] = /** @type {RegExpMatchArray} */ (page.match(PAGE));
  const width = meta(page, "width");
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <link rel="stylesheet" type="text/css" href="/assets/styles.css">
${head}</head>
<body>
  <div class="container${width ? " " + width : ""}">
    <div class="outer-border">
      <div class="header">
        <h1>${meta(page, "heading")}</h1>
        <p>${meta(page, "tagline")}</p>
      </div>

      <div class="ticker" aria-label="site news">
        <div class="marquee">${meta(page, "ticker")}</div>
      </div>

      <div class="content">
${body}
        <div class="footer">
          <div><a href="/home">${meta(page, "back") || "← Back to VIBELAND"}</a></div>
          <div>© 1999 VIBELAND - All Rights Reserved</div>
        </div>
      </div>
    </div>
  </div>
</body>
</html>
`;
}

/** The home page, with each page linked under its category meta. */
async function homeHTML() {
  const pages = await Promise.all(pageNames().map(async name => ({ name, page: await Bun.file(`./pages/${name}.html`).text() })));
  const badge = '<span class="llm-badge" title="Play against three Claude opponents (LLM) – bring your own Claude API key">🤖 LLM</span>';
  return (await Bun.file("./index.html").text()).replace(/\{\{ (\w+) \}\}/g, (_, category) => pages
    .filter(({ page }) => meta(page, "category") === category)
    .map(({ name, page }) => `<strong><a href="${name}">${meta(page, "label")}</a></strong>` + (meta(page, "badge") === "llm" ? " " + badge : ""))
    .join("<br>\n              "));
}

/**
 * @param text {string}
 */
function escapeHtml(text) {
  const map = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#039;'
  };
  return text.replace(/[&<>"']/g, (m) => { return map[/** @type {keyof typeof map} */ (m)]; });
}

/**
 * @param {string?} userAgent
 */
function getUserAgentId(userAgent) {
  if (!userAgent) {
    return null;
  }
  const uaHash = Bun.hash(userAgent);
  const ua = db.prepare("SELECT id FROM user_agent WHERE hash = ?").get(uaHash);
  if (ua === null) {
    const { lastInsertRowid } = db.prepare("INSERT INTO user_agent (value, hash) VALUES (?, ?)").run(userAgent, uaHash);
    return lastInsertRowid;
  }
  return ua.id;
}

/**
 * @param ip {string | null}
 * @param ua {string}
 * @param salt {string | undefined}
 */
async function hashVisitor(ip, ua, salt) {
  if (!ip) return null;
  const s = salt || process.env.VIBELAND_SALT || "vibeland-default-salt";
  const input = s + "|" + ip + "|" + (ua || "");
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .map(b => b.toString(16).padStart(2, "0"))
    .join("");
}

console.log("🌟 VIBELAND server is running on http://localhost:3000");
