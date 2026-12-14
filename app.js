import { backSvg, bangsSvg, braidSvg, sideSvg, endsSvg, faceSvg } from "./hair-svg.mjs";

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const idxOf = (list, id) => Math.max(0, list.findIndex((x) => x.id === id));
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const nameOf = (list, id) => list.find((x) => x.id === id)?.name ?? "";
// 套装上下装分色时用来避撞：取第一个跟给定 id 不同的颜色
const firstGarmentColorBesides = (id) => MODEL.garmentColors.find((x) => x.id !== id)?.id ?? id;
const PV = "?v=4";

let MODEL = null, PAL = null;

const state = {
  age: 12, face: 0, seed: null, sub: "back", csub: "set", ssub: "socks",
  pose: 0, scene: 0, atmos: [], style: 0, effects: [], ratio: 0, props: [],
  camShot: 0, camAngle: 0, frameDir: 0,
  hair: {
    len: 2, braid: 0, bangs: 0, side: 0, ends: 0, unify: false,
    colors: {
      back: { color: "brown", color2: "auburn", grad: false },
      braid: { color: "brown", color2: "auburn", grad: false },
      bangs: { color: "brown", color2: "auburn", grad: false },
      side: { color: "brown", color2: "auburn", grad: false },
    },
  },
  eyes: { hetero: false, left: "deepblue", right: "amber", same: "deepblue" },
  cloth: {
    mode: "set", set: 0, setColor: 0,
    top: 0, bottom: 0, sleeve: 3, hem: 1,
    outer: 0, hat: 0, head: 0,
    decor: [], decorColor: "white", decorColor2: "white",
    colors: {
      set: { color: "navy", aux1: "", aux2: "", split: false, topColor: "white", bottomColor: "navy", topAux1: "", topAux2: "", bottomAux1: "", bottomAux2: "", topSleeve: "long", bottomHem: "knee" },
      top: { color: "white", aux1: "", aux2: "" },
      bottom: { color: "navy", aux1: "", aux2: "" },
      outer: { color: "camel" },
      hat: { color: "brown" },
      head: { color: "wine" },
    },
  },
  socks: 4, shoes: 3, socksColor: "white", shoesColor: "coffee", socksThickness: "normal",
};

const STATUS = (t) => { $("#status").textContent = t || ""; };
const palOf = (id) => (PAL && PAL[id]) || ["#8b6b4a", "#6d5138", "#4f3a28"];
const cssGrad = (id, deg = 135) => `linear-gradient(${deg}deg, ${palOf(id).join(", ")})`;
const hairGrad = (part, deg = 160) => {
  const c = state.hair.colors[part];
  const p = palOf(c.color), q = palOf(c.grad ? c.color2 : c.color);
  return `linear-gradient(${deg}deg, ${p[1] ?? p[0]} 0%, ${p[2] ?? p[0]} 45%, ${q[1] ?? q[0]} 100%)`;
};
const LIST = () => ({
  braid: MODEL.braidStyles, bangs: MODEL.bangs, side: MODEL.sideLocks, ends: MODEL.hairEnds,
});
const gColor = (part) => MODEL.garmentColors.find((c) => c.id === state.cloth.colors[part].color) ?? MODEL.garmentColors[0];

/* ---------------- 年龄 / 脸型 ---------------- */
function paintAge() {
  const a = MODEL.ages.find((x) => x.age === state.age) ?? MODEL.ages[0];
  $("#age").value = state.age;
  $("#ageval").textContent = `${state.age} 岁 · ${a.heightCm} cm · ${a.headCount} 头身`;
  const box = $("#agePreview");
  if (box) box.hidden = true;
}
function buildFaces() {
  $("#faces").innerHTML = MODEL.faces.map((f, i) =>
    `<button class="chip face ${i === state.face ? "on" : ""}" data-face="${i}">
       ${f.name}</button>`).join("");
}

/* ---------------- 头发 ---------------- */
const HAIR_PARTS = ["back", "braid", "bangs", "side"];
function hairTile(part, i) {
  const it = LIST()[part][i];
  const on = state.hair[part] === i ? "on" : "";
  return `<button class="chip ${on}" data-part="${part}" data-idx="${i}">${it.name}</button>`;
}
function paintBack() {
  const el = $("#backPreview");
  if (el) el.hidden = true;
  $("#backLen").value = state.hair.len;
  $("#backLenName").textContent = `当前：${MODEL.backLengths[state.hair.len].name}`;
}
function buildHairGrids() {
  const L = LIST();
  $("#braidGrid").innerHTML = L.braid.map((_, i) => hairTile("braid", i)).join("");
  $("#bangsGrid").innerHTML = L.bangs.map((_, i) => hairTile("bangs", i)).join("");
  $("#sideGrid").innerHTML = L.side.map((_, i) => hairTile("side", i)).join("");
  $("#endsGrid").innerHTML = L.ends.map((_, i) => hairTile("ends", i)).join("");
}
function swatches(list, selected, attr) {
  return list.map((c) => `<button class="sw ${c.id === selected ? "on" : ""}" ${attr}="${c.id}" title="${c.name}" style="background:${cssGrad(c.id)}"></button>`).join("");
}
function buildHairColors() {
  for (const part of HAIR_PARTS) {
    const el = $(`[data-colors="${part}"]`);
    if (!el) continue;
    const c = state.hair.colors[part];
    el.innerHTML = `
      <div class="lbl">${part === "back" ? "后发" : part === "braid" ? "扎发" : part === "bangs" ? "刘海" : "鬓角"}配色 · <b>${nameOf(MODEL.hairColors, c.color)}</b></div>
      <div class="swatches">${swatches(MODEL.hairColors, c.color, "data-hc")}</div>
      <label class="check"><input type="checkbox" data-grad="${part}" ${c.grad ? "checked" : ""}> 双色渐变</label>
      <div class="gradwrap" ${c.grad ? "" : "hidden"}>
        <div class="lbl">渐变第二色 · <b>${nameOf(MODEL.hairColors, c.color2)}</b></div>
        <div class="swatches">${swatches(MODEL.hairColors, c.color2, "data-hc2")}</div>
      </div>`;
    el.dataset.part = part;
  }
}
function syncHair() {
  $$("#hairSubtabs .subtab").forEach((b) => b.classList.toggle("on", b.dataset.sub === state.sub));
  $$(".hairpart").forEach((s) => s.classList.toggle("on", s.dataset.part === state.sub));
  paintBack();
  buildHairGrids();
  $("#unifyHair").checked = state.hair.unify;
  buildHairColors();
}

