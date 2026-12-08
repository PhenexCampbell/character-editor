// 人物编辑器后端：静态页 + 一个出图接口
// 跑：<node> server.mjs   （默认 3211）
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
// WorkBuddy 客户端模块由插件提供，路径可用 WORKBUDDY_CLIENT_LIB 覆盖；缺省时只有 gateway/doubao 通道可用
const WB_CLIENT_LIB = process.env.WORKBUDDY_CLIENT_LIB || "C:/Users/Phenex/.dsh/profiles/desktop/node_modules/dsh-connect-workbuddy/lib/host-heartbeat-rywAETQM.js";
let WorkBuddyUpstreamClient = null;
try { ({ rt: WorkBuddyUpstreamClient } = await import(pathToFileURL(WB_CLIENT_LIB).href)); } catch {}
import { buildPrompt, randomCharacter, checkOne } from "./lib/build-character.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = HERE;
const OUT = path.join(HERE, "out");
const PREV = path.join(HERE, "previews");
const PY = process.env.PYTHON || "python";
const WM = path.join(HERE, "lib", "_wm_wb.py");

// 立绘身高归一化：按年龄把人物缩放到固定像素高（纯白底立绘才做）
const NORM = path.join(HERE, "lib", "_norm.py");
const AGE_CM = { 9:128, 10:133, 11:137, 12:140, 13:145, 14:149, 15:152, 16:155, 17:158, 18:160, 19:162, 20:164 };
function normHeightPx(age) {
  const cm = AGE_CM[Number(age)] ?? 150;
  return Math.min(1344, Math.round(1400 * cm / 164));
}
function normalizeOut(fin, params) {
  if (params.scene && params.scene !== "none") return;
  const r = spawnSync(PY, [NORM, fin, String(normHeightPx(params.age))], { encoding: "utf8" });
  if (r.status !== 0) console.error("身高归一化失败:", (r.stderr || r.stdout || "").slice(0, 200));
}
const VAULT = process.env.WORKBUDDY_VAULT || "C:/Users/Phenex/.dsh/workbuddy-vault/cn";
const TPL = path.join(ROOT, "_templates.json");
const PORT = Number(process.env.PORT ?? 3211);

fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(PREV, { recursive: true });

const MIME = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8",
  ".png": "image/png", ".webp": "image/webp", ".ico": "image/x-icon",
};

function loadAccounts() {
  const out = [];
  let files = [];
  try { files = fs.readdirSync(VAULT); } catch { return out; }
  for (const f of files) {
    if (!f.endsWith(".json") || f.startsWith(".")) continue;
    let raw;
    try { raw = JSON.parse(fs.readFileSync(path.join(VAULT, f), "utf8")); } catch { continue; }
    const a = raw.auth, acc = raw.account || {};
    if (!a || typeof a.accessToken !== "string" || !a.accessToken) continue;
    const exp = typeof a.expiresAt === "number" ? (a.expiresAt > 1e12 ? a.expiresAt : a.expiresAt * 1000) : 0;
    if (exp > 0 && exp < Date.now()) continue;
    out.push({
      cred: { accessToken: a.accessToken, refreshToken: a.refreshToken ?? "", expiresAtMs: exp, domain: a.domain ?? "", uid: acc.uid ?? "", nickname: acc.nickname ?? "", uin: acc.uin ?? "", source: "desktop", filePath: path.join(VAULT, f) },
      nickname: acc.nickname ?? "?",
    });
  }
  return out;
}

let accounts = loadAccounts();
let accIdx = 0;
const client = WorkBuddyUpstreamClient
  ? new WorkBuddyUpstreamClient(undefined, {}, {})
  : { generateImage: async () => { throw new Error("未配置 WorkBuddy 客户端模块（WORKBUDDY_CLIENT_LIB），请改用 channel=gateway 或 doubao"); } };

// ---- 豆包 Seedream 渠道（走 dsh-connect-doubao 的网页登录态，0 积分）----
const DOUBAO_LIB = process.env.DOUBAO_CLIENT_LIB || "C:/Users/Phenex/.dsh/profiles/desktop/node_modules/dsh-connect-doubao/lib";
let doubaoMod = null;
async function getDoubaoMod() {
  if (doubaoMod) return doubaoMod;
  let file = null;
  try { file = fs.readdirSync(DOUBAO_LIB).find((n) => /^doubao-quota-.*\.js$/.test(n)); } catch {}
  if (!file) throw new Error("找不到豆包插件模块（dsh-connect-doubao）");
  doubaoMod = await import(pathToFileURL(path.join(DOUBAO_LIB, file)).href);
  if (typeof doubaoMod.k !== "function") throw new Error("豆包模块没有可用的 chat 导出");
  return doubaoMod;
}
// 豆包是多份网页登录态（浏览器 profile），一份额度用完/被风控就换下一份
const DOUBAO_PROFILE_DIRS = (process.env.DOUBAO_PROFILE_DIRS || "C:/Users/Phenex/.dsh/doubao-browser-profile")
  .split(";").map((s) => s.trim()).filter(Boolean);
