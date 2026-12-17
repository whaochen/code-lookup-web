const ELEMENTS = new Set([
  "H", "He", "Li", "Be", "B", "C", "N", "O", "F", "Ne", "Na", "Mg", "Al", "Si", "P", "S", "Cl", "Ar",
  "K", "Ca", "Sc", "Ti", "V", "Cr", "Mn", "Fe", "Co", "Ni", "Cu", "Zn", "Ga", "Ge", "As", "Se", "Br", "Kr",
  "Rb", "Sr", "Y", "Zr", "Nb", "Mo", "Tc", "Ru", "Rh", "Pd", "Ag", "Cd", "In", "Sn", "Sb", "Te", "I", "Xe",
  "Cs", "Ba", "La", "Ce", "Pr", "Nd", "Pm", "Sm", "Eu", "Gd", "Tb", "Dy", "Ho", "Er", "Tm", "Yb", "Lu",
  "Hf", "Ta", "W", "Re", "Os", "Ir", "Pt", "Au", "Hg", "Tl", "Pb", "Bi", "Po", "At", "Rn",
  "Fr", "Ra", "Ac", "Th", "Pa", "U", "Np", "Pu",
]);

const PREFIX_RE = /^(?:(?:cis|trans|cyc|cyclo|iso|sec|tert|neo|n|i|t|c|o|m|p|\(E\)|\(Z\)|\(E\/Z\))-?)+/;
const TOKEN_RE = /[A-Za-z0-9()[\]\-=#·]+/g;

export function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function escapeChar(ch: string): string {
  switch (ch) {
    case "&": return "&amp;";
    case "<": return "&lt;";
    case ">": return "&gt;";
    case '"': return "&quot;";
    case "'": return "&#39;";
    default: return ch;
  }
}

function isChemicalFormulaToken(tok: string): boolean {
  if (!/\d/.test(tok)) return false;
  if (tok === "CO2e") return true;

  // 排除冷媒編號（R32, R-410A, HFC-134a, HCFC-22, PFC-14, HFO-1123, FM-200 等）
  if (/^(?:R|HFC|HCFC|CFC|PFC|HFO|HCFO|HC|HFE|HCFE|FM|Halon|FC)-?[a-zA-Z]?-?\d/i.test(tok)) {
    return false;
  }
  // 排除鋼材牌號（如 S20C, S45C, SUS304）
  if (/^S\d{2}C$/.test(tok) || /^SUS\d+/.test(tok)) return false;
  // 排除常見代碼／版本／指標編號
  if (/^(?:[A-Z]{1,2}\d{3,}|[A-Z]-\d+|V\d+|AR\d+|R\d+|PM\d+|HG-\d+|GWP\d*)$/.test(tok)) {
    return false;
  }
  // 排除 IUPAC 英文詞彙（保留立體化學前綴後若仍含 3 個以上連續小寫字母則非化學式）
  const strippedPrefixes = tok.replace(/\b(?:cis|trans|cyc|cyclo|iso|sec|tert|neo)\b/g, "");
  if (/[a-z]{3,}/.test(strippedPrefixes)) return false;
  // 化學式不會出現連字號緊接數字（如 prop-1-ene, HFC-32）
  if (/-\d/.test(tok)) return false;
  // 排除單一元素後接數字再接小寫字母（如冷媒尾碼）
  if (/^[A-Z][a-z]?\d+[a-z]+$/.test(tok)) return false;

  // 剝除最外層不成對或成對包覆括號（例如 (S20C)、(CaCO3、(SiH4)）
  const inner = tok.replace(/^\(+/, "").replace(/\)+$/, "");
  if (!inner || /^S\d{2}C$/.test(inner)) return false;

  const body = inner.replace(PREFIX_RE, "");
  if (!body) return false;

  let i = 0;
  let elemCount = 0;
  let hasDigitAfterElem = false;
  let lastWasUnit = false;

  while (i < body.length) {
    const ch = body[i];
    if (ch === "(" || ch === "[") {
      lastWasUnit = false;
      i += 1;
    } else if (ch === ")" || ch === "]") {
      lastWasUnit = true;
      i += 1;
    } else if (ch === "-" || ch === "=" || ch === "#" || ch === "·") {
      lastWasUnit = false;
      i += 1;
    } else if (ch >= "0" && ch <= "9") {
      if (!lastWasUnit) return false;
      while (i < body.length && body[i] >= "0" && body[i] <= "9") i += 1;
      hasDigitAfterElem = true;
      lastWasUnit = false;
    } else if (ch >= "A" && ch <= "Z") {
      let matched = false;
      if (i + 1 < body.length && body[i + 1] >= "a" && body[i + 1] <= "z") {
        const two = body.slice(i, i + 2);
        if (ELEMENTS.has(two)) {
          elemCount += 1;
          lastWasUnit = true;
          i += 2;
          matched = true;
        }
      }
      if (!matched && ELEMENTS.has(ch)) {
        elemCount += 1;
        lastWasUnit = true;
        i += 1;
        matched = true;
      }
      if (!matched) return false;
    } else {
      return false;
    }
  }

  return elemCount >= 1 && hasDigitAfterElem;
}

/**
 * 僅在 HTML 顯示層將化學式中的原子計數渲染為 <sub>，並可同時安全高亮搜尋字。
 * 原始純文字（複製、匯出 CSV/TSV、搜尋索引）不受任何影響。
 */
export function renderChemHtml(raw: string, highlightQuery = ""): string {
  const n = raw.length;
  if (n === 0) return "";

  const isSub = new Uint8Array(n);
  TOKEN_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = TOKEN_RE.exec(raw)) !== null) {
    const tok = m[0];
    if (!isChemicalFormulaToken(tok)) continue;
    const start = m.index;
    for (let i = 1; i < tok.length; i += 1) {
      const ch = tok[i];
      if (ch >= "0" && ch <= "9") {
        const prev = tok[i - 1];
        if ((prev >= "A" && prev <= "Z") || (prev >= "a" && prev <= "z") || prev === ")" || prev === "]" || isSub[start + i - 1]) {
          isSub[start + i] = 1;
        }
      }
    }
  }

  const isMark = new Uint8Array(n);
  const q = highlightQuery.trim();
  if (q) {
    const idx = raw.toLowerCase().indexOf(q.toLowerCase());
    if (idx !== -1) {
      for (let i = idx; i < Math.min(n, idx + q.length); i += 1) {
        isMark[i] = 1;
      }
    }
  }

  // 逐字元輸出正確巢狀之 <mark>（外層）與 <sub>（內層）
  let out = "";
  let inMark = false;
  let inSub = false;
  for (let i = 0; i < n; i += 1) {
    const wantMark = isMark[i] === 1;
    const wantSub = isSub[i] === 1;
    if (inSub && (!wantSub || wantMark !== inMark)) {
      out += "</sub>";
      inSub = false;
    }
    if (inMark && !wantMark) {
      out += "</mark>";
      inMark = false;
    }
    if (wantMark && !inMark) {
      out += "<mark>";
      inMark = true;
    }
    if (wantSub && !inSub) {
      out += "<sub>";
      inSub = true;
    }
    out += escapeChar(raw[i]);
  }
  if (inSub) out += "</sub>";
  if (inMark) out += "</mark>";
  return out;
}
