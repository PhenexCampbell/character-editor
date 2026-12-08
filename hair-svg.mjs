// 头发四部位预览：后发长度 / 刘海 / 辫子 / 鬓角
// 只画线稿与本次改动的部位，不排列组合。颜色用页面色板的三档 hex。
let uid = 0;
const skin = "#f3d7c3";
const skinLine = "#d8b098";
const eyeInk = "#6b5444";

const fillDef = (c1, c2) => {
  if (!c2 || c2 === c1) return { fill: c1, defs: "" };
  const id = `hg${++uid}`;
  return {
    fill: `url(#${id})`,
    defs: `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/>
    </linearGradient></defs>`,
  };
};

// 侧脸用的一点五官：眼睛+嘴，所有部位预览共用，避免看起来是白蛋
const face = (y) => `
  <ellipse cx="48" cy="${y}" rx="3.4" ry="4.4" fill="${eyeInk}"/>
  <ellipse cx="72" cy="${y}" rx="3.4" ry="4.4" fill="${eyeInk}"/>
  <path d="M55 ${y + 16} Q60 ${y + 19} 65 ${y + 16}" fill="none" stroke="${eyeInk}" stroke-width="1.4" stroke-linecap="round" opacity=".7"/>`;

const headBase = (cx, cy, rx, ry) => `
  <ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${skin}" stroke="${skinLine}" stroke-width="1.2"/>
  <ellipse cx="${cx - rx - 2}" cy="${cy + 6}" rx="4" ry="7" fill="${skin}" stroke="${skinLine}" stroke-width="1"/>
  <ellipse cx="${cx + rx + 2}" cy="${cy + 6}" rx="4" ry="7" fill="${skin}" stroke="${skinLine}" stroke-width="1"/>`;

/* ---------------- 后发（长度档位，整身小样） ---------------- */
const BACK_END = { ear: 92, chin: 102, shoulder: 118, cape: 134, midback: 152, waist: 172, hip: 206, knee: 232, ankle: 256, floor: 292 };
const BACK_IDS = ["ear", "chin", "shoulder", "cape", "midback", "waist", "hip", "knee", "ankle", "floor"];

export function backSvg(lenIdx, c1, c2) {
  const id = BACK_IDS[Math.max(0, Math.min(9, lenIdx))] ?? "shoulder";
  const end = BACK_END[id];
  const { fill, defs } = fillDef(c1, c2);
  const crown = `<path d="M60 12 C 34 12 24 32 24 52 C 24 66 28 74 30 80 C 36 62 84 62 90 80 C 92 74 96 66 96 52 C 96 32 86 12 60 12 Z" fill="${fill}"/>`;
  const curtain = `<path d="M60 16 C 30 16 26 48 27 78 L 27 ${end - 8} C 27 ${end + 4} 42 ${end + 8} 60 ${end + 6} C 78 ${end + 8} 93 ${end + 4} 93 ${end - 8} L 93 78 C 94 48 90 16 60 16 Z" fill="${fill}"/>`;
  const strand = `<path d="M40 34 C 34 66 36 ${end - 20} 40 ${end - 4}" fill="none" stroke="${c1}" stroke-width="1.4" opacity=".35"/>`;
  const tip = `<path d="M28 ${end - 2} Q60 ${end + 10} 92 ${end - 2}" fill="none" stroke="${skinLine}" stroke-width="1" opacity=".45"/>`;
  const body = `
    <rect x="52" y="72" width="16" height="14" rx="5" fill="${skin}" stroke="${skinLine}" stroke-width="1"/>
    <path d="M44 84 L76 84 L73 118 L47 118 Z" fill="#f2ede1" stroke="#d9d0c0" stroke-width="1.2"/>
    <path d="M47 118 L73 118 L86 176 L34 176 Z" fill="#f2ede1" stroke="#d9d0c0" stroke-width="1.2"/>
    <path d="M44 84 L50 92 M76 84 L70 92" fill="none" stroke="#d9d0c0" stroke-width="1"/>
    <path d="M53 176 L51 234 L58 234 L59 176 Z" fill="${skin}" stroke="${skinLine}" stroke-width="1"/>
    <path d="M67 176 L66 234 L73 234 L71 176 Z" fill="${skin}" stroke="${skinLine}" stroke-width="1"/>
    <path d="M50 234 L49 252 L60 252 L59 234 Z" fill="#7a5a45"/>
    <path d="M66 234 L65 252 L76 252 L75 234 Z" fill="#7a5a45"/>`;
  // 垂在身前的两缕发束：让「齐背 → 及膝」这几档的长度差一眼可见
  const front = end > 96 ? `<g fill="none" stroke="${fill}" stroke-width="7" stroke-linecap="round" opacity=".9">
    <path d="M45 80 C 41 ${Math.round((80 + end) / 2)} 42 ${end - 14} 44 ${end - 6}"/>
    <path d="M75 80 C 79 ${Math.round((80 + end) / 2)} 78 ${end - 14} 76 ${end - 6}"/>
  </g>` : "";
  return `<svg viewBox="0 0 120 306" xmlns="http://www.w3.org/2000/svg">${defs}
    ${curtain}${body}${front}${crown}
    ${headBase(60, 50, 24, 27)}
    ${face(54)}
    ${strand}${tip}
    ${id === "floor" ? `<path d="M27 296 Q46 304 60 296 Q74 304 93 296" fill="none" stroke="${fill}" stroke-width="6" stroke-linecap="round" opacity=".85"/>` : ""}
  </svg>`;
}
export const backCount = BACK_IDS.length;

