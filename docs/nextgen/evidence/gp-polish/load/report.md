# Room reflection preparation

`gp-load-measure` is at `7f912eedd9052dd9f19442870a7254c1c6c1ef81` and includes `2970cce4` and `19fdf4df`. `gp-load-fix` is at `042bf4c52c2dced69f047a5786847f30b7634c2a` with the fix cherry-picked onto `a147255c`. Both production builds passed.

The updated baseline uses the same merged sources as the optimized build with the two-file probe change reversed. Two sequential sweeps per tier and build used fresh desktop Chromium pages, ANGLE Metal launch configuration, seed 1729 and a 1920×1080 viewport. The renderer was retained between visits within each sweep. Reactor Vault used the legacy v2 route. The two builds ran serially. Each browser used the same host as the other leads' capture work, and samples include load before and after. Full 1-, 5- and 15-minute loads, outer hold time, shader inventory and per-pass counters are in [baseline JSONL](dress-baseline.jsonl) and [optimized JSONL](dress-optimized.jsonl).

## Capture profile

The probe makes one 64×64 half-float cubemap capture per room. Six scene draws include the world, room lighting and arena and exclude dynamic roots. Shadows are disabled. PMREM filters in 17 additional draws. The screen post chain is outside the probe path. WebGL wrappers measured synchronous program queries and observed direct draw calls.

| Baseline High sweep 1 | Observed room GL draws | Reflection (ms) | Shader links | Program info waits (ms) | 1-min load |
|---|---:|---:|---:|---:|---:|
| Passenger Vault | 285 | 356 | 23 | 279 | 6.47 |
| Coolant Plant | 264 | 1,238 | 19 | 1,139 | 6.00 |
| Service Shaft Landing | 305 | 778 | 19 | 705 | 6.00 |
| Manual Control Chamber | 442 | 1,002 | 25 | 916 | 5.92 |

On the earlier [lighting-only baseline](lighting-only-report.md), synchronous program info waits accounted for 1.25 s of Passenger Vault’s 1.33 s reflection and more than 4.5 s each in Manual Control and Overload Floor. The fix submits the retained material library against the capture’s unshadowed HDR configuration before the first face. The cubemap and filtering still finish before the first combat frame. The retained materials hold reusable GPU programs until the existing renderer lifecycle disposes them.

Across the updated 42 samples per tier, median renderer preparation fell from 1,382 to 1,102 ms on High and from 1,301 to 1,026 ms on Low. Median reflection fell from 393 to 223 ms on High and 293 to 44 ms on Low. Peak live program counts rose from 422 to 679 on High and 597 to 785 on Low. GPU memory was outside this audit.

Some individual captures still stalled. Optimized High Service Shaft hit 7,478 ms during sweep 1, with 7,303 ms in one program-info query. Shielding hit 4,986 ms on High and 3,388 ms on Low during sweep 1. Both became much faster in sweep 2, at 77 ms and 50 ms for Shielding and 291 ms and 45 ms for Service Shaft. These are CPU wall-clock measurements. Driver caches and concurrent host work affect the comparisons.

## Per-room samples

Each sample lists reflection / assets / warm / renderer total in ms, followed by one-minute load at start and end. The two lines are separate sweeps.

