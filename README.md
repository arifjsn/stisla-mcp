# stisla-mcp

MCP server for [Stisla v3](https://stisla.dev) — component docs, copy-paste HTML markup, CSS rules, design tokens, guides, and the Meridian admin template, exposed to AI models over stdio.

Built for **vanilla Stisla** (`@stisla/css` + `@stisla/vanilla`): plain BEM classes (`.button .button--primary`, `.badge .badge--soft`) and `data-stisla-*` attributes for interactive components.

## Install

### Via npx from GitHub (no clone needed)

```sh
npx -y github:arifjsn/stisla-mcp
```

### Clone

```sh
git clone https://github.com/arifjsn/stisla-mcp.git
cd stisla-mcp
npm install
node server.mjs
```

### npm (once published)

```sh
npm install -g stisla-mcp
# or: npx -y stisla-mcp
```

## Configure your AI client

The server speaks MCP over **stdio**.

### OpenClaw

```sh
openclaw mcp set stisla '{"command":"npx","args":["-y","github:arifjsn/stisla-mcp"]}'
openclaw mcp reload
```

### Claude Desktop / generic MCP JSON

```json
{
  "mcpServers": {
    "stisla": {
      "command": "npx",
      "args": ["-y", "github:arifjsn/stisla-mcp"]
    }
  }
}
```

After npm publish, replace args with `["-y", "stisla-mcp"]`.

### Codex CLI (`~/.codex/config.toml`)

```toml
[mcp_servers.stisla]
command = "npx"
args = ["-y", "github:arifjsn/stisla-mcp"]
```

### opencode (`opencode.json`)

```json
{
  "mcp": {
    "stisla": {
      "type": "local",
      "command": ["npx", "-y", "github:arifjsn/stisla-mcp"],
      "enabled": true
    }
  }
}
```

## Tools

| Tool | What it does |
|---|---|
| `stisla_list_components` | List components with short summaries (optional keyword filter) |
| `stisla_get_component` | Full docs for one component: variants, prose rules, exact HTML examples, classes, optional CSS/JS source |
| `stisla_get_css` | CSS source for a component, rules for a class (`.badge--soft`), or `tokens` |
| `stisla_get_tokens` | Design tokens + `theme.css` source |
| `stisla_get_guide` | Guides: `installation`, `javascript`, `styling`, `theming`, `composition`, `utilities`, `optimization`, `introduction`, `architecture`, `specification`, ... |
| `stisla_search` | Search components, docs prose, examples, CSS classes, guides, template files |
| `stisla_get_install` | Install snippets: CDN/HTML, npm, React/Vue package status |
| `stisla_list_template_files` | Files in the Meridian admin template (pages, partials, layouts, assets) |
| `stisla_get_template_file` | Read one Meridian template file |

Suggested flow for an AI agent: `stisla_search` / `stisla_list_components` → `stisla_get_component` → `stisla_get_css` / `stisla_get_tokens` → `stisla_get_guide`.

## Data

- `data.json` — prebuilt from the docs at `github.com/arifjsn/stisla` (components, guides, CSS classes, tokens, vanilla runtime, template file index).
- `repo/` — snapshot of the Stisla repo (docs sources, CSS/JS packages, Meridian template).
- Refresh data: `sh sync.sh` (pulls the repo + rebuilds `data.json`).

## Notes

- `@stisla/react` is private/example-only and `@stisla/vue` is a placeholder — the MCP recommends `@stisla/css` + `@stisla/vanilla` for real apps.
- The Meridian template files are read from `repo/templates/meridian/html`.

## License & attribution

MIT. Bundled Stisla source and Meridian template are from [`stisla/stisla`](https://github.com/stisla/stisla) / [`arifjsn/stisla`](https://github.com/arifjsn/stisla) (MIT, see `LICENSE`).