/* ---------------- 眼睛 ---------------- */
function paintEyes() {
  const hetero = state.eyes.hetero;
  const cb = $("#hetero");
  if (cb) cb.checked = hetero;
  $("#eyeRightWrap").hidden = !hetero;
  const leftId = hetero ? state.eyes.left : state.eyes.same;
  $("#eyeLeftName").textContent = (hetero ? "左眼 · " : "") + nameOf(MODEL.eyeColors, leftId);
  $("#eyeRightName").textContent = nameOf(MODEL.eyeColors, state.eyes.right);
  $("#eyeLeftColors").innerHTML = swatches(MODEL.eyeColors, leftId, "data-eye");
  $("#eyeRightColors").innerHTML = hetero ? swatches(MODEL.eyeColors, state.eyes.right, "data-eye") : "";
}

/* ---------------- 服装 ---------------- */
function paintCloth() {
  const setMode = state.cloth.mode === "set";
  $$("#clothSubtabs .subtab").forEach((b) => {
    const c = b.dataset.csub;
    let hide;
    if (c === "set") hide = !setMode;
    else if (c === "top" || c === "bottom") hide = setMode;
    else if (c === "settop" || c === "setbottom") hide = !setMode;
    else hide = false;
    b.hidden = hide;
    b.style.display = hide ? "none" : "";
  });
  if (setMode && (state.csub === "top" || state.csub === "bottom")) state.csub = "set";
  if (!setMode && (state.csub === "set" || state.csub === "settop" || state.csub === "setbottom")) state.csub = "top";
  $$("#clothSubtabs .subtab").forEach((b) => b.classList.toggle("on", b.dataset.csub === state.csub));
  $$(".clothpart").forEach((s) => s.classList.toggle("on", s.dataset.cpart === state.csub));
  $("#splitNote").hidden = state.cloth.mode !== "split";
}
function chipRow(el, list, sel, attr) {
  el.innerHTML = list.map((x, i) => `<button class="chip ${i === sel ? "on" : ""}" ${attr}="${i}">${x.name}</button>`).join("");
}
function buildCloth() {
  chipRow($("#clothModes"), MODEL.clothModes, MODEL.clothModes.findIndex((x) => x.id === state.cloth.mode), "data-mode");
  chipRow($("#setGrid"), MODEL.cloths, state.cloth.set, "data-set");
  chipRow($("#topGrid"), MODEL.clothTops, state.cloth.top, "data-top");
  chipRow($("#bottomGrid"), MODEL.clothBottoms, state.cloth.bottom, "data-bottom");
  chipRow($("#sleeves"), MODEL.sleeveLengths, state.cloth.sleeve, "data-sleeve");
  chipRow($("#hems"), MODEL.hemLengths, state.cloth.hem, "data-hem");
  chipRow($("#outerGrid"), MODEL.outerwears, state.cloth.outer, "data-outer");
  chipRow($("#hatGrid"), MODEL.hats, state.cloth.hat, "data-hat");
  chipRow($("#headGrid"), MODEL.headwears, state.cloth.head, "data-head");
  paintCloth();
  buildGarmentColors();
  buildSetParts();
  buildDecor();
}

function buildDecor() {
  const el = $("#decorGrid");
  if (!el) return;
  el.innerHTML = MODEL.clothDecorations
    .map((d) => `<button class="chip ${state.cloth.decor.includes(d.id) ? "on" : ""}" data-decor="${d.id}">${d.name}</button>`)
    .join("");
  const sw = (sel, attr) =>
    MODEL.garmentColors
      .map((g) => `<button class="sw ${g.id === sel ? "on" : ""}" ${attr}="${g.id}" title="${g.name}" style="background:${g.hex}"></button>`)
      .join("");
  const n1 = nameOf(MODEL.garmentColors, state.cloth.decorColor) || "未选";
  const n2 = nameOf(MODEL.garmentColors, state.cloth.decorColor2) || "未选";
  $("#decorColors").innerHTML =
    `<div class="lbl">装饰颜色 · <b>${n1}</b></div><div class="swatches">${sw(state.cloth.decorColor, "data-dec1")}</div>` +
    `<div class="lbl">第二色（可选，条纹/格纹可双色）· <b>${n2}</b></div><div class="swatches">${sw(state.cloth.decorColor2, "data-dec2")}</div>`;
}
function buildGarmentColors() {
  for (const part of ["set", "top", "bottom", "outer", "hat", "head"]) {
    const el = $(`[data-gcolors="${part}"]`);
    if (!el) continue;
    const c = state.cloth.colors[part];
    const auxable = part === "top" || part === "bottom" || part === "set";
    const auxOn = !!c.aux1;
    const labelOf = { set: "套装", top: "上衣", bottom: "下装", outer: "外套", hat: "帽子", head: "头饰" }[part];
    const gsw = (sel, attr) => MODEL.garmentColors.map((g) =>
      `<button class="sw ${g.id === sel ? "on" : ""}" ${attr}="${g.id}" title="${g.name}" style="background:${g.hex}"></button>`).join("");
    el.innerHTML = `
      <div class="lbl">${labelOf}配色 · <b>${nameOf(MODEL.garmentColors, c.color)}</b></div>
      <div class="swatches">${gsw(c.color, "data-gc")}</div>
      ${auxable ? `<label class="check"><input type="checkbox" data-aux="${part}" ${auxOn ? "checked" : ""}> 加辅助色（领口/袖口/纽扣小面积）</label>
      <div class="gradwrap" ${auxOn ? "" : "hidden"}>
        <div class="lbl">辅助色 1 · <b>${c.aux1 ? nameOf(MODEL.garmentColors, c.aux1) : "未选"}</b></div>
        <div class="swatches">${gsw(c.aux1, "data-gc1")}</div>
        <div class="lbl">辅助色 2 · <b>${c.aux2 ? nameOf(MODEL.garmentColors, c.aux2) : "未选"}</b></div>
        <div class="swatches">${gsw(c.aux2, "data-gc2")}</div>
      </div>` : ""}`;
    el.dataset.gpart = part;
  }
}

function buildSetParts() {
  const cs = state.cloth.colors.set;
  if (!$("#setTopColorSw")) return;
  const gsw = (sel, attr) => MODEL.garmentColors.map((g) =>
    `<button class="sw ${g.id === sel ? "on" : ""}" ${attr}="${g.id}" title="${g.name}" style="background:${g.hex}"></button>`).join("");
  $("#setTopColorSw").innerHTML = gsw(cs.topColor, "data-settopc");
  $("#setBottomColorSw").innerHTML = gsw(cs.bottomColor, "data-setbotc");
  $("#setTopSleeveChips").innerHTML = MODEL.sleeveLengths.map((s) =>
    `<button class="chip ${s.id === cs.topSleeve ? "on" : ""}" data-settopsleeve="${s.id}">${s.name}</button>`).join("");
  $("#setBottomHemChips").innerHTML = MODEL.hemLengths.map((h) =>
    `<button class="chip ${h.id === cs.bottomHem ? "on" : ""}" data-setbothehm="${h.id}">${h.name}</button>`).join("");
  const setAux = (on, wrap, n1, n2, s1, s2, a1, a2, attr1, attr2) => {
    $(on).checked = !!a1;
    $(wrap).hidden = !a1;
    $(n1).textContent = a1 ? nameOf(MODEL.garmentColors, a1) : "未选";
    $(n2).textContent = a2 ? nameOf(MODEL.garmentColors, a2) : "未选";
    $(s1).innerHTML = gsw(a1, attr1);
    $(s2).innerHTML = gsw(a2, attr2);
  };
  setAux("#setTopAuxOn", "#setTopAuxWrap", "#setTopAux1Name", "#setTopAux2Name", "#setTopAux1Sw", "#setTopAux2Sw", cs.topAux1, cs.topAux2, "data-settopaux1", "data-settopaux2");
  setAux("#setBottomAuxOn", "#setBottomAuxWrap", "#setBottomAux1Name", "#setBottomAux2Name", "#setBottomAux1Sw", "#setBottomAux2Sw", cs.bottomAux1, cs.bottomAux2, "data-setbotaux1", "data-setbotaux2");
}