let doubaoIdx = 0;
function doubaoProfiles() {
  const list = DOUBAO_PROFILE_DIRS.filter((d) => fs.existsSync(path.join(d, "Default", "Network", "Cookies")));
  return list.length ? list : [null];
}
async function doubaoChat(prompt) {
  const mod = await getDoubaoMod();
  const setProf = mod.Et;
  const profiles = doubaoProfiles();
  const errs = [];
  for (let n = 0; n < profiles.length; n++) {
    const i = (doubaoIdx + n) % profiles.length;
    const dir = profiles[i];
    try {
      if (setProf) setProf(dir || undefined);
      const r = await mod.k(prompt, { modelKey: "image-gen", skill: "imageGen" });
      const img = (r.images || [])[0];
      if (!img || !img.url) throw new Error("豆包没返回图片：" + String(r.text || "").slice(0, 90));
      doubaoIdx = i;
      return { img, r, tag: dir ? path.basename(dir) : "默认" };
    } catch (e) {
      errs.push(`${dir ? path.basename(dir) : "默认"}：${String((e && e.message) || e).slice(0, 90)}`);
    }
  }
  throw new Error(`豆包 ${profiles.length} 个账号都失败：` + errs.join(" | "));
}
async function generateDoubao(params, prompt) {
  const { img, tag } = await doubaoChat(prompt);
  const id = "p" + Date.now().toString(36);
  const fin = path.join(OUT, id + ".png");
  await download(img.url, fin);
  normalizeOut(fin, params);
  return {
    id, file: id + ".png", prompt, params,
    seed: params.seed ?? null, credit: null, account: "豆包 Seedream（" + tag + "）", channel: "doubao",
    size: [img.width, img.height].filter(Boolean).join("x") || null,
  };
}

const GATEWAY_BASE = process.env.WB_GATEWAY || "http://127.0.0.1:8787";
const GATEWAY_KEY = process.env.WB_GATEWAY_KEY || "";
async function generateGateway(params, prompt, size) {
  const body = { model: "hunyuan-image-alpha", prompt, size: size || "1024x1365", n: 1 };
  const r = await fetch(GATEWAY_BASE + "/v1/images/generations", {
    method: "POST",
    headers: { "authorization": "Bearer " + GATEWAY_KEY, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const txt = await r.text();
  if (!r.ok) throw new Error(`网关 HTTP ${r.status}：${txt.slice(0, 200)}`);
  let j; try { j = JSON.parse(txt); } catch { throw new Error("网关返回不是 JSON：" + txt.slice(0, 160)); }
  const url = j?.data?.[0]?.url;
  if (!url) throw new Error("网关没返回图片：" + txt.slice(0, 160));
  const id = "p" + Date.now().toString(36);
  const raw = path.join(OUT, id + "_raw.png");
  const fin = path.join(OUT, id + ".png");
  await download(url, raw);
  const wm = spawnSync(PY, [WM, raw, "--out", fin], { encoding: "utf8" });
  if (wm.status !== 0 || !fs.existsSync(fin)) fs.copyFileSync(raw, fin);
  try { fs.unlinkSync(raw); } catch {}
  normalizeOut(fin, params);
  return {
    id, file: id + ".png", prompt, params,
    seed: params.seed ?? null, credit: j?.usage?.credit ?? 6.91,
    account: "WorkBuddy 网关", channel: "gateway", size: size || "1024x1365",
  };
}

const send = (res, code, body, type = "application/json; charset=utf-8") => {
  res.writeHead(code, { "content-type": type, "cache-control": "no-store" });
  res.end(body);
};

function readTpls() { try { return JSON.parse(fs.readFileSync(TPL, "utf8")); } catch { return []; } }
function writeTpls(list) { fs.writeFileSync(TPL, JSON.stringify(list, null, 1), "utf8"); }

async function download(url, dst) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`download HTTP ${r.status}`);
  fs.writeFileSync(dst, Buffer.from(await r.arrayBuffer()));
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let s = "";
    req.on("data", (c) => (s += c));
    req.on("end", () => { try { resolve(JSON.parse(s || "{}")); } catch (e) { reject(e); } });
    req.on("error", reject);
  });
}

