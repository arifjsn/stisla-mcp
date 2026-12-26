#!/usr/bin/env node
// Extract Stisla docs/CSS/template metadata into data.json for the MCP server.
import fs from "node:fs";
import path from "node:path";

const ROOT = path.join(path.dirname(new URL(import.meta.url).pathname), "repo");
const OUT = path.join(path.dirname(new URL(import.meta.url).pathname), "data.json");
const VANILLA_DOCS = path.join(ROOT, "docs/src/routes/docs/vanilla");
const GUIDES_DOCS = path.join(ROOT, "docs/src/routes/docs");
const STYLE_SRC = path.join(ROOT, "packages/style/src");
const VANILLA_JS = path.join(ROOT, "packages/vanilla/src/components");
const TEMPLATE_DIR = path.join(ROOT, "templates/meridian/html");

const GUIDE_ONLY = new Set(["installation", "javascript", "optimization", "utilities"]);

function decode(s) {
  return s
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, " ");
}

function decodeAll(s) {
  return decode(s)
    .replace(/&rsquo;/g, "'").replace(/&lsquo;/g, "'").replace(/&ldquo;/g, '"')
    .replace(/&rdquo;/g, '"').replace(/&mdash;/g, "—").replace(/&ndash;/g, "–")
    .replace(/&hellip;/g, "…").replace(/&copy;/g, "©").replace(/&times;/g, "×")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)));
}

function cleanText(src) {
  let s = src;
  s = s.replace(/<code(?:\s[^>]*)?>([\s\S]*?)<\/code>/g, (_, c) => "`" + c.replace(/<[^>]+>/g, "").trim() + "`");
  s = s.replace(/<Link\b[^>]*>([\s\S]*?)<\/Link>/g, "$1");
  s = s.replace(/<a\b[^>]*>([\s\S]*?)<\/a>/g, "$1");
  s = s.replace(/<Demo\b[\s\S]*$/m, "");
  s = s.replace(/<Code\b[\s\S]*$/m, "");
  s = s.replace(/<[^>]+>/g, " ");
  s = s.replace(/\{"\s*"\}/g, " ");
  s = s.replace(/\{\/\*[\s\S]*?\*\/\}/g, " ");
  s = s.replace(/\{[^}]*\}/g, " "); // leftover JSX expressions like {name}
  s = decodeAll(s);
  s = s.replace(/\s+/g, " ").trim();
  return s;
}

// scan a JS template literal starting at the opening backtick index
function scanTemplate(src, start) {
  let i = start + 1;
  let out = "";
  while (i < src.length) {
    const ch = src[i];
    if (ch === "\\") { out += src[i + 1] ?? ""; i += 2; continue; }
    if (ch === "`") return { value: out, end: i + 1 };
    out += ch;
    i++;
  }
  return { value: out, end: i };
}

function extractDemos(src) {
  const demos = [];
  let idx = 0;
  while ((idx = src.indexOf("<Demo", idx)) !== -1) {
    const m = src.slice(idx, idx + 400).match(/html=\{/);
    if (!m) { idx += 5; continue; }
    const bt = idx + m.index + m[0].length;
    if (src[bt] !== "`") { idx = bt; continue; }
    const t = scanTemplate(src, bt);
    demos.push(t.value.trim());
    idx = t.end;
  }
  return demos;
}

function extractCodes(src) {
  const codes = [];
  let idx = 0;
  while ((idx = src.indexOf("<Code", idx)) !== -1) {
    const chunk = src.slice(idx, idx + 600);
    const m = chunk.match(/code=\{/);
    if (!m) { idx += 5; continue; }
    const bt = idx + m.index + m[0].length;
    if (src[bt] !== "`") { idx = bt; continue; }
    const t = scanTemplate(src, bt);
    const head = src.slice(idx, bt);
    const lang = (head.match(/lang=["']([^"']+)["']/) || [])[1] || null;
    const title = (head.match(/title=["']([^"']+)["']/) || [])[1] || null;
    codes.push({ title, lang, code: t.value.trim() });
    idx = t.end;
  }
  return codes;
}

function parseDoc(src) {
  const title = cleanText((src.match(/<h1[^>]*>([\s\S]*?)<\/h1>/) || [])[1] || "");
  const lead = cleanText((src.match(/<p className="lead">([\s\S]*?)<\/p>/) || [])[1] || "");
  const sections = [];
  const secRe = /<section>([\s\S]*?)<\/section>/g;
  let m;
  while ((m = secRe.exec(src))) {
    const body = m[1];
    const h2 = cleanText((body.match(/<h2[^>]*>([\s\S]*?)<\/h2>/) || [])[1] || "");
    const afterH2 = body.replace(/<h2[^>]*>[\s\S]*?<\/h2>/, "");
    const demos = extractDemos(afterH2);
    const codes = extractCodes(afterH2);
    // strip demos & code blocks using scanner so prose doesn't keep their guts
    let proseSrc = stripBlocks(afterH2, "<Demo", "/>");
    proseSrc = stripBlocks(proseSrc, "<Code", "/>");
    const prose = cleanText(proseSrc);
    sections.push({ title: h2, prose, examples: demos, code: codes });
  }
  return { title, lead, sections };
}

// remove a JSX self-closing block starting with tag; respects backtick literals so "/>" inside examples won't cut
function stripBlocks(src, tag, _end) {
  let out = "";
  let i = 0;
  while (true) {
    const j = src.indexOf(tag, i);
    if (j === -1) { out += src.slice(i); break; }
    out += src.slice(i, j);
    let k = j + tag.length;
    while (k < src.length) {
      if (src[k] === "`") { k = scanTemplate(src, k).end; continue; }
      if (src[k] === "/" && src[k + 1] === ">") { k += 2; break; }
      k++;
    }
    i = k;
  }
  return out;
}

function readDocsDir(dir, filter) {
  const out = {};
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith(".tsx"))) {
    const slug = f.slice(0, -4);
    if (filter && !filter(slug)) continue;
    const src = fs.readFileSync(path.join(dir, f), "utf8");
    out[slug] = parseDoc(src);
  }
  return out;
}