/* ---------------- 袜鞋 ---------------- */
function paintSocks() {
  $$("#sockSubtabs .subtab").forEach((b) => b.classList.toggle("on", b.dataset.ssub === state.ssub));
  $$(".sspart").forEach((s) => s.classList.toggle("on", s.dataset.spart === state.ssub));
  const sw = (list, sel, attr) => list.map((c) =>
    `<button class="sw ${c.id === sel ? "on" : ""}" ${attr}="${c.id}" title="${c.name}" style="background:${c.hex}"></button>`).join("");
  $("#sockColors").innerHTML = sw(MODEL.sockColors, state.socksColor, "data-sockc");
  $("#shoeColors").innerHTML = sw(MODEL.shoeColors, state.shoesColor, "data-shoec");
  const thick = MODEL.sockThickness || [];
  const tIdx = Math.max(0, thick.findIndex((x) => x.id === (state.socksThickness ?? "normal")));
  const tr = $("#sockThickRange");
  tr.min = 0; tr.max = Math.max(0, thick.length - 1); tr.step = 1; tr.value = tIdx;
  $("#sockThickTicks").innerHTML = thick.map((x, i) =>
    `<span class="${i === tIdx ? "on" : ""}" data-socktick="${i}">${x.name}</span>`).join("");
  const curThick = thick[tIdx] ?? { name: "普通", text: "" };
  $("#sockThickName").textContent = curThick.name;
  tr.oninput = () => {
    state.socksThickness = (thick[Number(tr.value)] ?? thick[0]).id;
    tr.value = Math.max(0, thick.findIndex((x) => x.id === state.socksThickness));
    $$("#sockThickTicks span").forEach((s, i) => s.classList.toggle("on", i === Number(tr.value)));
    $("#sockThickName").textContent = thick[Number(tr.value)].name;
    updatePrompt();
  };
  $("#sockThickTicks").onclick = (e) => {
    const b = e.target.closest("[data-socktick]"); if (!b) return;
    tr.value = Number(b.dataset.socktick); tr.oninput();
  };
  const sockNone = (MODEL.socks[state.socks] ?? MODEL.socks[0]).id === "none";
  $("#sockThickWrap").style.opacity = sockNone ? ".45" : "";
  $("#sockThickWrap").style.pointerEvents = sockNone ? "none" : "";
  $("#sockColors").style.opacity = sockNone ? ".45" : "";
  $("#sockColors").style.pointerEvents = sockNone ? "none" : "";
  const s = MODEL.socks[state.socks] ?? MODEL.socks[0];
  const sc = MODEL.sockColors.find((x) => x.id === state.socksColor) ?? { name: "" };
  $("#sockName").textContent = s.id === "none" ? s.name : `${sc.name} · ${s.name}`;
  const sh = MODEL.shoes[state.shoes] ?? MODEL.shoes[0];
  const shc = MODEL.shoeColors.find((x) => x.id === state.shoesColor) ?? { name: "" };
  $("#shoeName").textContent = sh.id === "none" ? sh.name : `${shc.name} · ${sh.name}`;
  const shoeNone = sh.id === "none";
  $("#shoeColors").style.opacity = shoeNone ? ".45" : "";
  $("#shoeColors").style.pointerEvents = shoeNone ? "none" : "";
}

/* ---------------- 参数 ---------------- */
function params() {
  const L = LIST();
  const cloth = state.cloth;
  const p = {
    age: state.age,
    heightCm: (MODEL.ages.find((a) => a.age === state.age) ?? MODEL.ages[0]).heightCm,
    headCount: (MODEL.ages.find((a) => a.age === state.age) ?? MODEL.ages[0]).headCount,
    face: MODEL.faces[state.face].id,
    hairBackLength: MODEL.backLengths[state.hair.len].id,
    hairBangs: L.bangs[state.hair.bangs].id,
    hairBraid: L.braid[state.hair.braid].id,
    hairSide: L.side[state.hair.side].id,
    hairEnds: L.ends[state.hair.ends].id,
    eyeHetero: state.eyes.hetero,
    eyeLeftColor: state.eyes.hetero ? state.eyes.left : state.eyes.same,
    eyeRightColor: state.eyes.hetero ? state.eyes.right : state.eyes.same,
    clothMode: cloth.mode,
    cloth: MODEL.cloths[cloth.set].id,
    clothColor: cloth.colors.set.color,
    clothSetAux1: cloth.colors.set.aux1 || null,
    clothSetAux2: cloth.colors.set.aux2 || null,
    clothTop: MODEL.clothTops[cloth.top].id,
    clothBottom: MODEL.clothBottoms[cloth.bottom].id,
    clothTopColor: cloth.colors.top.color,
    clothBottomColor: cloth.colors.bottom.color,
    clothSetColor: cloth.colors.set.color,
    clothSetSplit: cloth.mode === "set" && (cloth.colors.set.topColor !== cloth.colors.set.bottomColor),
    clothSetTopColor: cloth.mode === "set" ? (cloth.colors.set.topColor || cloth.colors.set.color) : null,
    clothSetBottomColor: cloth.mode === "set" ? (cloth.colors.set.bottomColor || cloth.colors.set.color) : null,
    clothSetTopAux1: cloth.mode === "set" ? (cloth.colors.set.topAux1 || null) : null,
    clothSetTopAux2: cloth.mode === "set" ? (cloth.colors.set.topAux2 || null) : null,
    clothSetBottomAux1: cloth.mode === "set" ? (cloth.colors.set.bottomAux1 || null) : null,
    clothSetBottomAux2: cloth.mode === "set" ? (cloth.colors.set.bottomAux2 || null) : null,
    clothSetTopSleeve: cloth.mode === "set" ? (cloth.colors.set.topSleeve || "long") : null,
    clothSetBottomHem: cloth.mode === "set" ? (cloth.colors.set.bottomHem || "knee") : null,
    clothTopAux1: cloth.colors.top.aux1 || null,
    clothTopAux2: cloth.colors.top.aux2 || null,
    clothBottomAux1: cloth.colors.bottom.aux1 || null,
    clothBottomAux2: cloth.colors.bottom.aux2 || null,
    clothOuter: MODEL.outerwears[cloth.outer].id,
    clothHat: MODEL.hats[cloth.hat].id,
    clothHead: MODEL.headwears[cloth.head].id,
    clothOuterColor: cloth.colors.outer.color,
    clothHatColor: cloth.colors.hat.color,
    clothHeadColor: cloth.colors.head.color,
    clothDecor: cloth.decor,
    clothDecorColor: cloth.decorColor,
    clothDecorColor2: cloth.decorColor2,
    sleeveLength: MODEL.sleeveLengths[cloth.sleeve].id,
    hemLength: MODEL.hemLengths[cloth.hem].id,
    socks: MODEL.socks[state.socks].id,
    socksColor: state.socksColor,
    socksThickness: state.socksThickness ?? "normal",
    shoes: MODEL.shoes[state.shoes].id,
    shoesColor: state.shoesColor,
    pose: MODEL.poses[state.pose].id,
    scene: MODEL.scenes[state.scene].id,
    props: MODEL.props.filter((x) => state.props.includes(x.id)).map((x) => x.id),
    atmospheres: MODEL.atmospheres.filter((x) => state.atmos.includes(x.id)).map((x) => x.id),
    style: MODEL.styles[state.style].id,
    effects: MODEL.effects.filter((x) => state.effects.includes(x.id)).map((x) => x.id),
    ratio: MODEL.ratios[state.ratio].id,
    cameraShot: (MODEL.cameraShots[state.camShot] || MODEL.cameraShots[0]).id,
    cameraAngle: (MODEL.cameraAngles[state.camAngle] || MODEL.cameraAngles[0]).id,
    frameDirection: (MODEL.frameDirections[state.frameDir] || MODEL.frameDirections[0]).id,
  };
  for (const part of HAIR_PARTS) {
    const c = state.hair.colors[part];
    const key = "hair" + part[0].toUpperCase() + part.slice(1);
    p[key + "Color"] = c.color;
    p[key + "Color2"] = c.color2;
    p[key + "Grad"] = c.grad;
  }
  if (state.seed != null) p.seed = state.seed;
  return p;
}

