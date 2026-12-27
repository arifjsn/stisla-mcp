#!/usr/bin/env node
// Build the static GitHub Pages site (docs/) from data.json + recipes.json + Stisla repo docs.
import fs from "node:fs";
import path from "node:path";

const DIR = path.dirname(new URL(import.meta.url).pathname);
const OUT = path.join(DIR, "docs");
const data = JSON.parse(fs.readFileSync(path.join(DIR, "data.json"), "utf8"));
const recipes = fs.existsSync(path.join(DIR, "recipes.json")) ? JSON.parse(fs.readFileSync(path.join(DIR, "recipes.json"), "utf8")) : [];

const THEME = data.themeCss.replace(/\/\*[\s\S]*?\*\//g, "");
const CDN_CSS = "https://cdn.jsdelivr.net/npm/@stisla/css@3/dist/stisla.css";
const CDN_VANILLA = "https://cdn.jsdelivr.net/npm/@stisla/vanilla@3/dist/stisla.js";
const CDN_TAILWIND = "https://cdn.jsdelivr.net/npm/@tailwindcss/browser@4";
const CDN_LUCIDE = "https://unpkg.com/lucide@1.21.0/dist/umd/lucide.min.js";
const FONTS = "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap";

const esc = (s = "") => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const inline = (s = "") => esc(s).replace(/`([^`]+)`/g, "<code>$1</code>");
const lazy = (s = "") => String(s);

// sidebar groups from the Stisla docs route file (fallback: one Components group)
function readGroups() {
  try {
    const src = fs.readFileSync(path.join(DIR, "repo/docs/src/routes/docs/route.tsx"), "utf8");
    const groups = [];
    for (const gm of src.matchAll(/\{\s*title:\s*"([^"]+)",\s*base:\s*"([^"]+)",\s*items:\s*\[(.*?)\],\s*\}/gs)) {
      const [, title, base, items] = gm;
      if (base !== "/docs/vanilla") continue;
      if (title === "Get Started") continue;
      const slugs = [...items.matchAll(/slug:\s*"([^"]+)"/g)].map((m) => m[1]).filter((s) => data.components[s]);
      if (slugs.length) groups.push({ title, slugs });
    }
    if (groups.length) return groups;
  } catch {}
  return [{ title: "Components", slugs: Object.keys(data.components) }];
}
const groups = readGroups();

function head(prefix, { title, desc }) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'%3E%3Crect width='100' height='100' rx='22' fill='%232563eb'/%3E%3Ctext x='50' y='70' font-size='62' text-anchor='middle' fill='white' font-family='Arial,sans-serif' font-weight='700'%3ES%3C/text%3E%3C/svg%3E">
<script>(function(){try{var t=localStorage.getItem("stisla-mcp-theme");if(t==="dark")document.documentElement.setAttribute("data-theme","dark");}catch(e){}})();</script>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="${FONTS}">
<link rel="stylesheet" href="${CDN_CSS}">
<script src="${CDN_TAILWIND}"></script>
<style type="text/tailwindcss">${THEME}</style>
<script src="${CDN_LUCIDE}"></script>
<script src="${CDN_VANILLA}"></script>
<link rel="stylesheet" href="${prefix}assets/site.css">
</head>`;
}

function siteNav(prefix, active) {
  const links = [
    ["Install", prefix + "index.html#install", "install"],
    ["Tools", prefix + "index.html#tools", "tools"],
    ["Recipes", prefix + "index.html#recipes", "recipes"],
    ["Components", prefix + "components/index.html", "components"],
    ["Meridian", prefix + "meridian/index.html", "meridian"],
  ];
  return `<header class="site-header">
  <nav class="navbar navbar--block navbar--expand max-w-6xl mx-auto px-4 sm:px-6" aria-label="Main">
    <a class="navbar__brand" href="${prefix}index.html"><i data-lucide="hexagon"></i><span>Stisla MCP</span></a>
    <div class="navbar__menu flex items-center gap-1">
      <ul class="navbar__nav">
        ${links.map(([label, href, key]) => `<li><a class="navbar__button" href="${href}"${active === key ? ' data-state="active"' : ""}>${label}</a></li>`).join("\n        ")}
      </ul>
      <button type="button" class="button button--sm button--ghost button--neutral button--icon-only" data-theme-toggle aria-label="Toggle theme"><i data-lucide="moon"></i></button>
      <a class="button button--sm button--outline button--neutral" href="https://github.com/arifjsn/stisla-mcp" target="_blank" rel="noopener"><i data-lucide="github"></i>GitHub</a>
    </div>
  </nav>
</header>`;
}

