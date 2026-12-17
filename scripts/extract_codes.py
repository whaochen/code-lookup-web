#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
環境部《溫室氣體盤查作業相關代碼檔V2.ods》程式化萃取腳本。
嚴格遵循零捏造與逐句溯源原則（Strict Provenance）：
- 完整展開 table:number-columns-repeated 與 table:number-rows-repeated
- 完整保留 text:s（連續空白）、text:tab、text:line-break
- 保留 100% 官方原始字串（僅做行尾/儲存格外圍控制字元檢查，不改寫文字）
- 記錄每筆資料之 source_row（1-based Excel/Calc 列號）與 col_locator
"""

from __future__ import annotations

import hashlib
import json
import re
import zipfile
import xml.etree.ElementTree as ET
from datetime import datetime, timezone, timedelta
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
ODS_PATH = ROOT / "refs" / "溫室氣體盤查作業相關代碼檔V2.ods"
OUT_DATA_DIR = ROOT / "src" / "data"
OUT_AUDIT_DIR = ROOT / "data" / "audit"

NS = {
    "table": "urn:oasis:names:tc:opendocument:xmlns:table:1.0",
    "text": "urn:oasis:names:tc:opendocument:xmlns:text:1.0",
    "office": "urn:oasis:names:tc:opendocument:xmlns:office:1.0",
}

T_ROW = f"{{{NS['table']}}}table-row"
T_CELL = f"{{{NS['table']}}}table-cell"
T_COVERED = f"{{{NS['table']}}}covered-table-cell"
T_NAME = f"{{{NS['table']}}}name"
T_COL_REP = f"{{{NS['table']}}}number-columns-repeated"
T_ROW_REP = f"{{{NS['table']}}}number-rows-repeated"
TX_P = f"{{{NS['text']}}}p"
TX_S = f"{{{NS['text']}}}s"
TX_C = f"{{{NS['text']}}}c"
TX_TAB = f"{{{NS['text']}}}tab"
TX_BR = f"{{{NS['text']}}}line-break"


def col_letter(idx0: int) -> str:
    s = ""
    n = idx0 + 1
    while n:
        n, r = divmod(n - 1, 26)
        s = chr(65 + r) + s
    return s


def extract_inline_text(elem: ET.Element) -> str:
    parts: list[str] = []
    if elem.text:
        parts.append(elem.text)
    for child in elem:
        if child.tag == TX_S:
            count = int(child.attrib.get(TX_C, "1"))
            parts.append(" " * count)
        elif child.tag == TX_TAB:
            parts.append("\t")
        elif child.tag == TX_BR:
            parts.append("\n")
        else:
            parts.append(extract_inline_text(child))
        if child.tail:
            parts.append(child.tail)
    return "".join(parts)


def cell_text(cell: ET.Element) -> str:
    paragraphs = [extract_inline_text(p) for p in cell.findall(TX_P)]
    return "\n".join(paragraphs)


def read_sheet_rows(table: ET.Element, max_cols: int = 60) -> list[tuple[int, dict[int, str]]]:
    rows: list[tuple[int, dict[int, str]]] = []
    row_num = 1
    for tr in table.findall(T_ROW):
        r_rep = int(tr.attrib.get(T_ROW_REP, "1"))
        cells: dict[int, str] = {}
        c_idx = 0
        for tc in tr:
            if tc.tag not in (T_CELL, T_COVERED):
                continue
            c_rep = int(tc.attrib.get(T_COL_REP, "1"))
            if tc.tag == T_CELL:
                val = cell_text(tc)
                if val != "":
                    end_c = min(c_idx + c_rep, max_cols)
                    for k in range(c_idx, end_c):
                        cells[k] = val
            c_idx += c_rep
            if c_idx >= max_cols:
                break
        if not cells and r_rep > 1000:
            row_num += r_rep
            continue
        for _ in range(r_rep):
            rows.append((row_num, cells))
            row_num += 1
    # 去除尾部完全空白列
    while rows and not rows[-1][1]:
        rows.pop()
    return rows


def parse_v2_changelog(rows: list[tuple[int, dict[int, str]]]) -> dict[str, Any]:
    raw_rows = []
    for rnum, cells in rows:
        if cells:
            raw_rows.append(
                {
                    "source_row": rnum,
                    "col_a": cells.get(0, ""),
                    "col_b": cells.get(1, ""),
                }
            )

    def parse_items(text: str) -> list[dict[str, str]]:
        items = []
        for line in text.splitlines():
            s = line.strip()
            m = re.match(r"^(\d+)\.\s*([A-Z0-9]+)\s*-\s*(.+)$", s)
            if m:
                items.append(
                    {
                        "seq": int(m.group(1)),
                        "code": m.group(2),
                        "changelog_label": m.group(3),
                        "raw_line": s,
                    }
                )
        return items

    r3_text = next((r["col_b"] for r in raw_rows if r["source_row"] == 3), "")
    r4_text = next((r["col_b"] for r in raw_rows if r["source_row"] == 4), "")
    items_app8 = parse_items(r3_text)
    items_app10 = parse_items(r4_text)

    codes_app8 = [it["code"] for it in items_app8]
    codes_app10 = [it["code"] for it in items_app10]
    identical = codes_app8 == codes_app10

    return {
        "citation_id": "C-MOENV-CODES-V2",
        "sheet": "表單說明",
        "locator": "表單說明 R1–R4",
        "title": next((r["col_a"] for r in raw_rows if r["source_row"] == 1), ""),
        "subtitle": next((r["col_a"] for r in raw_rows if r["source_row"] == 2), ""),
        "total_new_items": len(items_app8),
        "app8_and_app10_identical": identical,
        "items": items_app8,
        "raw_rows": raw_rows,
    }


def has_mojibake(s: str) -> bool:
    if "\ufffd" in s:
        return True
    for ch in s:
        o = ord(ch)
        if o < 32 and ch not in ("\n", "\t", "\r"):
            return True
    return False


def main() -> None:
    if not ODS_PATH.exists():
        raise FileNotFoundError(f"找不到原始 ODS 檔：{ODS_PATH}")

    sha256 = hashlib.sha256(ODS_PATH.read_bytes()).hexdigest()

    with zipfile.ZipFile(ODS_PATH) as z:
        root = ET.fromstring(z.read("content.xml"))

    sheets = {t.attrib.get(T_NAME, ""): t for t in root.findall(".//table:table", NS)}
    if "表單說明" not in sheets or "代碼表" not in sheets:
        raise RuntimeError(f"缺少預期工作表，實際工作表：{list(sheets.keys())}")

    info_rows = read_sheet_rows(sheets["表單說明"], max_cols=10)
    code_rows = read_sheet_rows(sheets["代碼表"], max_cols=55)

    changelog = parse_v2_changelog(info_rows)
    v2_new_codes = {it["code"] for it in changelog["items"]}

    # 驗證 R1 表頭位置（0-based index）
    header_row = dict(code_rows[0][1]) if code_rows else {}
    expected_headers = {
        15: "行業代碼",
        16: "行業名稱",
        19: "縣市別",
        20: "鄉鎮(市)區",
        21: "郵遞區號",
        30: "設備代碼",
        31: "設備名稱",
        35: "原燃物料代碼",
        36: "原燃物料名稱",
        42: "原(燃)物料或產品代碼",
        43: "縮寫/通用名稱/化學名稱",
        44: "溫暖化潛勢",
        45: "備註說明",
    }
    header_mismatches = []
    for idx0, expected in expected_headers.items():
        actual = header_row.get(idx0, "")
        if actual != expected:
            header_mismatches.append((idx0, col_letter(idx0), expected, actual))
    if header_mismatches:
        raise RuntimeError(f"表頭欄位錯位：{header_mismatches}")

    # 先萃取附表十（GWP 交叉參考，Col 42–45 -> AQ–AT）
    gwp_entries: list[dict[str, Any]] = []
    gwp_by_code: dict[str, list[dict[str, Any]]] = {}
    for rnum, cells in code_rows:
        if rnum < 2:
            continue
        code_raw = cells.get(42, "")
        name_raw = cells.get(43, "")
        gwp_raw = cells.get(44, "")
        note_raw = cells.get(45, "")
        if not any((code_raw.strip(), name_raw.strip(), gwp_raw.strip(), note_raw.strip())):
            continue
        code = code_raw.strip()
        entry = {
            "code": code,
            "name": name_raw,
            "gwp": gwp_raw,
            "note": note_raw if note_raw.strip() != "" else None,
            "source_row": rnum,
            "col_locator": f"AQ{rnum}:AT{rnum}",
            "citation_id": "C-MOENV-CODES-V2",
        }
        gwp_entries.append(entry)
        gwp_by_code.setdefault(code, []).append(entry)

    # 統計全檔 11 個附表筆數（供指南交代全貌與稽核）
    appendix_overview_defs = [
        ("附表一", "納管行業別及條件（擴大列管）", 1, 4, False),
        ("附表二", "查驗/確信機構代碼表", 7, 8, False),
        ("附表三", "目的事業主管機關代碼表（擴大列管）", 11, 12, False),
        ("附表四", "行政院主計總處行業統計分類（第11次修正）之行業代碼", 15, 16, True),
        ("附表五", "臺灣地區郵遞區號前3碼一覽表", 19, 21, True),
        ("附表六", "製程代碼表（製造業）", 25, 26, False),
        ("附表七", "設備代碼表", 30, 31, True),
        ("附表八", "原(燃)物料代碼表", 35, 36, True),
        ("附表九", "檢測方法", 39, 39, False),
        ("附表十", "溫暖化潛勢(GWP)", 42, 45, False),
        ("附表十一", "站所用途（運輸業）", 48, 49, False),
    ]
    appendix_counts: dict[str, int] = {}
    for label, _, c_start, _, _ in appendix_overview_defs:
        cnt = 0
        for rnum, cells in code_rows:
            if rnum >= 2 and cells.get(c_start, "").strip() != "":
                cnt += 1
        appendix_counts[label] = cnt

    # 萃取 4 大核心附表
    records: list[dict[str, Any]] = []
    mojibake_hits: list[tuple[str, int, str]] = []
    anomalies: list[str] = []

    def check_clean(app: str, rnum: int, text: str) -> None:
        if has_mojibake(text):
            mojibake_hits.append((app, rnum, text))

    # 附表四：行業代碼 (P=15, Q=16)
    for rnum, cells in code_rows:
        if rnum < 2:
            continue
        code = cells.get(15, "").strip()
        name = cells.get(16, "")
        if not code and not name.strip():
            continue
        if not code or not name.strip():
            anomalies.append(f"附表四 R{rnum} 缺漏：code={code!r}, name={name!r}")
        check_clean("app4", rnum, name)
        records.append(
            {
                "id": f"app4:{code}:{rnum}",
                "appendix": "app4",
                "code": code,
                "official_name": name,
                "v2_new": False,
                "gwp_status": "not_in_source",
                "gwp_refs": [],
                "source_row": rnum,
                "citation_id": "C-MOENV-CODES-V2",
            }
        )

    # 附表五：郵遞區號前3碼 (T=19 縣市別, U=20 鄉鎮(市)區, V=21 郵遞區號)
    for rnum, cells in code_rows:
        if rnum < 2:
            continue
        city = cells.get(19, "")
        district = cells.get(20, "")
        zipcode = cells.get(21, "").strip()
        if not any((city.strip(), district.strip(), zipcode)):
            continue
        if not (city.strip() and district.strip() and zipcode):
            anomalies.append(f"附表五 R{rnum} 缺漏：city={city!r}, district={district!r}, zip={zipcode!r}")
        combined = f"{city.strip()} {district.strip()}".strip()
        check_clean("app5", rnum, combined)
        records.append(
            {
                "id": f"app5:{zipcode}:{rnum}",
                "appendix": "app5",
                "code": zipcode,
                "official_name": combined,
                "city": city,
                "district": district,
                "v2_new": False,
                "gwp_status": "not_in_source",
                "gwp_refs": [],
                "source_row": rnum,
                "citation_id": "C-MOENV-CODES-V2",
            }
        )

    # 附表七：設備代碼表 (AD=29 序號, AE=30 設備代碼, AF=31 設備名稱)
    for rnum, cells in code_rows:
        if rnum < 2:
            continue
        seq = cells.get(29, "").strip()
        code = cells.get(30, "").strip()
        name = cells.get(31, "")
        if not code and not name.strip():
            continue
        if not code or not name.strip():
            anomalies.append(f"附表七 R{rnum} 缺漏：code={code!r}, name={name!r}")
        check_clean("app7", rnum, name)
        records.append(
            {
                "id": f"app7:{code}:{rnum}",
                "appendix": "app7",
                "seq": seq,
                "code": code,
                "official_name": name,
                "v2_new": False,
                "gwp_status": "not_in_source",
                "gwp_refs": [],
                "source_row": rnum,
                "citation_id": "C-MOENV-CODES-V2",
            }
        )

    # 附表八：原(燃)物料代碼表 (AI=34 序號, AJ=35 原燃物料代碼, AK=36 原燃物料名稱)
    app8_codes_seen: dict[str, list[int]] = {}
    matched_v2_codes: set[str] = set()
    for rnum, cells in code_rows:
        if rnum < 2:
            continue
        seq = cells.get(34, "").strip()
        code = cells.get(35, "").strip()
        name = cells.get(36, "")
        if not code and not name.strip():
            continue
        if not code or not name.strip():
            anomalies.append(f"附表八 R{rnum} 缺漏：code={code!r}, name={name!r}")
        check_clean("app8", rnum, name)
        app8_codes_seen.setdefault(code, []).append(rnum)
        is_v2_new = code in v2_new_codes
        if is_v2_new:
            matched_v2_codes.add(code)
        gwp_refs = gwp_by_code.get(code, [])
        records.append(
            {
                "id": f"app8:{code}:{rnum}",
                "appendix": "app8",
                "seq": seq,
                "code": code,
                "official_name": name,
                "v2_new": is_v2_new,
                "gwp_status": "matched" if gwp_refs else "not_in_source",
                "gwp_refs": gwp_refs,
                "source_row": rnum,
                "citation_id": "C-MOENV-CODES-V2",
            }
        )

    # 補充 V2 changelog 對應之附表八／附表十列號與官方原名
    app8_by_code = {r["code"]: r for r in records if r["appendix"] == "app8"}
    for it in changelog["items"]:
        c = it["code"]
        r8 = app8_by_code.get(c)
        it["app8_source_row"] = r8["source_row"] if r8 else None
        it["app8_official_name"] = r8["official_name"] if r8 else None
        g10 = gwp_by_code.get(c, [])
        it["app10_source_rows"] = [g["source_row"] for g in g10]
        it["app10_gwp"] = g10[0]["gwp"] if g10 else None
        it["app10_note"] = g10[0]["note"] if g10 else None

    # 檢查重複代碼
    def find_dups(app_key: str) -> dict[str, list[int]]:
        seen: dict[str, list[int]] = {}
        for r in records:
            if r["appendix"] == app_key:
                seen.setdefault(r["code"], []).append(r["source_row"])
        return {k: v for k, v in seen.items() if len(v) > 1}

    dups_summary = {
        "app4": find_dups("app4"),
        "app5": find_dups("app5"),
        "app7": find_dups("app7"),
        "app8": find_dups("app8"),
        "app10": {k: [g["source_row"] for g in v] for k, v in gwp_by_code.items() if len(v) > 1},
    }

    # 檢查附表十中是否有代碼未出現於附表八
    gwp_orphan_codes = [
        {"code": g["code"], "name": g["name"], "gwp": g["gwp"], "source_row": g["source_row"]}
        for g in gwp_entries
        if g["code"] not in app8_by_code
    ]
    gwp_orphan_disabled_count = sum(1 for g in gwp_orphan_codes if g["gwp"].strip() == "停用")

    # 檢查 V2 新增碼是否全數在附表八找到
    v2_missing_in_app8 = sorted(v2_new_codes - matched_v2_codes)
    v2_missing_in_app10 = sorted(v2_new_codes - set(gwp_by_code.keys()))

    tz_tw = timezone(timedelta(hours=8))
    generated_at = datetime.now(tz_tw).isoformat(timespec="seconds")

    # 輸出精簡但完整溯源的 codes_master.json
    master_payload = {
        "meta": {
            "generated_at": generated_at,
            "source_file": "溫室氣體盤查作業相關代碼檔V2.ods",
            "source_sha256": sha256,
            "citation_id": "C-MOENV-CODES-V2",
            "total_records": len(records),
            "counts": {
                "app4": appendix_counts["附表四"],
                "app5": appendix_counts["附表五"],
                "app7": appendix_counts["附表七"],
                "app8": appendix_counts["附表八"],
                "app10_gwp_ref": len(gwp_entries),
                "v2_new_flagged": sum(1 for r in records if r["v2_new"]),
                "app8_with_gwp": sum(1 for r in records if r["appendix"] == "app8" and r["gwp_status"] == "matched"),
                "app10_orphan_count": len(gwp_orphan_codes),
                "app10_orphan_disabled_count": gwp_orphan_disabled_count,
            },
            "appendix_defs": {
                "app4": {
                    "label": "附表四",
                    "short_label": "行業",
                    "name": "行政院主計總處行業統計分類（第11次修正）之行業代碼",
                    "sheet": "代碼表",
                    "col_letters": "P–Q",
                    "col_indices_1based": [16, 17],
                    "headers": ["行業代碼", "行業名稱"],
                    "code_format": "4 碼數字（例：0111、6390）",
                },
                "app5": {
                    "label": "附表五",
                    "short_label": "郵遞區號",
                    "name": "臺灣地區郵遞區號前3碼一覽表",
                    "sheet": "代碼表",
                    "col_letters": "T–V",
                    "col_indices_1based": [20, 21, 22],
                    "headers": ["縣市別", "鄉鎮(市)區", "郵遞區號"],
                    "code_format": "3 碼數字（例：100、238；300/600 依原表分列多區）",
                },
                "app7": {
                    "label": "附表七",
                    "short_label": "設備",
                    "name": "設備代碼表",
                    "sheet": "代碼表",
                    "col_letters": "AE–AF",
                    "col_indices_1based": [31, 32],
                    "headers": ["設備代碼", "設備名稱"],
                    "code_format": "4 碼英數（數字 0000–9799 與 B001–B303）",
                },
                "app8": {
                    "label": "附表八",
                    "short_label": "原燃物料",
                    "name": "原(燃)物料代碼表",
                    "sheet": "代碼表",
                    "col_letters": "AJ–AK",
                    "col_indices_1based": [36, 37],
                    "headers": ["原燃物料代碼", "原燃物料名稱"],
                    "code_format": "6 碼英數（含 GG 氣體/冷媒/電力）與廢棄物碼（A-/B-/C-/D-/E-/R-）",
                },
            },
            "all_appendices": [
                {
                    "label": label,
                    "title": title,
                    "col_range": f"{col_letter(c_start)}–{col_letter(c_end)}",
                    "count": appendix_counts[label],
                    "included_in_search": inc,
                }
                for label, title, c_start, c_end, inc in appendix_overview_defs
            ],
        },
        "records": records,
    }

    OUT_DATA_DIR.mkdir(parents=True, exist_ok=True)
    OUT_AUDIT_DIR.mkdir(parents=True, exist_ok=True)

    (OUT_DATA_DIR / "codes_master.json").write_text(
        json.dumps(master_payload, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )
    (OUT_DATA_DIR / "v2_changelog.json").write_text(
        json.dumps(changelog, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    (OUT_AUDIT_DIR / "gwp_table10_raw.json").write_text(
        json.dumps(gwp_entries, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )

    # 撰寫 extraction_report.md
    report_lines = [
        "# 《溫室氣體盤查作業相關代碼檔V2.ods》萃取與稽核報告",
        "",
        f"- 產生時間：`{generated_at}`",
        f"- 原始檔案：`refs/溫室氣體盤查作業相關代碼檔V2.ods`",
        f"- SHA-256：`{sha256}`",
        "- 引用編號：`[C-MOENV-CODES-V2]`",
        f"- 展開後工作表 `代碼表` 最後非空列號：`R{code_rows[-1][0]}`（R1 為表頭，R2 起為資料列）",
        "",
        "## 一、全檔 11 個附表筆數總覽",
        "",
        "| 附表 | 官方名稱 | 欄位區間 | 實測筆數 | 納入速查器 |",
        "| --- | --- | --- | ---: | :---: |",
    ]
    for ap in master_payload["meta"]["all_appendices"]:
        mark = "是" if ap["included_in_search"] else ("交叉參考" if ap["label"] == "附表十" else "否")
        report_lines.append(
            f"| {ap['label']} | {ap['title']} | `{ap['col_range']}` | {ap['count']:,} | {mark} |"
        )
    report_lines += [
        "",
        f"- 四大核心附表合計：**{len(records):,}** 筆（附表七 {appendix_counts['附表七']:,} + 附表八 {appendix_counts['附表八']:,} + 附表四 {appendix_counts['附表四']:,} + 附表五 {appendix_counts['附表五']:,}）",
        f"- 附表八有對應附表十 GWP 之列數：**{master_payload['meta']['counts']['app8_with_gwp']:,}** 筆",
        "",
        "## 二、欄位錯位與資料清潔檢查",
        "",
        "- R1 表頭對齊檢查：**通過**（13 個關鍵欄位名稱 100% 吻合，未受 `table:number-columns-repeated` 偏移影響）。",
        f"- 亂碼 / 非法控制字元檢查：**{len(mojibake_hits)}** 筆。",
        f"- 缺漏欄位異常：**{len(anomalies)}** 筆。",
        f"- 附表八 V2 新增標記數：**{master_payload['meta']['counts']['v2_new_flagged']}** 筆（`表單說明` R3 與 R4 列表一致：`{changelog['app8_and_app10_identical']}`）。",
        f"- V2 新增碼未出現於附表八：`{v2_missing_in_app8 or '無'}`；未出現於附表十：`{v2_missing_in_app10 or '無'}`。",
        f"- 附表十存在但未出現於附表八之代碼數：**{len(gwp_orphan_codes)}** 筆（其中標示「停用」者：**{gwp_orphan_disabled_count}** 筆）。",
        "",
        "### 各附表重複代碼檢查（保留原始列，不合併）",
        "",
    ]
    for k, d in dups_summary.items():
        if not d:
            report_lines.append(f"- `{k}`：無重複代碼。")
        else:
            sample = ", ".join(f"`{code}` (R{'/R'.join(map(str, rows))})" for code, rows in list(d.items())[:15])
            extra = f" ...（共 {len(d)} 組）" if len(d) > 15 else f"（共 {len(d)} 組）"
            report_lines.append(f"- `{k}`：{sample}{extra}")

    if gwp_orphan_codes:
        report_lines += ["", "### 附表十孤立代碼明細（未出現在附表八）", ""]
        for g in gwp_orphan_codes:
            report_lines.append(f"- R{g['source_row']} `{g['code']}` — {g['name']}")

    if anomalies:
        report_lines += ["", "### 缺漏欄位異常明細", ""]
        for a in anomalies:
            report_lines.append(f"- {a}")

    report_lines += [
        "",
        "## 三、《代碼檔 V2》表單說明新增 20 筆 GG 類物質清單",
        "",
        "來源：`[C-MOENV-CODES-V2 表單說明 R3–R4]`",
        "",
        "| # | 代碼 | 附表八官方原名 | 附表八列號 | 附表十列號 | 附表十 GWP |",
        "| ---: | --- | --- | ---: | --- | --- |",
    ]
    for it in changelog["items"]:
        r10_str = ", ".join(f"R{x}" for x in it["app10_source_rows"]) if it["app10_source_rows"] else "—"
        name_esc = (it["app8_official_name"] or it["changelog_label"]).replace("|", "\\|")
        report_lines.append(
            f"| {it['seq']} | `{it['code']}` | {name_esc} | R{it['app8_source_row']} | {r10_str} | `{it['app10_gwp']}` |"
        )

    (OUT_AUDIT_DIR / "extraction_report.md").write_text("\n".join(report_lines) + "\n", encoding="utf-8")

    print(f"OK: extracted {len(records)} core records + {len(gwp_entries)} GWP refs.")
    print("Counts:", json.dumps(master_payload["meta"]["counts"], ensure_ascii=False))
    print("Mojibake:", len(mojibake_hits), "Anomalies:", len(anomalies))
    print("Duplicates:", {k: len(v) for k, v in dups_summary.items()})
    print("Orphan GWP codes:", len(gwp_orphan_codes))
    print("codes_master.json size:", (OUT_DATA_DIR / "codes_master.json").stat().st_size, "bytes")


if __name__ == "__main__":
    main()