/* ---------------- 刘海 ---------------- */
const BANGS_IDS = ["full", "wispy", "side", "center", "none"];

export function bangsSvg(idx, c1, c2) {
  const id = BANGS_IDS[Math.max(0, Math.min(4, idx))] ?? "full";
  const { fill, defs } = fillDef(c1, c2);
  const cap = `<path d="M26 34 C 34 16 48 12 60 12 C 72 12 86 16 94 34 L 94 44 C 74 36 46 36 26 44 Z" fill="${fill}"/>`;
  const shapes = {
    full: `<path d="M26 32 C 34 14 48 10 60 10 C 72 10 86 14 94 32 L 94 62 C 78 68 42 68 26 62 Z" fill="${fill}"/>`,
    wispy: `<g fill="${fill}">
        <path d="M28 30 L 40 58 L 46 30 Z"/><path d="M44 26 L 54 60 L 60 26 Z"/>
        <path d="M58 26 L 68 60 L 74 26 Z"/><path d="M72 28 L 84 58 L 92 30 Z"/>
      </g>`,
    side: `<path d="M26 30 C 34 12 50 10 62 14 C 74 18 88 26 94 44 C 80 40 62 44 40 56 C 30 50 26 40 26 30 Z" fill="${fill}"/>`,
    center: `<g fill="${fill}">
        <path d="M26 30 C 36 14 50 12 58 16 L 56 64 C 42 60 30 50 26 30 Z"/>
        <path d="M94 30 C 84 14 70 12 62 16 L 64 64 C 78 60 90 50 94 30 Z"/>
      </g>`,
    none: "",
  };
  return `<svg viewBox="0 0 120 104" xmlns="http://www.w3.org/2000/svg">${defs}
    ${headBase(60, 58, 34, 40)}
    ${face(64)}
    ${shapes[id] || ""}${cap}
  </svg>`;
}
export const bangsCount = BANGS_IDS.length;

/* ---------------- 辫子 / 扎法 ---------------- */
const BRAID_IDS = ["none", "twintail", "hightail", "lowtail", "twinbraid", "sidebraid", "bun", "halfup", "lefttail", "righttail"];
const braidChain = (x, y, n, dx, dy, color) => {
  let s = "";
  for (let i = 0; i < n; i++) {
    s += `<circle cx="${x + dx * i}" cy="${y + dy * i}" r="${10 - i * 0.9}" fill="${color}" opacity="${1 - i * 0.04}"/>`;
  }
  return s;
};

