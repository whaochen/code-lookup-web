# 《溫室氣體盤查作業相關代碼檔V2.ods》萃取與稽核報告

- 產生時間：`2026-12-17T21:36:45+08:00`
- 原始檔案：`refs/溫室氣體盤查作業相關代碼檔V2.ods`
- SHA-256：`6799ac6cc9a0a4c5e8b51202289d271a5c0ead0181fac7cb61ec99f3e46c320b`
- 引用編號：`[C-MOENV-CODES-V2]`
- 展開後工作表 `代碼表` 最後非空列號：`R6223`（R1 為表頭，R2 起為資料列）

## 一、全檔 11 個附表筆數總覽

| 附表 | 官方名稱 | 欄位區間 | 實測筆數 | 納入速查器 |
| --- | --- | --- | ---: | :---: |
| 附表一 | 納管行業別及條件（擴大列管） | `B–E` | 18 | 否 |
| 附表二 | 查驗/確信機構代碼表 | `H–I` | 47 | 否 |
| 附表三 | 目的事業主管機關代碼表（擴大列管） | `L–M` | 34 | 否 |
| 附表四 | 行政院主計總處行業統計分類（第11次修正）之行業代碼 | `P–Q` | 522 | 是 |
| 附表五 | 臺灣地區郵遞區號前3碼一覽表 | `T–V` | 371 | 是 |
| 附表六 | 製程代碼表（製造業） | `Z–AA` | 1,023 | 否 |
| 附表七 | 設備代碼表 | `AE–AF` | 358 | 是 |
| 附表八 | 原(燃)物料代碼表 | `AJ–AK` | 6,222 | 是 |
| 附表九 | 檢測方法 | `AN–AN` | 10 | 否 |
| 附表十 | 溫暖化潛勢(GWP) | `AQ–AT` | 297 | 交叉參考 |
| 附表十一 | 站所用途（運輸業） | `AW–AX` | 16 | 否 |

- 四大核心附表合計：**7,473** 筆（附表七 358 + 附表八 6,222 + 附表四 522 + 附表五 371）
- 附表八有對應附表十 GWP 之列數：**129** 筆

## 二、欄位錯位與資料清潔檢查

- R1 表頭對齊檢查：**通過**（13 個關鍵欄位名稱 100% 吻合，未受 `table:number-columns-repeated` 偏移影響）。
- 亂碼 / 非法控制字元檢查：**0** 筆。
- 缺漏欄位異常：**0** 筆。
- 附表八 V2 新增標記數：**20** 筆（`表單說明` R3 與 R4 列表一致：`True`）。
- V2 新增碼未出現於附表八：`無`；未出現於附表十：`無`。
- 附表十存在但未出現於附表八之代碼數：**168** 筆（其中標示「停用」者：**168** 筆）。

### 各附表重複代碼檢查（保留原始列，不合併）

- `app4`：無重複代碼。
- `app5`：`300` (R63/R64/R65), `600` (R178/R179)（共 2 組）
- `app7`：無重複代碼。
- `app8`：無重複代碼。
- `app10`：無重複代碼。

### 附表十孤立代碼明細（未出現在附表八）