| Room | Tier | Baseline | Optimized |
|---|---|---|---|
| awakening-bay | high | 456/1138/193/2220 @ 6.69→6.47<br>478/1139/182/2202 @ 8.63→9.06 | 229/1220/224/2102 @ 12.53→12.53<br>201/1149/201/1999 @ 6.64→6.64 |
| passenger-vault | high | 356/883/96/1422 @ 6.47→6.75<br>520/897/86/1588 @ 9.06→9.06 | 65/973/95/1218 @ 12.53→11.51<br>413/920/106/1521 @ 6.64→7.47 |
| residential-gallery | high | 240/414/86/805 @ 6.83→6.45<br>683/394/86/1225 @ 9.06→9.06 | 48/452/105/667 @ 12.13→11.73<br>437/423/86/1009 @ 7.47→7.47 |
| communal-atrium | high | 376/605/64/1347 @ 6.49→5.97<br>442/593/63/1366 @ 9.06→8.65 | 73/677/72/1128 @ 11.11→11.12<br>75/573/64/980 @ 7.47→7.47 |
| crew-checkpoint | high | 281/381/58/811 @ 5.75→5.75<br>800/330/63/1274 @ 8.65→8.65 | 39/387/59/577 @ 10.55→10.55<br>217/359/57/713 @ 7.47→7.47 |
| armory | high | 315/585/60/1188 @ 5.75→5.75<br>281/546/60/1133 @ 8.65→8.65 | 273/566/59/1124 @ 10.55→10.35<br>347/540/59/1173 @ 7.47→7.35 |
| freight-hold | high | 279/521/61/998 @ 5.75→5.75<br>281/553/63/1032 @ 8.65→8.65 | 193/538/59/928 @ 10.35→10.35<br>64/540/58/797 @ 7.35→7.35 |
| breached-loading-bay | high | 295/524/95/1377 @ 5.75→6.09<br>303/488/99/1368 @ 8.65→8.44 | 54/543/87/1138 @ 10.35→10.35<br>50/476/81/1050 @ 7.35→7.35 |
| relay-racks | high | 408/402/66/1015 @ 6.09→6.09<br>1027/392/68/1624 @ 8.44→8.44 | 289/404/63/881 @ 10.35→10.35<br>207/377/62/765 @ 7.35→7.35 |
| transmission-chamber | high | 311/692/72/1485 @ 6.09→6.09<br>578/661/76/1737 @ 8.44→8.44 | 66/667/71/1188 @ 10.35→10.35<br>66/627/71/1131 @ 7.35→7.64 |
| diagnostic-gallery | high | 574/386/90/1192 @ 6.09→6.09<br>1286/402/107/1931 @ 8.44→8.80 | 364/386/92/975 @ 10.35→10.00<br>335/382/98/944 @ 7.64→7.64 |
| safety-interlock-station | high | 341/648/72/1449 @ 6.09→6.00<br>453/703/72/1614 @ 8.80→8.80 | 49/622/74/1089 @ 10.00→10.00<br>47/612/71/1073 @ 7.64→7.64 |
| coolant-plant | high | 1238/328/454/2096 @ 6.00→6.00<br>1069/294/133/1572 @ 8.80→8.50 | 685/313/184/1254 @ 10.00→9.15<br>562/297/93/1025 @ 7.64→7.64 |
| service-shaft-landing | high | 778/428/89/1453 @ 6.00→6.00<br>915/383/74/1528 @ 8.50→8.50 | 7478/434/156/8246 @ 9.15→8.75<br>291/407/87/939 @ 7.64→7.35 |
| infested-workshop | high | 252/543/68/975 @ 6.00→6.00<br>278/572/67/1022 @ 8.50→8.50 | 41/559/65/790 @ 8.75→8.75<br>39/492/67/706 @ 7.35→7.35 |
| swarm-junction | high | 587/280/54/976 @ 6.00→6.00<br>861/306/56/1276 @ 8.50→8.50 | 372/295/67/794 @ 8.75→8.69<br>410/285/57/805 @ 7.35→7.35 |
| shielding-gate | high | 345/508/98/1341 @ 6.00→6.00<br>378/480/99/1345 @ 8.50→8.78 | 4986/545/100/6071 @ 8.69→7.48<br>77/488/166/1117 @ 7.35→7.35 |
| containment-annulus | high | 304/810/83/1414 @ 6.00→5.92<br>326/765/74/1386 @ 8.78→8.78 | 3784/840/140/5032 @ 7.48→8.00<br>59/739/104/1116 @ 7.35→7.35 |
| manual-control-chamber | high | 1002/377/777/2263 @ 5.92→5.92<br>756/365/569/1793 @ 8.78→8.78 | 835/327/507/1772 @ 8.00→6.85<br>637/346/482/1561 @ 7.35→6.92 |
| overload-floor | high | 542/583/76/1549 @ 5.92→5.92<br>344/570/73/1341 @ 8.78→9.76 | 3448/525/85/4404 @ 6.85→6.62<br>50/521/76/978 @ 6.92→6.92 |
| reactor-vault | high | 220/486/830/2150 @ 5.92→7.21<br>220/332/665/1829 @ 9.76→9.76 | 907/327/617/2458 @ 6.62→6.62<br>283/317/570/1762 @ 6.92→6.92 |
| awakening-bay | low | 491/1138/288/2359 @ 6.95→7.03<br>587/1336/294/2681 @ 10.02→10.18 | 520/1183/330/2482 @ 6.57→6.37<br>265/1113/284/2052 @ 7.49→7.45 |
| passenger-vault | low | 346/904/116/1451 @ 7.03→7.03<br>344/909/129/1468 @ 10.18→10.18 | 54/952/118/1208 @ 6.37→6.66<br>49/876/121/1127 @ 7.45→7.45 |
| residential-gallery | low | 229/417/109/819 @ 6.87→7.08<br>218/423/121/825 @ 10.18→9.60 | 35/408/130/638 @ 6.20→6.51<br>30/405/106/604 @ 7.45→7.45 |
| communal-atrium | low | 377/575/78/1307 @ 7.08→6.67<br>356/594/75/1295 @ 9.60→9.60 | 62/596/77/1023 @ 6.51→6.79<br>58/580/73/974 @ 7.45→7.25 |
| crew-checkpoint | low | 242/363/84/771 @ 6.86→6.86<br>248/375/64/764 @ 9.60→9.60 | 28/401/67/593 @ 6.72→6.72<br>24/316/61/478 @ 7.25→7.25 |
| armory | low | 251/552/68/1102 @ 6.86→6.86<br>257/527/65/1071 @ 9.60→9.60 | 32/591/72/930 @ 6.72→6.72<br>28/519/66/836 @ 7.25→7.25 |
| freight-hold | low | 236/562/72/1002 @ 6.86→6.86<br>226/536/67/969 @ 9.60→9.60 | 29/537/67/768 @ 6.72→7.23<br>27/511/68/730 @ 7.25→7.25 |
| breached-loading-bay | low | 277/534/111/1373 @ 6.86→7.27<br>275/496/116/1331 @ 9.60→9.07 | 39/534/128/1171 @ 7.23→7.23<br>40/475/117/1064 @ 7.25→7.25 |
| relay-racks | low | 254/451/85/914 @ 7.27→7.27<br>248/416/70/848 @ 9.07→9.07 | 36/397/72/635 @ 7.23→7.23<br>34/368/72/590 @ 7.25→7.25 |
| transmission-chamber | low | 244/624/94/1365 @ 7.27→7.27<br>261/639/97/1379 @ 9.07→9.07 | 50/632/96/1182 @ 7.23→7.23<br>46/619/90/1112 @ 7.25→7.07 |
| diagnostic-gallery | low | 278/496/119/1038 @ 7.27→7.27<br>285/411/135/970 @ 9.07→9.55 | 56/368/119/682 @ 7.23→7.23<br>41/379/118/670 @ 7.07→7.07 |
| safety-interlock-station | low | 302/661/88/1400 @ 7.27→7.65<br>307/629/89/1384 @ 9.55→9.55 | 41/666/95/1170 @ 7.23→7.21<br>36/601/82/1053 @ 7.07→7.07 |
| coolant-plant | low | 521/274/744/1614 @ 7.65→7.65<br>465/289/131/968 @ 9.55→9.55 | 50/297/152/573 @ 7.21→7.21<br>42/293/163/572 @ 7.07→7.07 |
| service-shaft-landing | low | 275/385/136/956 @ 7.65→7.65<br>266/402/114/943 @ 9.55→9.55 | 3801/383/227/4568 @ 7.21→6.87<br>45/393/119/709 @ 7.07→7.07 |
| infested-workshop | low | 272/625/76/1092 @ 7.65→7.52<br>253/581/77/1025 @ 9.55→9.18 | 32/601/78/829 @ 6.87→6.87<br>46/505/79/737 @ 7.07→6.83 |
| swarm-junction | low | 413/316/68/851 @ 7.52→7.52<br>319/309/70/754 @ 9.18→9.18 | 35/278/67/436 @ 6.87→6.56<br>28/286/70/444 @ 6.83→6.83 |
| shielding-gate | low | 381/538/146/1466 @ 7.52→7.52<br>349/530/154/1424 @ 9.18→9.18 | 3388/525/155/4465 @ 6.56→7.14<br>50/510/120/1076 @ 6.83→6.83 |
| containment-annulus | low | 306/864/105/1492 @ 7.52→7.52<br>374/778/105/1486 @ 9.18→9.18 | 3085/819/147/4270 @ 7.14→6.89<br>46/774/112/1148 @ 6.83→6.83 |
| manual-control-chamber | low | 741/388/1545/2785 @ 7.52→8.44<br>409/423/923/1865 @ 9.18→10.05 | 1142/372/1306/2923 @ 6.89→6.90<br>327/373/978/1788 @ 6.83→6.76 |
| overload-floor | low | 1161/602/156/2282 @ 8.44→8.16<br>334/566/122/1376 @ 10.05→10.05 | 3167/535/187/4235 @ 6.90→6.35<br>43/547/1196/2136 @ 6.76→6.76 |
| reactor-vault | low | 1611/341/61/2627 @ 8.16→8.16<br>154/321/58/1139 @ 10.05→10.05 | 285/316/57/1248 @ 6.35→6.35<br>30/325/55/1029 @ 6.76→6.76 |