export function braidSvg(idx, c1, c2) {
  const id = BRAID_IDS[Math.max(0, Math.min(9, idx))] ?? "none";
  const { fill, defs } = fillDef(c1, c2);
  const cap = `<path d="M28 40 C 34 16 48 12 60 12 C 72 12 86 16 92 40 C 78 32 42 32 28 40 Z" fill="${fill}"/>`;
  const tails = {
    none: "",
    twintail: `<g fill="${fill}">
        <path d="M30 44 C 18 70 18 104 24 132 C 34 128 40 128 46 132 C 40 100 42 70 50 48 Z"/>
        <path d="M90 44 C 102 70 102 104 96 132 C 86 128 80 128 74 132 C 80 100 78 70 70 48 Z"/>
      </g>`,
    hightail: `<path d="M60 26 C 70 20 92 34 96 62 C 100 90 92 116 82 132 C 84 108 82 84 70 64 C 64 52 60 40 60 26 Z" fill="${fill}"/>`,
    lowtail: `<path d="M60 88 C 78 92 86 110 84 136 C 74 132 62 132 56 136 C 54 116 54 100 60 88 Z" fill="${fill}"/>`,
    twinbraid: braidChain(40, 58, 5, -2, 15, fill) + braidChain(80, 58, 5, 2, 15, fill),
    sidebraid: braidChain(88, 78, 5, -7, 11, fill),
    bun: `<circle cx="60" cy="22" r="15" fill="${fill}"/><path d="M52 22 C 56 14 66 14 68 22 C 66 30 56 30 52 22" fill="none" stroke="${c1}" stroke-width="1.2" opacity=".45"/>`,
    halfup: `<path d="M60 26 C 74 26 82 36 82 48 C 82 60 72 66 60 66 C 48 66 42 58 44 46 C 46 34 52 26 60 26 Z" fill="${fill}"/>
      <path d="M34 48 C 28 78 30 110 36 132 C 46 128 54 128 60 132 C 52 104 52 74 56 52 Z" fill="${fill}" opacity=".9"/>
      <path d="M86 48 C 92 78 90 110 84 132 C 74 128 66 128 60 132 C 68 104 68 74 64 52 Z" fill="${fill}" opacity=".9"/>`,
    lefttail: `<circle cx="34" cy="32" r="6" fill="${fill}"/>
      <path d="M34 38 C 20 62 18 96 24 134 C 34 128 44 128 50 134 C 44 98 42 66 46 40 Z" fill="${fill}"/>`,
    righttail: `<circle cx="86" cy="32" r="6" fill="${fill}"/>
      <path d="M86 38 C 100 62 102 96 96 134 C 86 128 76 128 70 134 C 76 98 78 66 74 40 Z" fill="${fill}"/>`,
  };
  return `<svg viewBox="0 0 120 150" xmlns="http://www.w3.org/2000/svg">${defs}
    ${headBase(60, 54, 27, 31)}
    ${face(58)}
    ${tails[id] || ""}${cap}
  </svg>`;
}
export const braidCount = BRAID_IDS.length;

/* ---------------- 鬓角 ---------------- */
const SIDE_IDS = ["none", "short", "long", "curl", "braid"];

export function sideSvg(idx, c1, c2) {
  const id = SIDE_IDS[Math.max(0, Math.min(4, idx))] ?? "none";
  const { fill, defs } = fillDef(c1, c2);
  const shapes = {
    none: "",
    short: `<g fill="${fill}">
        <path d="M30 58 C 22 66 22 78 26 86 C 32 82 36 76 36 66 Z"/>
        <path d="M90 58 C 98 66 98 78 94 86 C 88 82 84 76 84 66 Z"/>
      </g>`,
    long: `<g fill="${fill}">
        <path d="M30 52 C 18 70 16 100 22 122 C 32 116 38 116 44 120 C 40 96 42 72 46 58 Z"/>
        <path d="M90 52 C 102 70 104 100 98 122 C 88 116 82 116 76 120 C 80 96 78 72 74 58 Z"/>
      </g>`,
    curl: `<g fill="none" stroke="${fill}" stroke-width="7" stroke-linecap="round">
        <path d="M29 56 C 18 70 26 82 20 96 C 30 100 32 88 34 80"/>
        <path d="M91 56 C 102 70 94 82 100 96 C 90 100 88 88 86 80"/>
      </g>`,
    braid: `<g fill="${fill}">
        <circle cx="34" cy="62" r="5.2"/><circle cx="31" cy="74" r="4.8"/><circle cx="29" cy="85" r="4.4"/><circle cx="32" cy="95" r="3.8"/>
        <circle cx="86" cy="62" r="5.2"/><circle cx="89" cy="74" r="4.8"/><circle cx="91" cy="85" r="4.4"/><circle cx="88" cy="95" r="3.8"/>
      </g>`,
  };
  return `<svg viewBox="0 0 120 132" xmlns="http://www.w3.org/2000/svg">${defs}
    ${headBase(60, 54, 29, 33)}
    ${face(58)}
    ${shapes[id] || ""}
    <path d="M31 34 C 38 16 50 12 60 12 C 70 12 82 16 89 34 C 74 28 46 28 31 34 Z" fill="${fill}"/>
  </svg>`;
}
export const sideCount = SIDE_IDS.length;

/* ---------------- 发尾造型 ---------------- */
const END_IDS = ["straight", "curl", "spiral", "wave"];

