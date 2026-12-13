// 豆包出图前的「页面归位」：确保那个屏幕外 Edge 的豆包页停在「图片生成」模式。
//
// 为什么需要：豆包会记住上一次对话的模式。一旦它停在一个视频对话里，
// 页面上就没有「图片生成」这个技能 chip，提示词会被当成视频请求，
// 回一句「请先确认视频生成参数」，然后永远等不到图（实测 170s 超时）。
// 插件 lib/browser-gen.mjs 里点 chip 的那一步，在对话页上会返回 'none'，
// 于是只能超时。所以在调用插件前，先把页面导航回 /chat/ 新对话页并点一次「图片生成」。
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// 页面状态：是否在新建对话页（有「图片生成」chip）、是否漂到视频模式
const STATE_EXPR = `(()=>{
  const t = document.body.innerText.replace(/\\s+/g,' ');
  const chips = [...document.querySelectorAll('*')].filter(x=>x.children.length===0 && (x.textContent||'').trim()==='图片生成').length;
  return JSON.stringify({
    url: location.href,
    chips: chips,
    videoMode: /生成视频|视频生成参数|Seedance/i.test(t)
  });
})()`;

const CLICK_EXPR = `(()=>{
  const n=[...document.querySelectorAll('*')].filter(x=>x.children.length===0&&(x.textContent||'').trim()==='图片生成');
  if(!n.length) return 'none';
  (n[0].closest('button')||n[0]).click();
  return 'clicked';
})()`;

async function pageTarget(port) {
  const r = await fetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(4000) });
  if (!r.ok) throw new Error(`CDP http ${r.status}`);
  const list = await r.json();
  return list.find((t) => t.type === "page" && /doubao\.com/.test(t.url || ""))
    || list.find((t) => t.type === "page") || null;
}

async function openCdp(port) {
  if (typeof WebSocket !== "function") throw new Error("当前 Node 没有全局 WebSocket，无法走 CDP");
  const page = await pageTarget(port);
  if (!page) throw new Error("浏览器里没有可用页面");
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error("ws connect timeout")), 8000);
    ws.addEventListener("open", () => { clearTimeout(t); res(); }, { once: true });
    ws.addEventListener("error", () => { clearTimeout(t); rej(new Error("ws connect error")); }, { once: true });
  });
  let id = 0;
  const pend = new Map();
  ws.addEventListener("message", (e) => {
    let m;
    try { m = JSON.parse(typeof e.data === "string" ? e.data : Buffer.from(e.data).toString("utf8")); } catch { return; }
    if (m.id && pend.has(m.id)) {
      const p = pend.get(m.id); pend.delete(m.id);
      if (m.error) p.reject(new Error(m.error.message || "cdp error")); else p.resolve(m.result);
    }
  });
  const send = (method, params = {}, timeoutMs = 30000) => new Promise((resolve, reject) => {
    const i = ++id;
    const t = setTimeout(() => { pend.delete(i); reject(new Error(`cdp timeout ${method}`)); }, timeoutMs);
    pend.set(i, {
      resolve: (v) => { clearTimeout(t); resolve(v); },
      reject: (e) => { clearTimeout(t); reject(e); },
    });
    ws.send(JSON.stringify({ id: i, method, params }));
  });
  const evaluate = async (expr) => {
    const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }, 20000);
    if (r && r.exceptionDetails) return undefined;
    return r && r.result ? r.result.value : undefined;
  };
  await send("Page.enable").catch(() => {});
  await send("Runtime.enable").catch(() => {});
  return { send, evaluate, close: () => { try { ws.close(); } catch {} } };
}

async function readState(cdp) {
  const s = await cdp.evaluate(STATE_EXPR);
  if (!s) return null;
  try { return JSON.parse(s); } catch { return null; }
}

/**
 * 把豆包页归位到「图片生成」模式。
 * 已经就绪则什么都不做（不打断当前对话）。
 * @returns {Promise<{ok:boolean, action:'already'|'reset'|'skipped', state?:object, message?:string}>}
 */
export async function ensureImageMode(port, log = () => {}) {
  if (!port) return { ok: false, action: "skipped", message: "没有可用的浏览器端口" };
  let cdp;
  try {
    cdp = await openCdp(port);
  } catch (e) {
    // 浏览器还没起来 / CDP 连不上：交给插件自己去拉，别在这卡住
    return { ok: false, action: "skipped", message: String((e && e.message) || e) };
  }
  try {
    const st = await readState(cdp);
    if (!st) return { ok: false, action: "skipped", message: "读不到页面状态" };
    // 有「图片生成」技能 chip 且没有视频模式的痕迹 ⇒ 当前就能出图，不必打断页面。
    // 漂到视频模式的典型特征是 chip 消失（chips=0）+ 正文出现「生成视频 / Seedance」。
    if (st.chips > 0 && !st.videoMode) {
      return { ok: true, action: "already", state: st };
    }
    log(`页面需要归位：${JSON.stringify(st)}`);
    await cdp.send("Page.navigate", { url: "https://www.doubao.com/chat/" }).catch(() => {});
    // 等新对话页渲染出技能 chip
    let chips = 0;
    for (let i = 0; i < 15; i++) {
      await sleep(1000);
      const s = await readState(cdp);
      chips = (s && s.chips) || 0;
      if (chips > 0) break;
    }
    let clicked = "none";
    if (chips > 0) {
      clicked = await cdp.evaluate(CLICK_EXPR);
      await sleep(1500);
    }
    const st2 = await readState(cdp);
    return { ok: true, action: "reset", state: st2, clicked, before: st };
  } catch (e) {
    return { ok: false, action: "skipped", message: String((e && e.message) || e) };
  } finally {
    if (cdp) cdp.close();
  }
}