## Combat shader and visual checks

All 84 optimized samples kept the same program count through readiness and the subsequent combat step, with zero observed WebGL program creation after readiness. The first sweep stepped a full 3,000 ms in Passenger Vault, Residential Gallery, Communal Atrium, Manual Control Chamber, Coolant Plant, Swarm Junction and Shielding Gate for both tiers. Other timing samples stepped 180 ms.

Captured native 1920×1080 and reduced 480×270 PNGs of Passenger Vault, Residential Gallery and Communal Atrium at entry and after 3 seconds. The comparison sheets show baseline, optimized build and the lighting lead’s calm reference from left to right. Rows alternate entry and 3 seconds for each room. All six A/B entry pairs were byte-identical. At 3 seconds, transient particles and HUD pixels differed, with whole-frame mean channel deltas of 0.006–0.208 out of 255. No visible floor lighting or reflection change appeared in either tier. The lead’s calm screenshots show different combat states and slight framing or prop differences.

- [High comparison](comparison-high.png)
- [Low comparison](comparison-low.png)
- [Native PNG difference measurements](visual-differences.txt)

## Native Arc playtest

`npm run playtest -- --rig=arc --seed=1729 --rooms=8 --fast --label=gp-load-arc` cleared eight rooms with zero errors or defects on the updated `7f912eed` distribution. Holds ranged from 1.27 to 3.86 s. The earlier 5–8 s holds are a historical comparison.