const siteScript = (prefix) => `<script src="${prefix}assets/site.js"></script>`;

function write(file, content) {
  const fp = path.join(OUT, file);
  fs.mkdirSync(path.dirname(fp), { recursive: true });
  fs.writeFileSync(fp, content);
}

// ---------- standalone preview pages (demos + recipes) ----------
function demoPage({ title, html, prefix = "../", demo = true }) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<script>(function(){try{var t=localStorage.getItem("stisla-mcp-theme");if(t==="dark")document.documentElement.setAttribute("data-theme","dark");}catch(e){}})();</script>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="${FONTS}">
<link rel="stylesheet" href="${CDN_CSS}">
<script src="${CDN_TAILWIND}"></script>
<style type="text/tailwindcss">${THEME}</style>
<script src="${CDN_LUCIDE}"></script>
<script src="${CDN_VANILLA}"></script>
<style>
  body { margin: 0; background: var(--color-background); color: var(--color-foreground); font-family: Inter, ui-sans-serif, system-ui, sans-serif; }
  .demo-wrap { padding: ${demo ? "1rem" : "1.5rem"}; box-sizing: border-box; }
</style>
</head>
<body>
<div class="demo-wrap">
${lazy(html)}
</div>
<script>
  function stPostHeight() {
    if (window.parent !== window) window.parent.postMessage({ type: "stisla-demo-height", height: document.documentElement.scrollHeight }, "*");
  }
  window.addEventListener("message", function (e) {
    if (e.data && e.data.type === "stisla-theme") document.documentElement.setAttribute("data-theme", e.data.theme === "dark" ? "dark" : "light");
    if (e.data && e.data.type === "stisla-demo-height-request") stPostHeight();
  });
  new ResizeObserver(stPostHeight).observe(document.documentElement);
  window.addEventListener("load", function () {
    if (window.lucide && window.lucide.createIcons) window.lucide.createIcons();
    stPostHeight();
  });
</script>
</body>
</html>`;
}

// ---------- recipes ----------
for (const r of recipes) {
  write(`recipes/${r.slug}.html`, demoPage({ title: r.title + " — Stisla MCP", html: r.html, demo: false }));
}

// ---------- demos + component pages ----------
const componentIndex = [];
let demoCount = 0;
for (const [slug, comp] of Object.entries(data.components)) {
  const demos = [];
  comp.sections.forEach((sec, sIdx) => {
    (sec.examples || []).forEach((html, eIdx) => {
      const file = `${slug}-${sIdx}-${eIdx}.html`;
      write(`demos/${file}`, demoPage({ title: `${comp.title} — ${sec.title || "demo"}`, html }));
      demos.push({ file, html, section: sec });
      demoCount++;
    });
  });

  const sectionsHtml = comp.sections.map((sec, sIdx) => {
    const examples = (sec.examples || []).map((html, eIdx) => {
      const file = `${slug}-${sIdx}-${eIdx}.html`;
      const code = `<details class="code-details mt-2"><summary><span>Show code</span><button type="button" class="code-copy" data-copy-code>Copy</button></summary><pre class="code-pre"><code>${esc(html)}</code></pre></details>`;
      return `<div class="demo-block">
  <iframe class="demo-frame" src="../demos/${file}" title="${esc(comp.title)} — ${esc(sec.title || "demo")} ${eIdx + 1}" loading="lazy"></iframe>
  ${code}
