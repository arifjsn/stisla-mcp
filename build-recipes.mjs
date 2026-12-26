#!/usr/bin/env node
// Build recipes.json — curated composition patterns assembled from the official Stisla docs demos.
import fs from "node:fs";
import path from "node:path";

const DIR = path.dirname(new URL(import.meta.url).pathname);
const data = JSON.parse(fs.readFileSync(path.join(DIR, "data.json"), "utf8"));

function ex(slug, section, idx = 0) {
  const comp = data.components[slug];
  if (!comp) throw new Error(`missing component ${slug}`);
  const sec = comp.sections.find((s) => s.title === section);
  if (!sec || !sec.examples?.[idx]) throw new Error(`missing example ${slug} / ${section} / ${idx}`);
  return sec.examples[idx].trim();
}

function replaceOnce(src, from, to) {
  if (!src.includes(from)) throw new Error(`pattern not found: ${from.slice(0, 60)}`);
  return src.replace(from, to);
}

const sidebar = replaceOnce(ex("sidebar", "With header and footer"), 'class="sidebar w-64 h-88"', 'class="sidebar hidden md:flex w-64 h-screen shrink-0"');
const navbar = ex("navbar", "Responsive fold");
const page = ex("page", "Putting it together");

const tableRowActions = ex("table", "Row actions").replace('table class="table table--hover table--align-middle"', 'table class="table table--hover table--align-middle w-full"');
const pagination = ex("pagination", "Basic");

const fieldEmail = ex("field", "Basic");
const fieldName = `<div class="field">
  <label for="dlg-customer-name" class="field__label">Full name</label>
  <input class="input" id="dlg-customer-name" name="name" placeholder="Jane Cooper" required />
</div>`;
const fieldRole = replaceOnce(ex("select", "Basic"), 'class="field max-w-96"', 'class="field"')
  .replace('id="basicSelect"', 'id="dlg-customer-role"')
  .replace('for="basicSelect"', 'for="dlg-customer-role"')
  .replace('Country</label>', 'Role</label>')
  .replace(/>Pick one</, '>Choose a role<')
  .replace(/>Indonesia</, '>Admin<')
  .replace(/>Malaysia</, '>Editor<')
  .replace(/>Singapore</, '>Viewer<')
  .replace(/\n    <option value="th">Thailand<\/option>/, "");
const fieldNotes = replaceOnce(ex("textarea", "Basic"), 'class="field max-w-96"', 'class="field"')
  .replace(/id="basicTextarea"/g, 'id="dlg-customer-notes"')
  .replace('for="basicTextarea"', 'for="dlg-customer-notes"');
const fieldEmailDialog = fieldEmail.replace('class="field max-w-96"', 'class="field"')
  .replace(/fieldBasicEmail/g, "dlg-customer-email")
  .replace(/>Email</, ">Email address<");