// ---------- components ----------
const allVanilla = readDocsDir(VANILLA_DOCS);
const components = {};
const guides = {};
for (const [slug, doc] of Object.entries(allVanilla)) {
  if (GUIDE_ONLY.has(slug)) guides[slug] = { ...doc, source: `docs/src/routes/docs/vanilla/${slug}.tsx` };
  else components[slug] = doc;
}
// non-vanilla docs as extra guides
for (const f of fs.readdirSync(GUIDES_DOCS).filter((x) => x.endsWith(".tsx") && x !== "route.tsx")) {
  const slug = "guide:" + f.slice(0, -4);
  const src = fs.readFileSync(path.join(GUIDES_DOCS, f), "utf8");
  guides[slug] = { ...parseDoc(src), source: `docs/src/routes/docs/${f}` };
}
// docs-level guides listed as directories? docs/react + docs/vanilla meta handled above.

// classes used in docs examples + class tokens from prose
for (const [slug, doc] of Object.entries(components)) {
  const used = new Set();
  const scan = (html) => {
    for (const m of html.matchAll(/class="([^"]*)"/g)) m[1].split(/\s+/).forEach((c) => c && used.add(c));
  };
  doc.sections.forEach((s) => s.examples.forEach(scan));
  doc.classesUsed = [...used].sort();
}

// ---------- CSS ----------
function walk(dir, base = dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p, base));
    else out.push(path.relative(base, p));
  }
  return out;
}

const styleFiles = walk(STYLE_SRC).filter((p) => p.endsWith(".css"));
const componentCss = {};
const classIndex = {};
for (const rel of styleFiles) {
  const css = fs.readFileSync(path.join(STYLE_SRC, rel), "utf8");
  const comp = rel.includes("/") ? rel.split("/")[0] : rel.replace(/\.css$/, "");
  if (rel === "theme.css" || rel === "components.css") continue;
  (componentCss[comp] ||= []).push({ file: `packages/style/src/${rel}`, css });
  // class names in selectors
  const stripped = css.replace(/\/\*[\s\S]*?\*\//g, "");
  for (const m of stripped.matchAll(/\.(-?[a-zA-Z_][\w-]*)/g)) {
    const cls = m[1];
    if (!cls.startsWith("badge")) {
      // keep all
    }
    (classIndex[cls] ||= new Set()).add(comp);
  }
}
const classes = {};
for (const [c, set] of Object.entries(classIndex)) classes[c] = [...set].sort();

const themeCss = fs.readFileSync(path.join(STYLE_SRC, "theme.css"), "utf8");
const componentsCss = fs.readFileSync(path.join(STYLE_SRC, "components.css"), "utf8");

// ---------- vanilla JS runtime ----------
const jsRuntime = {};
for (const f of fs.readdirSync(VANILLA_JS).filter((x) => x.endsWith(".js"))) {
  const name = f.slice(0, -3);
  const code = fs.readFileSync(path.join(VANILLA_JS, f), "utf8");
  const attrs = [...new Set([...code.matchAll(/data-stisla-[a-z-]+/g)].map((m) => m[0]))].sort();
  jsRuntime[name] = { file: `packages/vanilla/src/components/${f}`, dataAttrs: attrs, code };
}
// core runtime files
const jsCore = {};
for (const f of ["index.js", "core/init.js"]) {
  const p = path.join(ROOT, "packages/vanilla/src", f);
  if (fs.existsSync(p)) jsCore[f] = fs.readFileSync(p, "utf8");
}

// ---------- template files ----------
const templateFiles = walk(TEMPLATE_DIR).map((rel) => {
  const st = fs.statSync(path.join(TEMPLATE_DIR, rel));
  return { path: rel, size: st.size };
});
const templateReadme = fs.existsSync(path.join(TEMPLATE_DIR, "README.md"))
  ? fs.readFileSync(path.join(TEMPLATE_DIR, "README.md"), "utf8") : "";

// ---------- package READMEs + install info ----------
const readmes = {};
for (const p of ["README.md", "packages/css/README.md", "packages/style/README.md", "packages/vanilla/README.md", "packages/react/README.md", "packages/vue/README.md"]) {
  const fp = path.join(ROOT, p);
  if (fs.existsSync(fp)) readmes[p] = fs.readFileSync(fp, "utf8").slice(0, 8000);
}

const data = {
  generatedAt: new Date().toISOString(),
  repo: "https://github.com/arifjsn/stisla",
  docsSite: "https://stisla.dev",
  components,
  guides,
  classes,
  componentCss,
  themeCss,
  componentsCss,
  jsRuntime,
  jsCore,
  templateFiles,
  templateReadme,
  templateRoot: "templates/meridian/html",
  readmes,
};
fs.writeFileSync(OUT, JSON.stringify(data));
console.log("components:", Object.keys(components).length);
console.log("guides:", Object.keys(guides).join(", "));
console.log("classes:", Object.keys(classes).length, "css components:", Object.keys(componentCss).length);
console.log("jsRuntime:", Object.keys(jsRuntime).length, "templateFiles:", templateFiles.length);
console.log("size MB:", (fs.statSync(OUT).size / 1048576).toFixed(2));
