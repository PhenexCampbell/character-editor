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
  // 套装整件版的「上衣/下装分开配色」：两色必须不同，否则退化成整件单色
  const setSplit = !split && rnd() < 0.35;
  const setTopC = gPick();
  let setBotC = gPick();
  if (setBotC.id === setTopC.id) setBotC = { ...setBotC, id: MODEL.garmentColors.find((x) => x.id !== setTopC.id)?.id ?? setBotC.id };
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
    clothSetSplit: split ? false : setSplit,
    clothSetTopColor: setTopC.id,
    clothSetBottomColor: setBotC.id,
    clothSetTopAux1: aux[0], clothSetTopAux2: aux[1],
    clothSetBottomAux1: aux[0], clothSetBottomAux2: aux[1],
    clothSetTopSleeve: pick(MODEL.sleeveLengths).id,
    clothSetBottomHem: botR.skirt ? pick(MODEL.hemLengths).id : "knee",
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
    effects: MODEL.effects.filter(() => rnd() < 0.2).slice(0, 2).map((x) => x.id),
    props: rnd() < 0.35 ? [(MODEL.props || []).filter((x) => x.id !== "none")[Math.floor(rnd() * Math.max(1, (MODEL.props || []).length - 1))]].filter(Boolean).map((x) => x.id) : [],
    ratio: "3:4",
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
    return `身体比例：${ageInfo.sizeWord}的${ageInfo.ageWord}，${shape}；${neg}`;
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
  const ccolor = gar(c.clothSetSplit ? (c.clothSetTopColor ?? c.clothColor) : c.clothColor);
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
    const setTop = gar(c.clothSetTopColor ?? c.clothColor);
    const setBot = gar(c.clothSetBottomColor ?? c.clothColor);
    const topSleeve = safeById(MODEL.sleeveLengths, c.clothSetTopSleeve ?? c.sleeveLength ?? "long") ?? MODEL.sleeveLengths[3];
    const botHem = safeById(MODEL.hemLengths, c.clothSetBottomHem ?? c.hemLength ?? "knee") ?? MODEL.hemLengths[1];
    const twoColor = setTop.name !== setBot.name;
    let base;
    if (cloth.text.includes("{color}")) {
      base = cloth.text.replace("{color}", twoColor ? `上半身${setTop.name}色、下半身${setBot.name}色` : `${setTop.name}色`);
    } else {
      base = twoColor ? cloth.text : `${setTop.name}色的${cloth.text}`;
    }
    base = base.replace("{detail}", detail.text);
    if (twoColor) {
      base += `，上半身（上衣/上身）是${setTop.name}色，下半身（裙摆或裤子）是${setBot.name}色，上下两部分颜色明显不同，不要整件同一个颜色`;
      auxUsed.delete(setTop.name);
      auxUsed.delete(setBot.name);
    }
    // 上衣袖长 / 下装裙长
    const hemTxt = cloth.skirt === false ? botHem.text.replace("裙摆", "裤脚") : botHem.text;
    base += `；上衣${topSleeve.text}，下装${hemTxt}`;
    // 上/下各自的辅助色
    for (const id of [c.clothSetTopAux1, c.clothSetTopAux2, c.clothSetBottomAux1, c.clothSetBottomAux2]) {
      if (!id) continue;
      const x = gar(id);
      if (x?.name) auxUsed.add(x.name);
    }
    auxUsed.delete(setTop.name);
    auxUsed.delete(setBot.name);
    clothText = base;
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
  const sockThick = safeById(MODEL.sockThickness || [], c.socksThickness ?? "normal") ?? { text: "" };
  const sockLine =
    sock.id === "none"
      ? "袜子：不穿袜子，露出腿部皮肤"
      : `袜子：${sockColor.name}的${sock.text}${sockThick.text ? "，" + sockThick.text : ""}`;
  const shoeLine =
    shoe.id === "none"
      ? "鞋：不穿鞋，光脚，只看到脚和脚趾，不要画任何鞋、拖鞋或鞋带"
      : `鞋：${shoeColor.name}的${shoe.text}`;

  const pose = safeById(MODEL.poses, c.pose) ?? MODEL.poses[0];
  const scene = safeById(MODEL.scenes, c.scene) ?? MODEL.scenes[0];
  const props = (Array.isArray(c.props) ? c.props : [])
    .map((id) => safeById(MODEL.props || [], id)).filter(Boolean).filter((x) => x.id !== "none");
  const holdsSomething = props.some((p) => p.hold === true);
  const atmos = (Array.isArray(c.atmospheres) ? c.atmospheres : [])
    .map((id) => safeById(MODEL.atmospheres, id)).filter(Boolean).filter((x) => x.id !== "none");
  const effects = (Array.isArray(c.effects) ? c.effects : [])
    .map((id) => safeById(MODEL.effects, id)).filter(Boolean);
  const ratio = safeById(MODEL.ratios, c.ratio ?? "3:4") ?? MODEL.ratios[0];
  const st = safeById(MODEL.styles, c.style) ?? MODEL.styles[0];
  const shot = safeById(MODEL.cameraShots || [], c.cameraShot ?? "full") ?? (MODEL.cameraShots || [])[0];
  const angle = safeById(MODEL.cameraAngles || [], c.cameraAngle ?? "eye") ?? (MODEL.cameraAngles || [])[0];
  const frameDir = safeById(MODEL.frameDirections || [], c.frameDirection ?? "none") ?? { id: "none", text: "" };
  // 机位改了朝向时，姿势里的「正脸面对镜头」会跟它打架，先摘掉
  let poseText = pose.text;
  if (angle && angle.id !== "eye") {
    poseText = poseText
      .replace(/(?:完全)?正脸面对镜头[，、]?/g, "")
      .replace(/正脸朝上看镜头[，、]?/g, "")
      .replace(/正脸看镜头[，、]?/g, "")
      .replace(/^[，、]\s*/, "");
    // 背影机位下「看镜头 / 回头」这类词全部作废
    if (angle.id === "back") {
      poseText = poseText
        .replace(/回头看镜头/g, "脸微微转向一侧")
        .replace(/瞟向镜头|看向镜头|抬眼看镜头|看镜头/g, "看向前方");
    }
    poseText = poseText.replace(/^[，、]\s*/, "").replace(/，，+/g, "，");
  }
  const posture = `姿势：${poseText}`;
  const propLine = props.length
    ? `画面里还有：${props.map((x) => x.text).join("，")}。道具要和人物有真实的接触或呼应关系，不要悬空也不要挡住脸`
    : "";
  const bg = scene.id === "none"
    ? "纯白背景"
    : `背景：${scene.text}${atmos.length ? "，" + atmos.map((x) => x.text).join("，") : ""}，背景略微虚化，不要挡住人物`;
  const isWide = ["16:9", "3:2", "4:3"].includes(ratio.id);
  const isSquare = ratio.id === "1:1";
  const frame = pose.frame || "stand";
  const defaultCam = shot.id === "full" && angle.id === "eye";
  // 景别 + 机位：除了「全身 + 平视」走原来的三段式构图，其余都按景别自身取景描述
  const camLine = [shot.text, angle.text, angle.facing].filter(Boolean).join("；");
  // 景别与姿势的取景冲突处理：坐/躺被掐成胸像会截断身体，直接按「景别优先」兜一层
  const shotOfPose = shot.id;
  const poseConflictNote = (frame === "lie" && ["cowboy", "half", "bust", "closeup"].includes(shotOfPose))
    ? "人物是躺卧姿态，取景按上面的景别裁切，被裁掉的部分不要硬画进来"
    : "";
  const lieDir = frameDir.id === "none"
    ? "头部朝向画面右上方、双脚朝向左下方（头在右上、脚在左下），头部不要低于双脚（不要画成头低脚高），"
    : "";
  // 躺/趴/爬 这类非站姿，不能再写「头顶到脚底占九成高」，改成按横卧构图描述
  const framing = !defaultCam
    ? `构图：${isSquare ? "方" : isWide ? "横" : "竖"}构图，${camLine}${poseConflictNote ? "；" + poseConflictNote : ""}；${bg}`
    : frame === "lie"
    ? isWide || isSquare
      ? `构图：${isSquare ? "方" : "横"}构图，人物横卧在画面前景、${lieDir}身体舒展占画面宽度约七成，头到脚完整入画、不要裁切，背景铺满整个画面到四边、不要出现纯白或纯色的空条；${bg}`
      : `构图：竖构图，人物横卧在画面前景、身体大致斜向穿过画面、${lieDir}头顶与脚尖都完整入画不要裁切，四周留出呼吸空间；${bg}`
    : frame === "sit"
      ? isWide || isSquare
        ? `构图：${isSquare ? "方" : "横"}构图，人物${pose.id === "crouch" ? "蹲" : "坐"}在画面中央偏下，全身入画、头顶到脚尖完整不要裁切，人物高度约占画面七成五，左右两侧是同一次元里连续的场景，背景铺满整个画面到四边、绝对不要出现纯白或纯色的空条；${bg}`
        : `构图：全身入画，人物${pose.id === "crouch" ? "蹲" : "坐"}着，从头顶到脚尖完整不要裁切，人物高度约占画面八成，头顶留出呼吸空间，脚或腿的下缘贴近画布下沿；${bg}，竖构图`
      : isWide
        ? `构图：横构图，人物站在画面中央，全身入画、头顶到脚底完整不要裁切，人物高度约占画面高度八成，左右两侧是同一次元里连续的场景，背景铺满整个画面到四边、绝对不要出现纯白或纯色的空条；${bg}`
        : isSquare
          ? `构图：方构图，人物居中，全身入画、头顶到脚底完整不要裁切，人物高度约占画面高度八成五，背景铺满整个画面；${bg}`
          : `构图：全身入画，从头顶到脚底占画面高度约九成，头顶留白约一拳，脚底贴近画布下沿，不要裁掉脚；${bg}，竖构图`;
  const fxLine = effects.length ? `画面效果：${effects.map((x) => x.text).join("，")}` : "";
  const dirLine = frameDir.text ? `人物在画面中的朝向：${frameDir.text}` : "";
  const closing = [
    "只出现一个人物",
    holdsSomething ? "双手与道具的关系要交代清楚" : "空手",
    "没有文字",
    "不要边框",
    "只出一张",
  ].join("，");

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
    propLine,
    framing,
    dirLine,
    fxLine,
    closing,
  ].filter(Boolean).join("。") + "。";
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
  for (const id of c.effects ?? [])
    if (!safeById(MODEL.effects, id)) errs.push(`未知画面效果 ${id}`);
  for (const id of c.props ?? [])
    if (!safeById(MODEL.props || [], id)) errs.push(`未知道具 ${id}`);
  if (c.ratio && !safeById(MODEL.ratios, c.ratio)) errs.push(`未知画面比例 ${c.ratio}`);
  if (c.cameraShot && !safeById(MODEL.cameraShots || [], c.cameraShot)) errs.push(`未知景别 ${c.cameraShot}`);
  if (c.cameraAngle && !safeById(MODEL.cameraAngles || [], c.cameraAngle)) errs.push(`未知机位角度 ${c.cameraAngle}`);
  if ((c.socks === "none") && c.socksColor)
    ; // 不穿袜子时不校验袜色
  if (c.socksThickness && !safeById(MODEL.sockThickness || [], c.socksThickness))
    errs.push(`未知袜子厚度 ${c.socksThickness}`);

  if (c.clothSetTopColor && !safeById(MODEL.garmentColors, c.clothSetTopColor)) errs.push(`未知套装上衣颜色 ${c.clothSetTopColor}`);
  if (c.clothSetBottomColor && !safeById(MODEL.garmentColors, c.clothSetBottomColor)) errs.push(`未知套装下装颜色 ${c.clothSetBottomColor}`);
  if (c.clothSetTopAux1 && !safeById(MODEL.garmentColors, c.clothSetTopAux1)) errs.push(`未知套装上衣辅色1 ${c.clothSetTopAux1}`);
  if (c.clothSetTopAux2 && !safeById(MODEL.garmentColors, c.clothSetTopAux2)) errs.push(`未知套装上衣辅色2 ${c.clothSetTopAux2}`);
  if (c.clothSetBottomAux1 && !safeById(MODEL.garmentColors, c.clothSetBottomAux1)) errs.push(`未知套装下装辅色1 ${c.clothSetBottomAux1}`);
  if (c.clothSetBottomAux2 && !safeById(MODEL.garmentColors, c.clothSetBottomAux2)) errs.push(`未知套装下装辅色2 ${c.clothSetBottomAux2}`);
  if (c.clothSetTopSleeve && !safeById(MODEL.sleeveLengths, c.clothSetTopSleeve)) errs.push(`未知套装袖长 ${c.clothSetTopSleeve}`);
  if (c.clothSetBottomHem && !safeById(MODEL.hemLengths, c.clothSetBottomHem)) errs.push(`未知套装下装长度 ${c.clothSetBottomHem}`);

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