const recipes = [
  {
    slug: "app-shell",
    title: "App shell — sidebar + navbar + page",
    description: "Responsive admin shell: sidebar (desktop) with header/footer, foldable navbar, and a Stisla page header with content sections.",
    components: ["sidebar", "navbar", "page", "button"],
    notes: [
      "Uses Tailwind utility classes (flex, min-h-screen, p-6, md:flex, …) like the official docs demos — preview includes Tailwind; in a plain @stisla/css page either add Tailwind or replace those utilities with your own layout CSS.",
      "Navbar fold on mobile uses the @stisla/vanilla runtime (data-stisla-navbar + navbar__toggle).",
    ],
    html: `<div class="flex min-h-screen">
  ${sidebar}
  <div class="flex min-w-0 flex-1 flex-col">
    ${navbar}
    <main class="flex-1 p-6">
      ${page}
    </main>
  </div>
</div>`,
  },
  {
    slug: "table-with-actions",
    title: "Table in a card with row actions and pagination",
    description: "Card-wrapped table: small primary action in the header, status badges, right-aligned icon-only ghost row actions (copy/delete), and pagination in the footer.",
    components: ["card", "table", "badge", "button", "pagination"],
    notes: [
      "Row actions follow the Stisla pattern: last cell text-end, buttons button button--sm button--ghost button--icon-only, aria-label on every icon button.",
      "Icons are Lucide via data-lucide attributes (runtime renders them).",
    ],
    html: `<div class="card w-full">
  <div class="card__header card__header--alt">
    API keys
    <button type="button" class="button button--sm button--primary ms-auto"><i data-lucide="plus"></i>Create key</button>
  </div>
  <div class="table-responsive">
    ${tableRowActions}
  </div>
  <div class="card__footer flex flex-wrap items-center justify-between gap-2">
    <span class="text-sm text-muted-foreground">2 of 2 keys</span>
    ${pagination}
  </div>
</div>`,
  },
  {
    slug: "form-in-dialog",
    title: "Form inside a dialog",
    description: "Modal form pattern: trigger button, scrollable dialog with header/body/footer, Stisla field controls (input, select, textarea), Cancel ghost + primary Save.",
    components: ["dialog", "field", "input", "select", "textarea", "button"],
    notes: [
      "The dialog opens via data-stisla-dialog-trigger and dismisses via data-stisla-dialog-dismiss (runtime auto-init).",
      "Keep one field wrapper (.field) per control; labels use matching for/id and errors/help use field__description / field__error.",
    ],
    html: `<button type="button" class="button button--primary" data-stisla-dialog-trigger="dlg-customer"><i data-lucide="plus"></i>Add customer</button>

<div class="dialog" id="dlg-customer" data-stisla-dialog aria-labelledby="dlg-customer-label">
  <div class="dialog__backdrop" data-stisla-dialog-dismiss></div>
  <div class="dialog__panel dialog__panel--scrollable">
    <div class="dialog__content">
      <button class="dialog__close" data-stisla-dialog-dismiss aria-label="Close"><i data-lucide="x"></i></button>
      <div class="dialog__header">
        <h2 class="dialog__title" id="dlg-customer-label">Add customer</h2>
      </div>
      <form id="dlg-customer-form">
        <div class="dialog__body flex flex-col gap-4">
          ${fieldName}
          ${fieldEmailDialog}
          ${fieldRole}
          ${fieldNotes}
        </div>
        <div class="dialog__footer">
          <button type="button" class="button button--ghost button--neutral" data-stisla-dialog-dismiss>Cancel</button>
          <button type="submit" class="button button--primary">Save customer</button>
        </div>
      </form>
    </div>
  </div>
</div>`,
  },
  {
    slug: "confirm-delete",
    title: "Delete confirmation (alertdialog)",
    description: "Stisla confirmation dialog for destructive actions: small alertdialog, danger icon-box, centered title/description, Cancel + danger Delete.",
    components: ["dialog", "icon-box", "button"],
    notes: [
      "role=\"alertdialog\" + aria-labelledby/aria-describedby; data-stisla-dialog-dismiss on both backdrop and Cancel.",
      "This is the Stisla replacement for SweetAlert confirm modals.",
    ],
    html: ex("dialog", "Confirmation"),
  },
  {
    slug: "toast-feedback",
    title: "Toast feedback",
    description: "Trigger Stisla toasts from buttons (title/description, success/error shortcuts, action, promise) plus static intent examples.",
    components: ["toast", "button"],
    notes: [
      "Runtime API: Stisla.toast({ title, description, action }), Stisla.toast.success/error/warning/info, Stisla.toast.promise(promise, {...}).",
      "Static .toast markup with data-state=\"open\" is for demos/SSR; normally you only call Stisla.toast / new Stisla.Toast.",
    ],
    html: `<div class="flex flex-wrap items-center gap-2">
${ex("toast", "Triggering")}
</div>

<div class="mt-6 flex flex-col gap-3">
${ex("toast", "Intents")}
</div>`,
  },
  {
    slug: "empty-state",
    title: "Empty state with actions",
    description: "Empty-state block with media icon, title, description, and primary/outline action buttons.",
    components: ["empty-state", "button"],
    notes: ["Place inside a card body or page section when a list/table has no rows."],
    html: ex("empty-state", "With actions"),
  },
];

// sanity: every Stisla-looking class must exist in the extracted CSS class index
const unknown = new Set();
for (const r of recipes) {
  for (const m of r.html.matchAll(/class="([^"]*)"/g)) {
    for (const cls of m[1].split(/\s+/)) {
      if (!cls || cls.includes("{{")) continue;
      if (!data.classes[cls]) unknown.add(cls);
    }
  }
}
console.log("recipes:", recipes.length, "| non-Stisla (utility) classes sample:", [...unknown].slice(0, 25).join(", "), "| count", unknown.size);
fs.writeFileSync(path.join(DIR, "recipes.json"), JSON.stringify(recipes, null, 2));
console.log("wrote recipes.json", fs.statSync(path.join(DIR, "recipes.json")).size, "bytes");
