#!/usr/bin/env node
// Stisla MCP server — exposes Stisla v3 component docs, HTML examples, CSS source,
// design tokens, guides and the Meridian template to AI models over stdio.
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import http from "node:http";
import crypto from "node:crypto";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";

const DIR = path.dirname(new URL(import.meta.url).pathname);
const REPO = path.join(DIR, "repo");
const TEMPLATE_DIR = path.join(REPO, "templates/meridian/html");
const data = JSON.parse(fs.readFileSync(path.join(DIR, "data.json"), "utf8"));
const recipesFile = path.join(DIR, "recipes.json");
const recipes = fs.existsSync(recipesFile) ? JSON.parse(fs.readFileSync(recipesFile, "utf8")) : [];

// ---------- live preview ----------
const PREVIEW_HOST = process.env.STISLA_PREVIEW_HOST || "127.0.0.1";
const PREVIEW_DIR = process.env.STISLA_PREVIEW_DIR || path.join(os.tmpdir(), "stisla-mcp-previews");
const PREVIEW_PORT_START = parseInt(process.env.STISLA_PREVIEW_PORT || "3979", 10);
let previewServer = null;
let previewPort = null;

const escHtml = (s = "") => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
// Tailwind browser skips utility generation when the @theme block carries CSS comments — strip them.
const PREVIEW_THEME_CSS = data.themeCss.replace(/\/\*[\s\S]*?\*\//g, "");

function buildPreviewHtml(html, { title = "Stisla preview", theme = "light" } = {}) {
  const dark = String(theme).toLowerCase() === "dark";
  return `<!doctype html>
<html lang="en"${dark ? ' data-theme="dark"' : ""}>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escHtml(title)}</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@stisla/css@3/dist/stisla.css">
<script src="https://cdn.jsdelivr.net/npm/@tailwindcss/browser@4"></script>
<style type="text/tailwindcss">${PREVIEW_THEME_CSS}</style>
<script src="https://unpkg.com/lucide@1.21.0/dist/umd/lucide.min.js"></script>
<script src="https://cdn.jsdelivr.net/npm/@stisla/vanilla@3/dist/stisla.js"></script>
<style>
  body { margin: 0; background: var(--color-background); color: var(--color-foreground); font-family: Inter, ui-sans-serif, system-ui, sans-serif; }
  .stisla-preview { padding: 1.5rem; min-height: 100vh; box-sizing: border-box; }
</style>
</head>
<body>
<div class="stisla-preview">
${html}
</div>
<script>
  window.addEventListener("DOMContentLoaded", function () {
    if (window.lucide && window.lucide.createIcons) window.lucide.createIcons();
  });
</script>
</body>
</html>`;
}

function previewRequestHandler(req, res) {
  try {
    const u = new URL(req.url, "http://localhost");
    if (u.pathname === "/") {
      const files = fs.existsSync(PREVIEW_DIR) ? fs.readdirSync(PREVIEW_DIR).filter((f) => f.endsWith(".html")) : [];
      const items = files.sort().reverse().slice(0, 100).map((f) => `<li><a href="/p/${encodeURIComponent(f)}">${escHtml(f)}</a></li>`).join("\n");
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
      res.end(`<!doctype html><meta charset="utf-8"><title>Stisla MCP previews</title><h1>Stisla MCP previews</h1><ul>${items}</ul>`);
      return;
    }
    if (u.pathname.startsWith("/p/")) {
      const name = decodeURIComponent(u.pathname.slice(3));
      if (!/^[A-Za-z0-9._-]+\.html$/.test(name)) { res.writeHead(400); res.end("bad name"); return; }
      const file = path.join(PREVIEW_DIR, name);
      if (!fs.existsSync(file)) { res.writeHead(404); res.end("not found"); return; }
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
      res.end(fs.readFileSync(file));
      return;
    }
    res.writeHead(404); res.end("not found");
  } catch (err) {
    res.writeHead(500); res.end(`preview error: ${escHtml(err?.message || String(err))}`);
  }
}

function ensurePreviewServer() {
  if (previewServer) return Promise.resolve(previewPort);
  fs.mkdirSync(PREVIEW_DIR, { recursive: true });
  return new Promise((resolve, reject) => {
    const tryPort = (port) => {
      const srv = http.createServer(previewRequestHandler);
      srv.once("error", (err) => {
        if (err?.code === "EADDRINUSE" && port < PREVIEW_PORT_START + 30) tryPort(port + 1);
        else reject(err);
      });
      srv.listen(port, PREVIEW_HOST, () => {
        previewServer = srv;
        previewPort = port;
        resolve(port);
      });
    };
    tryPort(PREVIEW_PORT_START);
  });
}

async function renderPreview(html, title, theme) {
  const port = await ensurePreviewServer();
  const base = String(title || "preview").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "preview";
  const hash = crypto.createHash("sha1").update(html + "|" + (theme || "light") + "|" + (title || "")).digest("hex").slice(0, 10);
  const name = `${base}-${hash}.html`;
  const file = path.join(PREVIEW_DIR, name);
  const page = buildPreviewHtml(html, { title, theme });
  fs.writeFileSync(file, page);
  const host = PREVIEW_HOST === "0.0.0.0" ? "127.0.0.1" : PREVIEW_HOST;
  return `Preview ready.\n- URL: http://${host}:${port}/p/${name}\n- File: ${file}\n- Theme: ${String(theme || "light").toLowerCase()}\n- All previews: http://${host}:${port}/\n\nNotes: preview is served by this MCP process on ${PREVIEW_HOST} (stops when the MCP server exits). Loads @stisla/css, @stisla/vanilla, Lucide and Tailwind (browser build) from CDN, so it needs internet. Use a browser/screenshot tool to inspect it.`;
}

const norm = (s = "") => String(s).toLowerCase().trim().replace(/^\./, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

const ALIASES = {
  "btn": "button", "buttons": "button", "btn-group": "button-group", "buttongroup": "button-group",
  "inputgroup": "input-group", "icongroup": "icon-box", "iconbox": "icon-box",
  "avatargroup": "avatar-group", "empty-state": "empty-state", "emptystate": "empty-state",
  "listgroup": "list-group", "scrollarea": "scroll-area", "togglegroup": "toggle-group",
  "switch": "switch", "select": "select", "toast": "toast", "modal": "dialog",
};

function findComponent(name) {
  if (!name) return null;
  let key = norm(name);
  if (key.startsWith("stisla-")) key = key.slice(7);
  key = ALIASES[key] || key;
  if (data.components[key]) return key;
  const slugs = Object.keys(data.components);
  // singular/plural or partial
  const cand = slugs.find((s) => s === key.replace(/s$/, "")) || slugs.find((s) => s.includes(key) || key.includes(s));
  return cand || null;
}

function findGuide(name) {
  if (!name) return null;
  let key = norm(name).replace(/^guide-/, "");
  const keys = Object.keys(data.guides);
  if (data.guides[key]) return key;
  if (data.guides["guide:" + key]) return "guide:" + key;
  const cand = keys.find((k) => k.replace(/^guide:/, "") === key) || keys.find((k) => k.includes(key) || key.includes(k));
  return cand || null;
}

function codeBlock(code, lang = "html") {
  return "```" + (lang || "") + "\n" + code + "\n```";
}

function renderDoc(doc, sourceLabel, urlSlug) {
  const out = [`# ${doc.title || sourceLabel}`];
  if (doc.lead) out.push("", doc.lead);
  if (urlSlug) out.push("", `Docs: https://stisla.dev/docs/vanilla/${urlSlug}`);
  for (const sec of doc.sections || []) {
    if (!sec.title && !sec.prose && !(sec.examples || []).length && !(sec.code || []).length) continue;
    out.push("", `## ${sec.title || "Example"}`);
    if (sec.prose) out.push("", sec.prose);
    for (const ex of sec.examples || []) out.push("", codeBlock(ex, "html"));
    for (const c of sec.code || []) {
      const label = c.title ? `**${c.title}**` : "";
      if (label) out.push("", label);
      out.push("", codeBlock(c.code, c.lang || "html"));
    }
  }
  return out.join("\n").trim();
}

function getComponent(name, includeCss, includeJs) {
  const slug = findComponent(name);
  if (!slug) {
    return `Component "${name}" not found. Available: ${Object.keys(data.components).join(", ")}`;
  }
  const doc = data.components[slug];
  const parts = [renderDoc(doc, slug, slug)];
  if (doc.classesUsed?.length) parts.push("", "## Classes used in docs examples", doc.classesUsed.map((c) => "`" + c + "`").join(", "));
  const css = data.componentCss[slug] || [];
  if (css.length) parts.push("", `CSS source files: ${css.map((f) => f.file).join(", ")} (use stisla_get_css with name "${slug}" to read them)`);
  const js = data.jsRuntime[slug];
  if (js) {
    parts.push("", `Vanilla JS runtime: packages/vanilla/src/components/${slug}.js` + (js.dataAttrs?.length ? ` — data attributes: ${js.dataAttrs.map((a) => "`" + a + "`").join(", ")}` : ""));
  }
  if (includeCss && css.length) {
    parts.push("", "## CSS source");
    for (const f of css) parts.push("", `### ${f.file}`, codeBlock(f.css, "css"));
  }
  if (includeJs && js) parts.push("", `## JS source (${js.file})`, codeBlock(js.code, "js"));
  return parts.join("\n");
}

function classRules(cls) {
  const c = String(cls || "").replace(/^\./, "").trim();
  if (!c) return [];
  const re = new RegExp("\\." + c.replace(/[-/\\^$*+?.()|[\]{}]/g, "\\$&") + "(?![\\w-])");
  const hits = [];
  for (const [comp, arr] of Object.entries(data.componentCss)) {
    for (const f of arr) {
      const css = f.css.replace(/\/\*[\s\S]*?\*\//g, "");
      const blockRe = /([^{}]+)\{([^{}]*)\}/g;
      let m;
      while ((m = blockRe.exec(css))) {
        const sel = m[1].trim().replace(/\s+/g, " ");
        if (sel && re.test(sel)) hits.push({ component: comp, file: f.file, selector: sel, body: m[2].trim() });
      }
    }
  }
  return hits;
}

function findClass(raw) {
  const c = String(raw || "").replace(/^\./, "").trim();
  if (!c) return null;
  if (data.classes[c]) return c;
  const k = norm(c);
  return Object.keys(data.classes).find((name) => norm(name) === k) || null;
}

function getCss(target, kind) {
  const raw = String(target || "").trim();
  if (!raw) return "Provide a component name (e.g. badge), class (e.g. badge--soft), or 'tokens'.";
  const key = norm(raw);
  if (["tokens", "theme", "variables", "css-variables"].includes(key)) return getTokens();
  const cls = findClass(raw);
  if (kind === "class" || (!data.componentCss[key] && cls) || raw.startsWith(".")) {
    const cname = cls || raw.replace(/^\./, "");
    const rules = classRules(cname);
    if (!rules.length) return `No CSS rules found for class ".${cname}". Try stisla_search to find the class or component.`;
    const out = [`# CSS rules for .${cname}`];
    for (const r of rules.slice(0, 40)) out.push("", `### ${r.selector}  (${r.file})`, codeBlock(r.body, "css"));
    if (rules.length > 40) out.push("", `… ${rules.length - 40} more rules`);
    return out.join("\n");
  }
  const slug = kind === "component" ? (data.componentCss[key] ? key : findComponent(raw)) : (data.componentCss[key] ? key : findComponent(raw));
  const files = data.componentCss[slug];
  if (!files?.length) {
    if (cls) return getCss(cls, "class");
    return `Component "${raw}" not found. Available components: ${Object.keys(data.componentCss).join(", ")}`;
  }
  const out = [`# CSS source — ${slug}`];
  for (const f of files) out.push("", `## ${f.file}`, codeBlock(f.css, "css"));
  return out.join("\n");
}

function getTokens() {
  const out = ["# Stisla design tokens (theme.css)", "", "The token layer is Tailwind v4 `@theme` CSS variables (colors, type, radius, shadow, spacing). Components reference these vars directly. Override tokens on `:root` / a wrapper, or switch dark mode.", ""];
  const decls = [...data.themeCss.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/gi)].map((m) => `${m[1]}: ${m[2].trim()}`);
  out.push("## Variables", ...decls.map((d) => "- `" + d + "`"));
  out.push("", "## theme.css source", codeBlock(data.themeCss, "css"));
  return out.join("\n");
}

function searchAll(query, limit = 12) {
  const terms = String(query || "").toLowerCase().split(/\s+/).filter(Boolean).slice(0, 8);
  if (!terms.length) return "Provide a search query.";
  const hits = [];
  const add = (score, type, loc, text) => { if (score > 0) hits.push({ score, type, loc, text }); };
  const scoreText = (hay) => {
    const h = hay.toLowerCase();
    let n = 0;
    for (const t of terms) if (h.includes(t)) n++;
    return n;
  };
  for (const [slug, doc] of Object.entries(data.components)) {
    const full = [slug, doc.title, doc.lead, ...doc.sections.map((s) => s.title + " " + s.prose), ...doc.sections.flatMap((s) => s.examples), ...(doc.classesUsed || [])].join("\n");
    const sc = scoreText(full) * 2 + (terms.some((t) => norm(slug).includes(t) || (doc.title || "").toLowerCase().includes(t)) ? 4 : 0);
    if (sc > 0) {
      const idx = Math.max(0, full.toLowerCase().indexOf(terms.find((t) => full.toLowerCase().includes(t)) || ""));
      add(sc, "component", slug, full.slice(Math.max(0, idx - 80), idx + 240).replace(/\s+/g, " "));
    }
  }
  for (const [g, doc] of Object.entries(data.guides)) {
    const full = [g, doc.title, doc.lead, ...doc.sections.map((s) => s.title + " " + s.prose + " " + s.code.map((c) => c.code).join(" "))].join("\n");
    const sc = scoreText(full);
    if (sc > 0) add(sc, "guide", g, full.slice(0, 260).replace(/\s+/g, " "));
  }
  for (const [cls, comps] of Object.entries(data.classes)) {
    const sc = scoreText(cls);
    if (sc > 0) add(sc + 1, "class", "." + cls, "used by component(s): " + comps.join(", "));
  }
  for (const f of data.templateFiles) {
    const sc = scoreText(f.path);
    if (sc > 0) add(sc, "template-file", f.path, `${f.size} bytes`);
  }
  for (const [name, js] of Object.entries(data.jsRuntime)) {
    const sc = scoreText(name + " " + (js.dataAttrs || []).join(" "));
    if (sc > 0) add(sc, "js-runtime", name, js.file + (js.dataAttrs?.length ? " — " + js.dataAttrs.join(", ") : ""));
  }
  hits.sort((a, b) => b.score - a.score || a.loc.localeCompare(b.loc));
  if (!hits.length) return `No results for "${query}".`;
  return hits.slice(0, limit).map((h) => `- [${h.type}] ${h.loc} — ${h.text}`).join("\n");
}

function templateList(query, prefix) {
  const q = String(query || "").toLowerCase();
  const p = String(prefix || "").toLowerCase();
  const files = data.templateFiles.filter((f) => (!q || f.path.toLowerCase().includes(q)) && (!p || f.path.toLowerCase().startsWith(p)));
  const out = [`# Meridian template files (templates/meridian/html, ${files.length} shown / ${data.templateFiles.length} total)`];
  if (data.templateReadme) out.push("", data.templateReadme.slice(0, 2500));
  out.push("", "## Files", ...files.map((f) => `- ${f.path} (${f.size}B)`));
  out.push("", 'Read a file with stisla_get_template_file {"path":"pages/login.njk"}.');
  return out.join("\n");
}

function getTemplateFile(p) {
  let rel = String(p || "").replace(/\\/g, "/").replace(/^\/+/, "");
  rel = rel.replace(/^templates\/meridian\/html\//, "").replace(/^meridian\/html\//, "").replace(/^meridian\//, "");
  const target = path.resolve(TEMPLATE_DIR, rel);
  if (!target.startsWith(TEMPLATE_DIR + path.sep)) return "Invalid path (must be inside templates/meridian/html).";
  if (!fs.existsSync(target)) {
    const near = data.templateFiles.filter((f) => f.path.includes(path.basename(rel).replace(/\.[^.]+$/, "")) || rel.includes(path.basename(f.path).replace(/\.[^.]+$/, ""))).slice(0, 10).map((f) => f.path);
    return `File "${rel}" not found in template. Nearby: ${near.join(", ") || "use stisla_list_template_files"}`;
  }
  const ext = path.extname(target).toLowerCase();
  if ([".png", ".jpg", ".jpeg", ".gif", ".webp", ".ico", ".woff", ".woff2", ".ttf"].includes(ext)) return `Binary asset: templates/meridian/html/${rel} (${fs.statSync(target).size} bytes)`;
  return `# templates/meridian/html/${rel}\n\n` + codeBlock(fs.readFileSync(target, "utf8"), ext.slice(1) || "text");
}

function getGuide(name) {
  const slug = findGuide(name);
  if (!slug) return `Guide "${name}" not found. Available guides: ${Object.keys(data.guides).join(", ")}`;
  const doc = data.guides[slug];
  const clean = slug.replace(/^guide:/, "");
  const url = slug.startsWith("guide:") ? `https://stisla.dev/docs/${clean}` : `https://stisla.dev/docs/vanilla/${slug}`;
  return renderDoc(doc, slug, slug.startsWith("guide:") ? null : slug) + `\n\nDocs: ${url}`;
}

function getInstall(flavor) {
  const f = norm(flavor || "html");
  const inst = data.guides.installation;
  const secCdn = inst?.sections.find((s) => /cdn/i.test(s.title));
  const secNpm = inst?.sections.find((s) => /package/i.test(s.title));
  const out = [];
  if (["html", "cdn", "static", "plain", ""].includes(f) || !f) {
    const code = secCdn?.code?.[0]?.code;
    out.push("# HTML / CDN install", code ? codeBlock(code, "html") : "See stisla_get_guide installation.", "", "Notes: runtime auto-inits any data-stisla-* markup already on the page and exposes window.Stisla. `@3` tag tracks latest 3.x; pin exact version for reproducible builds. Pair @stisla/css with @stisla/vanilla at matching version.");
  } else if (["npm", "package", "bundler", "vite", "vanilla"].includes(f)) {
    out.push("# npm install (vanilla / Vite / plain JS)");
    if (secNpm?.prose) out.push("", secNpm.prose);
    for (const c of secNpm?.code || []) out.push("", c.title ? `**${c.title}**` : "", codeBlock(c.code, c.lang || "js"));
    out.push("", "Minimal steps: `npm install @stisla/css @stisla/vanilla` → import `@stisla/css` and `@stisla/vanilla` (or import individual `@stisla/vanilla/components/<name>.js` and register yourself). Want a subset/own Tailwind build: use `@stisla/style` (`theme.css` + component CSS).");
  } else if (["react", "jsx"].includes(f) || ["vue", "nuxt"].includes(f)) {
    out.push(`# ${f} — package status`, "", "`@stisla/react` is private and example-only (thin Base UI wrappers for button + sidebar; not published). `@stisla/vue` is a placeholder (not published).", "", "Use the framework-agnostic CSS + vanilla runtime instead: `npm install @stisla/css @stisla/vanilla`, then `import \"@stisla/css\"; import \"@stisla/vanilla\";` and render Stisla markup (see stisla_get_component). Or compile from `@stisla/style`. For the Meridian admin template, copy markup from pages/partials via stisla_list_template_files.");
  } else {
    out.push(`Unknown flavor "${flavor}". Use html | npm | react | vue.`);
  }
  return out.join("\n");
}

function listRecipes() {
  if (!recipes.length) return "No recipes bundled.";
  return recipes.map((r) => `- ${r.slug} — ${r.title}: ${r.description}`).join("\n");
}

function getRecipe(name) {
  const key = norm(name);
  const r = recipes.find((x) => x.slug === key) || recipes.find((x) => norm(x.title).includes(key) || key.includes(x.slug));
  if (!r) return `Recipe "${name}" not found. Available: ${recipes.map((x) => x.slug).join(", ")}`;
  const out = [`# ${r.title}`, "", r.description, "", `Components: ${r.components.map((c) => "`" + c + "`").join(", ")}`];
  if (r.notes?.length) out.push("", "## Notes", ...r.notes.map((n) => "- " + n));
  out.push("", "## HTML", codeBlock(r.html, "html"), "", `Preview: call stisla_preview with this HTML (optionally theme "dark") to get a local preview URL.`);
  return out.join("\n");
}

const TOOLS = [
  {
    name: "stisla_list_components",
    description: "List Stisla v3 components (badge, button, dialog, table, toast, sidebar, ...) with a one-line summary. Optional query filters by name/keyword.",
    inputSchema: { type: "object", properties: { query: { type: "string", description: "Optional name/keyword filter" } } },
  },
  {
    name: "stisla_get_component",
    description: "Get full Stisla docs for one component: variants/prose rules, exact copy-paste HTML markup examples, JS code samples, classes used, CSS/JS source paths. Use this before writing Stisla markup.",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string", description: "Component name/slug, e.g. badge, button-group, dialog, toast, table" },
        include_css: { type: "boolean", description: "Include the component's CSS source" },
        include_js: { type: "boolean", description: "Include the component's vanilla JS runtime source" },
      },
      required: ["name"],
    },
  },
  {
    name: "stisla_get_css",
    description: "Read CSS source: a component's CSS files (e.g. badge), the rules for a CSS class (e.g. badge--soft or .button--primary), or 'tokens' for the theme/design-token variables.",
    inputSchema: { type: "object", properties: { target: { type: "string", description: "Component name, class name (with or without leading dot), or 'tokens'" }, kind: { type: "string", enum: ["auto", "component", "class"], default: "auto" } }, required: ["target"] },
  },
  {
    name: "stisla_get_tokens",
    description: "List Stisla design tokens (colors, radius, spacing, type, shadow CSS variables) and the theme.css source used to theme/dark-mode the library.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "stisla_get_guide",
    description: "Read Stisla guides: installation, javascript (data-stisla runtime), styling, theming, utilities, optimization, introduction, architecture, composition, specification, why-stisla, contributing.",
    inputSchema: { type: "object", properties: { name: { type: "string", description: "Guide name, e.g. installation, theming, javascript" } }, required: ["name"] },
  },
  {
    name: "stisla_search",
    description: "Search Stisla components, docs prose, HTML examples, CSS classes, guides and Meridian template files by keywords.",
    inputSchema: { type: "object", properties: { query: { type: "string" }, limit: { type: "integer", default: 12 } }, required: ["query"] },
  },
  {
    name: "stisla_get_install",
    description: "Get accurate install snippets for Stisla: CDN (plain HTML) or npm, plus status of React/Vue packages.",
    inputSchema: { type: "object", properties: { flavor: { type: "string", enum: ["html", "npm", "react", "vue"], default: "html" } } },
  },
  {
    name: "stisla_list_template_files",
    description: "List files in the Meridian admin template (pages, partials, layouts, CSS, JS) shipped in the Stisla repo; includes README notes (icons/licensing).",
    inputSchema: { type: "object", properties: { query: { type: "string" }, prefix: { type: "string" } } },
  },
  {
    name: "stisla_get_template_file",
    description: "Read one file from the Meridian template (e.g. pages/login.njk, pages/index.njk, layouts/app.njk, _partials/_sidebar.njk, assets/css/app.css, assets/js/app-shell.js).",
    inputSchema: { type: "object", properties: { path: { type: "string", description: "Relative path inside templates/meridian/html" } }, required: ["path"] },
  },
  {
    name: "stisla_list_recipes",
    description: "List curated Stisla composition recipes (app shell, table with row actions, form in dialog, confirm delete, toast feedback, empty state).",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "stisla_get_recipe",
    description: "Get a curated composition recipe: full ready-to-use HTML built from official docs demos, components used, and notes (utility/Tailwind + runtime requirements). Use with stisla_preview.",
    inputSchema: { type: "object", properties: { name: { type: "string", description: "Recipe slug or title keyword, e.g. app-shell, table-with-actions, form-in-dialog, confirm-delete, toast-feedback, empty-state" } }, required: ["name"] },
  },
  {
    name: "stisla_preview",
    description: "Render an HTML snippet into a live preview page (Stisla CSS + vanilla runtime + Lucide + Tailwind browser from CDN) served by a local HTTP server. Returns preview URL and file path for browser/screenshot verification.",
    inputSchema: {
      type: "object",
      properties: {
        html: { type: "string", description: "Stisla markup snippet (or full recipe HTML) to preview" },
        title: { type: "string", description: "Preview page title (optional)" },
        theme: { type: "string", enum: ["light", "dark"], default: "light" },
      },
      required: ["html"],
    },
  },
];

const server = new Server(
  { name: "stisla-mcp", version: "1.0.0" },
  {
    capabilities: { tools: {} },
    instructions:
      "Stisla v3 design system knowledge base (github.com/arifjsn/stisla, docs at stisla.dev). " +
      "Workflow: stisla_search / stisla_list_components → stisla_get_component for exact markup and variants → " +
      "stisla_get_css / stisla_get_tokens for styling and theming → stisla_get_guide for installation/runtime rules. " +
      "Markup uses plain classes (.button .button--primary .badge .badge--soft); interactive components use data-stisla-* attributes " +
      "with the @stisla/vanilla runtime (auto-init). For admin pages, reuse the Meridian template files instead of inventing layout. " +
      "For composed UI (page shell, tables, dialogs/forms, confirmations, toasts, empty states) prefer stisla_list_recipes / stisla_get_recipe, " +
      "and optionally verify the result visually with stisla_preview.",
  },
);

server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: TOOLS }));

