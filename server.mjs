// 人物编辑器后端：静态页 + 一个出图接口
// 跑：<node> server.mjs   （默认 3211）
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
// WorkBuddy 客户端模块由插件提供；可用环境变量 WORKBUDDY_CLIENT_LIB 覆盖，缺省指向本机插件路径
const WB_CLIENT_LIB = process.env.WORKBUDDY_CLIENT_LIB || "C:/Users/Phenex/.dsh/profiles/desktop/node_modules/dsh-connect-workbuddy/lib/host-heartbeat-rywAETQM.js";
let WorkBuddyUpstreamClient = null;
try { ({ rt: WorkBuddyUpstreamClient } = await import(pathToFileURL(WB_CLIENT_LIB).href)); } catch (e) { console.warn("WorkBuddy 客户端模块未加载（直连通道不可用）:", e.message); }
import { buildPrompt, randomCharacter, checkOne, MODEL } from "./lib/build-character.mjs";
import { ensureImageMode } from "./doubao-cdp.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = HERE;
const OUT = path.join(HERE, "out");
const PREV = path.join(HERE, "previews");
const PY = process.env.PYTHON || "python";
const WM = path.join(HERE, "lib", "_wm_wb.py");

// 立绘身高归一化：按年龄把人物缩放到固定像素高（纯白底立绘才做）
const NORM = path.join(HERE, "lib", "_norm.py");
const AGE_CM = { 9:128, 10:133, 11:137, 12:140, 13:145, 14:149, 15:152, 16:155, 17:158, 18:160, 19:162, 20:164 };
// 画面比例：从模型里取像素尺寸（WorkBuddy alpha 上限 2560 / 4.19MP，这些都合法）
function ratioSize(params) {
  const r = (MODEL.ratios || []).find((x) => x.id === (params.ratio ?? "3:4")) ?? null;
  if (!r) return { w: 1024, h: 1365, size: "1024x1365", portrait: true };
  return { w: r.w, h: r.h, size: `${r.w}x${r.h}`, portrait: !!r.portrait };
}
function normHeightPx(age, canvasH = 1360) {
  const cm = AGE_CM[Number(age)] ?? 150;
  return Math.min(canvasH - 16, Math.round((canvasH - 16) * cm / 164));
}
// 去水印开关：默认开（params.noWm 只在用户主动取消勾选时才是 false）
function wmOn(params) { return !params || params.noWm !== false; }
// 把 raw 去水印写进 fin；关掉开关或脚本失败时直接原样拷贝
function dewater(raw, fin, params) {
  if (!wmOn(params)) { console.log("[wm] 开关关闭，跳过去水印"); if (raw !== fin) fs.copyFileSync(raw, fin); return; }
  // raw 与 fin 相同时先写临时文件，避免脚本读写同一个文件
  const dst = raw === fin ? fin.replace(/\.png$/i, ".wm.png") : fin;
  const wm = spawnSync(PY, [WM, raw, "--out", dst], { encoding: "utf8" });
  const ok = wm.status === 0 && fs.existsSync(dst);
  if (!ok) { if (raw !== fin) fs.copyFileSync(raw, fin); return; }
  if (dst !== fin) { fs.copyFileSync(dst, fin); try { fs.unlinkSync(dst); } catch {} }
}
function normalizeOut(fin, params) {
  if (params.scene && params.scene !== "none") return;
  // 景别或机位不是「全身 + 平视」时，包围盒不再等于身高，满高归一化会把半身拉成全身
  if ((params.cameraShot ?? "full") !== "full" || (params.cameraAngle ?? "eye") !== "eye") return;
  // 躺 / 趴 / 爬 这类横卧姿势，包围盒高度不代表身高，归一化会把人放得巨大
  const pose = (MODEL.poses || []).find((x) => x.id === params.pose);
  if (pose && pose.frame === "lie") return;
  const { w, h, portrait } = ratioSize(params);
  if (!portrait) return; // 横版/方形不归一化，避免把人物缩得只剩一条
  const r = spawnSync(PY, [NORM, fin, String(normHeightPx(params.age, h)), String(w), String(h)], { encoding: "utf8" });
  if (r.status !== 0) console.error("身高归一化失败:", (r.stderr || r.stdout || "").slice(0, 200));
}
const VAULT = process.env.WORKBUDDY_VAULT || "C:/Users/Phenex/.dsh/workbuddy-vault/cn";
const TPL = path.join(ROOT, "_templates.json");
const PORT = Number(process.env.PORT ?? 3211);
const HOST = process.env.HOST || "127.0.0.1"; // 绑定地址：默认仅本机；要局域网访问设 HOST=0.0.0.0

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
      accountId: raw.accountId ?? f.replace(/\.json$/, ""),
      cred: { accessToken: a.accessToken, refreshToken: a.refreshToken ?? "", expiresAtMs: exp, domain: a.domain ?? "", uid: acc.uid ?? "", nickname: acc.nickname ?? "", uin: acc.uin ?? "", source: "desktop", filePath: path.join(VAULT, f) },
      nickname: acc.nickname ?? "?",
    });
  }
  return out;
}