// ---- 出图 ----
async function generate(params) {
  const errs = checkOne(params);
  if (errs.length) throw new Error("参数不合法：" + errs.join("；"));
  const prompt = buildPrompt(params);
  if (params.channel === "doubao") return await generateDoubao(params, prompt);
  if (params.channel === "gateway") return await generateGateway(params, prompt, "1024x1365");
  if (!accounts.length) accounts = loadAccounts();
  if (!accounts.length) throw new Error("没有可用的 WorkBuddy 账号");

  const id = "p" + Date.now().toString(36);
  const raw = path.join(OUT, id + "_raw.png");
  const fin = path.join(OUT, id + ".png");
  let lastErr = null;

  for (let i = 0; i < Math.min(accounts.length, 6); i++) {
    const acc = accounts[accIdx++ % accounts.length];
    try {
      const r = await client.generateImage(acc.cred, { model: "hunyuan-image-alpha", prompt, size: "1024x1365" });
      if (!r || !r.url) throw new Error("上游没返回图片地址");
      await download(r.url, raw);
      const wm = spawnSync(PY, [WM, raw, "--out", fin], { encoding: "utf8" });
      if (wm.status !== 0 || !fs.existsSync(fin)) fs.copyFileSync(raw, fin);
      try { fs.unlinkSync(raw); } catch {}
      normalizeOut(fin, params);
      return { id, file: id + ".png", prompt, params, seed: params.seed ?? null, credit: r.credit ?? null, account: acc.nickname, channel: "workbuddy" };
    } catch (e) {
      lastErr = e;
      const msg = String(e?.message ?? e);
      if (!/credit|insufficient|额度|401|403/i.test(msg)) break;
    }
  }
  throw new Error("出图失败：" + String(lastErr?.message ?? lastErr));
}

async function generatePreview(prompt, key, size = "1024x1024", channel = "workbuddy") {
  if (!/^[a-z0-9_\-]+$/.test(key)) throw new Error("bad key");
  const fin = path.join(PREV, key + ".png");
  if (channel === "doubao") {
    const { img } = await doubaoChat(prompt);
    const u = img.url;
    const raw = path.join(PREV, key + "_raw.png");
    await download(u, raw);
    fs.copyFileSync(raw, fin);
    try { fs.unlinkSync(raw); } catch {}
    return { key, file: key + ".png", channel: "doubao" };
  }
  if (channel === "gateway") {
    const gwBody = { model: "hunyuan-image-alpha", prompt, size, n: 1 };
    const rr = await fetch(GATEWAY_BASE + "/v1/images/generations", {
      method: "POST",
      headers: { "authorization": "Bearer " + GATEWAY_KEY, "content-type": "application/json" },
      body: JSON.stringify(gwBody),
    });
    const txt = await rr.text();
    if (!rr.ok) throw new Error(`网关 HTTP ${rr.status}：${txt.slice(0, 160)}`);
    const j = JSON.parse(txt);
    const u = j?.data?.[0]?.url;
    if (!u) throw new Error("网关没返回图片：" + txt.slice(0, 120));
    const raw = path.join(PREV, key + "_raw.png");
    await download(u, raw);
    const wm = spawnSync(PY, [WM, raw, "--out", fin], { encoding: "utf8" });
    if (wm.status !== 0 || !fs.existsSync(fin)) fs.copyFileSync(raw, fin);
    try { fs.unlinkSync(raw); } catch {}
    return { key, file: key + ".png", channel: "gateway", credit: j?.usage?.credit ?? null };
  }
  if (!accounts.length) accounts = loadAccounts();
  if (!accounts.length) throw new Error("没有可用的 WorkBuddy 账号");
  const raw = path.join(PREV, key + "_raw.png");
  let lastErr = null;
  for (let i = 0; i < Math.min(accounts.length, 12); i++) {
    const acc = accounts[accIdx++ % accounts.length];
    try {
      const r = await client.generateImage(acc.cred, { model: "hunyuan-image-alpha", prompt, size });
      if (!r || !r.url) throw new Error("上游没返回图片地址");
      await download(r.url, raw);
      const wm = spawnSync(PY, [WM, raw, "--out", fin], { encoding: "utf8" });
      if (wm.status !== 0 || !fs.existsSync(fin)) fs.copyFileSync(raw, fin);
      try { fs.unlinkSync(raw); } catch {}
      return { key, file: key + ".png", credit: r.credit ?? null, account: acc.nickname };
    } catch (e) {
      lastErr = e;
      const msg = String(e?.message ?? e);
      if (!/credit|insufficient|额度|401|403/i.test(msg)) break;
    }
  }
  throw new Error("预览出图失败：" + String(lastErr?.message ?? lastErr));
}