</div>`;
    }).join("\n");
    const codeOnly = (sec.code || []).map((c) => `<details class="code-details mt-2" open><summary><span>${esc(c.title || c.lang || "code")}</span><button type="button" class="code-copy" data-copy-code>Copy</button></summary><pre class="code-pre"><code>${esc(c.code)}</code></pre></details>`).join("\n");
    if (!sec.title && !sec.prose && !examples && !codeOnly) return "";
    return `<section class="page__section mt-8">
  <header class="page__section-header"><h2 class="page__section-title">${esc(sec.title || "Example")}</h2></header>
  ${sec.prose ? `<p class="text-muted-foreground">${inline(sec.prose)}</p>` : ""}
  ${examples}
  ${codeOnly}
</section>`;
  }).join("\n");

  const compHtml = `${head("../", { title: `${comp.title} — Stisla MCP`, desc: comp.lead || comp.title })}
<body class="min-h-screen">
${siteNav("../", "components")}
<main class="page max-w-4xl mx-auto p-4 sm:p-6">
  <nav class="text-sm text-muted-foreground mb-4"><a class="link" href="index.html">← All components</a></nav>
  <header class="page__header">
    <div class="page__headline">
      <h1 class="page__title">${esc(comp.title)}</h1>
      ${comp.lead ? `<p class="page__description">${inline(comp.lead)}</p>` : ""}
    </div>
    <div class="page__action"><a class="button button--outline button--neutral button--sm" href="https://stisla.dev/docs/vanilla/${esc(slug)}" target="_blank" rel="noopener">Official docs <i data-lucide="external-link"></i></a></div>
  </header>
  ${sectionsHtml}
</main>
<footer class="site-footer">Stisla MCP · <a class="link" href="https://github.com/arifjsn/stisla-mcp">GitHub</a> · MIT</footer>
${siteScript("../")}
</body>
</html>`;
  write(`components/${slug}.html`, compHtml);
  componentIndex.push({ slug, title: comp.title, lead: comp.lead, demos: demos.length });
}

// ---------- components index ----------
const groupTitles = new Set(groups.flatMap((g) => g.slugs));
const extra = Object.keys(data.components).filter((s) => !groupTitles.has(s));
if (extra.length) groups.push({ title: "Other", slugs: extra });

const groupHtml = groups.map((g) => `<section class="page__section mt-8" data-group>
  <header class="page__section-header"><h2 class="page__section-title">${esc(g.title)} <span class="badge badge--soft">${g.slugs.length}</span></h2></header>
  <div class="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 mt-3">
    ${g.slugs.map((slug) => {
      const c = data.components[slug];
      const n = c.sections.reduce((a, s) => a + (s.examples?.length || 0), 0);
      return `<a class="card card--link component-card" href="${slug}.html" data-name="${esc((c.title + " " + slug).toLowerCase())}">
      <div class="card__body">
        <div class="card__heading"><span class="card__title">${esc(c.title)}</span><span class="badge badge--soft">${n} demo</span></div>
        <p class="card__text">${esc(c.lead || "")}</p>
      </div>
    </a>`;
    }).join("\n    ")}
  </div>
</section>`).join("\n");

write("components/index.html", `${head("../", { title: "Components — Stisla MCP", desc: "Live preview of every Stisla v3 component and form." })}
<body class="min-h-screen">
${siteNav("../", "components")}
<main class="page max-w-6xl mx-auto p-4 sm:p-6">
  <header class="page__header">
    <div class="page__headline">
      <h1 class="page__title">Stisla components — live preview</h1>
      <p class="page__description">${componentIndex.length} components · ${demoCount} demos rendered live with the Stisla CSS + vanilla runtime.</p>
    </div>
    <div class="page__action">
      <div class="input-group max-w-xs"><span class="input-group__text"><i data-lucide="search"></i></span><input class="input" id="component-filter" placeholder="Filter components…” aria-label="Filter components"></div>
    </div>
  </header>
  ${groupHtml}
  <p class="text-muted-foreground mt-8 text-sm">Prefer the docs-style pages? See <a class="link" href="https://stisla.dev/docs/vanilla/installation" target="_blank" rel="noopener">stisla.dev</a>.</p>
