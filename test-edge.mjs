import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
const transport = new StdioClientTransport({ command: "node", args: [new URL("./server.mjs", import.meta.url).pathname] });
const client = new Client({ name: "test", version: "1.0.0" });
await client.connect(transport);
const calls = [
  ["stisla_get_css", { target: "badge--soft" }],
  ["stisla_get_css", { target: ".button--primary" }],
  ["stisla_get_css", { target: "badge" }],
  ["stisla_get_component", { name: "button group" }],
  ["stisla_get_component", { name: "modal" }],
  ["stisla_get_component", { name: "nope" }],
  ["stisla_get_template_file", { path: "../../../../etc/passwd" }],
  ["stisla_get_template_file", { path: "pages/nope.njk" }],
  ["stisla_get_guide", { name: "theming" }],
  ["stisla_get_component", { name: "dialog", include_js: true }],
];
for (const [name, args] of calls) {
  const r = await client.callTool({ name, arguments: args });
  const t = r.content?.[0]?.text || "";
  console.log(`\n=== ${name} ${JSON.stringify(args)} [${t.length}] err=${!!r.isError}\n` + t.slice(0, 260).replace(/\n/g, " | "));
}
await client.close();