// ---- 路由 ----
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  const p = decodeURIComponent(url.pathname);

  if (p === "/api/model") {
    const M = JSON.parse(fs.readFileSync(path.join(ROOT, "character-model.json"), "utf8"));
    return send(res, 200, JSON.stringify(M));
  }

  if (p === "/palettes.json") {
    const pal = fs.readFileSync(path.join(ROOT, "_palettes.json"), "utf8");
    return send(res, 200, pal);
  }

  if (p.startsWith("/out/")) {
    const f = path.join(OUT, path.basename(p));
    if (!fs.existsSync(f)) return send(res, 404, "not found", "text/plain");
    return send(res, 200, fs.readFileSync(f), MIME[path.extname(f)] ?? "image/png");
  }

  if (p.startsWith("/previews/")) {
    const f = path.join(PREV, path.basename(p));
    if (!fs.existsSync(f)) return send(res, 404, "not found", "text/plain");
    return send(res, 200, fs.readFileSync(f), "image/png");
  }

  if (p === "/api/preview" && req.method === "POST") {
    const { prompt, key, size, channel } = await readJsonBody(req);
    try { return send(res, 200, JSON.stringify(await generatePreview(prompt, key, size || "1024x1024", channel || "workbuddy"))); }
    catch (e) { return send(res, 500, JSON.stringify({ error: String(e.message ?? e) })); }
  }

  if (p === "/api/random") {
    const c = randomCharacter(Number(url.searchParams.get("seed") ?? Date.now()));
    return send(res, 200, JSON.stringify(c));
  }

  if (p === "/api/prompt" && req.method === "POST") {
    const params = await readJsonBody(req);
    try { return send(res, 200, JSON.stringify({ prompt: buildPrompt(params), errors: checkOne(params) })); }
    catch (e) { return send(res, 400, JSON.stringify({ error: String(e.message) })); }
  }

  if (p === "/api/generate" && req.method === "POST") {
    const params = await readJsonBody(req);
    try {
      const r = await generate(params);
      fs.writeFileSync(path.join(OUT, r.id + ".json"), JSON.stringify(r, null, 1), "utf8");
      return send(res, 200, JSON.stringify(r));
    } catch (e) {
      return send(res, 500, JSON.stringify({ error: String(e.message ?? e) }));
    }
  }

  if (p === "/api/gallery") {
    const items = [];
    for (const f of fs.readdirSync(OUT)) {
      if (!f.endsWith(".json")) continue;
      try { items.push(JSON.parse(fs.readFileSync(path.join(OUT, f), "utf8"))); } catch {}
    }
    items.sort((a, b) => (a.id < b.id ? 1 : -1));
    return send(res, 200, JSON.stringify(items));
  }

  if (p === "/api/delete" && req.method === "POST") {
    const { id } = await readJsonBody(req);
    if (!/^p[0-9a-z]+$/.test(id)) return send(res, 400, JSON.stringify({ error: "bad id" }));
    for (const ext of [".png", ".json"]) { try { fs.unlinkSync(path.join(OUT, id + ext)); } catch {} }
    return send(res, 200, JSON.stringify({ ok: true }));
  }

  if (p === "/api/templates" && req.method === "GET") {
    const list = readTpls();
    return send(res, 200, JSON.stringify(list));
  }

  if (p === "/api/templates" && req.method === "POST") {
    const body = await readJsonBody(req);
    const id = "t" + Date.now().toString(36);
    const preview = "tpl_" + id + ".png";
    try {
      const src = path.join(OUT, path.basename(body.file || ""));
      if (body.file && fs.existsSync(src)) fs.copyFileSync(src, path.join(OUT, preview));
    } catch {}
    const item = {
      id, name: String(body.name || "未命名").slice(0, 40),
      created: Date.now(), preview: fs.existsSync(path.join(OUT, preview)) ? preview : null,
      prompt: body.prompt || "", params: body.params || {},
    };
    const list2 = readTpls();
    list2.unshift(item);
    writeTpls(list2.slice(0, 100));
    return send(res, 200, JSON.stringify(item));
  }

  if (p === "/api/templates/delete" && req.method === "POST") {
    const { id } = await readJsonBody(req);
    if (!/^t[0-9a-z]+$/.test(id)) return send(res, 400, JSON.stringify({ error: "bad id" }));
    const list2 = readTpls().filter((x) => x.id !== id);
    writeTpls(list2);
    try { fs.unlinkSync(path.join(OUT, "tpl_" + id + ".png")); } catch {}
    return send(res, 200, JSON.stringify({ ok: true }));
  }

  // 静态
  let rel = p === "/" ? "index.html" : p.slice(1);
  let file = path.join(HERE, rel);
  if (!file.startsWith(HERE)) return send(res, 403, "forbidden", "text/plain");
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) return send(res, 404, "not found", "text/plain");
  send(res, 200, fs.readFileSync(file), MIME[path.extname(file)] ?? "application/octet-stream");
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`人物编辑器 http://127.0.0.1:${PORT}/  （账号 ${accounts.length} 个）`);
});