</main>
<footer class="site-footer">Stisla MCP · <a class="link" href="https://github.com/arifjsn/stisla-mcp">GitHub</a> · MIT</footer>
<script>
  var f = document.getElementById("component-filter");
  f && f.addEventListener("input", function () {
    var q = f.value.trim().toLowerCase();
    document.querySelectorAll("[data-group]").forEach(function (g) {
      var shown = 0;
      g.querySelectorAll(".component-card").forEach(function (c) { var ok = !q || c.dataset.name.includes(q); c.style.display = ok ? "" : "none"; if (ok) shown++; });
      g.style.display = shown ? "" : "none";
    });
  });
</script>
${siteScript("../")}
</body>
</html>`);

// ---------- landing ----------
const tools = [
  ["stisla_list_components", "List all Stisla components with summaries"],
  ["stisla_get_component", "Full docs for one component: variants, rules, exact HTML examples"],
  ["stisla_get_css", "CSS source for a component, rules for a class, or tokens"],
  ["stisla_get_tokens", "Design tokens + theme.css source"],
  ["stisla_get_guide", "Guides: installation, javascript, theming, styling, composition, …"],
  ["stisla_search", "Search components, docs prose, examples, classes, guides, templates"],
  ["stisla_get_install", "Install snippets: CDN/HTML, npm, React/Vue status"],
  ["stisla_list_template_files", "List the Meridian admin template files"],
  ["stisla_get_template_file", "Read one Meridian template file"],
  ["stisla_list_recipes", "List curated composition recipes"],
  ["stisla_get_recipe", "Full ready-to-use HTML for a recipe"],
  ["stisla_preview", "Render any snippet into a local live preview URL"],
];

const installSnippets = [
  ["npx (fastest)", `npx -y github:arifjsn/stisla-mcp`],
  ["OpenClaw", `openclaw mcp set stisla '{"command":"npx","args":["-y","github:arifjsn/stisla-mcp"]}'\nopenclaw mcp reload`],
  ["Codex CLI (~/.codex/config.toml)", `[mcp_servers.stisla]\ncommand = "npx"\nargs = ["-y", "github:arifjsn/stisla-mcp"]`],
  ["opencode (opencode.json)", `{"mcp":{"stisla":{"type":"local","command":["npx","-y","github:arifjsn/stisla-mcp"],"enabled":true}}}`],
];

const recipeCards = recipes.map((r) => `<div class="card" id="recipe-${esc(r.slug)}">
  <div class="card__body">
    <div class="card__heading"><span class="card__title">${esc(r.title)}</span><span class="badge badge--soft badge--primary">recipe</span></div>
    <p class="card__text">${esc(r.description)}</p>
  </div>
  <iframe class="demo-frame demo-frame--card" src="recipes/${esc(r.slug)}.html" title="${esc(r.title)}" loading="lazy"></iframe>
  <div class="card__footer flex items-center justify-between gap-2">
    <code class="text-xs">stisla_get_recipe ${esc(r.slug)}</code>
    <a class="button button--sm button--outline button--neutral" href="recipes/${esc(r.slug)}.html" target="_blank" rel="noopener">Open full <i data-lucide="external-link"></i></a>
  </div>