- R7 `190239` — 冷媒
- R46 `GG1841` — 二氟一氯甲烷（HCFC-22），CHF2Cl
- R53 `GG1848` — R-406A, HCFC-22/HC-600a/HCFC-142b (55.0/14.0/41.0)
- R56 `GG1851` — R-409A, HCFC-22/HCFC-124/HCFC-142b (60.0/25.0/15.0)
- R57 `GG1852` — R-409B, HCFC-22/HCFC-124/HCFC-142b (65.0/25.0/10.0)
- R63 `GG1858` — R-414A, HCFC-22/HCFC-124/HC-600a/HCFC-142b (51.0/28.5/4.0/16.5)
- R64 `GG1859` — R-414B, HCFC-22/HCFC-124/HC-600a/HCFC-142b (50.0/39.0/1.5/9.5)
- R77 `GG1872` — R-501, HCFC-22/CFC-12 (75.0/25.0)
- R78 `GG1873` — R-502, HCFC-22/CFC-115 (48.8/51.2)
- R81 `GG1876` — R-505, CFC-12/HCFC-31 (78.0/22.0)
- R82 `GG1877` — R-506, CFC-31/CFC-114 (55.1/44.9)
- R87 `GG1882` — R-600A，異丁烷(CH3)CHCH3
- R88 `GG1883` — FC-77，全氟混合物
- R89 `GG1884` — 蒙特婁列管冷媒
- R92 `GG1887` — C4F8O
- R93 `GG1888` — COF2
- R95 `GG18A0` — CFC-11，CCl3F 
- R96 `GG18A1` — CFC-12，CCl2F2 
- R97 `GG18A2` — CFC-13，CClF3 
- R98 `GG18A3` — CFC-112，CCl2FCCl2F 
- R99 `GG18A4` — CFC-112a，CCl3FCClF2 
- R100 `GG18A5` — CFC-113，CCl2FCClF2 
- R101 `GG18A6` — CFC-113a，CCl3CF2 
- R102 `GG18A7` — CFC-114，CClF2CClF2 
- R103 `GG18A8` — CFC-114a，CCl2FCF3 
- R104 `GG18A9` — CFC-115，CClF2CF3 
- R105 `GG18AA` — E-R316c，trans cyc (-CClFCF2CF2CClF-)
- R106 `GG18AB` — Z-R316c ，cis cyc (-CClFCF2CF2CClF-)
- R107 `GG18AC` — CFC 1112，CClF=CClF 
- R108 `GG18AD` — CFC 1112a，CCl2=CF2
- R117 `GG18C2` — HCFC-21，CHCl2F 
- R118 `GG18C3` — HCFC-31，CH2ClF
- R119 `GG18C4` — HCFC-121，CHCl2CCl2F
- R120 `GG18C5` — HCFC-122，CHCl2CF2Cl
- R121 `GG18C6` — HCFC-122a，CHFClCFCl2
- R122 `GG18C7` — HCFC-123，CHCl2CF3 
- R123 `GG18C8` — HCFC-123a，CHClFCF2Cl
- R124 `GG18C9` — HCFC-124，CHClFCF3 
- R125 `GG18CA` — HCFC-124a，CHF2CClF2 
- R126 `GG18CB` — HCFC-132，CHClFCHClF
- R127 `GG18CC` — HCFC-132a，CHCl2CHF2
- R128 `GG18CD` — HCFC-132c，CH2FCFCl2
- R129 `GG18CE` — HCFC-133a，CH2ClCF3 
- R130 `GG18CF` — HCFC-141，CH2ClCHClF
- R131 `GG18D0` — HCFC-141b，CH3CCl2F 
- R132 `GG18D1` — HCFC-142b，CH3CClF2 
- R133 `GG18D2` — HCFC-225ca，CHCl2CF2CF3 
- R134 `GG18D3` — HCFC-225cb，CHClFCF2CClF2 
- R135 `GG18D4` — (E)-1-Chloro-3,3,3-trifluoroprop-1-ene，trans-CF3CH=CHCl，HCFO-1233zd(E)，(E)-CF3CH=CHCl
- R136 `GG18D5` — HCFO-1233zd(Z) ，(Z)-CF3CH=CHCl
- R137 `GG18D6` — (e)-1-chloro-2-fluoroethene ，(E/Z)-CHCl=CHF
- R138 `GG18D7` — Methyl chloroform，CH3CCl3 
- R139 `GG18D8` — Carbon tetrachloride，CCl4  
- R140 `GG18D9` — Methyl chloride，CH3Cl    
- R141 `GG18DA` — Methylene chloride ，CH2Cl2  
- R142 `GG18DB` — Chloroform ，CHCl3  
- R143 `GG18DC` — Chloroethane，CH3CH2Cl 
- R144 `GG18DE` — 1,1,2-trichloroethene，CHCl=CCl2 
- R145 `GG18DF` — 1,1,2,2-tetrachloroethene，CCl2=CCl2 
- R146 `GG18E0` — 2-chloropropane ，CH3CHClCH3
- R147 `GG18E1` — 1-chlorobutane，CH3(CH2)2CH2Cl
- R148 `GG18E2` — Tribromomethane，CHBr3
- R149 `GG18E3` — Halon-1011，CH2BrCl 
- R150 `GG18E4` — Bromoethane，CH3CH2Br
- R151 `GG18E5` — 1,2-dibromoethane，CH2BrCH2Br 
- R152 `GG18E6` — 1-bromopropane，CH3CH2CH2Br
- R153 `GG18E7` — 2-bromopropane，CH3CHBrCH3
- R168 `GG18FC` — HFE-125，CHF2OCF3
- R169 `GG18FD` — HFE-134，CHF2OCHF2
- R170 `GG18FE` — HFE-143a，CH3OCF3
- R171 `GG18FF` — HFE-227ea，CF3CHFOCF3
- R172 `GG18G0` — HCFE-235ca2 (enflurane)，CHF2OCF2CHFCl
- R173 `GG18G1` — HCFE-235da2(isoflurane)，CHF2OCHClCF3
- R174 `GG18G2` — HFE-236ca，CHF2OCF2CHF2
- R175 `GG18G3` — HFE-236ea2 (desflurane)，CHF2OCHFCF3
- R176 `GG18G4` — HFE-236fa，CF3CH2OCF3
- R177 `GG18G5` — HFE-245cb2，CH3OCF2CHF2
- R178 `GG18G6` — HFE-245fa1，CHF2CH2OCF3
- R179 `GG18G7` — HFE-245fa2，CHF2OCH2CF3
- R180 `GG18G8` — 2,2,3,3,3-Pentafluoropropan-1-ol，CF3CF2CH2OH
- R181 `GG18G9` — HFE-254cb1，CH3OCF2CHF2
- R182 `GG18GA` — HFE-263mf，CF3CH2OCH3
- R183 `GG18GB` — HFE-263fb2，CF3CH2OCH3
- R184 `GG18GC` — HFE-263m1，CF3OCH2CH3
- R185 `GG18GE` — HFE-329mcc2，CHF2CF2OCF2CF3 
- R186 `GG18GF` — HFE-338mmz1，(CF3)2CHOCHF2
- R187 `GG18H0` — HFE-338mcf2，CF3CH2OCF2CF3
- R188 `GG18H1` — Sevoflurane (HFE-347mmz1)，(CF3)2CHOCH2F
- R189 `GG18H2` — HFE-347mcc3，CH3OCF2CF2CF3
- R190 `GG18H3` — HFE-347mcf2 CHF2CH2OCF2CF3
- R191 `GG18H4` — HFE-347pcf2，CHF2CF2OCH2CF3
- R192 `GG18H5` — HFE-347mmy1，(CF3)2CFOCH3
- R193 `GG18H6` — HFE-356mec3，CH3OCF2CHFCF3
- R194 `GG18H7` — HFE-356mff2，CF3CH2OCH2CF3
- R195 `GG18H8` — HFE-356pcf2，CHF2CH2OCF2CHF2
- R196 `GG18H9` — HFE-356pcf3，CHF2OCH2CF2CHF2
- R197 `GG18HA` — HFE-356pcc3，CH3OCF2CF2CHF
- R198 `GG18HB` — HFE-356mmz1，(CF3)2CHOCH3
- R199 `GG18HD` — HFE-365mcf2，CF3CF2OCH2CH3
- R200 `GG18HE` — HFE-374pc2，CHF2CF2OCH2CH3
- R201 `GG18I0` — 2,2,3,3,4,4,5,5-Octafluorocyclopentanol，-(CF2)4CH(OH)- 
- R202 `GG18I1` — HFE-43-10pccc124 (H-Galden 1040x, HG-11)，CHF2OCF2OC2F4OCHF2
- R203 `GG18I2` — HFE-449sl (HFE-7100)，C4F9OCH3
- R204 `GG18I3` — n-HFE-7100，n-C4H9OCH3
- R205 `GG18I4` — i-HFE-7100，i-C4F9OCH3
- R206 `GG18I5` — HFE-569sf2(HFE-7200)，C4F9OC2H5
- R207 `GG18I6` — n-HFE-7200，n-C4F9OC2H5
- R208 `GG18I7` — i-HFE-7200，i-C4F9OC2H5
- R209 `GG18I8` — HFE-7300，(CF3)2CFCFOC2H5CF2CF2CF3
- R210 `GG18I9` — HFE-7500，n-C3F7CFOC2H5CF(CF3)2 
- R211 `GG18IA` — HFE-236ca12(HG-10)，CHF2OCF2OCHF2
- R212 `GG18IB` — HFE-338pcc13(HG-01)，CHF2OCF2CF2OCHF2
- R213 `GG18IC` — 1,1,1,3,3,3-Hexafluoropropan-2-ol，(CF3)2CHOH
- R214 `GG18ID` — HG-02，HF2C-(OCF2CF2)2-OCF2H
- R215 `GG18IE` — HG-03，HF2C-(OCF2CF2)3-OCF2H
- R216 `GG18IF` — HG-20，HF2C-(OCF2)2-OCF2H
- R217 `GG18J0` — HG-21，HF2C-OCF2CF2OC-F2OCF2O-CF2H
- R218 `GG18J1` — HG-30，HF2C-(OCF2)3-OCF2H
- R219 `GG18J2` — 1-Ethoxy-1,1,2,2,3,3,3-heptafluoropropane，CF3CF2CF2OCH2CH3
- R220 `GG18J4` — 1,1,2,2-Tetrafluoro-1-(fluoromethoxy)ethane，CH2FOCF2CF2H
- R221 `GG18J5` — 2-Ethoxy-3,3,4,4,5-pentafluorotetrahydro-2,5-bis[1,2,2,2- tetrafluoro-1-(trifluoromethyl)ethyl]-furan，C12H5F19O2
- R222 `GG18J6` — Fluoro(methoxy)methane CH3OCH2F
- R223 `GG18J7` — Difluoro(methoxy)methane，CH3OCHF2
- R224 `GG18J8` — Fluoro(fluoromethoxy)methane，CH2FOCH2F
- R225 `GG18J9` — Difluoro(fluoromethoxy)methane，CH2FOCHF2
- R226 `GG18JA` — Trifluoro(fluoromethoxy)methane，CH2FOCF3
- R227 `GG18JB` — HG'-01，CH3OCF2CF2OCH3
- R228 `GG18JC` — HG'-02，CH3O(CF2CF2O)2CH3
- R229 `GG18JD` — HG'-03，CH3O(CF2CF2O)3CH3
- R230 `GG18JE` — HFE-329me3，CF3CFHCF2OCF3
- R231 `GG18K2` — 2-Chloro-1,1,2-trifluoro-1-methoxyethane CH3OCF2CHFCl
- R232 `GG18K3` — PFPMIE (perfluoropolymethylisopropyl ether)，CF3OCF(CF3) /CF2OCF2OCF3
- R233 `GG18K5` — Trifluoromethyl formate，HCOOCF3
- R234 `GG18K6` — Perfluoroethyl formate，HCOOCF2CF3
- R235 `GG18K7` — Perfluoropropyl formate，HCOOCF2CF2CF3
- R236 `GG18K8` — Perfluorobutyl formate，HCOOCF2CF2CF2CF3
- R237 `GG18K9` — 2,2,2-Trifluoroethyl formate，HCOOCH2CF3
- R238 `GG18KA` — 3,3,3-Trifluoropropyl formate，HCOOCH2CH2CF3 
- R239 `GG18KB` — 1,2,2,2-Tetrafluoroethyl formate，HCOOCHFCF3
- R240 `GG18KC` — 1,1,1,3,3,3-Hexafluoropropan-2-yl formate，HCOOCH(CF3)2
- R241 `GG18KD` — Formic acid，1,1,1,3,3,3-hexafluoropropan-2-ol，(CF3)2CHOCHO
- R242 `GG18KE` — Perfluorobutyl acetate，CH3COOCF2CF2CF2CF3 
- R243 `GG18KF` — Perfluoropropyl acetate，CH3COOCF2CF2CF3
- R244 `GG18L0` — Perfluoroethyl acetate，CH3COOCF2CF3
- R245 `GG18L1` — Trifluoromethyl acetate，CH3COOCF3
- R246 `GG18L2` — Methyl carbonofluoridate，FCOOCH3
- R247 `GG18L3` — 1,1-Difluoroethyl carbonofluoridate，FCOOCF2CH3
- R248 `GG18L4` — 1,1-Difluoroethyl 2,2,2-trifluoroacetate，CF3COOCF2CH3
- R249 `GG18L5` — Ethenyl 2,2,2-trifluoroacetate，CF3COOCH=CH2
- R250 `GG18L6` — Ethyl 2,2,2-trifluoroacetate，CF3COOCH2CH3
- R251 `GG18L7` — Prop-2-enyl 2,2,2-trifluoroacetate，CF3COOCH2CH=CH2
- R252 `GG18L8` — 2,2,2-Trifluoroethyl 2,2,2-trifluoroacetate，CF3COOCH2CF3
- R253 `GG18L9` — Methyl 2,2,2-trifluoroacetate，CF3COOCH3
- R254 `GG18LA` — Methyl 2,2-difluoroacetate，HCF2COOCH3
- R255 `GG18LB` — Difluoromethyl 2,2,2-trifluoroacetate，CF3COOCHF2
- R256 `GG18LC` — 2,2,3,3,4,4,4-Heptafluorobutan-1-ol，C3F7CH2OH
- R257 `GG18LD` — 1,1,2-Trifluoro-2-(trifluoromethoxy)-ethane，CHF2CHFOCF3
- R258 `GG18LE` — 1-Ethoxy-1,1,2,3,3,3-hexafluoropropane，CF3CHFCF2OCH2CH3
- R259 `GG18LF` — 1,1,1,2,2,3,3-Heptafluoro-3-(1,2,2,2- tetrafluoroethoxy)-propane，CF3CF2CF2OCHFCF3
- R260 `GG18M0` — 2,2,3,3-Tetrafluoro-1-propanol，CHF2CF2CH2OH
- R261 `GG18M1` — 2,2,3,4,4,4-Hexafluoro-1-butanol，CF3CHFCF2CH2OH
- R262 `GG18M2` — 2,2,3,3,4,4,4-Heptafluoro-1-butanol，CF3CF2CF2CH2OH
- R263 `GG18M4` — perfluoro-2-methyl-3-pentanone，CF3CF2C(O)CF(CF3)2
- R264 `GG18M7` — 2,2-Difluoroethanol，CHF2CH2OH
- R265 `GG18M8` — 2,2,2-Trifluoroethanol，CF3CH2OH
- R266 `GG18M9` — 1,1'-Oxybis[2-(difluoromethoxy)-1,1,2,2-tetrafluoroethane，HCF2O(CF2CF2O)2CF2H
- R267 `GG18MA` — 1,1,3,3,4,4,6,6,7,7,9,9,10,10,12,12-hexadecafluoro-2,5,8,11-Tetraoxadodecane，HCF2O(CF2CF2O)3CF2H
- R268 `GG18MB` — 1,1,3,3,4,4,6,6,7,7,9,9,10,10,12,12,13,13,15,15-eicosafluoro-2,5,8,11,14-Pentaoxapentadecane，HCF2O(CF2CF2O)4CF2H，HG-04

