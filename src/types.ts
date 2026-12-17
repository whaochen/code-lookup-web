export type AppendixKey = "app4" | "app5" | "app7" | "app8";

export interface GwpRef {
  code: string;
  name: string;
  gwp: string;
  note: string | null;
  source_row: number;
  col_locator: string;
  citation_id: string;
}

export interface CodeRecord {
  id: string;
  appendix: AppendixKey;
  seq?: string;
  code: string;
  official_name: string;
  city?: string;
  district?: string;
  v2_new: boolean;
  gwp_status: "matched" | "not_in_source";
  gwp_refs: GwpRef[];
  source_row: number;
  citation_id: string;
}

export interface AppendixDef {
  label: string;
  short_label: string;
  name: string;
  sheet: string;
  col_letters: string;
  col_indices_1based: number[];
  headers: string[];
  code_format: string;
}

export interface AllAppendixOverview {
  label: string;
  title: string;
  col_range: string;
  count: number;
  included_in_search: boolean;
}

export interface CodesMaster {
  meta: {
    generated_at: string;
    source_file: string;
    source_sha256: string;
    citation_id: string;
    total_records: number;
    counts: {
      app4: number;
      app5: number;
      app7: number;
      app8: number;
      app10_gwp_ref: number;
      v2_new_flagged: number;
      app8_with_gwp: number;
      app10_orphan_count: number;
      app10_orphan_disabled_count: number;
    };
    appendix_defs: Record<AppendixKey, AppendixDef>;
    all_appendices: AllAppendixOverview[];
  };
  records: CodeRecord[];
}

export interface Citation {
  citation_id: string;
  title: string;
  publisher: string;
  version_date: string;
  locator: string;
  official_url: string;
  local_file: string | null;
  sha256: string | null;
  verification_status: string;
  role: string;
  notes: string;
}

export interface AliasTarget {
  appendix: AppendixKey;
  code: string;
}

export interface SearchAlias {
  id: string;
  is_official: false;
  category: string;
  terms: string[];
  targets: AliasTarget[];
  note: string;
}

export interface SearchAliasesDoc {
  meta: {
    is_official: false;
    schema_version: string;
    disclaimer: string;
    related_citation_id: string;
  };
  aliases: SearchAlias[];
}

export interface V2ChangelogItem {
  seq: number;
  code: string;
  changelog_label: string;
  raw_line: string;
  app8_source_row: number | null;
  app8_official_name: string | null;
  app10_source_rows: number[];
  app10_gwp: string | null;
  app10_note: string | null;
}

export interface V2Changelog {
  citation_id: string;
  sheet: string;
  locator: string;
  title: string;
  subtitle: string;
  total_new_items: number;
  app8_and_app10_identical: boolean;
  items: V2ChangelogItem[];
}

export interface SearchHit {
  record: CodeRecord;
  direct_hit: boolean;
  alias_hit: boolean;
  alias_terms: string[];
  alias_notes: string[];
  score: number;
}

export interface EquipmentGroupDef {
  id: string;
  label: string;
  short: string;
}

export interface MaterialPoolDef {
  label: string;
  codes: string[];
  include_app8_gwp_fluorinated?: boolean;
}

export interface EquipmentLinkRule {
  id: string;
  group: string;
  extra_groups?: string[];
  exact_codes: string[];
  name_keywords: string[];
  primary_pools: string[];
  secondary_pools: string[];
  reason: string;
}

export interface EquipmentLinksDoc {
  meta: {
    is_official: false;
    schema_version: string;
    link_type: string;
    disclaimer: string;
    related_citation_id: string;
  };
  equipment_groups: EquipmentGroupDef[];
  material_pools: Record<string, MaterialPoolDef>;
  rules: EquipmentLinkRule[];
}

export type MatchTier = "primary" | "secondary" | "none";

export interface EquipmentProfile {
  groups: string[];
  primaryGroup: string;
  rule: EquipmentLinkRule | null;
  primaryCodes: Set<string>;
  secondaryCodes: Set<string>;
  reason: string | null;
}

export interface PairedItem {
  pairId: string;
  equipment: CodeRecord;
  material: CodeRecord;
  tier: MatchTier;
}