let accounts = loadAccounts();
const client = WorkBuddyUpstreamClient
  ? new WorkBuddyUpstreamClient(undefined, {}, {})
  : { generateImage: async () => { throw new Error("未配置 WorkBuddy 客户端模块（WORKBUDDY_CLIENT_LIB），请改用 channel=gateway 或 doubao"); } };

// 「直连 WorkBuddy」只扣当前连接的账号，不在账号池里轮询换号。
// 当前账号 = DSH 的 workbuddy 插件 /usage 路由返回的 accountId（即插件卡片上的「当前账号」）。
const CUR_ACCT_CACHE = path.join(ROOT, "_current-wb-account.json");
let curAcct = { id: "", at: 0 };
async function currentWorkbuddyAccountId() {
  if (curAcct.id && Date.now() - curAcct.at < 60_000) return curAcct.id;
  for (const port of dshCandidatePorts()) {
    try {
      const r = await fetch(`http://127.0.0.1:${port}/plugins/dsh-connect-workbuddy/usage?region=cn`, { signal: AbortSignal.timeout(1500) });
      if (!r.ok) continue;
      const j = await r.json();
      if (!j || !j.accountId) continue;
      curAcct = { id: j.accountId, at: Date.now() };
      try { fs.writeFileSync(CUR_ACCT_CACHE, JSON.stringify({ accountId: j.accountId, accountName: j.accountName ?? "", at: Date.now() })); } catch {}
      return j.accountId;
    } catch {}
  }
  try {
    const c = JSON.parse(fs.readFileSync(CUR_ACCT_CACHE, "utf8"));
    if (c && c.accountId) { curAcct = { id: c.accountId, at: Date.now() }; return c.accountId; }
  } catch {}
  throw new Error("拿不到当前连接的 WorkBuddy 账号（DSH 未运行，或插件 /usage 路由不可达）");
}
async function pickCurrentAccount() {
  const id = await currentWorkbuddyAccountId();
  let acc = accounts.find((a) => a.accountId === id);
  if (!acc) { accounts = loadAccounts(); acc = accounts.find((a) => a.accountId === id); }
  if (!acc) throw new Error("当前连接的 WorkBuddy 账号（" + id + "）在本地凭证库里找不到，请先在 WorkBuddy 里刷新或重新登录");
  return acc;
}

// ---- 豆包渠道（走 dsh-doubao-browser 插件：屏幕外 Edge + CDP，0 积分）----
// 插件 HTTP 路由挂在 DSH 本体上：/plugins/dsh-doubao-browser/api/*
const DOUBAO_BASE_PATH = "/plugins/dsh-doubao-browser/api";
let dshPortCache = { port: 0, at: 0 };

