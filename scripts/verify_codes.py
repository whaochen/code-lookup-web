#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
自動驗證閘門：檢查 6 項筆數驗收 + 9 項 Golden Search / 溯源完整性（共 15 項）。
另附加別名目標完整性與 is_official=false 檢查。
"""

from __future__ import annotations

import json
import sys
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
MASTER_PATH = ROOT / "src" / "data" / "codes_master.json"
ALIASES_PATH = ROOT / "src" / "data" / "search_aliases.json"
CHANGELOG_PATH = ROOT / "src" / "data" / "v2_changelog.json"
CITATIONS_PATH = ROOT / "src" / "data" / "citations.json"
LINKS_PATH = ROOT / "src" / "data" / "equipment_material_links.json"
GWP_RAW_PATH = ROOT / "data" / "audit" / "gwp_table10_raw.json"


def norm_compact(s: str) -> str:
    return "".join(ch for ch in s.lower() if ch not in " \t\u3000-_")


def search_records(
    query: str,
    records: list[dict[str, Any]],
    aliases: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    q = query.strip()
    if not q:
        return []
    q_low = q.lower()
    q_compact = norm_compact(q)

    # 收集別名命中的 (appendix, code) -> 命中的別名詞列表
    alias_hits: dict[tuple[str, str], list[str]] = {}
    for al in aliases:
        for term in al["terms"]:
            t_low = term.lower()
            t_compact = norm_compact(term)
            if q_low == t_low or (len(q_compact) >= 2 and q_compact == t_compact) or (len(q_low) >= 2 and q_low in t_low):
                for tgt in al["targets"]:
                    alias_hits.setdefault((tgt["appendix"], tgt["code"]), []).append(term)

    results = []
    for r in records:
        code_low = r["code"].lower()
        name_low = r["official_name"].lower()
        direct = (q_low in code_low) or (q_low in name_low)
        matched_terms = sorted(set(alias_hits.get((r["appendix"], r["code"]), [])))
        if direct or matched_terms:
            results.append(
                {
                    "record": r,
                    "direct_hit": direct,
                    "alias_hit": (not direct) and bool(matched_terms),
                    "alias_terms": matched_terms,
                }
            )
    return results


def main() -> int:
    master = json.loads(MASTER_PATH.read_text(encoding="utf-8"))
    aliases_doc = json.loads(ALIASES_PATH.read_text(encoding="utf-8"))
    changelog = json.loads(CHANGELOG_PATH.read_text(encoding="utf-8"))
    citations = json.loads(CITATIONS_PATH.read_text(encoding="utf-8"))
    gwp_raw = json.loads(GWP_RAW_PATH.read_text(encoding="utf-8"))

    records: list[dict[str, Any]] = master["records"]
    aliases: list[dict[str, Any]] = aliases_doc["aliases"]
    citation_ids = {c["citation_id"] for c in citations}

    checks: list[tuple[int, str, bool, str]] = []

    def check(num: int, name: str, cond: bool, detail: str) -> None:
        checks.append((num, name, cond, detail))

    c_app4 = sum(1 for r in records if r["appendix"] == "app4")
    c_app5 = sum(1 for r in records if r["appendix"] == "app5")
    c_app7 = sum(1 for r in records if r["appendix"] == "app7")
    c_app8 = sum(1 for r in records if r["appendix"] == "app8")
    c_app10 = len(gwp_raw)
    c_v2 = sum(1 for r in records if r["v2_new"])

    # 1-6 筆數驗收
    check(1, "附表四（行業）筆數 = 522", c_app4 == 522, f"實測 {c_app4}")
    check(2, "附表五（郵遞區號）筆數 = 371", c_app5 == 371, f"實測 {c_app5}")
    check(3, "附表七（設備）筆數 = 358", c_app7 == 358, f"實測 {c_app7}")
    check(4, "附表八（原燃物料）筆數 = 6,222", c_app8 == 6222, f"實測 {c_app8}")
    check(5, "附表十（GWP 交叉參考）筆數 = 297", c_app10 == 297, f"實測 {c_app10}")
    check(
        6,
        "V2 新增 GG 物質標記 = 20",
        c_v2 == 20 and len(changelog["items"]) == 20,
        f"主表標記 {c_v2}，表單說明 {len(changelog['items'])}",
    )

    def find_hit(query: str, appendix: str, code: str) -> dict[str, Any] | None:
        for h in search_records(query, records, aliases):
            if h["record"]["appendix"] == appendix and h["record"]["code"] == code:
                return h
        return None

    # 7-14 Golden Search
    h7 = find_hit("發電機", "app7", "0298")
    check(7, "搜「發電機」→ 附表七 0298 發電機", bool(h7 and h7["record"]["official_name"] == "發電機"), str(h7["record"]["official_name"] if h7 else "未命中"))

    h8 = find_hit("化糞池", "app7", "9795")
    check(8, "搜「化糞池」→ 附表七 9795 化糞池", bool(h8 and h8["record"]["official_name"] == "化糞池"), str(h8["record"]["official_name"] if h8 else "未命中"))

    h9 = find_hit("冰水機", "app7", "4092")
    check(9, "搜「冰水機」→ 附表七 4092 冰水機", bool(h9 and h9["record"]["official_name"] == "冰水機"), str(h9["record"]["official_name"] if h9 else "未命中"))

    h10 = find_hit("R32", "app8", "GG1839")
    check(
        10,
        "搜「R32」→ 附表八 GG1839 二氟甲烷(HFC-32)，CH2F2（且標記為別名命中）",
        bool(h10 and h10["record"]["official_name"] == "二氟甲烷(HFC-32)，CH2F2" and h10["alias_hit"]),
        f"name={h10['record']['official_name']!r}, alias_hit={h10['alias_hit']}" if h10 else "未命中",
    )

    hits_11 = [h for h in search_records("乙炔", records, aliases) if h["record"]["appendix"] == "app8"]
    codes_11 = {h["record"]["code"] for h in hits_11}
    expected_11 = {"180191", "280152", "290032", "A-8001"}
    h11_main = next((h for h in hits_11 if h["record"]["code"] == "180191"), None)
    check(
        11,
        "搜「乙炔」→ 附表八命中 180191、280152、290032、A-8001 共 4 筆",
        codes_11 == expected_11 and bool(h11_main and h11_main["record"]["official_name"] == "乙炔"),
        f"實測 {len(hits_11)} 筆：{sorted(codes_11)}",
    )

    h12 = find_hit("外購電力", "app8", "GG3500")
    check(
        12,
        "搜「外購電力」→ 附表八 GG3500 外購台電電力（且標記為別名命中）",
        bool(h12 and h12["record"]["official_name"] == "外購台電電力" and h12["alias_hit"]),
        f"name={h12['record']['official_name']!r}, alias_hit={h12['alias_hit']}" if h12 else "未命中",
    )

    h13 = find_hit("樹林", "app5", "238")
    check(13, "搜「樹林」→ 附表五 238 新北市 樹林區", bool(h13 and h13["record"]["official_name"] == "新北市 樹林區"), str(h13["record"]["official_name"] if h13 else "未命中"))

    h14 = find_hit("資訊服務", "app4", "6390")
    check(14, "搜「資訊服務」→ 附表四 6390 其他資訊服務業", bool(h14 and h14["record"]["official_name"] == "其他資訊服務業"), str(h14["record"]["official_name"] if h14 else "未命中"))

    # 15 溯源完整性
    bad_rows = [
        r["id"]
        for r in records
        if (not r.get("citation_id"))
        or (r["citation_id"] not in citation_ids)
        or (not isinstance(r.get("source_row"), int))
        or (r["source_row"] < 2)
    ]
    check(15, "所有資料列具備非空 citation_id（已登錄）與有效 source_row >= 2", len(bad_rows) == 0, f"違規筆數 {len(bad_rows)}")

    # 附加：別名完整性檢查
    rec_keys = {(r["appendix"], r["code"]) for r in records}
    bad_alias_targets = []
    bad_alias_flags = []
    for al in aliases:
        if al.get("is_official") is not False:
            bad_alias_flags.append(al["id"])
        for tgt in al["targets"]:
            if (tgt["appendix"], tgt["code"]) not in rec_keys:
                bad_alias_targets.append((al["id"], tgt))

    # 附加：設備↔物料配對規則完整性檢查
    links_doc = json.loads(LINKS_PATH.read_text(encoding="utf-8"))
    app7_codes = {r["code"] for r in records if r["appendix"] == "app7"}
    app8_codes = {r["code"] for r in records if r["appendix"] == "app8"}
    bad_link_flag = links_doc.get("meta", {}).get("is_official") is not False
    bad_pool_codes = []
    for pid, pool in links_doc["material_pools"].items():
        for c in pool["codes"]:
            if c not in app8_codes:
                bad_pool_codes.append((pid, c))
    bad_rule_codes = []
    bad_rule_pools = []
    pool_ids = set(links_doc["material_pools"].keys())
    for rule in links_doc["rules"]:
        for c in rule.get("exact_codes", []):
            if c not in app7_codes:
                bad_rule_codes.append((rule["id"], c))
        for pid in rule.get("primary_pools", []) + rule.get("secondary_pools", []):
            if pid not in pool_ids:
                bad_rule_pools.append((rule["id"], pid))

    passed = 0
    for num, name, cond, detail in checks:
        status = "PASS" if cond else "FAIL"
        if cond:
            passed += 1
        print(f"[{status}] #{num:02d} {name} | {detail}")

    print("-" * 72)
    print(f"Core 15 Gates: {passed}/{len(checks)} PASS")
    print(f"Aliases: {len(aliases)} entries, is_official!=false: {len(bad_alias_flags)}, broken targets: {len(bad_alias_targets)}")
    print(
        f"Links: {len(links_doc['rules'])} rules, {len(links_doc['material_pools'])} pools, "
        f"is_official!=false: {bad_link_flag}, broken pool codes: {len(bad_pool_codes)}, "
        f"broken rule codes: {len(bad_rule_codes)}, broken pool refs: {len(bad_rule_pools)}"
    )
    if bad_alias_targets:
        print("Broken alias targets:", bad_alias_targets)
    if bad_alias_flags:
        print("Bad alias flags:", bad_alias_flags)
    if bad_pool_codes:
        print("Broken pool codes:", bad_pool_codes)
    if bad_rule_codes:
        print("Broken rule codes:", bad_rule_codes)
    if bad_rule_pools:
        print("Broken pool refs:", bad_rule_pools)

    ok = (
        passed == len(checks)
        and not bad_alias_targets
        and not bad_alias_flags
        and not bad_link_flag
        and not bad_pool_codes
        and not bad_rule_codes
        and not bad_rule_pools
    )
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
