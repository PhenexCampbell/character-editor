/**
 * 人物模板：参数模型 → 提示词。
 * 只负责「参数空间 + 拼提示词 + 合法组合校验」，不生图。
 * 数据结构见 character-model.json。
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const MODEL = JSON.parse(fs.readFileSync(path.join(HERE, "..", "character-model.json"), "utf8"));

export { MODEL };

function byId(list, id) {
  const x = (list || []).find((v) => v.id === id);
  if (!x) throw new Error(`未知 id: ${id}`);
  return x;
}
function safeById(list, id) {
  return (list || []).find((v) => v.id === id) ?? null;
}

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function randomCharacter(seed = Date.now()) {
  // 抽到非法组合就换一个种子重抽（短发不能扎起来这类）
  for (let attempt = 0; attempt < 40; attempt++) {
    const c = rawRandom(seed + attempt * 7919);
    if (checkOne(c).length === 0) return { ...c, seed };
  }
  return { ...rawRandom(seed), seed };
}

function rawRandom(seed) {
  const rnd = mulberry32(seed);
  const pick = (list) => list[Math.floor(rnd() * list.length)];
  const gPick = () => pick(MODEL.garmentColors);
  const age = pick(MODEL.ages);

  const hairColor = () => {
    const c1 = pick(MODEL.hairColors);
    const c2 = pick(MODEL.hairColors);
    const grad = rnd() < 0.18 && c1.id !== c2.id;
    return { color: c1.id, color2: c2.id, grad };
  };
  const backC = hairColor(), bangsC = hairColor(), braidC = hairColor(), sideC = hairColor();

  const split = rnd() < 0.5;
  const topR = pick(MODEL.clothTops);
  const botR = pick(MODEL.clothBottoms);
  const auxOn = rnd() < 0.6;
  const aux = auxOn ? [gPick().id, gPick().id] : [null, null];
  const hetero = rnd() < 0.12;
  const eyeA = pick(MODEL.eyeColors);
  const eyeB = pick(MODEL.eyeColors);

  return {
    age: age.age,
    heightCm: age.heightCm,
    headCount: age.headCount,
    face: pick(MODEL.faces).id,
    hairBackLength: pick(MODEL.backLengths).id,
    hairBangs: pick(MODEL.bangs).id,
    hairBraid: pick(MODEL.braidStyles).id,
    hairSide: pick(MODEL.sideLocks).id,
    hairEnds: pick(MODEL.hairEnds).id,
    hairBackColor: backC.color, hairBackColor2: backC.color2, hairBackGrad: backC.grad,
    hairBangsColor: bangsC.color, hairBangsColor2: bangsC.color2, hairBangsGrad: bangsC.grad,
    hairBraidColor: braidC.color, hairBraidColor2: braidC.color2, hairBraidGrad: braidC.grad,
    hairSideColor: sideC.color, hairSideColor2: sideC.color2, hairSideGrad: sideC.grad,
    eyeHetero: hetero,
    eyeColor: hetero ? eyeA.id : eyeA.id,
    eyeLeftColor: hetero ? eyeA.id : eyeA.id,
    eyeRightColor: hetero ? eyeB.id : eyeA.id,
    clothMode: split ? "split" : "set",
    cloth: pick(MODEL.cloths).id,
    clothColor: gPick().id,
    clothTop: topR.id,
    clothBottom: botR.id,
    clothTopColor: gPick().id,
    clothBottomColor: gPick().id,
    clothTopAux1: aux[0], clothTopAux2: aux[1],
    clothBottomAux1: aux[0], clothBottomAux2: aux[1],
    clothSetColor: gPick().id,
    clothSetAux1: aux[0], clothSetAux2: aux[1],
    clothOuter: pick(MODEL.outerwears).id,
    clothOuterColor: gPick().id,
    clothHat: pick(MODEL.hats).id,
    clothHatColor: gPick().id,
    clothHead: pick(MODEL.headwears).id,
    clothHeadColor: gPick().id,
    sleeveLength: pick(MODEL.sleeveLengths).id,
    hemLength: botR.skirt ? pick(MODEL.hemLengths).id : "knee",
      clothDecor: MODEL.clothDecorations.filter(() => rnd() < 0.22).slice(0, 2).map((x) => x.id),
    clothDecorColor: gPick().id,
    clothDecorColor2: gPick().id,
    socks: pick(MODEL.socks).id,
    socksColor: pick(MODEL.sockColors).id,
    shoes: pick(MODEL.shoes).id,
    shoesColor: pick(MODEL.shoeColors).id,
  };
}

export function ageOf(age) {
  return MODEL.ages.reduce(
    (best, a) => (Math.abs(a.age - age) < Math.abs(best.age - age) ? a : best),
    MODEL.ages[0]
  );
}

function hairColorPhrase(part) {
  const id1 = part.color ?? "brown";
  const id2 = part.color2 ?? id1;
  const n1 = safeById(MODEL.hairColors, id1)?.name ?? "棕";
  const n2 = safeById(MODEL.hairColors, id2)?.name ?? n1;
  if (part.grad && id1 !== id2) return { text: `从${n1}渐变到${n2}的`, grad: true };
  return { text: `${n1}的`, grad: false };
}

export function buildPrompt(c) {
  const L = (list, id) => safeById(list, id) ?? list[0];

  const back = L(MODEL.backLengths, c.hairBackLength ?? "shoulder");
  const bangs = L(MODEL.bangs, c.hairBangs ?? c.bangs ?? "full");
  const braid = L(MODEL.braidStyles, c.hairBraid ?? "none");
  const side = L(MODEL.sideLocks, c.hairSide ?? "none");
  const ends = L(MODEL.hairEnds, c.hairEnds ?? "straight");
  const face = L(MODEL.faces, c.face);
  const ageInfo = ageOf(Number(c.age ?? 12));
  const heightCm = Number(c.heightCm ?? ageInfo.heightCm);
  const headCount = Number(c.headCount ?? ageInfo.headCount);

  const hb = hairColorPhrase({ color: c.hairBackColor, color2: c.hairBackColor2, grad: c.hairBackGrad });
  const hn = hairColorPhrase({ color: c.hairBangsColor ?? c.hairBackColor, color2: c.hairBangsColor2, grad: c.hairBangsGrad });
  const hz = hairColorPhrase({ color: c.hairBraidColor ?? c.hairBackColor, color2: c.hairBraidColor2, grad: c.hairBraidGrad });
  const hs = hairColorPhrase({ color: c.hairSideColor ?? c.hairBackColor, color2: c.hairSideColor2, grad: c.hairSideGrad });
  const anyGrad = hb.grad || hn.grad || hz.grad || hs.grad;

  const braidTxt = braid.id === "none" ? "头发不扎起、自然披散" : `扎成${hz.text}${braid.text}`;
  const hairLine =
    `头发：${hb.text}${back.text}，${hn.text}${bangs.id === "none" ? "额前不留刘海" : bangs.text}，${braidTxt}，` +
    `${hs.text}${side.id === "none" ? "两侧不留鬓角" : side.text}，${ends.text}` +
    (anyGrad ? "；头发是双色渐变，两种颜色过渡自然，不是拼色块" : "");

  // 瞳色
  const eyeLId = c.eyeLeftColor ?? (c.eyeColor === "hetero" ? "deepblue" : c.eyeColor);
  const eyeRId = c.eyeRightColor ?? (c.eyeColor === "hetero" ? "amber" : c.eyeColor);
  const eyeL = L(MODEL.eyeColors, eyeLId);
  const eyeR = L(MODEL.eyeColors, eyeRId);
  const hetero = c.eyeHetero === true || c.eyeColor === "hetero" || eyeLId !== eyeRId;
  const eyeLine = hetero
    ? `眼睛：左右异色瞳（左眼${eyeL.text}，右眼${eyeR.text}），两只眼睛颜色明显不同，各自的虹膜渐变与高光都清晰`
    : `眼睛：${eyeL.text}，大眼睛带虹膜渐变与高光`;

  const bodyLine = (() => {
    const a = ageInfo.age;
    const kid = a <= 11, teen = a <= 14;
    const shape = kid
      ? "身形纤细匀称，肩窄，四肢细，按真实儿童的自然比例"
      : teen
        ? "身形纤细匀称，肩窄腰细，腿修长，按真实少女的自然比例"
        : "身形修长匀称，肩窄腰细，腿修长，按真实年轻女性的自然比例";
    const neg = "不要Q版、不要娃娃脸、不要幼儿脸、不要幼童体型、不要大头短身、不要三头身四头身、不要拉长腿、不要偷偷拔高";
    return `身体比例：${ageInfo.sizeWord}的${ageInfo.ageWord}，${shape}；${neg}。`;
  })();

// 服装
  const gar = (id) => safeById(MODEL.garmentColors, id ?? "navy") ?? { name: "藏青" };
  const gName = (p) => gar(c[`cloth${p}Color`]).name;
  const paint = (text, colorName) =>
    !text ? "" : text.includes("{color}") ? text.replace("{color}", colorName) : `${colorName}的${text}`;
  const auxUsed = new Set();
  const collectAux = (p) => {
    for (const k of ["Aux1", "Aux2"]) {
      const id = c[`cloth${p}${k}`];
      if (!id) continue;
      const x = gar(id);
      if (x?.name && x.name !== gName(p)) auxUsed.add(x.name);
    }
  };

  const cloth = safeById(MODEL.cloths, c.cloth) ?? MODEL.cloths[0];
  const ccolor = gar(c.clothColor);
  const detail = MODEL.details[0];
  const split = (c.clothMode ?? "set") === "split" && c.clothTop && c.clothBottom;
  let clothText;
  if (split) {
    const top = safeById(MODEL.clothTops, c.clothTop) ?? MODEL.clothTops[0];
    const bottom = safeById(MODEL.clothBottoms, c.clothBottom) ?? MODEL.clothBottoms[0];
    const sleeve = safeById(MODEL.sleeveLengths, c.sleeveLength ?? "long") ?? MODEL.sleeveLengths[3];
    const hem = safeById(MODEL.hemLengths, c.hemLength ?? "knee") ?? MODEL.hemLengths[1];
    const topTxt = paint(top.text, gName("Top")).replace("{detail}", detail.text);
    const botTxt = paint(bottom.text, gName("Bottom"));
    collectAux("Top"); collectAux("Bottom");
    clothText = `上衣：${topTxt}，${sleeve.text}；下装：${botTxt}${bottom.skirt ? `，${hem.text}` : ""}`;
  } else {
    collectAux("Set");
    clothText = paint(cloth.text, ccolor.name).replace("{detail}", detail.text);
  }
  const outer = safeById(MODEL.outerwears, c.clothOuter ?? "none");
  if (outer?.text) clothText += `；外套：${paint(outer.text, gName("Outer"))}`;
  const hat = safeById(MODEL.hats, c.clothHat ?? "none");
  if (hat?.text) clothText += `；帽子：${paint(hat.text, gName("Hat"))}`;
  const headw = safeById(MODEL.headwears, c.clothHead ?? "none");
  if (headw?.text) clothText += `；头饰：${paint(headw.text, gName("Head"))}`;
  if (auxUsed.size)
    clothText += `；${[...auxUsed].join("与")}只用在领口、袖口、纽扣这些小面积当点缀，不要大面积撞色`;
  const decors = (c.clothDecor ?? []).map((id) => safeById(MODEL.clothDecorations, id)).filter(Boolean);
  if (decors.length) {
    const d1 = gar(c.clothDecorColor).name;
    const d2 = c.clothDecorColor2 ? gar(c.clothDecorColor2).name : d1;
    clothText += `；装饰细节：${decors.map((x) => x.text).join("，")}，装饰本身用${d1}色${d2 !== d1 ? `与${d2}色两色搭配` : ""}，不要盖过衣服主色`;
  }

  const sock = safeById(MODEL.socks, c.socks) ?? MODEL.socks[0];
  const sockColor = safeById(MODEL.sockColors, c.socksColor ?? "white") ?? { name: "白" };
  const shoe = safeById(MODEL.shoes, c.shoes) ?? MODEL.shoes[0];
  const shoeColor = safeById(MODEL.shoeColors, c.shoesColor ?? "black") ?? { name: "黑" };
  const sockLine =
    sock.id === "none" ? "袜子：不穿袜子" : `袜子：${sockColor.name}的${sock.text}`;
  const shoeLine = `鞋：${shoeColor.name}的${shoe.text}`;

  const pose = safeById(MODEL.poses, c.pose) ?? MODEL.poses[0];
  const scene = safeById(MODEL.scenes, c.scene) ?? MODEL.scenes[0];
  const atmos = (Array.isArray(c.atmospheres) ? c.atmospheres : [])
    .map((id) => safeById(MODEL.atmospheres, id)).filter(Boolean).filter((x) => x.id !== "none");
  const st = safeById(MODEL.styles, c.style) ?? MODEL.styles[0];
  const posture = `姿势：${pose.text}`;
  const bg = scene.id === "none"
    ? "纯白背景"
    : `背景：${scene.text}${atmos.length ? "，" + atmos.map((x) => x.text).join("，") : ""}，背景略微虚化，不要挡住人物`;
  const framing = `构图：全身入画，从头顶到脚底占画面高度约九成，头顶留白约一拳，脚底贴近画布下沿，不要裁掉脚；${bg}，竖构图`;
  const closing = "只出现一个人物，空手，没有文字，不要边框，只出一张";

  const head = `画一位${ageInfo.sizeWord}的${ageInfo.ageWord}（${ageInfo.age}岁左右），脸型是${face.text}，${ageInfo.faceHint}。${ageInfo.ageNegative}`;

  return [
    `${st.text}`,
    head,
    hairLine,
    eyeLine,
    bodyLine,
    `服装：${clothText}`,
    sockLine,
    shoeLine,
    posture,
    framing,
    closing,
  ].join("。") + "。";
}

export function checkOne(c) {
  const errs = [];
  const back = safeById(MODEL.backLengths, c.hairBackLength ?? "shoulder");
  const braid = safeById(MODEL.braidStyles, c.hairBraid ?? "none");
  if (back && (back.id === "ear" || back.id === "chin") && braid && braid.id !== "none")
    errs.push("齐耳/齐下巴短发扎不起来");

  const ageInfo = ageOf(Number(c.age ?? 12));
  if (c.heightCm != null && Math.abs(Number(c.heightCm) - ageInfo.heightCm) > 0.5)
    errs.push(`身高 ${c.heightCm} 与 ${ageInfo.age} 岁档 ${ageInfo.heightCm} 差太多`);

  const hc = Number(c.heightCm ?? ageInfo.heightCm) / Number(c.headCount ?? ageInfo.headCount);
  if (hc < MODEL.heightConstraint.headCmMin || hc > MODEL.heightConstraint.headCmMax)
    errs.push(`头高 ${hc.toFixed(2)} 越界（${MODEL.heightConstraint.headCmMin}~${MODEL.heightConstraint.headCmMax}）`);

  const eyeL = c.eyeLeftColor ?? c.eyeColor;
  const eyeR = c.eyeRightColor ?? c.eyeColor;
  const hetero = c.eyeHetero === true || c.eyeColor === "hetero" || eyeL !== eyeR;
  if (hetero && eyeL === eyeR) errs.push("异色瞳左右选了同一个颜色");

  for (const p of ["Back", "Bangs", "Braid", "Side"]) {
    const g = c[`hair${p}Grad`];
    const c1 = c[`hair${p}Color`];
    const c2 = c[`hair${p}Color2`];
    if (g && c1 && c2 && c1 === c2) errs.push(`${p} 渐变两端同色`);
  }

  for (const id of c.clothDecor ?? [])
    if (!safeById(MODEL.clothDecorations, id)) errs.push(`未知装饰 ${id}`);
  if ((c.socks === "none") && c.socksColor)
    ; // 不穿袜子时不校验袜色

  return errs;
}

/* ---------------- CLI ---------------- */
const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const args = process.argv.slice(2);
  if (args[0] === "--demo") {
    const c = randomCharacter(Number(args[1] ?? 1));
    console.log(JSON.stringify(c, null, 1));
    console.log("\n--- prompt ---\n" + buildPrompt(c));
  } else if (args[0] === "--check") {
    const n = Number(args[1] ?? 100);
    let bad = 0, dup = 0;
    const seen = new Set();
    for (let i = 1; i <= n; i++) {
      const c = randomCharacter(i);
      if (checkOne(c).length) bad++;
      const key = [c.hairBackLength, c.hairBangs, c.hairBraid, c.hairSide, c.hairEnds,
        c.eyeLeftColor, c.eyeRightColor, c.face, c.clothMode, c.cloth, c.clothTop,
        c.clothBottom, c.clothDecor.join("+")].join("|");
      if (seen.has(key)) dup++; else seen.add(key);
    }
    console.log(`检查 ${n} 组：非法 ${bad} 组；重复组合 ${dup} 组`);
  } else {
    console.log(buildPrompt(randomCharacter(1)));
  }
}