let promptSeq = 0;
async function updatePrompt() {
  const seq = ++promptSeq;
  try {
    const r = await fetch("/api/prompt", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(params()) });
    const d = await r.json();
    if (seq !== promptSeq) return;
    $("#prompt").value = d.prompt || d.error || "";
    $("#promptHint").textContent = d.errors?.length ? "非法组合：" + d.errors.join("；") : "参数自检通过";
  } catch (e) { $("#promptHint").textContent = "提示词获取失败：" + e.message; }
}

/* ---------------- 随机 / 采纳 ---------------- */
function adopt(c, seed) {
  state.seed = seed ?? c.seed ?? null;
  state.age = clamp(Number(c.age) || 12, 12, 20);
  state.face = idxOf(MODEL.faces, c.face);
  state.hair.len = idxOf(MODEL.backLengths, c.hairBackLength);
  state.hair.bangs = idxOf(MODEL.bangs, c.hairBangs);
  state.hair.braid = idxOf(MODEL.braidStyles, c.hairBraid);
  state.hair.side = idxOf(MODEL.sideLocks, c.hairSide);
  state.hair.ends = idxOf(MODEL.hairEnds, c.hairEnds);
  for (const part of ["back", "bangs", "braid", "side"]) {
    const P = part[0].toUpperCase() + part.slice(1);
    state.hair.colors[part] = {
      color: c["hair" + P + "Color"] || "brown",
      color2: c["hair" + P + "Color2"] || c["hair" + P + "Color"] || "brown",
      grad: !!c["hair" + P + "Grad"],
    };
  }
  state.eyes.hetero = !!c.eyeHetero;
  state.eyes.left = c.eyeLeftColor || c.eyeColor || "deepblue";
  state.eyes.right = c.eyeRightColor || c.eyeColor || "amber";
  state.eyes.same = c.eyeLeftColor || c.eyeColor || "deepblue";
  const cl = state.cloth;
  cl.mode = c.clothMode === "split" ? "split" : "set";
  cl.set = idxOf(MODEL.cloths, c.cloth);
  cl.setColor = idxOf(MODEL.clothColors, c.clothColor);
  cl.top = idxOf(MODEL.clothTops, c.clothTop);
  cl.bottom = idxOf(MODEL.clothBottoms, c.clothBottom);
  cl.sleeve = idxOf(MODEL.sleeveLengths, c.sleeveLength);
  cl.hem = idxOf(MODEL.hemLengths, c.hemLength);
  cl.outer = idxOf(MODEL.outerwears, c.clothOuter);
  cl.hat = idxOf(MODEL.hats, c.clothHat);
  cl.head = idxOf(MODEL.headwears, c.clothHead);
  cl.colors.top = { color: c.clothTopColor || "white", aux1: c.clothTopAux1 || "", aux2: c.clothTopAux2 || "" };
  cl.colors.bottom = { color: c.clothBottomColor || "navy", aux1: c.clothBottomAux1 || "", aux2: c.clothBottomAux2 || "" };
  cl.colors.set = {
    color: c.clothSetColor || c.clothColor || "navy", aux1: c.clothSetAux1 || "", aux2: c.clothSetAux2 || "",
    split: !!c.clothSetSplit,
    topColor: c.clothSetTopColor || c.clothSetColor || c.clothColor || "white",
    bottomColor: c.clothSetBottomColor || c.clothSetColor || c.clothColor || "navy",
    topAux1: c.clothSetTopAux1 || "", topAux2: c.clothSetTopAux2 || "",
    bottomAux1: c.clothSetBottomAux1 || "", bottomAux2: c.clothSetBottomAux2 || "",
    topSleeve: c.clothSetTopSleeve || "long", bottomHem: c.clothSetBottomHem || "knee",
  };
  cl.colors.outer = { color: c.clothOuterColor || "camel" };
  cl.colors.hat = { color: c.clothHatColor || "brown" };
  cl.colors.head = { color: c.clothHeadColor || "wine" };
  cl.decor = Array.isArray(c.clothDecor) ? [...c.clothDecor] : [];
  cl.decorColor = c.clothDecorColor || "white";
  cl.decorColor2 = c.clothDecorColor2 || cl.decorColor;
  state.socks = idxOf(MODEL.socks, c.socks);
  state.shoes = idxOf(MODEL.shoes, c.shoes);
  state.socksColor = c.socksColor || "white";
  state.shoesColor = c.shoesColor || "black";
  state.socksThickness = c.socksThickness || "normal";
  state.pose = idxOf(MODEL.poses, c.pose);
  state.scene = idxOf(MODEL.scenes, c.scene);
  state.props = Array.isArray(c.props) && c.props.length ? [...c.props] : ["none"];
  state.atmos = Array.isArray(c.atmospheres) && c.atmospheres.length ? [...c.atmospheres] : ["none"];
  state.style = c.style ? idxOf(MODEL.styles, c.style) : 0;
  state.effects = Array.isArray(c.effects) ? [...c.effects] : [];
  state.ratio = c.ratio ? idxOf(MODEL.ratios, c.ratio) : 0;
  state.camShot = c.cameraShot ? idxOf(MODEL.cameraShots, c.cameraShot) : 0;
  state.camAngle = c.cameraAngle ? idxOf(MODEL.cameraAngles, c.cameraAngle) : 0;
  state.frameDir = c.frameDirection ? idxOf(MODEL.frameDirections, c.frameDirection) : 0;
  state.heightCm = (MODEL.ages.find((a) => a.age === state.age) ?? MODEL.ages[0]).heightCm;
  state.headCount = (MODEL.ages.find((a) => a.age === state.age) ?? MODEL.ages[0]).headCount;
  renderAll();
}

