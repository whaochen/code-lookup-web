import { escapeHtml, renderChemHtml } from "./format.js";
import { buildLinkIndex, type LinkIndex } from "./links.js";
import { buildSearchIndex, runSearch, type IndexedAlias, type IndexedRecord } from "./search.js";
import type {
  AppendixKey,
  Citation,
  CodeRecord,
  CodesMaster,
  EquipmentLinksDoc,
  MatchTier,
  PairedItem,
  SearchAliasesDoc,
  SearchHit,
  V2Changelog,
} from "./types.js";

const MAT_PAGE_SIZE = 100;

type LinkMode = "only" | "boost" | "all";
type MainTab = "workbench" | "ref" | "guide";

interface MatDisplayHit extends SearchHit {
  tier: MatchTier;
}

const state = {
  tab: "workbench" as MainTab,
  globalQuery: "",
  eqQuery: "",
  eqGroup: "all",
  selectedEqCode: null as string | null,
  reverseMatCode: null as string | null,
  linkMode: "only" as LinkMode,
  matQuery: "",
  matV2Only: false,
  matGwpOnly: false,
  matAliasOnly: false,
  matVisibleCount: MAT_PAGE_SIZE,
  browseAllMaterials: false,
  app4Query: "",
  app5Query: "",
  pairs: [] as PairedItem[],
  activeScenario: null as string | null,
};

let masterData: CodesMaster | null = null;
let citationsMap = new Map<string, Citation>();
let citationsList: Citation[] = [];
let aliasesDoc: SearchAliasesDoc | null = null;
let changelogData: V2Changelog | null = null;
let linkIndex: LinkIndex | null = null;

let app7Index: IndexedRecord[] = [];
let app8Index: IndexedRecord[] = [];
let app4Index: IndexedRecord[] = [];
let app5Index: IndexedRecord[] = [];
let indexedAliases: IndexedAlias[] = [];

let recordById = new Map<string, CodeRecord>();
let app7ByCode = new Map<string, CodeRecord>();
let app8ByCode = new Map<string, CodeRecord>();
let currentMatHits: MatDisplayHit[] = [];
let currentMatHitById = new Map<string, MatDisplayHit>();
let currentApp4Hits: SearchHit[] = [];
let currentApp5Hits: SearchHit[] = [];

let toastTimer: number | undefined;
let debounceTimers: Record<string, number | undefined> = {};

function $(id: string): HTMLElement {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing DOM element #${id}`);
  return el;
}

function debounce(key: string, fn: () => void, ms = 150): void {
  const prev = debounceTimers[key];
  if (prev !== undefined) window.clearTimeout(prev);
  debounceTimers[key] = window.setTimeout(fn, ms);
}

function highlightText(raw: string, query: string): string {
  const q = query.trim();
  if (!q) return escapeHtml(raw);
  const idx = raw.toLowerCase().indexOf(q.toLowerCase());
  if (idx === -1) return escapeHtml(raw);
  return `${escapeHtml(raw.slice(0, idx))}<mark>${escapeHtml(raw.slice(idx, idx + q.length))}</mark>${escapeHtml(raw.slice(idx + q.length))}`;
}

function showToast(msg: string): void {
  const toast = $("toast");
  toast.textContent = msg;
  toast.classList.add("show");
  if (toastTimer !== undefined) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.classList.remove("show"), 2000);
}

async function copyText(text: string, label: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    document.body.removeChild(ta);
  }
  const preview = text.length > 36 ? `${text.slice(0, 36)}…` : text;
  showToast(`已複製${label}${preview.includes("\n") ? "" : `：${preview}`}`);
}

function updateHeaderHeight(): void {
  const h = $("site-header").offsetHeight;
  document.documentElement.style.setProperty("--header-height", `${h}px`);
}

function syncTheme(theme: "light" | "dark"): void {
  document.documentElement.setAttribute("data-theme", theme);
  $("theme-toggle").textContent = theme === "dark" ? "☀️" : "🌙";
  try {
    localStorage.setItem("code-lookup-theme", theme);
  } catch {
    // 忽略儲存限制
  }
}