// DSH 每次重启端口都会变，所以按「进程 pid → netstat 候选端口 → 探活插件路由」找，
// 逻辑与 qq-bridge/start-all.ps1 的端口探测一致。
function dshCandidatePorts() {
  const pids = new Set();
  for (const name of ["DeepSeek Harness", "node"]) {
    try {
      const r = spawnSync("tasklist", ["/FI", `IMAGENAME eq ${name}.exe`, "/FO", "CSV", "/NH"], { encoding: "utf8" });
      for (const line of String(r.stdout || "").split("\n")) {
        const m = line.match(/"[^"]*","(\d+)"/);
        if (m) pids.add(m[1]);
      }
    } catch {}
  }
  const net = spawnSync("netstat", ["-ano", "-p", "TCP"], { encoding: "utf8" });
  const ports = new Set();
  for (const line of String(net.stdout || "").split("\n")) {
    const f = line.trim().split(/\s+/);
    if (f.length < 5 || f[3] !== "LISTENING") continue;
    const pm = f[1].match(/:(\d+)$/);
    if (!pm) continue;
    const lp = Number(pm[1]);
    if (lp < 1024 || lp > 65535) continue;
    if (!pids.has(f[4])) continue;
    ports.add(lp);
  }
  return [...ports];
}

async function probeDshPort(port) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 900);
  try {
    const r = await fetch(`http://127.0.0.1:${port}${DOUBAO_BASE_PATH}/browser`, { signal: ctl.signal });
    if (!r.ok) return false;
    const j = await r.json().catch(() => null);
    return !!(j && j.ok === true);
  } catch { return false; }
  finally { clearTimeout(timer); }
}

async function dshBase() {
  const envPort = Number(process.env.DSH_PORT || 0);
  if (envPort && await probeDshPort(envPort)) return `http://127.0.0.1:${envPort}`;
  // 缓存 3 分钟，避免每个请求都跑一遍 tasklist/netstat
  if (dshPortCache.port && Date.now() - dshPortCache.at < 180_000) {
    return `http://127.0.0.1:${dshPortCache.port}`;
  }
  for (const port of dshCandidatePorts()) {
    if (await probeDshPort(port)) {
      dshPortCache = { port, at: Date.now() };
      return `http://127.0.0.1:${port}`;
    }
  }
  throw new Error(`找不到挂着 dsh-doubao-browser 插件的 DSH 端口（DSH 可能没在跑）`);
}

// 豆包拿到长提示词时常先回一句「要我现在生成吗」，等二次确认。
// 末尾加一句明确的直接生成指令；插件本身也会兜底补，但写在提示词里更早、更稳。
const DOUBAO_GO_SUFFIX = "直接生成图片，不要询问是否生成，也不要先给方案或确认。";
function doubaoPrompt(prompt) {
  const s = String(prompt || "").trim();
  if (/直接生成|不要询问|不用问|立即生成/.test(s)) return s;
  return s + "\n" + DOUBAO_GO_SUFFIX;
}

// 指定端口的优先级：环境变量 DOUBAO_PORT > 同目录 doubao-port.json {"port":9336} > 自动
function doubaoPinPort() {
  const envP = Number(process.env.DOUBAO_PORT || 0);
  if (envP) return envP;
  try {
    const j = JSON.parse(fs.readFileSync(path.join(HERE, "doubao-port.json"), "utf8"));
    const p = Number(j && (j.port ?? j));
    if (p) return p;
  } catch { /* 没配置 */ }
  return 0;
}

// 选哪个账号出图：指定端口优先；否则跟着「最近用过的那个」走（= 面板上你刚切过去并出过图的号），不再死磕第一个可达的。
async function doubaoPickPort(base) {
  let list = [];
  try {
    const r = await fetch(base + DOUBAO_BASE_PATH + "/browser", { signal: AbortSignal.timeout(5000) });
    if (!r.ok) return 0;
    const j = await r.json().catch(() => null);
    list = (j && j.browsers) || [];
  } catch { return 0; }
  const pin = doubaoPinPort();
  if (pin) {
    const hit = list.find((b) => Number(b.port) === pin);
    if (hit && hit.reachable) return pin;
    console.log(`[doubao] 指定端口 ${pin} 当前没在跑，按需拉起它的 profile`);
    return pin;
  }
  const reach = list.filter((b) => b && b.reachable);
  if (!reach.length) return 0;
  reach.sort((a, b) => (b.lastUsedAt || 0) - (a.lastUsedAt || 0));
  return Number(reach[0].port) || 0;
}

