import type { CodeRecord, SearchAlias, SearchHit } from "./types.js";

export function normCompact(s: string): string {
  return s.toLowerCase().replace(/[\s\u3000\-_]+/g, "");
}

export interface IndexedRecord {
  record: CodeRecord;
  codeLow: string;
  nameLow: string;
}

export interface IndexedAlias {
  alias: SearchAlias;
  termsNorm: Array<{ raw: string; low: string; compact: string }>;
}

export function buildSearchIndex(
  records: CodeRecord[],
  aliases: SearchAlias[],
): { indexedRecords: IndexedRecord[]; indexedAliases: IndexedAlias[] } {
  const indexedRecords: IndexedRecord[] = records.map((record) => ({
    record,
    codeLow: record.code.toLowerCase(),
    nameLow: record.official_name.toLowerCase(),
  }));

  const indexedAliases: IndexedAlias[] = aliases.map((alias) => ({
    alias,
    termsNorm: alias.terms.map((raw) => ({
      raw,
      low: raw.toLowerCase(),
      compact: normCompact(raw),
    })),
  }));

  return { indexedRecords, indexedAliases };
}

/**
 * 執行與 scripts/verify_codes.py 一致之檢索邏輯：
 * - 官方代碼／官方原名直接命中優先（direct_hit = true）
 * - 僅經由 search_aliases.json 命中者標記 alias_hit = true（非官方原名）
 */
export function runSearch(
  query: string,
  indexedRecords: IndexedRecord[],
  indexedAliases: IndexedAlias[],
): SearchHit[] {
  const q = query.trim();
  if (!q) {
    return indexedRecords.map((item) => ({
      record: item.record,
      direct_hit: false,
      alias_hit: false,
      alias_terms: [],
      alias_notes: [],
      score: 0,
    }));
  }

  const qLow = q.toLowerCase();
  const qCompact = normCompact(q);

  const aliasMap = new Map<string, { terms: Set<string>; notes: Set<string>; exact: boolean }>();
  for (const ia of indexedAliases) {
    const matchedTerms: string[] = [];
    let hasExact = false;
    for (const t of ia.termsNorm) {
      const exact = qLow === t.low || (qCompact.length >= 2 && qCompact === t.compact);
      const partial = !exact && qLow.length >= 2 && t.low.includes(qLow);
      if (exact || partial) {
        matchedTerms.push(t.raw);
        if (exact) hasExact = true;
      }
    }
    if (matchedTerms.length === 0) continue;
    for (const tgt of ia.alias.targets) {
      const key = `${tgt.appendix}:${tgt.code}`;
      let entry = aliasMap.get(key);
      if (!entry) {
        entry = { terms: new Set(), notes: new Set(), exact: false };
        aliasMap.set(key, entry);
      }
      for (const mt of matchedTerms) entry.terms.add(mt);
      if (ia.alias.note) entry.notes.add(ia.alias.note);
      if (hasExact) entry.exact = true;
    }
  }

  const hits: SearchHit[] = [];
  for (const item of indexedRecords) {
    const { record, codeLow, nameLow } = item;
    const codeExact = codeLow === qLow;
    const codePrefix = !codeExact && codeLow.startsWith(qLow);
    const codeIncludes = !codeExact && !codePrefix && codeLow.includes(qLow);
    const nameTrimLow = nameLow.trim();
    const nameExact = nameTrimLow === qLow;
    const namePrefix = !nameExact && nameTrimLow.startsWith(qLow);
    const nameIncludes = !nameExact && !namePrefix && nameLow.includes(qLow);

    const direct = codeExact || codePrefix || codeIncludes || nameExact || namePrefix || nameIncludes;
    const aliasInfo = aliasMap.get(`${record.appendix}:${record.code}`);
    const hasAlias = Boolean(aliasInfo && aliasInfo.terms.size > 0);

    if (!direct && !hasAlias) continue;

    let score = 0;
    if (codeExact) score = 1000;
    else if (nameExact) score = 900;
    else if (codePrefix) score = 800;
    else if (namePrefix) score = 700;
    else if (hasAlias && aliasInfo?.exact && !direct) score = 680;
    else if (nameIncludes) score = 600 - Math.min(record.official_name.length, 100);
    else if (codeIncludes) score = 500;
    else if (hasAlias) score = 420;

    // 有對應附表十 GWP 與 V2 新增給予微幅排序加權
    if (record.gwp_status === "matched") score += 15;
    if (record.v2_new) score += 10;

    hits.push({
      record,
      direct_hit: direct,
      alias_hit: !direct && hasAlias,
      alias_terms: aliasInfo ? Array.from(aliasInfo.terms) : [],
      alias_notes: aliasInfo ? Array.from(aliasInfo.notes) : [],
      score,
    });
  }

  hits.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.record.code.localeCompare(b.record.code, "en");
  });

  return hits;
}
