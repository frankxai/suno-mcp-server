import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { handleRpc, TOOLS, GENRE_STYLE_PRESETS, DOCTRINE } from "../dist/index.js";

const rpc = (method: string, params?: unknown, id = 1) =>
  handleRpc(JSON.stringify({ jsonrpc: "2.0", id, method, params }), {});

test("initialize handshake", async () => {
  const out = JSON.parse((await handleRpc(JSON.stringify({ jsonrpc: "2.0", id: 7, method: "initialize", params: {} }), {})) as string);
  assert.equal(out.id, 7);
  assert.equal(out.result.protocolVersion, "2026-07-28");
  assert.equal(out.result.serverInfo.name, "@frankxai/suno-mcp-server");
});

test("notifications return null", async () => {
  assert.equal(await handleRpc(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }), {}), null);
});

test("parse error fails closed", async () => {
  const out = JSON.parse((await handleRpc("not json", {})) as string);
  assert.equal(out.error.code, -32700);
});

test("tools/list exposes four named tools with schemas", async () => {
  const out = JSON.parse((await rpc("tools/list")) as string);
  const names = out.result.tools.map((t: any) => t.name);
  assert.deepEqual(names, ["suno_catalog", "suno_list_packets", "suno_forge_packet", "suno_prompt_doctrine"]);
  for (const t of out.result.tools) {
    assert.ok(t.description.length >= 20, t.name + " description too short");
    assert.equal(t.inputSchema.type, "object");
    assert.equal(t.inputSchema.additionalProperties, false);
    assert.ok(t.title, t.name + " missing title");
  }
});

test("unknown tool errors with -32602", async () => {
  const out = JSON.parse((await rpc("tools/call", { name: "nope", arguments: {} }, 2)) as string);
  assert.equal(out.error.code, -32602);
});

test("unknown notifications get no response", async () => {
  assert.equal(await handleRpc(JSON.stringify({ jsonrpc: "2.0", method: "notifications/message", params: {} }), {}), null);
  assert.equal(await handleRpc(JSON.stringify({ jsonrpc: "2.0", method: "resources/subscribe", params: {} }), {}), null);
});

test("initialize echoes any well-formed client revision, clamps malformed ones", async () => {
  const echo = JSON.parse((await handleRpc(JSON.stringify({ jsonrpc: "2.0", id: 9, method: "initialize", params: { protocolVersion: "2025-06-18" } }), {})) as string);
  assert.equal(echo.result.protocolVersion, "2025-06-18");
  const newer = JSON.parse((await handleRpc(JSON.stringify({ jsonrpc: "2.0", id: 10, method: "initialize", params: { protocolVersion: "2025-11-25" } }), {})) as string);
  assert.equal(newer.result.protocolVersion, "2025-11-25", "newer SDK revisions must interoperate, not be refused");
  const clamp = JSON.parse((await handleRpc(JSON.stringify({ jsonrpc: "2.0", id: 11, method: "initialize", params: { protocolVersion: "banana" } }), {})) as string);
  assert.equal(clamp.result.protocolVersion, "2026-07-28");
});

test("tools/call validates arguments against the schema with a fix hint", async () => {
  const out = JSON.parse((await rpc("tools/call", { name: "suno_forge_packet", arguments: { mode: "x" } }, 11)) as string);
  assert.equal(out.result.isError, true);
  assert.match(out.result.content[0].text, /missing required argument: moment/);
  const bad = JSON.parse((await rpc("tools/call", { name: "suno_catalog", arguments: { metric: "nope" } }, 12)) as string);
  assert.equal(bad.result.isError, true);
  assert.match(bad.result.content[0].text, /must be one of/);
});

test("unknown method errors with -32601", async () => {
  const out = JSON.parse((await rpc("resources/list")) as string);
  assert.equal(out.error.code, -32601);
});

test("doctrine tool returns measured formula with caveat and presets", async () => {
  const out = JSON.parse((await rpc("tools/call", { name: "suno_prompt_doctrine", arguments: { genre: "liquid_dnb" } }, 3)) as string);
  const result = out.result;
  assert.equal(result.isError, false);
  const sc = result.structuredContent;
  assert.match(sc.doctrine.winningFormula, /drum & bass/);
  assert.match(sc.doctrine.caveat, /correlation, not cause/);
  assert.equal(sc.presets.liquid_dnb.defaultBpm, 174);
  assert.ok(Object.keys(GENRE_STYLE_PRESETS).length >= 9);
  assert.ok(DOCTRINE.banned.includes("unleash"));
});

test("forge tool fails closed without token", async () => {
  const out = JSON.parse((await rpc("tools/call", { name: "suno_forge_packet", arguments: { mode: "full-formula empowerment anthem", moment: "test moment", playlist: "Unstoppable" } }, 4)) as string);
  assert.equal(out.result.isError, true);
  assert.match(out.result.content[0].text, /SUNO_FORGE_TOKEN/);
});

test("live: catalog tool reads the public Suno API", { skip: !process.env.SUNO_LIVE_TEST }, async () => {
  const out = JSON.parse((await rpc("tools/call", { name: "suno_catalog", arguments: { metric: "likes", limit: 5 } }, 5)) as string);
  const sc = out.result.structuredContent;
  assert.ok(sc.stats.totalClips > 900);
  assert.ok(sc.topTracks.length > 0);
  assert.ok(sc.topTracks[0].sunoUrl.startsWith("https://suno.com/song/"));
});

test("live: packet list reads the forge worker", { skip: !process.env.SUNO_LIVE_TEST }, async () => {
  const out = JSON.parse((await rpc("tools/call", { name: "suno_list_packets", arguments: { limit: 5 } }, 6)) as string);
  const sc = out.result.structuredContent;
  assert.ok(sc.totalInForge >= 40);
  assert.ok(sc.packets[0].lyrics.includes("["));
});

test("stdio transport: spawn, initialize, tools/list, exit", async () => {
  await new Promise<void>((resolve, reject) => {
    const child = spawn(process.execPath, ["dist/index.js"], { stdio: ["pipe", "pipe", "pipe"] });
    let buf = "";
    child.stdout.on("data", (d) => {
      buf += d.toString();
      if (buf.includes('"suno_prompt_doctrine"')) {
        child.stdin.end();
        resolve();
      }
    });
    child.on("error", reject);
    child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} }) + "\n");
    child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list" }) + "\n");
    setTimeout(() => { child.kill(); reject(new Error("stdio timeout, got: " + buf.slice(0, 200))); }, 15000);
  });
});

test("schema sanity: enums, bounds and required present", () => {
  const forge = TOOLS.find((t) => t.name === "suno_forge_packet")!;
  assert.equal((forge.inputSchema as any).additionalProperties, false);
  assert.deepEqual((forge.inputSchema as any).required, ["mode", "moment", "playlist"]);
  assert.equal((forge.inputSchema as any).properties.count.maximum, 5);
  const catalog = TOOLS.find((t) => t.name === "suno_catalog")!;
  const props = (catalog.inputSchema as any).properties;
  assert.deepEqual(props.metric.enum, ["likes", "plays", "recent"]);
  assert.equal(props.limit.maximum, 50);
  for (const t of TOOLS) {
    assert.ok((t as any).annotations && typeof (t as any).annotations.readOnlyHint === "boolean", t.name + " missing readOnlyHint");
    assert.equal((t as any).outputSchema.type, "object");
  }
  assert.equal(TOOLS.length, 4);
});