async function randomWith(seed) {
  STATUS("随机中…");
  const q = seed != null ? `?seed=${encodeURIComponent(seed)}` : "";
  const r = await fetch("/api/random" + q);
  const c = await r.json();
  adopt(c, c.seed ?? seed);
  STATUS(seed != null ? `已按种子 ${seed}` : "已随机");
}

/* ---------------- 生成 / 历史 ---------------- */
async function doGenerate() {
  $("#btnGen").disabled = true;
  STATUS("生成中…约 15 秒");
  try {
    const body = params();
    const channel = $("#channel")?.value || "doubao";
    body.channel = channel;
    body.noWm = $("#noWm")?.checked !== false;
    body.seed = Math.floor(Math.random() * 1e9);
    const r = await fetch("/api/generate", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const d = await r.json();
    if (!r.ok) throw new Error(d.error || "生成失败");
    state.seed = d.seed ?? null;
    showImage(d.file, d.id);
    $("#costInfo").textContent = d.channel === "doubao"
      ? `豆包 Seedream · ${d.size ? d.size + " · " : ""}0 积分`
      : (d.credit ? `${d.credit} 积分 · ${d.account || ""}` : "已生成");
    await loadGallery();
    STATUS("完成");
  } catch (e) {
    STATUS("失败：" + e.message);
  } finally {
    $("#btnGen").disabled = false;
  }
}
const CHANNEL_HINTS = {
  doubao: "豆包：通过 DSH 上的「dsh-doubao-browser」插件出图（0 积分 · 走豆包网页额度）。需 DSH 本体在运行、该插件已加载并完成豆包登录；插件用屏幕外的 Edge 跑，不会弹窗。",
  gateway: "网关：通过 WorkBuddy 反代网关（默认 http://127.0.0.1:8787）出图。需反代网关服务在跑、并带有效 key（环境变量 WB_GATEWAY / WB_GATEWAY_KEY 可改）。",
  workbuddy: "直连：直接调 WorkBuddy 出图（约 6.91 积分/张）。只扣「当前连接的账号」（即 WorkBuddy 插件里登录的那个），不在账号池里轮询换号；需 DSH 在运行以读到当前账号。",
};
function updateChannelHint() {
  const v = $("#channel")?.value || "doubao";
  // 渠道的详细调用方式统一写在《出图渠道说明.md》，界面上不显示任何说明文字
  const el = $("#channelHint");
  if (el) el.textContent = "";
  if ($("#btnGen")) $("#btnGen").textContent = v === "doubao" ? "生成（豆包 · 0 积分）" : "生成（约 6.91 积分）";
}
$("#channel")?.addEventListener("change", updateChannelHint);
// 初始文案与提示跟着下拉当前选中项走（默认是豆包）
updateChannelHint();
function showImage(file, id) {  const img = $("#result");
  img.src = "/out/" + file;
  img.hidden = false;
  $("#empty").hidden = true;
  img.dataset.id = id || "";
}
async function loadGallery() {
  const r = await fetch("/api/gallery");
  const items = await r.json();
  $("#galleryCount").textContent = `${items.length} 张`;
  $("#gallery").innerHTML = items.slice(0, 60).map((it) =>
    `<button class="gitem" data-file="${it.file}" data-id="${it.id}" title="${it.seed ?? ""}">
      <img src="/out/${it.file}" loading="lazy" alt="${it.id}"><span>${it.id}</span><i class="gdel" data-del="${it.id}" title="删除">×</i></button>`).join("");
}

/* ---------------- 渲染全部 ---------------- */

function buildPose() {
  const el = $("#poseGrid");
  chipRow(el, MODEL.poses, state.pose, "data-pose");
  el.onclick = (e) => { const b = e.target.closest("[data-pose]"); if (!b) return; state.pose = Number(b.dataset.pose); buildPose(); updatePrompt(); };
}
function buildScene() {
  const el = $("#sceneGrid");
  chipRow(el, MODEL.scenes, state.scene, "data-scene");
  el.onclick = (e) => { const b = e.target.closest("[data-scene]"); if (!b) return; state.scene = Number(b.dataset.scene); buildScene(); updatePrompt(); };
  const pr = $("#propGrid");
  const props = MODEL.props || [];
  pr.innerHTML = props.map((x) =>
    `<button class="chip ${state.props.includes(x.id) ? "on" : ""}" data-prop="${x.id}" title="${x.text || "不带道具"}">${x.name}</button>`).join("");
  pr.onclick = (e) => {
    const b = e.target.closest("[data-prop]"); if (!b) return;
    const id = b.dataset.prop;
    if (id === "none") state.props = ["none"];
    else {
      state.props = state.props.filter((x) => x !== "none");
      const i = state.props.indexOf(id);
      if (i < 0) state.props.push(id); else state.props.splice(i, 1);
    }
    buildScene(); updatePrompt();
  };
  const at = $("#atmosGrid");
  at.innerHTML = MODEL.atmospheres.map((x) => `<button class="chip ${state.atmos.includes(x.id) ? "on" : ""}" data-atmos="${x.id}">${x.name}</button>`).join("");
  at.onclick = (e) => {
    const b = e.target.closest("[data-atmos]"); if (!b) return;
    const id = b.dataset.atmos;
    if (id === "none") state.atmos = ["none"];
    else {
      state.atmos = state.atmos.filter((x) => x !== "none");
      const i = state.atmos.indexOf(id);
      if (i < 0) state.atmos.push(id); else state.atmos.splice(i, 1);
    }
    buildScene(); updatePrompt();
  };
}
function buildView() {
  const r = $("#ratioGrid");
  chipRow(r, MODEL.ratios, state.ratio, "data-ratio");
  r.onclick = (e) => {
    const b = e.target.closest("[data-ratio]"); if (!b) return;
    state.ratio = Number(b.dataset.ratio); buildView(); updatePrompt();
  };
  // 画风（原「画风」页签并进来）
  const sg = $("#styleGrid");
  chipRow(sg, MODEL.styles, state.style, "data-style");
  sg.onclick = (e) => { const b = e.target.closest("[data-style]"); if (!b) return; state.style = Number(b.dataset.style); buildView(); updatePrompt(); };
  // 视角：景别（视野距离）+ 机位角度
  const sh = $("#shotGrid");
  chipRow(sh, MODEL.cameraShots, state.camShot, "data-shot");
  sh.onclick = (e) => {
    const b = e.target.closest("[data-shot]"); if (!b) return;
    state.camShot = Number(b.dataset.shot); buildView(); updatePrompt();
  };
  const an = $("#angleGrid");
  chipRow(an, MODEL.cameraAngles, state.camAngle, "data-angle");
  an.onclick = (e) => {
    const b = e.target.closest("[data-angle]"); if (!b) return;
    state.camAngle = Number(b.dataset.angle); buildView(); updatePrompt();
  };
  // 画面主方向：人物身体在画面中朝哪个方向（不指定=不加任何提示词）
  const fd = $("#frameDirGrid");
  if (fd) {
    chipRow(fd, MODEL.frameDirections, state.frameDir, "data-fdir");
    fd.onclick = (e) => {
      const b = e.target.closest("[data-fdir]"); if (!b) return;
      state.frameDir = Number(b.dataset.fdir); buildView(); updatePrompt();
    };
  }
  const cf = $("#camHint");
  if (cf) {
    const s = MODEL.cameraShots[state.camShot] || MODEL.cameraShots[0];
    const a = MODEL.cameraAngles[state.camAngle] || MODEL.cameraAngles[0];
    cf.textContent = s.id === "full" && a.id === "eye"
      ? "现在是默认的「全身 + 平视」，构图沿用原来的立绘取景。想让人物别撑满画面，把视野距离调到「远景」；想看侧脸/低角度，换下面的视角。改任一项后出图不再做身高归一化。"
      : `当前取景：${s.name} · ${a.name}。非「全身 + 平视」时不做身高归一化，同一角色建议固定一种景别对比出图。`;
  }
  const ef = $("#effectGrid");
  ef.innerHTML = MODEL.effects.map((x) =>
    `<button class="chip ${state.effects.includes(x.id) ? "on" : ""}" data-effect="${x.id}">${x.name}</button>`).join("");
  ef.onclick = (e) => {
    const b = e.target.closest("[data-effect]"); if (!b) return;
    const id = b.dataset.effect;
    const i = state.effects.indexOf(id);
    if (i < 0) state.effects.push(id); else state.effects.splice(i, 1);
    buildView(); updatePrompt();
  };
}

function renderAll() {
  paintAge();
  buildFaces();
  syncHair();
  paintEyes();
  buildCloth();
  $("#socks").value = state.socks;
  $("#shoes").value = state.shoes;
  paintSocks();
  buildPose();
  buildScene();
  buildView();
  updatePrompt();
}

/* ---------------- 模板 ---------------- */
let templates = [];
function tplSummary(p) {
  const bits = [];
  if (p.age) bits.push(p.age + "岁");
  const f = nameOf(MODEL.faces, p.face); if (f) bits.push(f + "脸型");
  const hl = nameOf(MODEL.backLengths, p.hairBackLength); if (hl) bits.push(hl);
  if (p.clothMode === "split") {
    const t = nameOf(MODEL.clothTops, p.clothTop);
    const b = nameOf(MODEL.clothBottoms, p.clothBottom);
    if (t) bits.push(t + (b ? "·" + b : ""));
  } else { const c = nameOf(MODEL.cloths, p.cloth); if (c) bits.push(c); }
  if (p.hairEnds && p.hairEnds !== "straight") bits.push(nameOf(MODEL.hairEnds, p.hairEnds));
  return bits.join(" · ");
}
async function loadTemplates() {
  try { templates = await (await fetch("/api/templates")).json(); } catch { templates = []; }
  renderTemplates();
}
function renderTemplates() {
  $("#tplGrid").innerHTML = templates.length ? templates.map((t) =>
    `<div class="tplcard">
      <div class="tplmeta">
        <b>${t.name}</b>
        <span class="dim">${tplSummary(t.params)}</span>
        <span class="dim">${new Date(t.created).toLocaleString("zh-CN", { hour12: false })}</span>
      </div>
      <div class="tplacts">
        <button class="mini" data-tpl-load="${t.id}">加载</button>
        <button class="mini danger" data-tpl-del="${t.id}">删除</button>
      </div>
    </div>`).join("") : `<p class="dim">还没有模板。调好参数、生成一张，然后点「保存为模板」。</p>`;
}
async function saveTpl() {
  const img = $("#result");
  if (!img || img.hidden || !img.src.includes("/out/")) return STATUS("先生成一张图，再存模板");
  const file = img.src.split("/out/").pop();
  STATUS("保存模板…");
  try {
    const r = await fetch("/api/templates", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: $("#tplName").value.trim() || "未命名", file, params: params(), prompt: $("#prompt").value }),
    });
    const d = await r.json();
    if (!r.ok) throw new Error(d.error || "保存失败");
    $("#tplName").value = "";
    await loadTemplates();
    switchTab("tpl");
    STATUS("模板已保存");
  } catch (e) { STATUS("保存失败：" + e.message); }
}
function applyTpl(id) {
  const t = templates.find((x) => x.id === id);
  if (!t) return;
  adopt(t.params, t.params.seed ?? null);
  if (t.prompt) {
    // 加载模板时应显示"保存时的那份提示词"：先自增 seq 作废 adopt() 触发的异步 updatePrompt，
    // 否则它稍后返回会把这里恢复的提示词覆盖成"按当前规则重新生成"的版本。
    promptSeq++;
    $("#prompt").value = t.prompt;
    $("#promptHint").textContent = "已载入模板保存的提示词";
  }
  if (t.preview) showImage(t.preview, t.id);
  STATUS("已加载模板：" + t.name);
}
async function delTpl(id) {
  const t = templates.find((x) => x.id === id);
  if (!t || !confirm(`删除模板「${t.name}」？只删模板，历史图不受影响。`)) return;
  try {
    const r = await fetch("/api/templates/delete", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id }) });
    if (!r.ok) throw new Error("删除失败");
    await loadTemplates();
    STATUS("模板已删除");
  } catch (e) { STATUS(e.message); }
}

