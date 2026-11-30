<div align="center">

# Suno MCP Server

**Real, keyless Suno intelligence for any coding agent.**

Live catalog stats · doctrine-forged packet arsenal · packet forging via Cloudflare Workers AI · the measured songcraft doctrine

</div>

---

## Why

Most Suno tooling asks for an API key against a third-party proxy and then writes prompts from
vibes. This server reads what is actually true — a live Suno profile's measured winners, and a
packet arsenal forged from a 984-track evidence base — with **no credentials for any read**, and
one env var for forging.

```
You: "What actually works on my Suno account, then write me a song in that lane"
→ suno_catalog (measured winners) + suno_prompt_doctrine (the formula, with its caveat)
→ suno_forge_packet (a complete Custom Mode packet: title, style, excludes, tagged lyrics)
→ paste into Suno → taste gate → Create
```

## Tools

| Tool | Credentials | What it does |
|------|-------------|--------------|
| `suno_catalog` | none | Live public-profile stats (clips, plays, likes, followers) + top tracks by likes/plays/recency |
| `suno_list_packets` | none | The doctrine-forged packet arsenal from the [suno-packet-forge](https://suno-packet-forge.frankxai.workers.dev/health) Cloudflare Worker, filterable by playlist |
| `suno_forge_packet` | `SUNO_FORGE_TOKEN` | Forges up to 5 new doctrine-compliant packets per call via Workers AI; each is validated and stored |
| `suno_prompt_doctrine` | none | The measured songcraft doctrine (formula, caveat, lyric rules, banned clichés, model strategy) + 9 genre presets |

## Install

```bash
# stdio (default transport)
npx @frankxai/suno-mcp-server
```

Claude Code:

```bash
claude mcp add suno -- npx @frankxai/suno-mcp-server
```

Codex (`~/.codex/config.toml`):

```toml
[mcp_servers.suno]
command = "npx"
args = ["-y", "@frankxai/suno-mcp-server"]
```

OpenCode / any stdio MCP client: point the server command at `npx @frankxai/suno-mcp-server`.

Streamable HTTP (stateless POST /mcp; **always requires `SUNO_MCP_TOKEN`, even on loopback** — it gates
local callers and blocks cross-origin POSTs; requests with an `Origin` header are refused, non-JSON
content types get `415`, non-POST gets `405`, oversized payloads get `413`):

```bash
SUNO_MCP_TOKEN=$(openssl rand -hex 16) npx @frankxai/suno-mcp-server --http --port 7318
curl -X POST http://127.0.0.1:7318/mcp \
  -H "authorization: Bearer $SUNO_MCP_TOKEN" \
  -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
```

## Worked example

```bash
# 1. ground in the measured winners
→ tools/call suno_catalog {"handle":"frankx","metric":"likes","limit":10}
# 2. pull two ready packets for tonight's session
→ tools/call suno_list_packets {"limit":2,"playlist":"Unstoppable"}
# 3. forge something new in a departure mode
→ tools/call suno_forge_packet {"mode":"departure: german-language poetic pop-rock ballad",
    "moment":"Abschied am Bahnsteig","playlist":"German Poets","language":"German","count":1}
```

## Security model

- Reads use public, unauthenticated APIs and the read-only arsenal endpoint. Nothing leaves the
  machine except those calls.
- `suno_forge_packet` needs `SUNO_FORGE_TOKEN` (the forge Worker's bearer token). Never commit it;
  env only. Rotate with `wrangler secret put FORGE_TOKEN --name suno-packet-forge`.
- HTTP transport always requires `SUNO_MCP_TOKEN` (any random string), refuses cross-origin
  requests, requires JSON content types, and binds `127.0.0.1` by default. Without the token it
  refuses to start — a local process or browser page cannot spend your forge credits.
- Upstream fetches are timeout-bounded (15 s) and size-capped (1 MB). Upstream titles, tags and
  packet text are untrusted source content; the catalog tool says so in every response.
- Zero runtime dependencies (supply chain = npm, typescript, and nothing else at run time).

## Status

v0.2.0 — four live tools, stdio + stateless HTTP transports, contract tests incl. spawn test.
The `suno_generate`/`extend`/`remix` tools from the 0.1 README were never real (they proxied a
third-party key nobody has); they are gone. Browser-driven generation on a logged-in Suno
session lives in the [agentic-music-producer-os](https://github.com/frankxai/agentic-music-producer-os)
profile instead — the right place, because credit spend belongs to an operator-gated lane.

## License

MIT