</div>`).join("\n");

const stat = { components: Object.keys(data.components).length, demos: data.components ? Object.values(data.components).reduce((a, c) => a + c.sections.reduce((b, s) => b + (s.examples?.length || 0), 0), 0) : 0, recipes: recipes.length, tools: tools.length };

write("index.html", `${head("", { title: "Stisla MCP — Stisla v3 for AI models", desc: "MCP server for Stisla v3: components, HTML examples, CSS rules, tokens, recipes and the Meridian admin template." })}
<body class="min-h-screen">
${siteNav("", "install")}
<main class="page max-w-6xl mx-auto p-4 sm:p-6">
  <header class="page__header">
    <div class="page__headline">
      <span class="badge badge--soft badge--primary mb-2"><i data-lucide="sparkles"></i> MCP · Stisla v3</span>
      <h1 class="page__title text-3xl sm:text-4xl">Stisla MCP</h1>
      <p class="page__description max-w-2xl">Everything an AI model needs to build with <a class="link" href="https://stisla.dev" target="_blank" rel="noopener">Stisla v3</a> — component docs, exact HTML markup, CSS rules, design tokens, composition recipes, and the Meridian admin template — served over the Model Context Protocol.</p>
    </div>
    <div class="page__action">
      <a class="button button--primary" href="components/index.html"><i data-lucide="eye"></i>Browse live previews</a>
      <a class="button button--outline button--neutral" href="https://github.com/arifjsn/stisla-mcp" target="_blank" rel="noopener"><i data-lucide="github"></i>GitHub</a>
    </div>
  </header>

  <section class="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-6">
    ${[["Components", stat.components], ["Live demos", stat.demos], ["Recipes", stat.recipes], ["MCP tools", stat.tools]].map(([k, v]) => `<div class="card"><div class="card__body"><div class="text-2xl font-bold">${v}</div><div class="text-muted-foreground text-sm">${k}</div></div></div>`).join("\n    ")}
  </section>

  <section class="page__section mt-10" id="install">
    <header class="page__section-header"><h2 class="page__section-title"><i data-lucide="download"></i> Install</h2></header>
    <div class="grid md:grid-cols-2 gap-3 mt-3">
      ${installSnippets.map(([title, code], i) => `<div class="card"><div class="card__body">
        <div class="card__heading"><span class="card__title">${esc(title)}</span><button type="button" class="button button--sm button--ghost button--neutral button--icon-only" data-copy="${i}" aria-label="Copy"><i data-lucide="copy"></i></button></div>
        <pre class="code-pre"><code id="snippet-${i}">${esc(code)}</code></pre>
      </div></div>`).join("\n      ")}
    </div>
    <p class="text-muted-foreground text-sm mt-3">Works with any MCP client over stdio. Data is bundled — no repo clone needed.</p>
  </section>

  <section class="page__section mt-10" id="tools">
    <header class="page__section-header"><h2 class="page__section-title"><i data-lucide="wrench"></i> Tools</h2></header>
    <div class="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 mt-3">
      ${tools.map(([n, d]) => `<div class="card"><div class="card__body"><code class="text-xs font-semibold">${esc(n)}</code><p class="card__text mt-1">${esc(d)}</p></div></div>`).join("\n      ")}
    </div>
  </section>

  <section class="page__section mt-10" id="recipes">
    <header class="page__section-header"><h2 class="page__section-title"><i data-lucide="layers"></i> Recipes — live preview</h2></header>
    <p class="text-muted-foreground">Composed patterns built from the official docs demos. Each one is embedded live from the bundled Stisla CSS + vanilla runtime.</p>
    <div class="grid md:grid-cols-2 gap-4 mt-3">
      ${recipeCards}
    </div>
  </section>

  <section class="page__section mt-10" id="components">
    <header class="page__section-header"><h2 class="page__section-title"><i data-lucide="layout-grid"></i> Components — live preview</h2></header>
    <p class="text-muted-foreground">${stat.components} components, ${stat.demos} demos — all rendered live with the Stisla CSS + vanilla runtime. Every component, form control and overlay from the docs.</p>
    <div class="mt-3"><a class="button button--primary" href="components/index.html"><i data-lucide="eye"></i>Open component previews</a></div>
  </section>

  <section class="page__section mt-10" id="meridian">
    <header class="page__section-header"><h2 class="page__section-title"><i data-lucide="layout-dashboard"></i> Meridian template — live preview</h2></header>
    <p class="text-muted-foreground max-w-2xl">The full Meridian admin template rendered from its Nunjucks source: 21 pages (dashboard + 4 dashboard variants, orders, products, customers, reports, settings, profile, auth, errors), extra snippets &amp; custom templates, and every Stisla component example inside the Meridian shell.</p>
    <div class="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-3">
      <div class="card"><div class="card__body">
        <div class="card__heading"><span class="card__title">Meridian pages</span><span class="badge badge--soft badge--primary">21 pages</span></div>
        <p class="card__text">Dashboard, orders, products, customers, reports, settings, profile, login, register, blank, errors.</p>
        <div class="mt-3"><a class="button button--primary" href="meridian/index.html"><i data-lucide="external-link"></i>Open Meridian preview</a></div>
      </div></div>
      <div class="card"><div class="card__body">
        <div class="card__heading"><span class="card__title">Dashboard variants</span><span class="badge badge--soft">4 dashboards</span></div>
        <p class="card__text">Analytics, e-commerce, finance and CRM dashboards with live ApexCharts.</p>
        <div class="mt-3"><a class="button button--outline button--neutral" href="meridian/dashboard-analytics.html"><i data-lucide="layout-dashboard"></i>Analytics dashboard</a></div>
      </div></div>
      <div class="card"><div class="card__body">
        <div class="card__heading"><span class="card__title">Snippets &amp; templates</span><span class="badge badge--soft">4 pages</span></div>
        <p class="card__text">Bootstrap → Stisla snippets, pricing, invoice and kanban templates — with preview and copyable code.</p>
        <div class="mt-3"><a class="button button--outline button--neutral" href="meridian/snippets.html"><i data-lucide="file-text"></i>Browse snippets</a></div>
      </div></div>
      <div class="card"><div class="card__body">
        <div class="card__heading"><span class="card__title">Stisla examples in Meridian</span><span class="badge badge--soft">${stat.components} pages</span></div>
        <p class="card__text">All ${stat.demos} component demos — forms, components, overlays — rendered one page per component inside the Meridian app shell.</p>
        <div class="mt-3"><a class="button button--outline button--neutral" href="meridian/examples.html"><i data-lucide="layout-grid"></i>Browse Meridian examples</a></div>
      </div></div>
    </div>
  </section>