/* ---------------- 事件 ---------------- */
function bind() {
  $("#age").oninput = (e) => { state.age = Number(e.target.value); paintAge(); updatePrompt(); };
  $("#faces").onclick = (e) => {
    const b = e.target.closest("[data-face]"); if (!b) return;
    state.face = Number(b.dataset.face); buildFaces(); updatePrompt();
  };
  $("#btnRandom").onclick = () => randomWith(null);
  $("#btnRandom").onclick = () => randomWith(null);

  $("#hairSubtabs").onclick = (e) => {
    const b = e.target.closest("[data-sub]"); if (!b) return;
    state.sub = b.dataset.sub; syncHair();
  };
  $("#backLen").oninput = (e) => { state.hair.len = Number(e.target.value); paintBack(); updatePrompt(); };
  $("#unifyHair").onchange = (e) => {
    state.hair.unify = e.target.checked;
    if (state.hair.unify) for (const p of HAIR_PARTS) state.hair.colors[p] = { ...state.hair.colors.back, grad: state.hair.colors.back.grad };
    buildHairColors(); updatePrompt();
  };
  $("#hairGrids")?.addEventListener("click", () => {});
  $(".pane[data-pane=hair]").onclick = (e) => {
    const t = e.target.closest("[data-part]"); if (t && t.dataset.idx !== undefined) {
      state.hair[t.dataset.part] = Number(t.dataset.idx);
      buildHairGrids(); if (t.dataset.part === "braid") paintBack(); updatePrompt();
      return;
    }
    const sw = e.target.closest(".sw"); if (!sw) return;
    const wrap = sw.closest("[data-colors]"); if (!wrap) return;
    const part = wrap.dataset.colors;
    if (sw.dataset.hc) state.hair.colors[part].color = sw.dataset.hc;
    else if (sw.dataset.hc2) state.hair.colors[part].color2 = sw.dataset.hc2;
    else return;
    if (state.hair.unify) for (const p of HAIR_PARTS) state.hair.colors[p] = { ...state.hair.colors.back };
    buildHairColors(); buildHairGrids(); paintBack(); updatePrompt();
  };
  $(".pane[data-pane=hair]").onchange = (e) => {
    const g = e.target.closest("[data-grad]"); if (!g) return;
    const part = g.dataset.grad;
    state.hair.colors[part].grad = g.checked;
    if (state.hair.unify) for (const p of HAIR_PARTS) state.hair.colors[p] = { ...state.hair.colors.back };
    buildHairColors(); buildHairGrids(); paintBack(); updatePrompt();
  };

  $("#hetero").addEventListener("change", (e) => {
    state.eyes.hetero = e.target.checked;
    paintEyes(); updatePrompt();
  });
  $("#eyeLeftColors").onclick = (e) => { const b = e.target.closest("[data-eye=left]"); if (!b) return; state.eyes.left = b.dataset.eye ?? b.getAttribute("data-eye"); };
  $("#paneEyesFix")?.remove();
  $(".pane[data-pane=eyes]").onclick = (e) => {
    const b = e.target.closest("[data-eye]"); if (!b) return;
    const v = b.getAttribute("data-eye");
    if (!state.eyes.hetero) state.eyes.same = v;
    else if (b.closest("#eyeLeftColors")) state.eyes.left = v;
    else if (b.closest("#eyeRightColors")) state.eyes.right = v;
    else state.eyes.same = v;
    paintEyes(); updatePrompt();
  };
  $("#btnHeteroPreset").onclick = () => {
    state.eyes.hetero = true; state.eyes.left = "deepblue"; state.eyes.right = "amber"; paintEyes(); updatePrompt();
  };

  $("#clothSubtabs").onclick = (e) => {
    const b = e.target.closest("[data-csub]"); if (!b) return;
    state.csub = b.dataset.csub; paintCloth();
  };
  $(".pane[data-pane=cloth]").onclick = (e) => {
    const t = e.target.closest("[data-mode],[data-set],[data-top],[data-bottom],[data-sleeve],[data-hem],[data-settopsleeve],[data-setbothehm],[data-outer],[data-hat],[data-head]");
    if (t) {
      const d = t.dataset;
      if ("mode" in d) state.cloth.mode = MODEL.clothModes[Number(d.mode)].id;
      else if ("set" in d) {
        state.cloth.set = Number(d.set);
        const cid = MODEL.cloths[state.cloth.set]?.id;
        if (cid === "yukata") {
          const si = MODEL.socks.findIndex((x) => x.id === "tabi");
          const hi = MODEL.shoes.findIndex((x) => x.id === "geta");
          if (si >= 0) state.socks = si;
          if (hi >= 0) state.shoes = hi;
          state.socksColor = "white";
          state.shoesColor = "brown";
          paintSocks();
        }
      }
      else if ("top" in d) state.cloth.top = Number(d.top);
      else if ("bottom" in d) state.cloth.bottom = Number(d.bottom);
      else if ("sleeve" in d) state.cloth.sleeve = Number(d.sleeve);
      else if ("hem" in d) state.cloth.hem = Number(d.hem);
      else if ("settopsleeve" in d) state.cloth.colors.set.topSleeve = d.settopsleeve;
      else if ("setbothehm" in d) state.cloth.colors.set.bottomHem = d.setbothehm;
      else if ("outer" in d) state.cloth.outer = Number(d.outer);
      else if ("hat" in d) state.cloth.hat = Number(d.hat);
      else if ("head" in d) state.cloth.head = Number(d.head);
      buildCloth(); updatePrompt(); return;
    }
    const dec = e.target.closest("[data-decor]");
    if (dec) {
      const id = dec.dataset.decor;
      const i = state.cloth.decor.indexOf(id);
      if (i >= 0) state.cloth.decor.splice(i, 1); else state.cloth.decor.push(id);
      buildDecor(); updatePrompt(); return;
    }
    const sw = e.target.closest(".sw");
    if (sw && sw.dataset.settopc) { state.cloth.colors.set.topColor = sw.dataset.settopc; buildSetParts(); updatePrompt(); return; }
    if (sw && sw.dataset.setbotc) { state.cloth.colors.set.bottomColor = sw.dataset.setbotc; buildSetParts(); updatePrompt(); return; }
    if (sw && sw.dataset.settopaux1) { state.cloth.colors.set.topAux1 = sw.dataset.settopaux1; buildSetParts(); updatePrompt(); return; }
    if (sw && sw.dataset.settopaux2) { state.cloth.colors.set.topAux2 = sw.dataset.settopaux2; buildSetParts(); updatePrompt(); return; }
    if (sw && sw.dataset.setbotaux1) { state.cloth.colors.set.bottomAux1 = sw.dataset.setbotaux1; buildSetParts(); updatePrompt(); return; }
    if (sw && sw.dataset.setbotaux2) { state.cloth.colors.set.bottomAux2 = sw.dataset.setbotaux2; buildSetParts(); updatePrompt(); return; }
    if (sw && sw.dataset.dec1) { state.cloth.decorColor = sw.dataset.dec1; buildDecor(); updatePrompt(); return; }
    if (sw && sw.dataset.dec2) { state.cloth.decorColor2 = sw.dataset.dec2; buildDecor(); updatePrompt(); return; }
    if (!sw) return;
    const wrap = sw.closest("[data-gcolors]"); if (!wrap) return;
    const part = wrap.dataset.gcolors; const c = state.cloth.colors[part];
    if (sw.dataset.gc) c.color = sw.dataset.gc;
    else if (sw.dataset.gcsettop) {
      c.topColor = sw.dataset.gcsettop;
      // 上下装必须两色不同：撞了就把另一件自动换掉，别让用户选到非法组合
      if (c.topColor === c.bottomColor) c.bottomColor = firstGarmentColorBesides(c.topColor);
    } else if (sw.dataset.gcsetbottom) {
      c.bottomColor = sw.dataset.gcsetbottom;
      if (c.topColor === c.bottomColor) c.topColor = firstGarmentColorBesides(c.bottomColor);
    } else if (sw.dataset.gc1) c.aux1 = sw.dataset.gc1;
    else if (sw.dataset.gc2) c.aux2 = sw.dataset.gc2;
    else return;
    buildGarmentColors(); updatePrompt();
  };
  $(".pane[data-pane=cloth]").onchange = (e) => {
    const sp = e.target.closest("[data-setsplit]");
    if (sp) {
      const c = state.cloth.colors.set;
      c.split = sp.checked;
      if (c.split && c.topColor === c.bottomColor) c.bottomColor = firstGarmentColorBesides(c.topColor);
      buildGarmentColors(); updatePrompt(); return;
    }
    if (e.target.id === "setTopAuxOn" || e.target.id === "setBottomAuxOn") {
      const isTop = e.target.id === "setTopAuxOn";
      const cs = state.cloth.colors.set;
      if (e.target.checked) {
        const pool = MODEL.garmentColors.map((x) => x.id);
        const cur = isTop ? cs.topColor : cs.bottomColor;
        const a1 = pool.find((x) => x !== cur) ?? pool[0];
        const a2 = pool.find((x) => x !== cur && x !== a1) ?? pool[0];
        if (isTop) { cs.topAux1 = a1; cs.topAux2 = a2; } else { cs.bottomAux1 = a1; cs.bottomAux2 = a2; }
      } else {
        if (isTop) { cs.topAux1 = ""; cs.topAux2 = ""; } else { cs.bottomAux1 = ""; cs.bottomAux2 = ""; }
      }
      buildSetParts(); updatePrompt(); return;
    }
    const a = e.target.closest("[data-aux]"); if (!a) return;
    const part = a.dataset.aux; const c = state.cloth.colors[part];
    if (a.checked) {
      const pool = MODEL.garmentColors.map((x) => x.id);
      c.aux1 = pool.find((x) => x !== c.color) ?? pool[0];
      c.aux2 = pool.find((x) => x !== c.color && x !== c.aux1) ?? pool[0];
    } else { c.aux1 = ""; c.aux2 = ""; }
    buildGarmentColors(); updatePrompt();
  };
  $("#socks").onchange = (e) => { state.socks = Number(e.target.value); paintSocks(); updatePrompt(); };
  $("#shoes").onchange = (e) => { state.shoes = Number(e.target.value); paintSocks(); updatePrompt(); };
  $("#sockSubtabs").onclick = (e) => {
    const b = e.target.closest("[data-ssub]"); if (!b) return;
    state.ssub = b.dataset.ssub; paintSocks();
  };
  $(".pane[data-pane=socks]").onclick = (e) => {
    const b = e.target.closest(".sw"); if (!b) return;
    if (b.dataset.sockc) state.socksColor = b.dataset.sockc;
    else if (b.dataset.shoec) state.shoesColor = b.dataset.shoec;
    else return;
    paintSocks(); updatePrompt();
  };
  $("#btnGen").onclick = doGenerate;
  $("#btnSaveTpl").onclick = saveTpl;
  $("#btnSaveTpl2").onclick = saveTpl;
  $("#tplGrid").onclick = (e) => {
    const l = e.target.closest("[data-tpl-load]"); if (l) return applyTpl(l.dataset.tplLoad);
    const d = e.target.closest("[data-tpl-del]"); if (d) return delTpl(d.dataset.tplDel);
  };
  $("#btnCopy").onclick = async () => {
    try { await navigator.clipboard.writeText($("#prompt").value); STATUS("提示词已复制"); }
    catch { $("#prompt").select(); STATUS("请手动复制"); }
  };
  $("#gallery").onclick = async (e) => {
    const del = e.target.closest("[data-del]");
    if (del) {
      if (!confirm(`删除这张历史图？\n${del.dataset.del}`)) return;
      await fetch("/api/delete", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: del.dataset.del }) });
      await loadGallery();
      STATUS("已删除");
      return;
    }
    const b = e.target.closest(".gitem"); if (!b) return;
    showImage(b.dataset.file, b.dataset.id);
  };
  $$(".tab[data-tab]").forEach((t) => t.onclick = () => switchTab(t.dataset.tab));
  document.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.target.closest("input,textarea,select") && e.target.id !== "btnGen") doGenerate();
  });
}