server.setRequestHandler(CallToolRequestSchema, async (req) => {
  const { name, arguments: args = {} } = req.params;
  try {
    let text = "";
    if (name === "stisla_list_components") {
      const q = norm(args.query || "");
      const rows = Object.entries(data.components).filter(([slug, d]) => !q || norm(slug).includes(q) || norm(d.title).includes(q) || norm(d.lead).includes(q));
      text = rows.length
        ? rows.map(([slug, d]) => `- ${slug} — ${d.title}: ${d.lead}`).join("\n")
        : `No components match "${args.query}". Available: ${Object.keys(data.components).join(", ")}`;
    } else if (name === "stisla_get_component") {
      text = getComponent(args.name, !!args.include_css, !!args.include_js);
    } else if (name === "stisla_get_css") {
      text = getCss(args.target, args.kind || "auto");
    } else if (name === "stisla_get_tokens") {
      text = getTokens();
    } else if (name === "stisla_get_guide") {
      text = getGuide(args.name);
    } else if (name === "stisla_search") {
      text = searchAll(args.query, Math.min(Number(args.limit) || 12, 30));
    } else if (name === "stisla_get_install") {
      text = getInstall(args.flavor);
    } else if (name === "stisla_list_template_files") {
      text = templateList(args.query, args.prefix);
    } else if (name === "stisla_get_template_file") {
      text = getTemplateFile(args.path);
    } else if (name === "stisla_list_recipes") {
      text = listRecipes();
    } else if (name === "stisla_get_recipe") {
      text = getRecipe(args.name);
    } else if (name === "stisla_preview") {
      if (!args.html || !String(args.html).trim()) return { content: [{ type: "text", text: "Provide html to preview." }], isError: true };
      text = await renderPreview(String(args.html), args.title, args.theme || "light");
    } else {
      return { content: [{ type: "text", text: `Unknown tool: ${name}` }], isError: true };
    }
    return { content: [{ type: "text", text }] };
  } catch (err) {
    return { content: [{ type: "text", text: `Error: ${err?.message || err}` }], isError: true };
  }
});

const transport = new StdioServerTransport();
await server.connect(transport);
