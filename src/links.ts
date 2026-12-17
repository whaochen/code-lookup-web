import type { CodeRecord, EquipmentLinkRule, EquipmentLinksDoc, EquipmentProfile } from "./types.js";

const BASIC_NON_REFRIGERANT_GWP_CODES = new Set([
  "180014", // CO2
  "180122", // SF6
  "180123", // NF3
  "180176", // 石化甲烷
  "180177", // 甲烷
  "GG1802", // N2O
  "GG1889", // F2
]);

export interface LinkIndex {
  doc: EquipmentLinksDoc;
  groupLabelMap: Map<string, string>;
  groupShortMap: Map<string, string>;
  poolCodesMap: Map<string, Set<string>>;
  equipmentProfileByCode: Map<string, EquipmentProfile>;
  equipmentCodesByMaterialCode: Map<string, Set<string>>;
}

export function buildLinkIndex(
  doc: EquipmentLinksDoc,
  app7Records: CodeRecord[],
  app8Records: CodeRecord[],
): LinkIndex {
  const groupLabelMap = new Map<string, string>();
  const groupShortMap = new Map<string, string>();
  for (const g of doc.equipment_groups) {
    groupLabelMap.set(g.id, g.label);
    groupShortMap.set(g.id, g.short);
  }

  // 建立附表八含氟氣體／冷媒動態池（所有有附表十 GWP 且非基礎氣體者）
  const allFluorinatedCodes = new Set<string>();
  for (const r of app8Records) {
    if (r.gwp_status === "matched" && !BASIC_NON_REFRIGERANT_GWP_CODES.has(r.code)) {
      allFluorinatedCodes.add(r.code);
    }
  }

  const poolCodesMap = new Map<string, Set<string>>();
  for (const [poolId, pool] of Object.entries(doc.material_pools)) {
    const s = new Set<string>(pool.codes);
    if (pool.include_app8_gwp_fluorinated) {
      for (const c of allFluorinatedCodes) s.add(c);
    }
    poolCodesMap.set(poolId, s);
  }

  function matchRule(eq: CodeRecord): EquipmentLinkRule | null {
    // 1. 精確代碼優先
    for (const rule of doc.rules) {
      if (rule.exact_codes.includes(eq.code)) return rule;
    }
    // 2. 名稱關鍵字次之（按規則順序）
    for (const rule of doc.rules) {
      if (rule.name_keywords.some((kw) => eq.official_name.includes(kw))) return rule;
    }
    return null;
  }

  const equipmentProfileByCode = new Map<string, EquipmentProfile>();
  const equipmentCodesByMaterialCode = new Map<string, Set<string>>();

  const addReverse = (matCode: string, eqCode: string): void => {
    let set = equipmentCodesByMaterialCode.get(matCode);
    if (!set) {
      set = new Set();
      equipmentCodesByMaterialCode.set(matCode, set);
    }
    set.add(eqCode);
  };

  for (const eq of app7Records) {
    const rule = matchRule(eq);
    if (!rule) {
      equipmentProfileByCode.set(eq.code, {
        groups: ["other_process"],
        primaryGroup: "other_process",
        rule: null,
        primaryCodes: new Set(),
        secondaryCodes: new Set(),
        reason: null,
      });
      continue;
    }

    const primaryCodes = new Set<string>();
    const secondaryCodes = new Set<string>();
    for (const pid of rule.primary_pools) {
      const pool = poolCodesMap.get(pid);
      if (pool) {
        for (const c of pool) primaryCodes.add(c);
      }
    }
    for (const pid of rule.secondary_pools) {
      const pool = poolCodesMap.get(pid);
      if (pool) {
        for (const c of pool) {
          if (!primaryCodes.has(c)) secondaryCodes.add(c);
        }
      }
    }

    const groups = [rule.group, ...(rule.extra_groups ?? [])];
    equipmentProfileByCode.set(eq.code, {
      groups,
      primaryGroup: rule.group,
      rule,
      primaryCodes,
      secondaryCodes,
      reason: rule.reason,
    });

    for (const c of primaryCodes) addReverse(c, eq.code);
    for (const c of secondaryCodes) addReverse(c, eq.code);
  }

  return {
    doc,
    groupLabelMap,
    groupShortMap,
    poolCodesMap,
    equipmentProfileByCode,
    equipmentCodesByMaterialCode,
  };
}