function switchTab(name) {
  $$(".tab[data-tab]").forEach((t) => t.classList.toggle("on", t.dataset.tab === name));
  $$(".pane").forEach((p) => p.classList.toggle("on", p.dataset.pane === name));
  if (name === "tpl") loadTemplates();
  STATUS("页签：" + name);
}

/* ---------------- 启动 ---------------- */
async function boot() {
  const [m, p] = await Promise.all([fetch("/api/model").then((r) => r.json()), fetch("/palettes.json").then((r) => r.json())]);
  MODEL = m; PAL = p;
  $$("#socks option, #shoes option").forEach((o) => o.remove());
  $("#socks").innerHTML = MODEL.socks.map((x, i) => `<option value="${i}">${x.name}</option>`).join("");
  $("#shoes").innerHTML = MODEL.shoes.map((x, i) => `<option value="${i}">${x.name}</option>`).join("");
  $("#socks").value = state.socks; $("#shoes").value = state.shoes;
  state.age = MODEL.ages[0].age;
  bind();
  renderAll();

  // 截图/调试用：?tab=hair&sub=back&len=4（放在选图之前，避免截图抓到未切换的帧）
  const q = new URLSearchParams(location.search);
  if (q.get("tab")) switchTab(q.get("tab"));
  if (q.get("sub")) { state.sub = q.get("sub"); syncHair(); }
  if (q.get("mode")) { state.cloth.mode = q.get("mode"); paintCloth(); }
  if (q.get("csub")) { state.csub = q.get("csub"); paintCloth(); }
  if (q.get("ssub")) { state.ssub = q.get("ssub"); paintSocks(); }
  if (q.get("hetero") != null) { state.eyes.hetero = q.get("hetero") === "1"; paintEyes(); }
  if (q.get("len") != null) { state.hair.len = clamp(Number(q.get("len")), 0, 9); paintBack(); }
  if (q.get("seed") != null) await randomWith(q.get("seed"));
  await loadGallery();
  STATUS("就绪");
}

boot().catch((e) => {
  STATUS("启动失败");
  const box = document.createElement("pre");
  box.style.cssText = "padding:16px;color:#a33;white-space:pre-wrap";
  box.textContent = "加载失败：" + e.message + "\n" + (e.stack || "");
  document.body.appendChild(box);
});