// headless Chrome を うごかす小さな道具。 node cdp.mjs <url> <script.js> [out.json]
//  script.js の さいごの 式の 値（文字）を 出す。
import { spawn } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
const [url, script, outFile, w = "1366", h = "768"] = process.argv.slice(2);
const chrome = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const port = 9400 + Math.floor(Math.random() * 400);
const prof = process.env.TEMP + "/cdp-prof-" + port;
const p = spawn(chrome, ["--headless=new", `--remote-debugging-port=${port}`, "--user-data-dir=" + prof, "--mute-audio", "--allow-file-access-from-files", "about:blank"]);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let tabs; for (let i = 0; i < 40; i++) { await sleep(250); try { tabs = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); break; } catch (e) {} }
const ws = new WebSocket(tabs.find((t) => t.type === "page").webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0; const pend = {}; const logs = [];
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pend[d.id]) { pend[d.id](d); delete pend[d.id]; } if (d.method === "Runtime.exceptionThrown") logs.push("EXC " + JSON.stringify(d.params.exceptionDetails).slice(0, 400)); if (d.method === "Runtime.consoleAPICalled" && d.params.type === "error") logs.push("ERR " + JSON.stringify(d.params.args).slice(0, 300)); };
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend[i] = r; ws.send(JSON.stringify({ id: i, method, params })); });
globalThis.ev = async (expr) => { const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 800)); return r.result.result.value; };
globalThis.shot = async (name) => { const r = await send("Page.captureScreenshot", { format: "png" }); writeFileSync(name, Buffer.from(r.result.data, "base64")); };
globalThis.size = (W, H) => send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 1, mobile: W < 768 });
globalThis.sleep = sleep;
await send("Page.enable"); await send("Runtime.enable");
await size(+w, +h);
await send("Page.navigate", { url }); await sleep(3500);
try {
  const code = readFileSync(script, "utf8");
  if (script.endsWith(".mjs")) { const m = await import("file:///" + script.replace(/\\/g, "/")); const v = await m.default(); if (outFile) writeFileSync(outFile, String(v)); else console.log(v); }
  else { const v = await ev(code); if (outFile) writeFileSync(outFile, v); else console.log(v); }
} catch (e) { console.log("ERROR", e.message); }
if (logs.length) console.log(logs.join("\n"));
ws.close(); p.kill();
