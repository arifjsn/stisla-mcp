import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
const transport = new StdioClientTransport({ command: "node", args: [new URL("./server.mjs", import.meta.url).pathname] });
const client = new Client({ name: "test", version: "1.0.0" });
await client.connect(transport);
const tools = await client.listTools();
console.log("TOOLS:", tools.tools.map(t => t.name).join(", "));
const calls = [
  ["stisla_list_components", { query: "badge" }],
  ["stisla_get_component", { name: "badge" }],
  ["stisla_get_css", { target: "badge--soft" }],
  ["stisla_get_tokens", {}],
  ["stisla_get_guide", { name: "installation" }],
  ["stisla_search", { query: "badge soft" }],
  ["stisla_get_install", { flavor: "html" }],
  ["stisla_list_template_files", { prefix: "pages/" }],
  ["stisla_get_template_file", { path: "pages/login.njk" }],
];
for (const [name, args] of calls) {
  const r = await client.callTool({ name, arguments: args });
  const t = r.content?.[0]?.text || "";
  console.log(`\n=== ${name} ${JSON.stringify(args)} [${t.length} chars] err=${!!r.isError}`);
  console.log(t.slice(0, 320).replace(/\n/g, " | "));
}
await client.close();