| Room | Hold (ms) | 1-min load |
|---|---:|---:|
| awakening-bay | 1608 | 7.30 → 7.60 |
| passenger-vault | 3710 | 11.63 → 11.90 |
| residential-gallery | 2447 | 12.97 → 12.98 |
| communal-atrium | 1271 | 12.64 → 12.43 |
| crew-checkpoint | 2427 | 21.98 → 21.34 |
| armory | 2614 | 32.57 → 32.57 |
| freight-hold | 1998 | 27.22 → 27.22 |
| breached-loading-bay | 3859 | 18.93 → 18.93 |

## Supplemental profiling under heavier load

The first optimized Shaft and Shielding spikes did not recur at the same magnitude. High Shaft still spent 923 ms in one synchronous program-info query, and High Coolant spent 1,154 ms in texture sub-image uploads. Low Manual Control remained noisy and rose to roughly 14.3 s in total at one-minute load above 20. The test does not isolate that sample’s difference from the baseline at a lower load. Residual first-use driver stalls and GPU upload waits remain in the blocking path.

Supplemental sweep in story order through Overload Floor, with extra GL timing hooks. Cells show reflection / renderer total in ms and one-minute load before and after.

| Room | Tier | Baseline | Optimized |
|---|---|---|---|
| coolant-plant | high | 1704/2312 @ 9.94→9.94 | 1549/2450 @ 17.79→17.79 |
| service-shaft-landing | high | 1515/2181 @ 9.94→10.26 | 972/2113 @ 17.79→17.17 |
| swarm-junction | high | 992/1410 @ 10.26→10.26 | 660/1083 @ 17.17→17.17 |
| shielding-gate | high | 1042/2088 @ 10.26→9.76 | 379/2052 @ 17.17→18.52 |
| containment-annulus | high | 1167/3267 @ 9.76→9.76 | 144/1168 @ 18.52→18.52 |
| manual-control-chamber | high | 2506/3732 @ 9.76→9.30 | 2021/3564 @ 18.52→18.88 |
| overload-floor | high | 3937/8112 @ 9.30→9.20 | 105/1376 @ 18.88→18.88 |
| coolant-plant | low | 1094/2682 @ 17.19→18.94 | 467/2112 @ 20.32→21.34 |
| service-shaft-landing | low | 738/2232 @ 18.94→18.94 | 392/2243 @ 21.34→21.34 |
| swarm-junction | low | 672/1138 @ 18.94→18.70 | 45/521 @ 21.34→21.07 |
| shielding-gate | low | 1157/2933 @ 18.70→18.70 | 505/3316 @ 21.07→21.07 |
| containment-annulus | low | 469/2080 @ 18.70→17.92 | 48/1192 @ 21.07→20.90 |
| manual-control-chamber | low | 2435/10083 @ 17.92→19.65 | 3132/14318 @ 20.90→22.73 |
| overload-floor | low | 5828/6906 @ 19.65→19.68 | 1686/2838 @ 22.73→22.43 |