// 调插件出图：插件内部按需拉起屏幕外 Edge（--window-position=-32000,-32000），不弹窗。
// 提示词里不保证画幅，插件只能接受 prompt，尺寸由豆包网页决定。
async function doubaoGenerate(prompt) {
  const base = await dshBase();
  const port = await doubaoPickPort(base);
  if (port) console.log(`[doubao] 本次出图走端口 ${port}`);
  // 豆包会记住上一次对话的模式：漂到「视频生成」后，提示词会被当视频发出去，
  // 回「请先确认视频生成参数」然后永远等不到图 ⇒ 发请求前先把页面拉回图片模式。
  if (port) {
    const fix = await ensureImageMode(port, (m) => console.log("[doubao]", m));
    if (fix.action === "reset") console.log(`[doubao] 页面已归位：端口 ${port}`, JSON.stringify(fix.state || {}));
    else if (!fix.ok) console.log(`[doubao] 归位跳过（端口 ${port}）：${fix.message || ""}`);
  }
  const body = { prompt: doubaoPrompt(prompt) };
  if (port) body.port = port;
  const r = await fetch(base + DOUBAO_BASE_PATH + "/generate", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const txt = await r.text();
  let j; try { j = JSON.parse(txt); } catch { throw new Error("豆包插件返回不是 JSON：" + txt.slice(0, 160)); }
  if (!j.ok) throw new Error(`豆包出图失败（${j.reason || "unknown"}）：${j.message || ""}`.trim());
  const item = j.item || {};
  if (!item.savedTo || !fs.existsSync(item.savedTo)) throw new Error("豆包插件没给出图片文件：" + String(item.savedTo || ""));
  return { item, base };
}

async function generateDoubao(params, prompt) {
  const { item } = await doubaoGenerate(prompt);
  const id = "p" + Date.now().toString(36);
  const fin = path.join(OUT, id + ".png");
  fs.copyFileSync(item.savedTo, fin);
  dewater(fin, fin, params);
  normalizeOut(fin, params);
  return {
    id, file: id + ".png", prompt, params,
    seed: params.seed ?? null, credit: 0, account: "豆包 " + String(item.account || "浏览器"), channel: "doubao",
    size: [item.width, item.height].filter(Boolean).join("x") || null,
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
  dewater(raw, fin, params);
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
  if (params.channel === "gateway") return await generateGateway(params, prompt, ratioSize(params).size);
  if (!accounts.length) accounts = loadAccounts();
  if (!accounts.length) throw new Error("没有可用的 WorkBuddy 账号");

  const id = "p" + Date.now().toString(36);
  const raw = path.join(OUT, id + "_raw.png");
  const fin = path.join(OUT, id + ".png");
  const size = ratioSize(params).size;

  // 只用「当前连接的账号」，不轮询、失败也不换号
  const acc = await pickCurrentAccount();
  try {
    const r = await client.generateImage(acc.cred, { model: "hunyuan-image-alpha", prompt, size });
    if (!r || !r.url) throw new Error("上游没返回图片地址");
    await download(r.url, raw);
    dewater(raw, fin, params);
    try { fs.unlinkSync(raw); } catch {}
    normalizeOut(fin, params);
    return { id, file: id + ".png", prompt, params, seed: params.seed ?? null, credit: r.credit ?? null, account: acc.nickname, channel: "workbuddy", size };
  } catch (e) {
    throw new Error("出图失败（当前账号 " + acc.nickname + "）：" + String(e?.message ?? e));
  }
}

async function generatePreview(prompt, key, size = "1024x1024", channel = "workbuddy", noWm = true) {
  if (!/^[a-z0-9_\-]+$/.test(key)) throw new Error("bad key");
  const fin = path.join(PREV, key + ".png");
  if (channel === "doubao") {
    const { item } = await doubaoGenerate(prompt);
    fs.copyFileSync(item.savedTo, fin);
    dewater(fin, fin, { noWm });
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
    dewater(raw, fin, { noWm });
    try { fs.unlinkSync(raw); } catch {}
    return { key, file: key + ".png", channel: "gateway", credit: j?.usage?.credit ?? null };
  }
  if (!accounts.length) accounts = loadAccounts();
  if (!accounts.length) throw new Error("没有可用的 WorkBuddy 账号");
  const raw = path.join(PREV, key + "_raw.png");
  const acc = await pickCurrentAccount();
  try {
    const r = await client.generateImage(acc.cred, { model: "hunyuan-image-alpha", prompt, size });
    if (!r || !r.url) throw new Error("上游没返回图片地址");
    await download(r.url, raw);
    dewater(raw, fin, { noWm });
    try { fs.unlinkSync(raw); } catch {}
    return { key, file: key + ".png", credit: r.credit ?? null, account: acc.nickname };
  } catch (e) {
    throw new Error("预览出图失败（当前账号 " + acc.nickname + "）：" + String(e?.message ?? e));
  }
}

// ---- 路由 ----
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  const p = decodeURIComponent(url.pathname);

  /* 豆包出图用哪个账号端口：GET 看当前选择/可选列表，POST 钉住（port=0 取消钉住，改回自动）
     豆包生图面板（另一个源 127.0.0.1:49378）会把「当前账号」同步过来，所以这里要放 CORS。 */
  if (p === "/api/doubao-port") {
    res.setHeader("access-control-allow-origin", "*");
    res.setHeader("access-control-allow-methods", "GET, POST, OPTIONS");
    res.setHeader("access-control-allow-headers", "content-type");
    if (req.method === "OPTIONS") { res.writeHead(204); return res.end(); }
  }
  if (p === "/api/doubao-port") {
    if (req.method === "GET") {
      const info = { ok: true, pinned: doubaoPinPort(), chosen: 0, browsers: [], error: null };
      try {
        const base = await dshBase();
        const r = await fetch(base + DOUBAO_BASE_PATH + "/browser", { signal: AbortSignal.timeout(5000) });
        const j = await r.json().catch(() => null);
        info.browsers = ((j && j.browsers) || []).map((b) => ({ port: b.port, reachable: !!b.reachable, lastUsedAt: b.lastUsedAt || 0 }));
        info.chosen = await doubaoPickPort(base);
      } catch (e) { info.error = String(e?.message ?? e); }
      return send(res, 200, JSON.stringify(info));
    }
    if (req.method === "POST") {
      let body = {};
      try { body = await readJsonBody(req); } catch { body = {}; }
      const port = Number(body && body.port) || 0;
      if (port && (port < 1024 || port > 65535)) return send(res, 400, JSON.stringify({ ok: false, error: "bad port" }));
      const f = path.join(HERE, "doubao-port.json");
      try {
        if (port) fs.writeFileSync(f, JSON.stringify({ port }, null, 2), "utf8");
        else { try { fs.unlinkSync(f); } catch { /* 本来就没有 */ } }
      } catch (e) { return send(res, 500, JSON.stringify({ ok: false, error: String(e?.message ?? e) })); }
      console.log(`[doubao] 钉住端口 → ${port || "自动"}`);
      return send(res, 200, JSON.stringify({ ok: true, pinned: port }));
    }
  }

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
    const { prompt, key, size, channel, noWm } = await readJsonBody(req);
    try { return send(res, 200, JSON.stringify(await generatePreview(prompt, key, size || "1024x1024", channel || "workbuddy", noWm))); }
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

server.listen(PORT, HOST, () => {
  console.log(`人物编辑器 http://${HOST}:${PORT}/  （账号 ${accounts.length} 个）`);
});