export function endsSvg(idx, c1, c2) {
  const id = END_IDS[Math.max(0, Math.min(3, idx))] ?? "straight";
  const { fill, defs } = fillDef(c1, c2);
  const strand = {
    straight: `<path d="M60 10 L60 122" fill="none" stroke="${fill}" stroke-width="18" stroke-linecap="round"/>`,
    curl: `<path d="M60 10 L60 92 C 60 114 44 118 42 103 C 40 90 54 87 60 99" fill="none" stroke="${fill}" stroke-width="17" stroke-linecap="round"/>`,
    spiral: `<g fill="none" stroke="${fill}" stroke-width="7" stroke-linecap="round">
        <path d="M60 10 L60 74"/>
        <ellipse cx="60" cy="80" rx="10" ry="6"/><ellipse cx="60" cy="90" rx="10" ry="6"/>
        <ellipse cx="60" cy="100" rx="9" ry="6"/><ellipse cx="60" cy="110" rx="9" ry="6"/>
        <ellipse cx="60" cy="120" rx="8" ry="5"/>
      </g>`,
    wave: `<path d="M56 10 C 42 34 76 54 56 80 C 38 104 76 116 62 128" fill="none" stroke="${fill}" stroke-width="17" stroke-linecap="round"/>`,
  };
  return `<svg viewBox="0 0 120 140" xmlns="http://www.w3.org/2000/svg">${defs}${strand[id] || ""}</svg>`;
}
export const endsCount = END_IDS.length;

/* ---------------- 脸型小样 ---------------- */
const FACE_IDS = ["loli", "soft", "round", "oval", "sharp", "long"];
const FACE_SHAPE = {
  loli: { rx: 22, ry: 24, chin: 58, cheek: 9 },
  soft: { rx: 20, ry: 24, chin: 62, cheek: 8 },
  round: { rx: 23, ry: 24, chin: 60, cheek: 10 },
  oval: { rx: 19, ry: 25, chin: 64, cheek: 7 },
  sharp: { rx: 18, ry: 26, chin: 70, cheek: 6 },
  long: { rx: 17, ry: 27, chin: 74, cheek: 6 },
};

export function faceSvg(idx) {
  const id = FACE_IDS[Math.max(0, Math.min(5, idx))] ?? "soft";
  const s = FACE_SHAPE[id];
  const cx = 40;
  const top = 35 - s.ry;
  const side = cx - s.rx;
  const right = cx + s.rx;
  const jaw = s.chin - 8;
  return `<svg viewBox="0 0 80 88" xmlns="http://www.w3.org/2000/svg">
    <path d="M${side} 34 C ${side} ${top + 6} ${cx - 12} ${top} ${cx} ${top} C ${cx + 12} ${top} ${right} ${top + 6} ${right} 34
      C ${right} ${jaw - 4} ${cx + 9} ${s.chin} ${cx} ${s.chin}
      C ${cx - 9} ${s.chin} ${side} ${jaw - 4} ${side} 34 Z"
      fill="#f8e3d6" stroke="#e3c6b4" stroke-width="1.2"/>
    <path d="M${side} 34 C ${side} ${top + 6} ${cx - 12} ${top} ${cx} ${top} C ${cx + 12} ${top} ${right} ${top + 6} ${right} 34
      C ${right - 4} ${top + 14} ${cx + 6} ${top + 8} ${cx} ${top + 9} C ${cx - 6} ${top + 8} ${side + 4} ${top + 14} ${side} 34 Z"
      fill="#8a5d3b"/>
    <ellipse cx="${cx - 10}" cy="42" rx="4.2" ry="5.2" fill="#3a3230"/>
    <ellipse cx="${cx + 10}" cy="42" rx="4.2" ry="5.2" fill="#3a3230"/>
    <circle cx="${cx - 11.2}" cy="40.2" r="1.4" fill="#fff"/>
    <circle cx="${cx + 8.8}" cy="40.2" r="1.4" fill="#fff"/>
    <ellipse cx="${cx - 15}" cy="51" rx="${s.cheek}" ry="4" fill="#f2b7ad" opacity=".55"/>
    <ellipse cx="${cx + 15}" cy="51" rx="${s.cheek}" ry="4" fill="#f2b7ad" opacity=".55"/>
    <path d="M${cx - 4} 58 Q ${cx} 61 ${cx + 4} 58" fill="none" stroke="#b97b6b" stroke-width="1.5" stroke-linecap="round"/>
  </svg>`;
}