function initTheme(): void {
  const urlTheme = new URLSearchParams(window.location.search).get("theme");
  let saved: string | null = null;
  try {
    saved = localStorage.getItem("code-lookup-theme");
  } catch {
    saved = null;
  }
  const prefersDark = window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false;
  const resolved: "light" | "dark" =
    urlTheme === "dark" || urlTheme === "light"
      ? urlTheme
      : saved === "dark" || saved === "light"
        ? saved
        : prefersDark
          ? "dark"
          : "light";
  syncTheme(resolved);
  $("theme-toggle").addEventListener("click", () => {
    syncTheme(document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark");
  });
}

function setTab(tab: MainTab, pushHistory = true): void {
  state.tab = tab;
  (["workbench", "ref", "guide"] as MainTab[]).forEach((t) => {
    $(`panel-${t}`).classList.toggle("active", t === tab);
    $(`tab-btn-${t}`).classList.toggle("active", t === tab);
  });

  if (pushHistory) {
    const isHttp = window.location.protocol === "http:" || window.location.protocol === "https:";
    const target = tab === "workbench" ? "/" : `/${tab}`;
    if (isHttp && ["/", "/ref", "/guide"].includes(window.location.pathname)) {
      window.history.pushState({ tab }, "", target);
    } else {
      window.location.hash = `#${tab}`;
    }
  }
  updateHeaderHeight();
}

function resolveInitialTab(): MainTab {
  const p = window.location.pathname.replace(/\/+$/, "");
  const h = window.location.hash;
  if (p.endsWith("/guide") || h === "#guide") return "guide";
  if (p.endsWith("/ref") || h === "#ref") return "ref";
  return "workbench";
}

function setMobilePane(pane: "left" | "right"): void {
  $("wb-split").dataset.mobilePane = pane;
  document.querySelectorAll<HTMLButtonElement>(".mp-btn").forEach((b) => {
    b.classList.toggle("active", b.dataset.pane === pane);
  });
}

function renderGroupChips(): void {
  if (!linkIndex || !masterData) return;
  const app7All = app7Index.map((x) => x.record);
  const counts = new Map<string, number>();
  counts.set("all", app7All.length);
  for (const r of app7All) {
    const prof = linkIndex.equipmentProfileByCode.get(r.code);
    for (const g of prof?.groups ?? ["other_process"]) {
      counts.set(g, (counts.get(g) ?? 0) + 1);
    }
  }

  $("eq-group-chips").innerHTML = linkIndex.doc.equipment_groups
    .map((g) => {
      const cnt = counts.get(g.id) ?? 0;
      const active = state.eqGroup === g.id ? " active" : "";
      return `<button type="button" class="gchip${active}" data-group="${escapeHtml(g.id)}" title="${escapeHtml(g.label)}">${escapeHtml(g.short)} (${cnt})</button>`;
    })
    .join("");
}

function effectiveEqQuery(): string {
  return state.eqQuery.trim() || state.globalQuery.trim();
}

function effectiveMatQuery(): string {
  return state.matQuery.trim() || state.globalQuery.trim();
}

function renderRefHints(): void {
  const box = $("wb-ref-hints");
  const q = state.globalQuery.trim();
  if (!q) {
    box.hidden = true;
    return;
  }
  const c4 = runSearch(q, app4Index, indexedAliases).length;
  const c5 = runSearch(q, app5Index, indexedAliases).length;
  if (c4 === 0 && c5 === 0) {
    box.hidden = true;
    return;
  }
  const parts: string[] = [];
  if (c4 > 0) {
    parts.push(`<button type="button" class="ref-hint-btn" data-goto-ref="app4">輔助參考命中：附表四・行業 ${c4} 筆 → 切換檢視</button>`);
  }
  if (c5 > 0) {
    parts.push(`<button type="button" class="ref-hint-btn" data-goto-ref="app5">輔助參考命中：附表五・郵遞區號 ${c5} 筆 → 切換檢視</button>`);
  }
  box.innerHTML = parts.join("");
  box.hidden = false;
}

function updateStepper(): void {
  const s1 = $("step-1");
  const s2 = $("step-2");
  const s3 = $("step-3");
  const hasEq = Boolean(state.selectedEqCode);
  const hasPairs = state.pairs.length > 0;
  const eqRec = state.selectedEqCode ? app7ByCode.get(state.selectedEqCode) : null;

  s1.classList.toggle("is-done", hasEq);
  s1.classList.toggle("is-active", !hasEq);
  $("step-1-num").textContent = hasEq ? "✓" : "1";
  $("step-1-desc").textContent = eqRec
    ? `已選：${eqRec.code} ${eqRec.official_name.trim()}`
    : "點左側任一設備（或點下方情境）";

  s2.classList.toggle("is-done", hasPairs);
  s2.classList.toggle("is-active", hasEq && !hasPairs);
  $("step-2-num").textContent = hasPairs ? "✓" : "2";
  $("step-2-desc").textContent = hasEq
    ? "右側已帶出建議，按「＋加入配對」"
    : "選好設備後，右側會自動帶出建議物料";

  s3.classList.toggle("is-active", hasPairs);
  s3.classList.remove("is-done");
  $("step-3-desc").textContent = hasPairs
    ? `已累積 ${state.pairs.length} 組，可直接貼進 Excel`
    : "累積後一鍵複製 TSV 或匯出 CSV";
  ($("step-quick-copy") as HTMLButtonElement).hidden = !hasPairs;
}

function copyPairsAsTsv(): void {
  if (state.pairs.length === 0) {
    showToast("配對清單為空");
    return;
  }
  const header = ["設備代碼", "設備官方名稱", "原燃物料代碼", "原燃物料官方名稱", "附表十GWP", "配對註記"].join("\t");
  const lines = state.pairs.map((p) => {
    const gwp = p.material.gwp_status === "matched" ? p.material.gwp_refs.map((g) => g.gwp).join("; ") : "";
    const note = p.tier === "primary" ? "首選建議(非官方)" : p.tier === "secondary" ? "次要建議(非官方)" : "手動自選";
    return [p.equipment.code, p.equipment.official_name.trim(), p.material.code, p.material.official_name.trim(), gwp, note].join("\t");
  });
  void copyText([header, ...lines].join("\r\n"), ` ${state.pairs.length} 組 TSV 配對表`);
}

function renderEquipmentPane(): void {
  if (!linkIndex) return;
  const q = effectiveEqQuery();
  let hits = runSearch(q, app7Index, indexedAliases);

  // 反向聯動：依右側選中的原燃物料反查適用設備
  const revBanner = $("eq-reverse-banner");
  if (state.reverseMatCode) {
    const matRec = app8ByCode.get(state.reverseMatCode);
    const allowedEqs = linkIndex.equipmentCodesByMaterialCode.get(state.reverseMatCode) ?? new Set<string>();
    hits = hits.filter((h) => allowedEqs.has(h.record.code));
    revBanner.hidden = false;
    revBanner.innerHTML =
      `<div class="link-banner-top">` +
      `<span><strong>反查結果：</strong><code>${escapeHtml(state.reverseMatCode)}</code> ${renderChemHtml(matRec?.official_name ?? "")} 的可能適用設備（非官方強制綁定）</span>` +
      `<button type="button" class="mini-btn" id="clear-reverse-btn">清除反查</button>` +
      `</div>`;
    $("clear-reverse-btn").addEventListener("click", () => {
      state.reverseMatCode = null;
      renderEquipmentPane();
    });
  } else {
    revBanner.hidden = true;
  }

  // 設備族群篩選
  if (state.eqGroup !== "all") {
    hits = hits.filter((h) => {
      const prof = linkIndex!.equipmentProfileByCode.get(h.record.code);
      return prof?.groups.includes(state.eqGroup) ?? false;
    });
  }

  $("eq-count").textContent = `${hits.length.toLocaleString("zh-TW")} 筆`;
  $("mp-cnt-left").textContent = String(hits.length);
  $("eq-clear-sel").hidden = !state.selectedEqCode;

  const tbody = $("eq-tbody");
  if (hits.length === 0) {
    tbody.innerHTML = `<tr><td colspan="3" class="empty-cell">找不到符合條件的設備代碼。</td></tr>`;
    return;
  }

  tbody.innerHTML = hits
    .map((h) => {
      const r = h.record;
      const selected = state.selectedEqCode === r.code ? " is-selected" : "";
      const prof = linkIndex!.equipmentProfileByCode.get(r.code);
      const groupShort = prof ? linkIndex!.groupShortMap.get(prof.primaryGroup) ?? "" : "";
      const sugCount = prof ? prof.primaryCodes.size + prof.secondaryCodes.size : 0;
      const sugTag =
        sugCount > 0
          ? `<span class="tag-hint-sec" title="建議可配對附表八候選數（非官方綁定）">配對建議 ${sugCount}</span>`
          : "";
      const aliasLine = h.alias_hit
        ? `<div class="alias-hit-box"><span class="tag-alias">別名</span> ${h.alias_terms.map(escapeHtml).join(" / ")}</div>`
        : "";
      return (
        `<tr class="${selected}" data-eq-code="${escapeHtml(r.code)}">` +
        `<td>` +
        `<div class="code-value">${highlightText(r.code, q)}</div>` +
        `<div class="row-sub">R${r.source_row}</div>` +
        `</td>` +
        `<td>` +
        `<div class="official-name">${h.direct_hit ? renderChemHtml(r.official_name, q) : renderChemHtml(r.official_name)}</div>` +
        `<div class="row-sub"><span class="tag-group">${escapeHtml(groupShort)}</span>${sugTag}${selected ? `<span class="tag-v2">已選取 ✓</span>` : ""}</div>` +
        `${aliasLine}` +
        `</td>` +
        `<td>` +
        `<div class="row-actions">` +
        `<button type="button" class="mini-btn" data-copy-code="${escapeHtml(r.code)}" title="複製設備代碼">複製</button>` +
        `<button type="button" class="mini-btn" data-detail-id="${escapeHtml(r.id)}" title="檢視官方來源與列號">詳情</button>` +
        `</div>` +
        `</td>` +
        `</tr>`
      );
    })
    .join("");
}

function renderMaterialPane(resetScroll = false): void {
  if (!linkIndex) return;
  const q = effectiveMatQuery();
  const hasAnyFilter = Boolean(q || state.selectedEqCode || state.matV2Only || state.matGwpOnly || state.matAliasOnly || state.browseAllMaterials);

  const welcomeEl = $("mat-welcome");
  const tableEl = $("mat-table");
  if (!hasAnyFilter) {
    welcomeEl.hidden = false;
    tableEl.hidden = true;
    $("mat-link-banner").hidden = true;
    $("mat-load-more-wrap").hidden = true;
    $("mat-count").textContent = `${app8Index.length.toLocaleString("zh-TW")} 筆（待選設備）`;
    $("mp-cnt-right").textContent = app8Index.length.toLocaleString("zh-TW");
    updateStepper();
    return;
  }
  welcomeEl.hidden = true;
  tableEl.hidden = false;

  const rawHits = runSearch(q, app8Index, indexedAliases);

  const selectedEq = state.selectedEqCode ? app7ByCode.get(state.selectedEqCode) ?? null : null;
  const eqProf = selectedEq ? linkIndex.equipmentProfileByCode.get(selectedEq.code) ?? null : null;
  const hasSuggestions = Boolean(eqProf && (eqProf.primaryCodes.size > 0 || eqProf.secondaryCodes.size > 0));

  // 附加配對層級
  let hits: MatDisplayHit[] = rawHits.map((h) => {
    let tier: MatchTier = "none";
    if (eqProf) {
      if (eqProf.primaryCodes.has(h.record.code)) tier = "primary";
      else if (eqProf.secondaryCodes.has(h.record.code)) tier = "secondary";
    }
    return { ...h, tier };
  });

  // 快速篩選
  if (state.matV2Only) hits = hits.filter((h) => h.record.v2_new);
  if (state.matGwpOnly) hits = hits.filter((h) => h.record.gwp_status === "matched");
  if (state.matAliasOnly) hits = hits.filter((h) => h.alias_hit);

  const suggestedTotal = hits.filter((h) => h.tier !== "none").length;
  const allTotalBeforeMode = hits.length;

  // 若使用者正在用全局搜尋且右側搜到了明確關鍵字（例如搜「乙炔」），自動不強制隱藏非建議項
  const effectiveMode: LinkMode = !selectedEq || !hasSuggestions ? "all" : state.linkMode;

  if (effectiveMode === "only") {
    hits = hits.filter((h) => h.tier !== "none");
  }

  // 排序：在 only 或 boost 模式下，首選 > 次要 > 一般（若無查詢則按 pool 內順序）
  if (selectedEq && hasSuggestions && effectiveMode !== "all") {
    const tierRank = (t: MatchTier): number => (t === "primary" ? 2 : t === "secondary" ? 1 : 0);
    const primaryOrder = eqProf?.rule?.primary_pools.flatMap((pid) => Array.from(linkIndex!.poolCodesMap.get(pid) ?? [])) ?? [];
    const orderMap = new Map<string, number>();
    primaryOrder.forEach((c, idx) => {
      if (!orderMap.has(c)) orderMap.set(c, idx);
    });

    hits.sort((a, b) => {
      const tr = tierRank(b.tier) - tierRank(a.tier);
      if (tr !== 0) return tr;
      if (q && b.score !== a.score) return b.score - a.score;
      const oa = orderMap.get(a.record.code) ?? 99999;
      const ob = orderMap.get(b.record.code) ?? 99999;
      if (oa !== ob) return oa - ob;
      return a.record.code.localeCompare(b.record.code, "en");
    });
  }

  currentMatHits = hits;
  currentMatHitById = new Map(hits.map((h) => [h.record.id, h]));

  // 更新聯動提示條
  const banner = $("mat-link-banner");
  if (selectedEq) {
    banner.hidden = false;
    if (hasSuggestions && eqProf) {
      banner.innerHTML =
        `<div class="link-banner-top">` +
        `<span><strong>已選設備：</strong><code>${escapeHtml(selectedEq.code)}</code> ${renderChemHtml(selectedEq.official_name.trim())} → <strong>配對建議（非官方強制綁定）</strong></span>` +
        `<div class="mode-group">` +
        `<button type="button" class="mode-btn${state.linkMode === "only" ? " active" : ""}" data-link-mode="only">僅看建議 (${suggestedTotal})</button>` +
        `<button type="button" class="mode-btn${state.linkMode === "boost" ? " active" : ""}" data-link-mode="boost">建議置頂＋全部 (${allTotalBeforeMode.toLocaleString("zh-TW")})</button>` +
        `<button type="button" class="mode-btn${state.linkMode === "all" ? " active" : ""}" data-link-mode="all">解除排序</button>` +
        `</div>` +
        `</div>` +
        `<div>${renderChemHtml(eqProf.reason ?? "")}</div>`;
    } else {
      banner.innerHTML =
        `<div class="link-banner-top">` +
        `<span><strong>已選設備：</strong><code>${escapeHtml(selectedEq.code)}</code> ${escapeHtml(selectedEq.official_name.trim())}</span>` +
        `<button type="button" class="mini-btn" data-clear-eq="1">取消選取</button>` +
        `</div>` +
        `<div>此設備無預設通用配對建議（原始《代碼檔 V2》未建立設備↔物料外鍵）；請直接於下方 6,222 筆中搜尋實際投入之原(燃)物料。</div>`;
    }
  } else {
    banner.hidden = true;
  }

  const total = hits.length;
  const shown = Math.min(total, state.matVisibleCount);
  $("mat-count").textContent = `${total.toLocaleString("zh-TW")} 筆`;
  $("mp-cnt-right").textContent = total.toLocaleString("zh-TW");

  const tbody = $("mat-tbody");
  if (total === 0) {
    const tip =
      selectedEq && effectiveMode === "only"
        ? `目前「僅看建議」下無符合條件的項目，可點擊上方「建議置頂＋全部」搜尋全部 6,222 筆。`
        : `找不到符合條件的原(燃)物料代碼。`;
    tbody.innerHTML = `<tr><td colspan="4" class="empty-cell">${tip}</td></tr>`;
    $("mat-load-more-wrap").hidden = true;
    return;
  }

  tbody.innerHTML = hits
    .slice(0, shown)
    .map((h) => {
      const r = h.record;
      const tierClass = h.tier === "primary" ? " tier-primary" : "";
      const tags: string[] = [];
      if (h.tier === "primary") tags.push(`<span class="tag-hint-primary" title="盤查配對建議（非官方強制綁定）">★ 首選建議</span>`);
      else if (h.tier === "secondary") tags.push(`<span class="tag-hint-sec" title="次要配對建議（非官方強制綁定）">○ 次要建議</span>`);
      if (r.v2_new) tags.push(`<span class="tag-v2">V2 新增</span>`);

      let noteHtml = "";
      if (r.gwp_status === "matched" && r.gwp_refs.length > 0) {
        const g = r.gwp_refs[0];
        tags.push(`<span class="tag-gwp">AR5 GWP: ${escapeHtml(g.gwp)}</span>`);
        if (g.note) noteHtml = `<div class="assoc-note">${renderChemHtml(g.note)}</div>`;
      } else if (tags.length === 0) {
        noteHtml = `<span class="tag-muted">無額外附表說明（僅依代碼表原文）</span>`;
      }

      const aliasBox = h.alias_hit
        ? `<div class="alias-hit-box"><span class="tag-alias">別名命中</span> 檢索別名（非官方：<code>${h.alias_terms.map((t) => renderChemHtml(t)).join(" / ")}</code>）→ 官方名稱：<strong>${renderChemHtml(r.official_name)}</strong></div>`
        : "";

      return (
        `<tr class="${tierClass}" data-detail-id="${escapeHtml(r.id)}">` +
        `<td>` +
        `<div class="code-value">${highlightText(r.code, q)}</div>` +
        `<div class="copy-actions">` +
        `<button type="button" class="copy-btn" data-copy-code="${escapeHtml(r.code)}">代碼</button>` +
        `<button type="button" class="copy-btn" data-copy-both="${escapeHtml(r.id)}">代碼＋名</button>` +
        `</div>` +
        `</td>` +
        `<td>` +
        `<div class="official-name">${h.direct_hit ? renderChemHtml(r.official_name, q) : renderChemHtml(r.official_name)}</div>` +
        `${aliasBox}` +
        `</td>` +
        `<td>` +
        `<div class="assoc-tags">${tags.join("")}</div>` +
        `${noteHtml}` +
        `</td>` +
        `<td>` +
        `<div class="row-actions">` +
        `<button type="button" class="mini-btn mini-btn-pair" data-add-pair="${escapeHtml(r.code)}" title="${selectedEq ? `與 ${selectedEq.code} 配對加入清單` : "請先於左側點選設備"}">＋加入配對</button>` +
        `<button type="button" class="mini-btn" data-reverse-mat="${escapeHtml(r.code)}" title="反查可能使用此物料的附表七設備">找設備</button>` +
        `</div>` +
        `</td>` +
        `</tr>`
      );
    })
    .join("");

  const loadWrap = $("mat-load-more-wrap");
  if (shown < total) {
    loadWrap.hidden = false;
    $("mat-load-more-hint").textContent = `已顯示 ${shown.toLocaleString("zh-TW")} / ${total.toLocaleString("zh-TW")} 筆`;
  } else {
    loadWrap.hidden = true;
  }

  if (resetScroll) {
    $("mat-scroll").scrollTop = 0;
  }
  updateStepper();
}

function renderRefPane(): void {
  const q4 = state.app4Query.trim();
  const h4 = runSearch(q4, app4Index, indexedAliases);
  currentApp4Hits = h4;
  $("app4-count").textContent = `${h4.length.toLocaleString("zh-TW")} 筆`;
  $("app4-tbody").innerHTML = h4.length
    ? h4
        .map(
          (h) =>
            `<tr data-detail-id="${escapeHtml(h.record.id)}">` +
            `<td>` +
            `<span class="code-value">${highlightText(h.record.code, q4)}</span> ` +
            `<div class="copy-actions">` +
            `<button type="button" class="copy-btn" data-copy-code="${escapeHtml(h.record.code)}">代碼</button>` +
            `<button type="button" class="copy-btn" data-copy-both="${escapeHtml(h.record.id)}">代碼＋名</button>` +
            `</div>` +
            `</td>` +
            `<td class="official-name">${highlightText(h.record.official_name, q4)}</td>` +
            `<td style="text-align:right;" class="tag-muted">R${h.record.source_row}</td>` +
            `</tr>`,
        )
        .join("")
    : `<tr><td colspan="3" class="empty-cell">找不到符合的行業代碼。</td></tr>`;

  const q5 = state.app5Query.trim();
  const h5 = runSearch(q5, app5Index, indexedAliases);
  currentApp5Hits = h5;
  $("app5-count").textContent = `${h5.length.toLocaleString("zh-TW")} 筆`;
  $("app5-tbody").innerHTML = h5.length
    ? h5
        .map(
          (h) =>
            `<tr data-detail-id="${escapeHtml(h.record.id)}">` +
            `<td>` +
            `<span class="code-value">${highlightText(h.record.code, q5)}</span>` +
            `<div class="copy-actions">` +
            `<button type="button" class="copy-btn" data-copy-code="${escapeHtml(h.record.code)}">代碼</button>` +
            `<button type="button" class="copy-btn" data-copy-both="${escapeHtml(h.record.id)}">代碼＋區</button>` +
            `</div>` +
            `</td>` +
            `<td>${highlightText(h.record.city ?? "", q5)}</td>` +
            `<td class="official-name">${highlightText(h.record.district ?? "", q5)}</td>` +
            `<td style="text-align:right;" class="tag-muted">R${h.record.source_row}</td>` +
            `</tr>`,
        )
        .join("")
    : `<tr><td colspan="4" class="empty-cell">找不到符合的郵遞區號。</td></tr>`;
}

function addPair(matCode: string): void {
  if (!state.selectedEqCode) {
    showToast("請先在左側點選一台附表七設備，再按「＋配對」");
    return;
  }
  const eq = app7ByCode.get(state.selectedEqCode);
  const mat = app8ByCode.get(matCode);
  if (!eq || !mat) return;
  const pairId = `${eq.code}::${mat.code}`;
  if (state.pairs.some((p) => p.pairId === pairId)) {
    showToast(`此配對已在清單中：${eq.code} ↔ ${mat.code}`);
    return;
  }
  const prof = linkIndex?.equipmentProfileByCode.get(eq.code);
  const tier: MatchTier = prof?.primaryCodes.has(mat.code)
    ? "primary"
    : prof?.secondaryCodes.has(mat.code)
      ? "secondary"
      : "none";

  state.pairs.push({ pairId, equipment: eq, material: mat, tier });
  renderTray();
  updateStepper();
  showToast(`已加入配對（第 ${state.pairs.length} 組）：${eq.code} ↔ ${mat.code}，可點右上角「配對清單」複製貼 Excel`);
}

function renderTray(): void {
  const cnt = state.pairs.length;
  $("tray-count").textContent = String(cnt);
  $("tray-toggle-btn").classList.toggle("has-items", cnt > 0);

  const body = $("tray-body");
  if (cnt === 0) {
    body.innerHTML = `<div class="empty-cell">尚未加入任何配對。<br/>在工作台左側點選設備後，點擊右側物料的「＋配對」即可累積，並一鍵貼進 Excel 或匯出 CSV。</div>`;
    return;
  }

  body.innerHTML = state.pairs
    .map((p) => {
      const gwp = p.material.gwp_status === "matched" ? p.material.gwp_refs.map((g) => g.gwp).join("; ") : "—";
      const tierLabel =
        p.tier === "primary"
          ? `<span class="tag-hint-primary">首選建議</span>`
          : p.tier === "secondary"
            ? `<span class="tag-hint-sec">次要建議</span>`
            : `<span class="tag-muted">手動自選</span>`;
      return (
        `<div class="pair-item-card">` +
        `<div class="pair-item-main">` +
        `<div><span class="app-badge app-badge-app7">附七</span> <code>${escapeHtml(p.equipment.code)}</code> <strong>${renderChemHtml(p.equipment.official_name.trim())}</strong> <span class="tag-muted">(R${p.equipment.source_row})</span></div>` +
        `<div><span class="app-badge app-badge-app8">附八</span> <code>${escapeHtml(p.material.code)}</code> <strong>${renderChemHtml(p.material.official_name.trim())}</strong> <span class="tag-muted">(R${p.material.source_row})</span></div>` +
        `<div class="assoc-tags">${tierLabel} <span class="tag-muted">附表十 GWP: ${escapeHtml(gwp)}</span></div>` +
        `</div>` +
        `<button type="button" class="mini-btn" data-remove-pair="${escapeHtml(p.pairId)}">移除</button>` +
        `</div>`
      );
    })
    .join("");
}

function csvCell(value: string | number | boolean): string {
  const s = String(value);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function downloadCsv(filename: string, header: string[], rows: Array<Array<string | number | boolean>>): void {
  const lines = [header.join(","), ...rows.map((r) => r.map(csvCell).join(","))];
  const blob = new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showToast(`已匯出 ${rows.length.toLocaleString("zh-TW")} 筆 CSV`);
}

function exportSingleTableCsv(hits: SearchHit[], label: string): void {
  if (!masterData || hits.length === 0) {
    showToast("目前沒有可匯出的資料");
    return;
  }
  const rows = hits.map((h) => {
    const r = h.record;
    const def = masterData!.meta.appendix_defs[r.appendix];
    const gwpRef = r.gwp_status === "matched" ? r.gwp_refs.map((g) => g.gwp).join("; ") : "not_in_source";
    return [def.label, r.code, r.official_name, r.v2_new ? "true" : "false", gwpRef, r.citation_id, r.source_row];
  });
  downloadCsv(`moenv-${label}-${rows.length}.csv`, ["appendix", "code", "official_name", "v2_new", "gwp_ref", "citation_id", "source_row"], rows);
}

function applyScenario(scenario: string): void {
  state.activeScenario = scenario;
  state.globalQuery = "";
  state.eqQuery = "";
  state.matQuery = "";
  state.reverseMatCode = null;
  state.matV2Only = false;
  state.matGwpOnly = false;
  state.matAliasOnly = false;
  state.matVisibleCount = MAT_PAGE_SIZE;
  ($("global-search") as HTMLInputElement).value = "";
  ($("global-search-clear") as HTMLButtonElement).hidden = true;
  ($("eq-search") as HTMLInputElement).value = "";
  ($("mat-search") as HTMLInputElement).value = "";

  const map: Record<string, { group: string; eq: string | null; mode: LinkMode; v2?: boolean }> = {
    cooling: { group: "cooling", eq: "4092", mode: "only" },
    vehicle: { group: "vehicle_mobile", eq: "B101", mode: "only" },
    gen: { group: "engine_gen", eq: "0298", mode: "only" },
    boiler_gas: { group: "boiler_furnace", eq: "0020", mode: "only" },
    power: { group: "power_gis", eq: "B301", mode: "only" },
    fire: { group: "fire", eq: "9798", mode: "only" },
    gis: { group: "power_gis", eq: "B206", mode: "only" },
    septic: { group: "septic_bio", eq: "9795", mode: "only" },
    v2: { group: "all", eq: null, mode: "all", v2: true },
  };
  const cfg = map[scenario];
  if (!cfg) return;
  state.eqGroup = cfg.group;
  state.selectedEqCode = cfg.eq;
  state.linkMode = cfg.mode;
  state.matV2Only = Boolean(cfg.v2);

  syncMatFlagChips();
  renderGroupChips();
  renderRefHints();
  renderEquipmentPane();
  renderMaterialPane(true);
  if (window.innerWidth <= 1020) setMobilePane("right");
}

function syncMatFlagChips(): void {
  document.querySelectorAll<HTMLButtonElement>("#mat-flag-chips .chip-sm").forEach((b) => {
    const f = b.dataset.flag;
    const active =
      (f === "v2_new" && state.matV2Only) ||
      (f === "has_gwp" && state.matGwpOnly) ||
      (f === "alias_only" && state.matAliasOnly);
    b.classList.toggle("active", active);
    b.setAttribute("aria-pressed", String(active));
  });
}

function openDrawer(recordId: string): void {
  const r = recordById.get(recordId);
  if (!r || !masterData) return;
  const def = masterData.meta.appendix_defs[r.appendix];
  const hit = currentMatHitById.get(recordId);

  $("drawer-badges").innerHTML =
    `<span class="app-badge app-badge-${r.appendix}">${escapeHtml(def.label)}・${escapeHtml(def.short_label)}</span>` +
    (r.v2_new ? `<span class="tag-v2">V2 新增 GG 物質</span>` : "") +
    (hit?.alias_hit ? `<span class="tag-alias">檢索別名命中（非官方原名）</span>` : "");

  $("drawer-title").innerHTML = renderChemHtml(r.official_name);
  $("drawer-sub").textContent = `官方代碼：${r.code}`;

  const gwpUrl = document.body.dataset.gwpToolboxUrl?.trim() ?? "";
  let gwpHtml = `<div class="callout callout-info">來源未收錄（<code>not_in_source</code>）：本代碼於《代碼檔 V2》附表十無對應 GWP 條目。</div>`;
  if (r.gwp_status === "matched" && r.gwp_refs.length > 0) {
    gwpHtml =
      r.gwp_refs
        .map(
          (g) =>
            `<div class="gwp-card">` +
            `<div><strong>附表十 AR5 GWP：</strong><code>${escapeHtml(g.gwp)}</code></div>` +
            `<div><strong>附表十原文名稱：</strong>${renderChemHtml(g.name)}</div>` +
            `<div><strong>附表十備註說明：</strong>${g.note ? renderChemHtml(g.note) : "（原表無備註）"}</div>` +
            `<div class="row-sub">${escapeHtml(g.col_locator)} · <button type="button" class="cite-tag" data-cite="${escapeHtml(g.citation_id)}">[${escapeHtml(g.citation_id)} 附表十 R${g.source_row}]</button></div>` +
            `</div>`,
        )
        .join("") +
      (gwpUrl
        ? `<a class="btn-primary" style="display:inline-block; text-decoration:none; margin-top:8px;" href="${escapeHtml(gwpUrl)}?q=${encodeURIComponent(r.code)}" target="_blank" rel="noopener noreferrer">前往獨立 GWP 工具箱查詢跨版本差異 →</a>`
        : `<div class="callout callout-info" style="margin-top:8px;">跨版本 GWP 連動插槽（預留）：可於獨立 GWP 工具箱搜尋 <code>${escapeHtml(r.code)}</code>。</div>`);
  }

  $("drawer-body").innerHTML =
    `<div style="display:flex; flex-wrap:wrap; gap:8px;">` +
    `<button type="button" class="btn-primary" id="d-copy-code">複製代碼</button>` +
    `<button type="button" class="btn-secondary" id="d-copy-both">複製「代碼＋官方名稱」</button>` +
    `</div>` +
    `<div class="kv-grid">` +
    `<div class="kv-item"><div class="kv-label">來源檔案</div><div class="kv-val">${escapeHtml(masterData.meta.source_file)}</div></div>` +
    `<div class="kv-item"><div class="kv-label">工作表</div><div class="kv-val">${escapeHtml(def.sheet)}</div></div>` +
    `<div class="kv-item"><div class="kv-label">附表名稱</div><div class="kv-val">${escapeHtml(def.label)}・${escapeHtml(def.name)}</div></div>` +
    `<div class="kv-item"><div class="kv-label">原始列號</div><div class="kv-val">R${r.source_row}</div></div>` +
    `<div class="kv-item"><div class="kv-label">欄位（1-based）</div><div class="kv-val">${escapeHtml(def.col_letters)}（Col ${def.col_indices_1based.join("–")}）</div></div>` +
    `<div class="kv-item"><div class="kv-label">引用編號</div><div class="kv-val"><button type="button" class="cite-tag" data-cite="${escapeHtml(r.citation_id)}">[${escapeHtml(r.citation_id)}]</button></div></div>` +
    `</div>` +
    `<div>${gwpHtml}</div>`;

  $("d-copy-code").addEventListener("click", () => void copyText(r.code, "官方代碼"));
  $("d-copy-both").addEventListener("click", () => void copyText(`${r.code} ${r.official_name}`, "代碼＋官方名稱"));

  $("drawer-backdrop").classList.add("open");
  $("detail-drawer").classList.add("open");
  $("detail-drawer").setAttribute("aria-hidden", "false");
}

function closeOverlays(): void {
  $("drawer-backdrop").classList.remove("open");
  $("detail-drawer").classList.remove("open");
  $("detail-drawer").setAttribute("aria-hidden", "true");
  $("tray-backdrop").classList.remove("open");
  $("tray-drawer").classList.remove("open");
  $("tray-drawer").setAttribute("aria-hidden", "true");
  $("cite-modal").classList.remove("open");
  $("cite-modal").setAttribute("aria-hidden", "true");
  $("help-modal").classList.remove("open");
  $("help-modal").setAttribute("aria-hidden", "true");
}

function openCitationModal(id: string): void {
  const c = citationsMap.get(id);
  if (!c) return;
  $("cite-modal-title").textContent = `[${c.citation_id}] ${c.title}`;
  $("cite-modal-body").innerHTML =
    `<p><strong>發布機關：</strong>${escapeHtml(c.publisher)}</p>` +
    `<p><strong>版本 / 日期：</strong>${escapeHtml(c.version_date)}</p>` +
    `<p><strong>關鍵定位：</strong>${escapeHtml(c.locator)}</p>` +
    (c.sha256 ? `<p><strong>SHA-256：</strong><code style="word-break:break-all;">${escapeHtml(c.sha256)}</code></p>` : "") +
    `<p><strong>說明：</strong>${escapeHtml(c.notes)}</p>` +
    `<p><a href="${escapeHtml(c.official_url)}" target="_blank" rel="noopener noreferrer" class="btn-secondary" style="display:inline-block; text-decoration:none;">開啟官方連結 ↗</a></p>`;
  $("cite-modal").classList.add("open");
  $("cite-modal").setAttribute("aria-hidden", "false");
}

function renderGuide(): void {
  if (!masterData || !changelogData || !aliasesDoc || !linkIndex) return;
  const order: AppendixKey[] = ["app7", "app8", "app4", "app5"];
  $("guide-core-cards").innerHTML = order
    .map((k) => {
      const def = masterData!.meta.appendix_defs[k];
      const cnt = masterData!.meta.counts[k];
      const role = k === "app7" || k === "app8" ? "主工作台（聯動配對）" : "輔助參考";
      return (
        `<div class="core-stat-card">` +
        `<span class="app-badge app-badge-${k}">${escapeHtml(def.label)}・${escapeHtml(def.short_label)}</span> ` +
        `<span class="tag-muted">${role}</span>` +
        `<div class="core-stat-num">${cnt.toLocaleString("zh-TW")} <small style="font-size:12px;">筆</small></div>` +
        `<div style="font-weight:600; font-size:13px;">${escapeHtml(def.name)}</div>` +
        `<div class="core-stat-meta">欄位：<code>${escapeHtml(def.col_letters)}</code>｜${escapeHtml(def.code_format)}</div>` +
        `</div>`
      );
    })
    .join("");

  $("guide-all-appendices").innerHTML = masterData.meta.all_appendices
    .map((ap) => {
      const st = ap.included_in_search
        ? `<span class="tag-v2">已納入速查器</span>`
        : ap.label === "附表十"
          ? `<span class="tag-gwp">交叉參考（129 對照 / 168 停用）</span>`
          : `<span class="tag-muted">未納入</span>`;
      return `<tr><td><strong>${escapeHtml(ap.label)}</strong></td><td>${escapeHtml(ap.title)}</td><td><code>${escapeHtml(ap.col_range)}</code></td><td style="text-align:right;">${ap.count.toLocaleString("zh-TW")}</td><td>${st}</td></tr>`;
    })
    .join("");

  $("guide-v2-tbody").innerHTML = changelogData.items
    .map((it) => {
      const r10 = it.app10_source_rows.length ? it.app10_source_rows.map((x) => `R${x}`).join(", ") : "—";
      return `<tr><td>${it.seq}</td><td><button type="button" class="code-jump-btn" data-jump-code="${escapeHtml(it.code)}">${escapeHtml(it.code)}</button></td><td>${renderChemHtml(it.app8_official_name ?? it.changelog_label)}</td><td>${it.app8_source_row ? `R${it.app8_source_row}` : "—"}</td><td>${escapeHtml(r10)}</td><td><code>${escapeHtml(it.app10_gwp ?? "—")}</code></td><td style="font-size:12px;">${renderChemHtml(it.app10_note ?? "—")}</td></tr>`;
    })
    .join("");

  $("guide-links-disclaimer").innerHTML = `<strong>非官方強制綁定聲明：</strong>${escapeHtml(linkIndex.doc.meta.disclaimer)}（定義檔：<code>src/data/equipment_material_links.json</code>，<code>is_official: false</code>，共 ${linkIndex.doc.rules.length} 條規則。）`;
  $("guide-links-tbody").innerHTML = linkIndex.doc.rules
    .map((rule) => {
      const gLabel = linkIndex!.groupLabelMap.get(rule.group) ?? rule.group;
      const condParts: string[] = [];
      if (rule.exact_codes.length) condParts.push(`代碼：${rule.exact_codes.slice(0, 8).map((c) => `<code>${c}</code>`).join(" ")}${rule.exact_codes.length > 8 ? ` 等 ${rule.exact_codes.length} 筆` : ""}`);
      if (rule.name_keywords.length) condParts.push(`關鍵字：${rule.name_keywords.join("、")}`);
      const pLabels = rule.primary_pools.map((id) => `<strong>★</strong> ${renderChemHtml(linkIndex!.doc.material_pools[id]?.label ?? id)}`);
      const sLabels = rule.secondary_pools.map((id) => `○ ${renderChemHtml(linkIndex!.doc.material_pools[id]?.label ?? id)}`);
      return `<tr><td><span class="tag-hint-primary">${escapeHtml(gLabel)}</span></td><td style="font-size:12px;">${condParts.join("<br/>")}</td><td style="font-size:12px;">${[...pLabels, ...sLabels].join("<br/>")}</td><td style="font-size:12px;">${renderChemHtml(rule.reason)}</td></tr>`;
    })
    .join("");

  $("guide-aliases-disclaimer").textContent = `${aliasesDoc.meta.disclaimer}（共 ${aliasesDoc.aliases.length} 組檢索別名。）`;
  $("guide-aliases-tbody").innerHTML = aliasesDoc.aliases
    .map((al) => `<tr><td><span class="tag-alias">${escapeHtml(al.category)}</span></td><td>${al.terms.map((t) => `<code>${renderChemHtml(t)}</code>`).join(" ")}</td><td>${al.targets.map((t) => `<button type="button" class="code-jump-btn" data-jump-code="${escapeHtml(t.code)}">${escapeHtml(t.code)}</button>`).join(" ")}</td><td style="font-size:12px;">${renderChemHtml(al.note)}</td></tr>`)
    .join("");

  const templates = [
    {
      label: "中文盤查報告書（引用代碼檔 V2）",
      text: "本報告書所列設備代碼、原(燃)物料代碼、行業代碼及郵遞區號，係依據環境部氣候變遷署發布之《溫室氣體盤查作業相關代碼檔V2》（https://ghgregistry.moenv.gov.tw/epa_ghg/Downloads/FileDownloads.aspx?Type_ID=6）工作表「代碼表」附表四、附表五、附表七及附表八填列。",
    },
    {
      label: "中文盤查報告書（代碼檔 V2 + 113 公告係數）",
      text: "本報告書之原(燃)物料與設備代碼依據環境部《溫室氣體盤查作業相關代碼檔V2》填列；溫暖化潛勢（GWP）交叉對照該檔附表十及環境部113年2月5日環部授氣字第1139101231號公告《溫室氣體排放係數》附表四辦理。",
    },
  ];
  $("guide-cite-templates").innerHTML = templates
    .map((tpl, i) => `<div class="tpl-card"><div class="tpl-label"><span>${escapeHtml(tpl.label)}</span><button type="button" class="copy-btn" data-copy-tpl="${i}">一鍵複製</button></div><div class="tpl-text">${escapeHtml(tpl.text)}</div></div>`)
    .join("");
  $("guide-cite-templates").addEventListener("click", (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>("[data-copy-tpl]");
    if (btn) {
      const tpl = templates[Number(btn.dataset.copyTpl)];
      if (tpl) void copyText(tpl.text, "引用範本");
    }
  });

  $("guide-citations-tbody").innerHTML = citationsList
    .map((c) => `<tr><td><button type="button" class="cite-tag" data-cite="${escapeHtml(c.citation_id)}">[${escapeHtml(c.citation_id)}]</button></td><td><strong>${escapeHtml(c.title)}</strong><div class="tag-muted">${escapeHtml(c.publisher)}</div></td><td>${escapeHtml(c.version_date)}</td><td style="font-size:12px;">${escapeHtml(c.locator)}</td><td><span class="tag-v2">${escapeHtml(c.verification_status)}</span><br/><a href="${escapeHtml(c.official_url)}" target="_blank" rel="noopener noreferrer" style="font-size:12px;">官方連結 ↗</a></td></tr>`)
    .join("");
}

function bindEvents(): void {
  $("tab-btn-workbench").addEventListener("click", () => setTab("workbench"));
  $("tab-btn-ref").addEventListener("click", () => setTab("ref"));
  $("tab-btn-guide").addEventListener("click", () => setTab("guide"));
  const atlasLink = document.getElementById("atlas-card-link");
  if (atlasLink) {
    atlasLink.addEventListener("click", (e) => {
      e.preventDefault();
      setTab("guide");
    });
  }
  window.addEventListener("popstate", () => setTab(resolveInitialTab(), false));
  window.addEventListener("hashchange", () => setTab(resolveInitialTab(), false));
  window.addEventListener("resize", updateHeaderHeight);
  if (typeof ResizeObserver !== "undefined") {
    new ResizeObserver(updateHeaderHeight).observe($("site-header"));
  }

  // 全局搜尋
  const gInput = $("global-search") as HTMLInputElement;
  const gClear = $("global-search-clear") as HTMLButtonElement;
  gInput.addEventListener("input", () => {
    gClear.hidden = !gInput.value.trim();
    debounce("global", () => {
      state.globalQuery = gInput.value;
      state.matVisibleCount = MAT_PAGE_SIZE;
      // 使用者輸入全局搜尋時，若有鎖定設備且為「僅看建議」，自動切換成「建議置頂＋全部」避免找不到非建議項
      if (state.globalQuery.trim() && state.selectedEqCode && state.linkMode === "only") {
        state.linkMode = "boost";
      }
      renderRefHints();
      renderEquipmentPane();
      renderMaterialPane(true);
    });
  });
  gClear.addEventListener("click", () => {
    gInput.value = "";
    gClear.hidden = true;
    state.globalQuery = "";
    renderRefHints();
    renderEquipmentPane();
    renderMaterialPane(true);
    gInput.focus();
  });

  // 輔助參考跳轉提示
  $("wb-ref-hints").addEventListener("click", (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>("[data-goto-ref]");
    if (!btn) return;
    const which = btn.dataset.gotoRef;
    if (which === "app4") {
      state.app4Query = state.globalQuery;
      ($("app4-search") as HTMLInputElement).value = state.globalQuery;
    } else if (which === "app5") {
      state.app5Query = state.globalQuery;
      ($("app5-search") as HTMLInputElement).value = state.globalQuery;
    }
    renderRefPane();
    setTab("ref");
  });

  // 情境快捷鍵（含上方條與右欄導引卡）
  $("scenario-strip").addEventListener("click", (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>("[data-scenario]");
    if (btn?.dataset.scenario) applyScenario(btn.dataset.scenario);
  });
  $("mat-welcome").addEventListener("click", (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>("[data-scenario]");
    if (btn?.dataset.scenario) applyScenario(btn.dataset.scenario);
  });
  $("mat-browse-all-btn").addEventListener("click", () => {
    state.browseAllMaterials = true;
    renderMaterialPane(true);
  });

  // 步驟導覽條與教學彈窗
  try {
    if (localStorage.getItem("code-lookup-hide-stepper") === "1") {
      $("stepper-bar").hidden = true;
    }
  } catch {
    // 忽略
  }
  $("stepper-dismiss").addEventListener("click", () => {
    $("stepper-bar").hidden = true;
    try { localStorage.setItem("code-lookup-hide-stepper", "1"); } catch { /* 忽略 */ }
  });
  $("step-quick-copy").addEventListener("click", copyPairsAsTsv);
  $("help-toggle-btn").addEventListener("click", () => {
    $("help-modal").classList.add("open");
    $("help-modal").setAttribute("aria-hidden", "false");
  });
  $("help-modal-close").addEventListener("click", closeOverlays);
  $("help-ok-btn").addEventListener("click", closeOverlays);
  $("help-modal").addEventListener("click", (e) => {
    if (e.target === $("help-modal")) closeOverlays();
  });
  $("help-show-stepper").addEventListener("click", () => {
    $("stepper-bar").hidden = false;
    try { localStorage.removeItem("code-lookup-hide-stepper"); } catch { /* 忽略 */ }
    closeOverlays();
  });

  // 手機左右欄切換
  $("mobile-pane-switch").addEventListener("click", (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>("[data-pane]");
    if (btn?.dataset.pane === "left" || btn?.dataset.pane === "right") {
      setMobilePane(btn.dataset.pane);
    }
  });

  // 左欄搜尋與族群
  const eqInput = $("eq-search") as HTMLInputElement;
  eqInput.addEventListener("input", () => {
    debounce("eq", () => {
      state.eqQuery = eqInput.value;
      renderEquipmentPane();
    });
  });
  $("eq-group-chips").addEventListener("click", (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>("[data-group]");
    if (!btn?.dataset.group) return;
    state.eqGroup = btn.dataset.group;
    renderGroupChips();
    renderEquipmentPane();
  });
  $("eq-clear-sel").addEventListener("click", () => {
    state.selectedEqCode = null;
    renderEquipmentPane();
    renderMaterialPane(true);
  });

  // 左欄點選設備（鎖定聯動）
  $("eq-tbody").addEventListener("click", (e) => {
    const target = e.target as HTMLElement;
    if (target.closest("[data-copy-code]") || target.closest("[data-detail-id]")) return;
    const tr = target.closest<HTMLTableRowElement>("tr[data-eq-code]");
    if (!tr?.dataset.eqCode) return;
    const code = tr.dataset.eqCode;
    state.selectedEqCode = state.selectedEqCode === code ? null : code;
    state.linkMode = "only";
    state.matVisibleCount = MAT_PAGE_SIZE;
    renderEquipmentPane();
    renderMaterialPane(true);
    if (state.selectedEqCode && window.innerWidth <= 1020) setMobilePane("right");
  });

  // 右欄搜尋、快篩、聯動模式
  const matInput = $("mat-search") as HTMLInputElement;
  matInput.addEventListener("input", () => {
    debounce("mat", () => {
      state.matQuery = matInput.value;
      state.matVisibleCount = MAT_PAGE_SIZE;
      renderMaterialPane(true);
    });
  });
  $("mat-flag-chips").addEventListener("click", (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>("[data-flag]");
    if (!btn?.dataset.flag) return;
    if (btn.dataset.flag === "v2_new") state.matV2Only = !state.matV2Only;
    if (btn.dataset.flag === "has_gwp") state.matGwpOnly = !state.matGwpOnly;
    if (btn.dataset.flag === "alias_only") state.matAliasOnly = !state.matAliasOnly;
    state.matVisibleCount = MAT_PAGE_SIZE;
    syncMatFlagChips();
    renderMaterialPane(true);
  });
  $("mat-link-banner").addEventListener("click", (e) => {
    const target = e.target as HTMLElement;
    const modeBtn = target.closest<HTMLButtonElement>("[data-link-mode]");
    if (modeBtn?.dataset.linkMode) {
      state.linkMode = modeBtn.dataset.linkMode as LinkMode;
      state.matVisibleCount = MAT_PAGE_SIZE;
      renderMaterialPane(true);
      return;
    }
    if (target.closest("[data-clear-eq]")) {
      state.selectedEqCode = null;
      renderEquipmentPane();
      renderMaterialPane(true);
    }
  });
  $("mat-load-more-btn").addEventListener("click", () => {
    state.matVisibleCount += MAT_PAGE_SIZE;
    renderMaterialPane(false);
  });
  $("mat-export-csv").addEventListener("click", () => exportSingleTableCsv(currentMatHits, "app8-materials"));

  // 輔助參考搜尋與匯出
  const a4Input = $("app4-search") as HTMLInputElement;
  a4Input.addEventListener("input", () => debounce("a4", () => { state.app4Query = a4Input.value; renderRefPane(); }));
  const a5Input = $("app5-search") as HTMLInputElement;
  a5Input.addEventListener("input", () => debounce("a5", () => { state.app5Query = a5Input.value; renderRefPane(); }));
  $("app4-export-csv").addEventListener("click", () => exportSingleTableCsv(currentApp4Hits, "app4-industry"));
  $("app5-export-csv").addEventListener("click", () => exportSingleTableCsv(currentApp5Hits, "app5-postal"));

  // 配對清單抽屜
  $("tray-toggle-btn").addEventListener("click", () => {
    $("tray-backdrop").classList.add("open");
    $("tray-drawer").classList.add("open");
    $("tray-drawer").setAttribute("aria-hidden", "false");
  });
  $("tray-close").addEventListener("click", closeOverlays);
  $("tray-backdrop").addEventListener("click", closeOverlays);
  $("tray-clear-all").addEventListener("click", () => {
    state.pairs = [];
    renderTray();
    updateStepper();
    showToast("已清空配對清單");
  });
  $("tray-copy-tsv").addEventListener("click", copyPairsAsTsv);
  $("tray-export-csv").addEventListener("click", () => {
    if (state.pairs.length === 0) {
      showToast("配對清單為空");
      return;
    }
    const rows = state.pairs.map((p) => {
      const gwp = p.material.gwp_status === "matched" ? p.material.gwp_refs.map((g) => g.gwp).join("; ") : "not_in_source";
      const note = p.tier === "primary" ? "workflow_hint_primary" : p.tier === "secondary" ? "workflow_hint_secondary" : "manual";
      return [p.equipment.code, p.equipment.official_name, p.equipment.source_row, p.material.code, p.material.official_name, p.material.source_row, gwp, note, "C-MOENV-CODES-V2"];
    });
    downloadCsv(`moenv-paired-codes-${rows.length}.csv`, ["eq_code", "eq_name", "eq_source_row", "mat_code", "mat_name", "mat_source_row", "gwp_ref", "link_note", "citation_id"], rows);
  });
  $("tray-body").addEventListener("click", (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>("[data-remove-pair]");
    if (!btn?.dataset.removePair) return;
    state.pairs = state.pairs.filter((p) => p.pairId !== btn.dataset.removePair);
    renderTray();
    updateStepper();
  });

  // 全域事件委派
  document.addEventListener("click", (e) => {
    const target = e.target as HTMLElement;

    const copyCode = target.closest<HTMLElement>("[data-copy-code]");
    if (copyCode?.dataset.copyCode) {
      e.stopPropagation();
      void copyText(copyCode.dataset.copyCode, "官方代碼");
      return;
    }

    const copyBoth = target.closest<HTMLElement>("[data-copy-both]");
    if (copyBoth?.dataset.copyBoth) {
      e.stopPropagation();
      const rec = recordById.get(copyBoth.dataset.copyBoth);
      if (rec) void copyText(`${rec.code} ${rec.official_name.trim()}`, "代碼＋官方名稱");
      return;
    }

    const addPairBtn = target.closest<HTMLElement>("[data-add-pair]");
    if (addPairBtn?.dataset.addPair) {
      e.stopPropagation();
      addPair(addPairBtn.dataset.addPair);
      return;
    }

    const revBtn = target.closest<HTMLElement>("[data-reverse-mat]");
    if (revBtn?.dataset.reverseMat) {
      e.stopPropagation();
      state.reverseMatCode = revBtn.dataset.reverseMat;
      state.eqGroup = "all";
      renderGroupChips();
      renderEquipmentPane();
      if (window.innerWidth <= 1020) setMobilePane("left");
      const cnt = linkIndex?.equipmentCodesByMaterialCode.get(revBtn.dataset.reverseMat)?.size ?? 0;
      showToast(cnt > 0 ? `反向反查：找到 ${cnt} 台可能相關設備` : "此物料無預設對應設備規則");
      return;
    }

    const cite = target.closest<HTMLElement>("[data-cite]");
    if (cite?.dataset.cite) {
      e.stopPropagation();
      openCitationModal(cite.dataset.cite);
      return;
    }

    const jump = target.closest<HTMLElement>("[data-jump-code]");
    if (jump?.dataset.jumpCode) {
      const code = jump.dataset.jumpCode;
      gInput.value = code;
      gClear.hidden = false;
      state.globalQuery = code;
      state.selectedEqCode = null;
      state.eqGroup = "all";
      state.reverseMatCode = null;
      renderGroupChips();
      renderRefHints();
      renderEquipmentPane();
      renderMaterialPane(true);
      setTab("workbench");
      return;
    }

    const detail = target.closest<HTMLElement>("[data-detail-id]");
    if (detail?.dataset.detailId) {
      openDrawer(detail.dataset.detailId);
    }
  });

  $("drawer-close").addEventListener("click", closeOverlays);
  $("drawer-backdrop").addEventListener("click", closeOverlays);
  $("cite-modal-close").addEventListener("click", closeOverlays);
  $("cite-modal").addEventListener("click", (e) => {
    if (e.target === $("cite-modal")) closeOverlays();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeOverlays();
  });
}

async function fetchJson<T>(filename: string): Promise<T> {
  const url = new URL(`../data/${filename}`, import.meta.url);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`無法載入 ${filename}（HTTP ${res.status}）`);
  return (await res.json()) as T;
}

async function bootstrap(): Promise<void> {
  initTheme();
  updateHeaderHeight();
  bindEvents();
  setTab(resolveInitialTab(), false);

  try {
    const [master, citations, aliases, changelog, linksDoc] = await Promise.all([
      fetchJson<CodesMaster>("codes_master.json"),
      fetchJson<Citation[]>("citations.json"),
      fetchJson<SearchAliasesDoc>("search_aliases.json"),
      fetchJson<V2Changelog>("v2_changelog.json"),
      fetchJson<EquipmentLinksDoc>("equipment_material_links.json"),
    ]);

    masterData = master;
    citationsList = citations;
    citationsMap = new Map(citations.map((c) => [c.citation_id, c]));
    aliasesDoc = aliases;
    changelogData = changelog;

    const app7: CodeRecord[] = [];
    const app8: CodeRecord[] = [];
    const app4: CodeRecord[] = [];
    const app5: CodeRecord[] = [];
    for (const r of master.records) {
      recordById.set(r.id, r);
      if (r.appendix === "app7") { app7.push(r); app7ByCode.set(r.code, r); }
      else if (r.appendix === "app8") { app8.push(r); app8ByCode.set(r.code, r); }
      else if (r.appendix === "app4") app4.push(r);
      else if (r.appendix === "app5") app5.push(r);
    }

    const built = buildSearchIndex(master.records, aliases.aliases);
    indexedAliases = built.indexedAliases;
    app7Index = built.indexedRecords.filter((x) => x.record.appendix === "app7");
    app8Index = built.indexedRecords.filter((x) => x.record.appendix === "app8");
    app4Index = built.indexedRecords.filter((x) => x.record.appendix === "app4");
    app5Index = built.indexedRecords.filter((x) => x.record.appendix === "app5");

    linkIndex = buildLinkIndex(linksDoc, app7, app8);

    renderGroupChips();
    renderEquipmentPane();
    renderMaterialPane(true);
    renderRefPane();
    renderTray();
    renderGuide();
    updateStepper();
    updateHeaderHeight();
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    $("eq-tbody").innerHTML = `<tr><td colspan="3" class="empty-cell">資料載入失敗：${escapeHtml(msg)}</td></tr>`;
    $("mat-tbody").innerHTML = `<tr><td colspan="4" class="empty-cell">資料載入失敗：${escapeHtml(msg)}</td></tr>`;
  }
}

void bootstrap();