</main>
<footer class="site-footer">Stisla MCP · <a class="link" href="https://github.com/arifjsn/stisla-mcp">GitHub</a> · Stisla v3 docs at <a class="link" href="https://stisla.dev">stisla.dev</a> · MIT</footer>
${siteScript("")}
</body>
</html>`);

// ---------- assets ----------
write(".nojekyll", "");
write("assets/site.css", `:root { color-scheme: light; }
[data-theme="dark"] { color-scheme: dark; }
body { margin: 0; }
.site-header { position: sticky; top: 0; z-index: 40; background: color-mix(in oklch, var(--color-background, #fff) 88%, transparent); backdrop-filter: blur(10px); border-bottom: 1px solid var(--color-border, #e5e7eb); }
.site-header .navbar { border: 0; border-radius: 0; background: transparent; }
.site-footer { max-width: 72rem; margin: 2.5rem auto 0; padding: 1.5rem 1rem 2rem; border-top: 1px solid var(--color-border, #e5e7eb); color: var(--color-muted-foreground, #6b7280); font-size: 0.875rem; text-align: center; }
.demo-block { border: 1px solid var(--color-border, #e5e7eb); border-radius: 12px; overflow: hidden; margin-top: 0.75rem; background: var(--color-surface, #fff); }
.demo-frame { display: block; width: 100%; border: 0; min-height: 96px; height: 240px; background: transparent; transition: height 180ms ease; }
.demo-frame--card { border-top: 1px solid var(--color-border, #e5e7eb); border-bottom: 1px solid var(--color-border, #e5e7eb); }
.component-card { text-decoration: none; color: inherit; transition: border-color 120ms ease, transform 120ms ease; }
.component-card:hover { border-color: var(--color-primary, #2563eb); transform: translateY(-1px); }
.code-pre { margin: 0; padding: 0.75rem 0.875rem; border-radius: 8px; background: color-mix(in oklch, var(--color-foreground, #111) 6%, transparent); font-size: 12px; line-height: 1.5; overflow-x: auto; white-space: pre; }
.code-details { margin-top: 0.5rem; font-size: 0.8rem; color: var(--color-muted-foreground, #6b7280); }
.code-details summary { cursor: pointer; user-select: none; display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; }
.code-copy { font: inherit; font-size: 11px; line-height: 1; padding: 0.3rem 0.55rem; border: 1px solid var(--color-border, #d1d5db); border-radius: 6px; background: transparent; color: inherit; cursor: pointer; }
.code-copy:hover { border-color: var(--color-primary, #2563eb); color: var(--color-primary, #2563eb); }
.code-details[open] .code-pre { margin-top: 0.5rem; }
.page__section-title { display: inline-flex; align-items: center; gap: 0.5rem; }
.page__section-title svg { width: 1.15em; height: 1.15em; }
@media (max-width: 640px) { .site-header .navbar__nav { display: none; } }
`);

write("assets/site.js", `(function () {
  var key = "stisla-mcp-theme";
  function currentTheme() { return document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light"; }
  function broadcast(theme) {
    document.querySelectorAll("iframe.demo-frame").forEach(function (f) { try { f.contentWindow.postMessage({ type: "stisla-theme", theme: theme }, "*"); } catch (e) {} });
  }
  function applyTheme(theme) {
    if (theme === "dark") document.documentElement.setAttribute("data-theme", "dark"); else document.documentElement.removeAttribute("data-theme");
    try { localStorage.setItem(key, theme); } catch (e) {}
    document.querySelectorAll("[data-theme-toggle]").forEach(function (b) {
      var icon = b.querySelector("i[data-lucide]");
      if (icon) { icon.setAttribute("data-lucide", theme === "dark" ? "sun" : "moon"); if (window.lucide && window.lucide.createIcons) window.lucide.createIcons(); }
    });
    broadcast(theme);
  }
  function init() {
    if (window.lucide && window.lucide.createIcons) window.lucide.createIcons();
    document.querySelectorAll("[data-theme-toggle]").forEach(function (b) { b.addEventListener("click", function () { applyTheme(currentTheme() === "dark" ? "light" : "dark"); }); });
    document.querySelectorAll("[data-copy]").forEach(function (b) {
      b.addEventListener("click", function () {
        var el = document.getElementById("snippet-" + b.getAttribute("data-copy"));
        if (!el) return;
        var txt = el.textContent;
        if (navigator.clipboard) navigator.clipboard.writeText(txt).then(function () { if (window.Stisla && Stisla.toast) Stisla.toast.success("Copied"); });
        else { var t = document.createElement("textarea"); t.value = txt; document.body.appendChild(t); t.select(); document.execCommand("copy"); t.remove(); }
      });
    });
    document.addEventListener("click", function (e) {
      var btn = e.target.closest("[data-copy-code]");
      if (!btn) return;
      e.preventDefault(); e.stopPropagation();
      var host = btn.closest(".code-details") || btn.parentElement;
      var code = host && host.querySelector("code");
      if (!code) return;
      var text = code.textContent;
      function done() {
        var old = btn.textContent; btn.textContent = "Copied";
        setTimeout(function () { btn.textContent = old; }, 1400);
      }
      if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(done, fallback);
      else fallback();
      function fallback() {
        var ta = document.createElement("textarea"); ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
        document.body.appendChild(ta); ta.select();
        try { document.execCommand("copy"); } catch (err) {}
        ta.remove(); done();
      }
    });
    window.addEventListener("message", function (e) {
      if (!e.data || e.data.type !== "stisla-demo-height") return;
      document.querySelectorAll("iframe.demo-frame").forEach(function (f) {
        if (f.contentWindow === e.source) { var h = Math.max(96, Math.min(Number(e.data.height) || 240, 1400)); f.style.height = h + "px"; }
      });
    });
    function requestHeights() {
      document.querySelectorAll("iframe.demo-frame").forEach(function (f) { try { f.contentWindow.postMessage({ type: "stisla-demo-height-request" }, "*"); } catch (e) {} });
    }
    document.querySelectorAll("iframe.demo-frame").forEach(function (f) {
      f.addEventListener("load", function () {
        try { f.contentWindow.postMessage({ type: "stisla-theme", theme: currentTheme() }, "*"); } catch (e) {}
        requestHeights();
      });
    });
    requestHeights();
    setTimeout(requestHeights, 1000);
    setTimeout(requestHeights, 2500);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
`);

console.log("site built ->", OUT);
console.log("components:", componentIndex.length, "| demos:", demoCount, "| recipes:", recipes.length);
console.log("files:", fs.readdirSync(OUT).join(", "));