## 三、《代碼檔 V2》表單說明新增 20 筆 GG 類物質清單

來源：`[C-MOENV-CODES-V2 表單說明 R3–R4]`

| # | 代碼 | 附表八官方原名 | 附表八列號 | 附表十列號 | 附表十 GWP |
| ---: | --- | --- | ---: | --- | --- |
| 1 | `GG1889` | F2 | R5987 | R94 | `0` |
| 2 | `GG18E8` | Pentadecafluorotriethylamine ，N(C2F5)3  | R5996 | R154 | `10300` |
| 3 | `GG18E9` | Heptacosafluorotributylamine，N(CF2CF2CF2CF3)3 | R5997 | R155 | `8490` |
| 4 | `GG18EA` | Perfluorotripentylamine ，N(CF2CF2CF2CF2CF3)3 | R5998 | R156 | `7260` |
| 5 | `GG18EB` | Heptafluoroisobutyronitrile，(CF3)2CFCN | R5999 | R157 | `2750` |
| 6 | `GG18EF` | Hexafluorocyclobutene ，cyc (-CF=CFCF2CF2-)  | R6002 | R160 | `126` |
| 7 | `GG18F0` | PFC-c-318 ，cyc (-CF2CF2CF2CF2-)  | R6003 | R161 | `10200` |
| 8 | `GG18F1` | Octafluorocyclopentene，cyc (-CF=CFCF2CF2CF2-)  | R6004 | R162 | `78.1` |
| 9 | `GG18MC` | Perfluorotripropylamine，N(CF2CF2CF3)3  | R6010 | R269 | `9030` |
| 10 | `GG0001` | HFO-1123，CHF=CF2 | R6213 | R288 | `0.005` |
| 11 | `GG0002` | HFO-1336mzz(E)，(E)-CF3CH=CHCF3 | R6214 | R289 | `17.9` |
| 12 | `GG0003` | 3,3,3-trifluoro-2-(trifluoromethyl)prop-1-ene，(CF3)2C=CH2 | R6215 | R290 | `0.377` |
| 13 | `GG0004` | 1,1,2,2,3,3-hexa-fluorocyclo-pentane，cyc(-CF2CF2CF2CH2CH2-) | R6216 | R291 | `120` |
| 14 | `GG0005` | 1,1,2,2,3,3,4-hep-tafluorocyclo-pentane，cyc(-CF2CF2CF2CHFCH2-) | R6217 | R292 | `231` |
| 15 | `GG0006` | 1,3,3,4,4,5,5-heptafluoro-cyclopentene，cyc(-CF2CF2CF2CF=CH-) | R6218 | R293 | `45.1` |
| 16 | `GG0007` | (4s,5s)-1,1,2,2,3,3,4,5-octafluoro-cyclopentane，trans-cyc(-CF2CF2CF2CHFCHF-) | R6219 | R294 | `258` |
| 17 | `GG0008` | HFO-1438ezy(E)，(E)-(CF3)2CFCH=CHF | R6220 | R295 | `8.22` |
| 18 | `GG0009` | HFO-1447fz，CF3(CF2)2CH=CH2 | R6221 | R296 | `0.235` |
| 19 | `GG0010` | 1,3,3,4,4-penta-fluorocyclo-butene，cyc (-CH=CFCF2CF2-) | R6222 | R297 | `92.4` |
| 20 | `GG0011` | 3,3,4,4-tetra-fluorocyclo-butene，cyc (-CH=CHCF2CF2-) | R6223 | R298 | `25.6` |
