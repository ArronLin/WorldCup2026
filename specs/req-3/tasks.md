# 实施任务 · 将单场比赛添加到日历

仓库 `worldcup-2026`（ID 2），实施分支 `req/2-add-match-calendar`。依据冻结规格 `spec.md`（ID 6，第 1 代）和 `plan.md` 编排 7 项任务。上一轮 T001 仅有基线准备记录，业务实现和回归仍待执行。每项任务的具体命令见本文件对应任务的「验证步骤」。`specflow.tasks.json` 保存稳定 UID、文件范围、直接依赖、R/AC 引用、验证摘要（`verification`）和完成条件（`definition_of_done`）。

## 阶段一、二 · 实施前准备与共用赛程判定

- [ ] T001 在 `src/features/match-calendar/kickoff.js` 实现赛程状态和固定偏移判定，并在首次修改生产代码前固定覆盖率基线
  **验证步骤** <!-- specflow:detail -->
  > 复核实施前清单与逐文件快照，在真实生产入口逐行验证状态及固定 UTC 时刻，保留业务失败、通过和回归证据。判定规则与预期结果见 `plan.md`「赛程输入与导出判定」。
  > 1. 在宿主隔离工作区运行 `git branch --show-current`、`git rev-parse HEAD` 和 `node --version`，核对分支 `req/2-add-match-calendar`、完整起始提交和 Node.js 24+。使用与 `package-lock.json` 一致的依赖，缺少时由宿主运行 `npm ci`。首次修改生产代码前，用 `git ls-tree -r --name-only <起始提交> -- src netlify/functions` 枚举全部 `src/**/*.js`、`netlify/functions/**/*.mjs`。逐项用 `git show <起始提交>:<路径>` 读取完整 UTF-8 正文，保留末尾换行，将 CRLF 规范为 LF 后计算 SHA-256。
  > 2. 核对 `artifacts/add-match-calendar/prechange-manifest.json` 的 `schemaVersion: 1`、`mode: git-tree`、完整 `baseCommit`、按上述顺序的 `productionPatterns`，以及按路径排序且含 `path`、`sha256` 的完整 `files`。核对 `artifacts/add-match-calendar/prechange-baseline.json/baseline.json` 的 `baseCommit`、`manifestSha256` 和同级 `sources/` 子树的路径集合及逐文件摘要。相符时复用，缺失时从同一冻结提交补齐清单并运行 `npm run coverage:baseline -- --manifest artifacts/add-match-calendar/prechange-manifest.json --output artifacts/add-match-calendar/prechange-baseline.json`，检查退出码为 0 并复核所有输出。若绑定或摘要冲突，保全旧证据交宿主核对。
  > 3. 在 `tests/match-calendar-kickoff.test.js` 先编写调用真实入口的测试，运行 `npm test -- tests/match-calendar-kickoff.test.js`。必要时先提供可加载的最小入口，让测试到达业务断言。记录预期业务失败后，在 `src/features/match-calendar/kickoff.js` 复用 `isValidISODate`，先判断状态，再选择有效记录并校验日期、十二或二十四小时制、分钟和固定偏移。复跑同一命令至通过，按需重构并回归。
  > 4. 只读使用 `public/data/matches.json` 第 1 场，以隔离副本构造其他输入。旧记录及明确 `scheduled` 的副本均应为 `ready`、`20260611T190000Z`。取消、延期未定即使保留原时间也分别为 cancelled、postponed_unconfirmed。延期确认的新记录 2026-06-12、14:00、UTC−6 应为 ready、20260612T200000Z。新记录残缺、无效或冲突时只按新记录自身判定 invalid_kickoff。普通记录字段缺失、无效、相互矛盾及显式未知状态也应为 invalid_kickoff。留存本次命令、退出码、逐例断言及基线复核结果，供宿主独立核验差异、索引、提交与执行记录。

## 阶段三 · US1 下载当前比赛（P1）

独立验证：未登录访客从比赛 A 进入 B，在中英文详情各点击一次。每份文件只含 B 的一个事件，双方、开球时刻和场馆与详情一致，页面和事件均说明演示快照性质。

- [ ] T002 [P] [US1] 在 `src/features/match-calendar/export.js` 生成单事件 `.ics` 文件，发起下载并清理临时资源
  **验证步骤** <!-- specflow:detail -->
  > 独立读回实际下载 Blob，验证字节、事件内容、UID 和资源释放。实际 Blob 的 MIME 类型、物理行字节限制和日历属性要求见 `plan.md`「单场比赛 `.ics` 文件契约」。
  > 1. T001 完成后，在 `tests/match-calendar-export.test.js` 对生产导出入口编写测试，执行 `npm test -- tests/match-calendar-export.test.js`，取得预期业务断言失败后在 `src/features/match-calendar/export.js` 最小实现。复跑同一测试并回归，仅隔离时钟及浏览器下载边界，在内存中读取传给下载边界的真实 Blob。
  > 2. 核对文件名 `worldcup-2026-match-<id>.ics` 和 `Blob.type` 为 `text/calendar;charset=utf-8`。展开前检查每个物理行（含末行）以 CRLF 结束，每行最多 75 个 UTF-8 字节，计入续行首空格、不计 CRLF，多字节字符完整。
  > 3. 独立展开并解析文件。恰有一个完整 VCALENDAR，其中 VERSION:2.0、PRODID:-//WorldCup2026//Match Calendar//EN、CALSCALE:GREGORIAN 各一次。恰有一个完整 VEVENT，UID、DTSTAMP、DTSTART、SUMMARY、LOCATION、DESCRIPTION 各一次。两项时间为 UTC 基本格式，核对固定生成时刻和第 1 场 DTSTART:20260611T190000Z。检查省略 DTEND、DURATION、VALARM。
  > 4. 反转义后核对双方或占位名、场馆或「场馆待定」/「Venue TBD」及本地化演示快照说明。用中文、重音、逗号、分号、反斜杠、换行和形似组件边界的文本核对可读性和事件数。同场跨语言、重复下载及改期保持 UID，不同比赛 UID 不同。保留旧文件字节，改期后再次下载，核对新时刻与旧文件原值。检查成功与异常路径均移除临时节点并释放已创建的对象 URL，留存断言、退出码和回归结果。

- [ ] T003 [US1] 在 `src/views/match-detail.js` 和 `src/features/match-calendar/controller.js` 接入当前比赛的双语下载入口及快照说明
  **验证步骤** <!-- specflow:detail -->
  > 在比赛切换、语言切换和重复挂载后读回真实文件，验证双语入口及过期操作的处理。
  > 1. T002 完成后，在 `tests/match-calendar-detail.test.js` 对 `matchDetailView(matchId)` 与真实点击处理器编写测试，执行 `npm test -- tests/match-calendar-detail.test.js`。先记录预期业务失败，在 `.match-detail-meta` 接入控制器和文案，再复跑并回归。
  > 2. 未登录访客从比赛 A 进入 B，在中文、英文界面分别核对「添加到日历」和「Add to calendar」。切换语言后一次点击只下载 B 的一个事件。对照当前详情的双方名称或占位名、开球时刻和本地化场馆或待定文案，核对入口旁与事件中的演示快照说明。确认无需额外输入或日历账户授权，点击仅发起下载。
  > 3. 重复挂载后一次点击只产生一次下载，重复点击逐份读回。异步操作期间分别导航或切换语言，再使旧操作成功或失败，验证其下载次数为零、当前详情未被改写。
  > 4. 对齐 `public/i18n/zh.json` 和 `public/i18n/en.json` 的入口、受阻原因、场馆待定、快照说明、失败与重试词条。只读运行 `npm test -- tests/data-contract.test.js`，记录键集合、文件读回、业务 Red、Green 及回归结果。

## 阶段四 · US2 查看正确的本地开球时间（P1）

独立验证：同场比赛在两种设备时区下得到相同 UTC 时刻。第 1 场分别显示为 UTC 的 6 月 11 日 19:00 和北京时间的 6 月 12 日 03:00。

- [ ] T004 [P] [US2] 在 `src/features/match-calendar/kickoff.js` 解析地区时区，在 `tests/match-calendar-kickoff.test.js` 验证夏令时和日期边界
  **验证步骤** <!-- specflow:detail -->
  > 在两个设备时区验证相同的固定 UTC 预期和受阻输入，保留各进程实际时区及断言结果。判定规则与预期结果见 `plan.md`「赛程输入与导出判定」。
  > 1. T001 完成后，在 `tests/match-calendar-kickoff.test.js` 对真实入口添加边界测试。在两个独立 PowerShell 进程分别设置 `$env:TZ='UTC'` 和 `$env:TZ='Asia/Shanghai'`，各执行 `node -p "Intl.DateTimeFormat().resolvedOptions().timeZone"` 确认环境，再各执行 `npm test -- tests/match-calendar-kickoff.test.js`。记录预期业务失败后，在 kickoff.js 用显式 timeZone 回算候选 UTC 时刻，并保留当地日期与时间精确匹配的候选。
  > 2. 两进程分别复跑同一命令，以固定预期检查正负及半小时偏移、午间、午夜、跨日/月/年和纽约冬夏偏移。第 1 场均为 20260611T190000Z，显示为 UTC 的 6 月 11 日 19:00、北京时间的 6 月 12 日 03:00。已确认改期只使用新记录自身字段。
  > 3. America/New_York 的 2026-03-08 02:30 无匹配；2026-11-01 01:30 仅给地区时有歧义，显式 UTC−4、UTC−5 分别选出 05:30Z、06:30Z。对无匹配、未消歧、非法地区、偏移冲突断言 invalid_kickoff。记录两个环境的业务失败、通过、退出码和回归。

## 阶段五 · US3 避免导入失效时间（P2）

独立验证：取消、延期未定和时间无效均有具体原因，文件生成与下载发起各为零次。已确认改期使用新时间。两类下载故障可从原入口重试。AI 未配置和服务故障时，访客均可浏览并下载符合条件的比赛。

- [ ] T005 [US3] 在 `src/features/match-calendar/controller.js` 和 `src/views/match-detail.js` 展示阻止原因与已确认改期，支持下载失败后重试
  **验证步骤** <!-- specflow:detail -->
  > 分别观察文件生成和下载发起次数，核对双语原因、改期文件及两类故障的重试结果。
  > 1. T003、T004 完成后，在 `tests/match-calendar-detail.test.js` 直接调用生产点击处理器，覆盖按钮已禁用时的处理器判断。用调用原实现的观察器计数文件生成，单独计数下载发起，每例清零。执行 `npm test -- tests/match-calendar-detail.test.js`，记录预期业务断言失败，再最小实现并复跑。
  > 2. 中文、英文各自验证保留原时间的取消和延期未定，以及无法确定唯一时刻的赛程，包括改期对象缺字段和普通赛程字段冲突。两项计数逐例均应为 0，按钮外显示对应原因。对已确认改期两项均应为 1，详情显示新时间，实际文件读回 DTSTART:20260612T200000Z。
  > 3. 分别诱发文件生成错误与下载发起错误，观察本地化失败提示、资源释放、详情可继续浏览，无虚假完成提示。恢复后从原入口重试并读回当前比赛文件。记录逐例计数、断言、退出码、业务失败、通过和回归。

- [ ] T006 [US3] 在 `e2e/match-calendar.spec.js` 验证双语真实下载、异常赛程和 AI 故障下的恢复行为
  **验证步骤** <!-- specflow:detail -->
  > 在本次构建上观察导航、实际下载与网络请求，逐组合保存文件读回、异常恢复及请求计数结果。
  > 1. T005 完成后，在 `e2e/match-calendar.spec.js` 复用赛程导航与 `#langToggle`，使用隔离赛程副本覆盖异常。宿主准备 Chromium。在隔离工作区运行 `npm run build` 生成 `dist/`，设置 `$env:CI='1'`。本次普通运行保持 `MATCH_CALENDAR_CAPTURE_SAMPLES` 未设置，如有继承值，先执行 `Remove-Item Env:MATCH_CALENDAR_CAPTURE_SAMPLES`。运行 `npm run test:e2e -- e2e/match-calendar.spec.js --output artifacts/add-match-calendar/browser-T006`，确认使用当前构建的独立预览。
  > 2. 中文、英文各覆盖 AI 未配置、服务边界返回故障。四例均在点击前观察请求和下载，通过真实导航从 A 进入 B，一次操作下载当前语言的 B。独立读回文件，核对事件数、双方或占位名称、开球时刻、场馆或待定文案及快照说明。覆盖特殊字符、重复点击逐份仅一个事件。断言下载期间 AI 请求为零，访客无需密钥、登录或账户授权。
  > 3. 两种语言中，对取消、延期未定、时间无效核对按钮外原因和零下载；已确认改期实际读回 DTSTART:20260612T200000Z。分别诱发生成和发起故障，恢复后从原入口重试并验证文件。取消下载后检查详情可浏览且无虚假导入提示。在指定输出目录保存浏览器验证输出，记录实参、退出码和各例通过、失败、跳过或阻塞状态。

## 阶段六 · 交付样本、覆盖率与客户端导入验收

- [ ] T007 在 `e2e/match-calendar.spec.js` 交付实际下载样本，核验变更分支覆盖率，并登记 AC22 双端导入签认
  **验证步骤** <!-- specflow:detail -->
  > 交付实际下载、回归和变更分支证据。AC22 发布必需，待人工验收，由授权 QA 在 iPhone 的 Apple 日历和 Windows 的 Thunderbird 日历逐份检查并签认。
  > 自动化栏（待执行）
  > 1. T006 完成后，在宿主隔离工作区运行 `npm test`、`npm run build`。设置 `$env:CI='1'`。仅在专项运行前，在当前 PowerShell 进程设置 `$env:MATCH_CALENDAR_CAPTURE_SAMPLES='1'`，执行 `npm run test:e2e -- e2e/match-calendar.spec.js --output artifacts/add-match-calendar/browser-T007-feature`。用例仅在该变量等于 `1` 时采集实际下载，将第 1 场中英文文件和明确标为测试数据的场馆待定、中文、重音及特殊字符样本保存到 `artifacts/add-match-calendar/samples/`。按构建、语言、比赛 ID 和样本变体区分路径，逐份登记相对路径、构建标识、语言、比赛 ID、UID、预期 UTC 和 SHA-256。所需交付断言只补入 `e2e/match-calendar.spec.js`。
  > 2. 专项命令结束后，无论成功或失败，使用 `Remove-Item Env:MATCH_CALENDAR_CAPTURE_SAMPLES` 清除当前进程变量。确认 `Test-Path Env:MATCH_CALENDAR_CAPTURE_SAMPLES` 返回 `False`，在同一构建上执行 `npm run test:e2e -- --output artifacts/add-match-calendar/browser-T007-full`。全量回归后对照专项登记的文件清单核对路径集合，对每份文件运行 `Get-FileHash -LiteralPath <样本路径> -Algorithm SHA256` 并逐一比对。样本缺失、增加或摘要变化均记录为失败。两次运行分别记录发现数、实际执行用例、命令、退出码、结果及构建标识。
  > 3. 运行 `npm run test:coverage`，再运行 `npm run coverage:added -- --baseline artifacts/add-match-calendar/prechange-baseline.json/baseline.json --output artifacts/add-match-calendar/added-coverage.json`。只读核对 T001 清单、基线、提交、快照及摘要，`npm run coverage:added` 独立核对两项摘要。先按采集脚本的规则规范化每个 `path` 对应的源码，重新计算 SHA-256，并逐项与 `coverage/source-hashes.json` 中的 `files[path]` 比对。再计算本次 `coverage/coverage-final.json` 文件的实际 SHA-256，与 `coverage/source-hashes.json` 中的 `reportSha256` 比对。任一项不符，审计命令须以非零退出码结束，将本次变更分支覆盖率记为「未核验」，并记录不匹配的路径、预期摘要和实际摘要。单列新增行审计。
  > 4. 用同一基线对照采集源码，以 branchMap 和 b 在 `artifacts/add-match-calendar/changed-branches.json` 逐文件登记状态、时区、序列化、资源清理、重试、详情控制的变更判断位置、源码摘要、出口和命中数。以单测命中的变更出口数除以全部可计量变更出口数，纳入零命中及未加载新业务模块的出口。用未舍入比值核验至少 80%。逐项说明纯词典、声明式标记和夹具的排除理由及词条、DOM 或下载替代验证。基线、映射或分母无法可靠核实时登记「未核验」及缺口。
  > 人工栏（AC22，发布必需，待人工验收）
  > 5. 授权 QA 在 iPhone 的 Apple 日历和 Windows 的 Thunderbird 日历使用同一组实际下载文件。每端每份样本使用独立空日历，包括同 UID 的中英文文件。登记目标日历标识、样本 UID 和摘要，保留导入前后 0 → 1 的计数截图。逐份核对当前比赛归属、双方、日期与开球时刻、场馆或待定文案、快照说明、中文、重音及特殊字符。第 1 场分别核对 UTC 的 6 月 11 日 19:00 与北京时间的 6 月 12 日 03:00。
  > 6. 每端另用独立空日历取消一次导入，登记目标日历、样本 UID 及计数 0 → 0 的前后截图。授权执行人在 T007 人工栏签录姓名、日期、设备、系统和客户端版本、显示时区、逐份实际结果及证据位置。双端逐样本通过且证据、签认齐备后方可确认 AC22。失败项保持未完成，缺少设备、证据或签认时保留待人工验收。

| 验收项 | 当前状态 |
|---|---|
| 自动化下载、回归与覆盖率 | 待执行 |
| AC22 双端真机导入 | 发布必需，待人工验收 |

AC22 双端真机导入与签认见 T007「验证步骤」人工栏第 5、6 步。

## 依赖与增量交付

| 范围 | 任务数 | 顺序与交付条件 |
|---|---:|---|
| 共用基础 | 1 | T001 同时交付经复核的实施前基线与基础判定。 |
| US1 | 2 | T001 → T002 → T003。T001–T003 为最小演示范围，可用第 1 场验证双语访客下载。 |
| US2 | 1 | T001 → T004。获宿主准入后，T004 可与 T002 或其后的 T003 并行，写入文件各自独立。 |
| US3 | 2 | T003 与 T004 均完成 → T005 → T006。先落实详情保护与恢复，再验证浏览器行为。 |
| 综合验收 | 1 | T006 → T007。固定样本后，回归统计和双端导入可分别取证。 |

实施时用 `inspect-tasks` 核对宿主准入。T001–T005 的测试须实际到达生产逻辑的目标断言；依赖、语法或收集错误须先修复。构建、覆盖率和浏览器输出限于各任务声明的目录。

## Phase 7: Convergence

原计划 7 项，本次为 US1 追加 T008，共 8 项。前序运行已完成，T008 在其结束状态上追加执行。

| 追加任务 | 直接依赖 | 独立验证 |
|---|---|---|
| T008（US1） | T005 | 首次加载比赛 A 时离页，旧响应返回后仍可操作当前页面。进入 B 后一次点击只下载 B 的一个事件。 |

- [ ] T008 [US1] [实现] 修复首次加载比赛详情期间离开页面后仍挂载日历下载监听的问题。调整 `src/views/match-detail.js` 与 `src/features/match-calendar/controller.js`，复用 `src/router.js` 的渲染生命周期，仅为实际提交的比赛详情挂载下载交互。依据 FR-001（partial）。
  **验证步骤** <!-- specflow:detail -->
  > 验证旧详情不会挂载监听，读回当前比赛的单事件文件，用同一轮最终单测分别核验 T008 修复和整项功能的变更分支覆盖率，两项各须达到 80%，并将最终构建的四份下载样本交给授权 QA。
  > 1. T005 完成且前序运行结束后，在绑定工作区首次修改生产源码前，将 src/views/match-detail.js 和 src/features/match-calendar/controller.js 按原始字节分别复制到 artifacts/add-match-calendar/prechange-T008/src/views/match-detail.js 和 artifacts/add-match-calendar/prechange-T008/src/features/match-calendar/controller.js。用 Get-FileHash -LiteralPath <路径> -Algorithm SHA256 核对每份快照与对应源文件，在宿主执行记录中自动登记快照的完整仓库相对路径与 SHA-256。重试时按首次记录复核并复用快照。只读核对 src/router.js 的视图提交时机。
  > 2. 在 tests/match-calendar-detail.test.js 延迟比赛 A 的首次数据响应，经真实路由进入非比赛页，待页面可用后释放响应并等待旧渲染结束。运行 npm test -- tests/match-calendar-detail.test.js，记录旧实现注册过期监听导致的业务断言失败和退出码。预期点击、语言、路由三类日历监听各新增 0 次，当前页可操作。进入 B 后点击一次，读回唯一下载的 Blob，检查仅有一个 VEVENT，UID 和双方均属于 B。
  > 3. 将监听注册绑定到实际提交的比赛详情，复跑同一用例，再运行 npm test -- tests/match-calendar-detail.test.js tests/router-follow.test.js，记录正常挂载、比赛切换、语言切换、重复挂载和过期下载结果的回归断言与退出码。
  > 4. 在最终源码上运行 npm test -- --coverage --coverage.reportsDirectory=artifacts/add-match-calendar/coverage-T008，保存源码和报告摘要、退出码。采集结束后按第 1 步登记的两个路径逐份读回快照并重新计算 SHA-256。两份均与首次记录匹配后，才与最终源码对照计算修复范围。任一份缺失或摘要不符，将修复范围记为「未核验」，写明具体路径和原因，摘要不符时记录预期值和实际值。整项功能独立对照 T001 的冻结清单、baseline.json 和 sources/。使用同一轮 coverage-final.json 的 branchMap 和 b，在 artifacts/add-match-calendar/coverage-T008/changed-branches.json 分别记录两个范围的基线、文件、分支位置、各出口命中次数、分子、分母及未舍入比值。计入零命中和未加载新业务模块的可计量出口，各自核验至少 80%。基线、映射或分母无法核实时，对应范围记为未核验并说明原因。T007 的 137/144 仅作旧构建记录。
  > 5. 运行 npm run build，在 artifacts/add-match-calendar/browser-T008/build.json 登记最终 dist/ 摘要，设置 CI=1。专项和全量运行前各确认 4173 端口空闲，占用时将该次运行记为阻塞。使用默认 playwright.config.js 的 webServer 启停预览。仅在专项设置 MATCH_CALENDAR_CAPTURE_SAMPLES=1，运行 npm run test:e2e -- e2e/match-calendar.spec.js --output artifacts/add-match-calendar/browser-T008/feature，在 finally 中清除开关。确认已清除后，对同一构建运行 npm run test:e2e -- --output artifacts/add-match-calendar/browser-T008/full。分别登记端口、实际执行用例数、结果和退出码。
  > 6. 将比赛 1 的中英文原赛程及中英文确认改期测试样本保存到 artifacts/add-match-calendar/samples/<最终构建摘要>/，在 manifest.json 逐份登记变体、语言、路径、比赛 ID、UID、预期 UTC 和 SHA-256。全量回归后比对构建摘要、文件集合和逐份摘要，保留旧构建样本。
  > 7. AC22 发布必需，待人工验收。授权 QA 在 iPhone 的 Apple 日历和 Windows 的 Thunderbird 日历使用最终构建的同一组四份文件，每端每份使用独立空日历。中英文原赛程均核对 2026-06-11 19:00 UTC（北京时间 6 月 12 日 03:00），中英文确认改期均核对 2026-06-12 20:00 UTC（北京时间 6 月 13 日 04:00）。逐份核对比赛、双方、场馆或待定文案、快照说明、中文、重音及特殊字符，登记目标日历、UID、摘要和成功导入 0 → 1 的前后截图。每端另用空日历取消导入并留存 0 → 0 的前后截图。授权 QA 在原生人工栏签录姓名、日期、设备、系统与客户端版本、显示时区、逐份实际结果与证据位置。


## Phase 8: Convergence

- [ ] T009 [US3] [实现] 修复 `src/views/match-detail.js` 对缺失或无效开球日期的展示，确保比赛详情仍可浏览，并显示当前语言的禁止导出原因。依据 FR-007（partial），关联原任务 T005。
  **验证步骤** <!-- specflow:detail -->
  > 验证异常日期下的双语详情与零次导出，分别核验修复和整项功能的分支覆盖率，从最终构建交付四份真实下载样本。AC22 为发布必需的真机验收，当前待人工签认。T008 的覆盖率、样本及回执仅反映修复前构建。
  > 1. T008 完成后在绑定工作区执行 `git rev-parse HEAD`，记录修改前提交。在 `tests/match-calendar-detail.test.js` 通过真实详情路由分别加载缺少 `date`、`date` 为 `2026-02-30`、`date` 为 `Object.create(null)` 的隔离赛程，保留第三例的对象类型。中英文各测三例，逐例断言双方名称可见、详情可浏览、按钮外显示当前语言的禁止导出原因，页面没有 `NaN`、`Invalid Date` 或顺延日期。确认入口禁用后调用真实点击处理器，用调用原实现的观察器统计文件生成次数，单独统计下载发起次数，两者均应为 0。修改生产代码前运行 `npm test -- tests/match-calendar-detail.test.js`，记录因详情渲染或日期展示错误而失败的业务断言、预期、实际表现及退出码。
  > 2. 在 `src/views/match-detail.js` 先判断日期为字符串，再用 `isValidISODate` 校验，仅对有效日期调用 `formatDateFull`。复跑 `npm test -- tests/match-calendar-detail.test.js`，核对六例逐项通过，再运行 `npm test -- tests/match-calendar-detail.test.js tests/match-calendar-kickoff.test.js tests/match-calendar-export.test.js tests/router-follow.test.js`，核对正常、确认改期、取消及延期未定行为。按业务断言失败、生产修复、同例通过、回归的顺序记录实际用例及退出码。
  > 3. 在最终源码运行 `npx vitest run --coverage --coverage.reporter=json --coverage.reportsDirectory=artifacts/add-match-calendar/coverage-T009`。用同一份 `coverage-final.json` 对照第 1 步的提交核验日期修复，对照 T001 冻结清单、`baseline.json` 和 `sources/` 核验整项功能。在 `artifacts/add-match-calendar/coverage-T009/changed-branches.json` 按范围、文件及 `branchMap` 位置记录 `b` 中各出口的命中次数。分别列出命中至少一次的变更出口数、全部可计量变更出口数及未舍入比值，分母含零命中出口和未加载新业务模块的可计量出口。两项各自达到 80% 方可通过。缺少可靠基线、映射或完整分母的范围记为「未核验」，并注明缺口。
  > 4. 运行 `npm run build`。构建成功后将 `dist/` 文件按相对路径排序，以路径和文件内容摘要计算并登记文件树的 SHA-256。设置 `$env:CI='1'`，确认端口 4173 空闲。仅在专项运行的 `try` 块内设置 `$env:MATCH_CALENDAR_CAPTURE_SAMPLES='1'`，运行 `npm run test:e2e -- e2e/match-calendar.spec.js --output artifacts/add-match-calendar/browser-T009-feature`，由 Playwright 按 `playwright.config.js` 的 `webServer` 配置启停预览。从真实下载取得比赛 1 的中英文原赛程及中英文确认改期测试样本，各一份，存入 `artifacts/add-match-calendar/samples/<构建摘要>/`。在同目录 `manifest.json` 登记构建摘要及每份文件的相对路径、语言、变体、比赛 ID、UID、预期 UTC 和 SHA-256。在 `finally` 中执行 `Remove-Item Env:MATCH_CALENDAR_CAPTURE_SAMPLES -ErrorAction SilentlyContinue`。
  > 5. 确认 `Test-Path Env:MATCH_CALENDAR_CAPTURE_SAMPLES` 返回 `False`、专项预览已退出且端口 4173 再次空闲。在同一份 `dist/` 上执行 `npm run test:e2e -- --output artifacts/add-match-calendar/browser-T009-full`，由 Playwright 的 `webServer` 启停预览。两轮分别记录实际用例、结果和退出码。全量结束后重算构建摘要，核对清单与磁盘上四份 `.ics` 的路径集合，用 `Get-FileHash -LiteralPath <样本路径> -Algorithm SHA256` 逐份比对。两轮均通过、构建摘要一致、四种组合各一份且摘要逐份相符后，将最终清单交给授权 QA。
  > 6. 人工栏（AC22，发布必需，待人工签认）。授权 QA 在 iPhone 的 Apple 日历和 Windows 的 Thunderbird 日历上，按最终构建清单逐端验证四份文件（原赛程、确认改期各有中英文版）。每端每份使用独立空日历，登记目标日历、样本 UID 和文件 SHA-256，核对比赛归属、对阵双方、场馆或待定文案、演示快照说明，以及中文、重音和特殊字符的显示。按日历显示时区核对开球日期和时刻。原赛程为 2026-06-11 19:00 UTC（北京时间 6 月 12 日 03:00），确认改期为 2026-06-12 20:00 UTC（北京时间 6 月 13 日 04:00）。每端逐份保存成功导入前后事件数 0 → 1 的截图。每端另用独立空日历取消一次导入，保存事件数 0 → 0 的前后截图。授权 QA 在 T009 人工栏登记姓名、日期、设备、系统与客户端版本、显示时区、逐份实际结果及证据位置。双端逐份通过且签认齐备后方可确认 AC22。失败项保持未完成，缺少设备、样本绑定、证据或签认时保持待人工验收。


## Phase 9: Convergence

- [ ] T010 [US3] [实现] 完善 `src/views/match-detail.js` 的开球时间类型校验和安全展示，补齐 `tests/match-calendar-detail.test.js` 的双语异常时间回归。依据 FR-007（partial），关联 T005、T009。
  **验证步骤** <!-- specflow:detail -->
  > 用真实详情和点击处理器验证中英文异常时间展示、禁止原因及零次导出，保存测试先行和回归证据。分别核验本次修复与整项功能的变更分支覆盖率，在最终构建上完成专项及全量浏览器回归并核对四份真实下载。AC22 发布必需，待授权 QA 按 T009 人工栏在 iPhone Apple 日历和 Windows Thunderbird 日历逐份核对内容、显示时区、导入与取消计数，留存截图并签认。
  **完成条件** <!-- specflow:detail -->
  > 首次修改源码前，按原始字节保存 src/views/match-detail.js 到 artifacts/add-match-calendar/prechange-T010/src/views/match-detail.js，核对 SHA-256。使用隔离赛程，在中英文真实详情中分别测试缺少 time、非字符串值（含普通对象）和无效时间字符串。先运行 npm test -- tests/match-calendar-detail.test.js，记录对应错误展示或渲染失败的业务断言及退出码。最小修复后复跑同例，核对双方可见、异常值未作为开球时刻展示、按钮外本地化原因可见、入口禁用。调用真实处理器，逐例核对文件生成及下载发起各零次。运行 npm test -- tests/match-calendar-detail.test.js tests/match-calendar-kickoff.test.js tests/match-calendar-export.test.js tests/router-follow.test.js，核对正常赛程、确认改期、取消、延期、路由及语言切换。运行 npx vitest run --coverage --coverage.reporter=json --coverage.reportsDirectory=artifacts/add-match-calendar/coverage-T010，以同一轮全量单测对照修复前快照和 T001 冻结基线，在该目录的 changed-branches.json 分别记录文件、分支位置、各出口命中次数、分子、完整分母及未舍入比值。分母计入零命中和未加载新模块的可计量出口，两项各自至少 80%。基线、映射或分母缺失时，对应范围记为未核验并注明原因。执行 npm run build，登记 dist 文件树摘要。在 CI=1、端口 4173 空闲的环境，仅为专项运行设置 MATCH_CALENDAR_CAPTURE_SAMPLES=1，执行 npm run test:e2e -- e2e/match-calendar.spec.js --output artifacts/add-match-calendar/browser-T010-feature，在 finally 中清除采集开关。确认专项预览已退出且 MATCH_CALENDAR_CAPTURE_SAMPLES 已清除后，在同一份 dist/ 上执行 `npm run test:e2e -- --output artifacts/add-match-calendar/browser-T010-full`。专项与全量回归均须通过，分别记录两轮实际执行的用例、结果及退出码。全量回归结束后重算 dist/ 文件树摘要，与专项前登记值核对。按 `artifacts/add-match-calendar/samples/<最终构建摘要>/manifest.json` 核对第 1 场比赛的四份实际下载文件，原赛程和确认改期各含中文、英文各一份。构建摘要一致、实际文件集合与清单完全一致，且逐份比赛 ID、语言、赛程变体、UID、预期 UTC 和 SHA-256 均相符后，方可将四份样本交给授权 QA。AC22 是独立的发布必需条件，当前待人工验收。授权 QA 按 `tasks.md` 的 T010 第 5 步，在 iPhone 的 Apple 日历和 Windows 的 Thunderbird 日历上逐份验收 T010 最终构建的四份样本。每端每份使用独立空日历，登记目标日历、样本 UID 和 SHA-256，核对比赛归属、对阵双方、场馆或待定文案、演示快照说明，以及中文、重音和特殊字符的显示。按显示时区核对开球日期和时刻，原赛程为 2026-06-11 19:00 UTC（北京时间 6 月 12 日 03:00），确认改期为 2026-06-12 20:00 UTC（北京时间 6 月 13 日 04:00）。每端逐份留存成功导入前后事件数 0 → 1 的截图，每端另用独立空日历取消一次导入，留存前后事件数 0 → 0 的截图。授权 QA 在 T010 人工栏登记执行人、日期、设备、系统及客户端版本、显示时区、逐份实际结果和证据位置，并签认。双端逐份实测通过且证据与签认齐备后方可确认 AC22。失败项保持未完成，缺证或缺签认时保持待人工验收。
  依赖：T009
  **验证步骤** <!-- specflow:detail -->
  > 1. 修改生产代码前保留本次修复涉及的源码原始快照及 SHA-256，沿用 T009 的基线隔离方式，输出限制在 `artifacts/add-match-calendar/prechange-T010/`。
  > 2. 在详情测试中覆盖开球时间缺失、普通非字符串类型和无效时间的中英文展示，要求详情可浏览、入口禁用、显示本地化禁止原因，文件生成及下载发起次数均为零。先运行 `npm test -- tests/match-calendar-detail.test.js`，保留真实业务失败证据；随后实施类型校验和安全文本展示，不猜测时区或开球时刻。
  > 3. 复跑对应测试及正常赛程、确认改期、取消、延期、路由与语言切换回归：`npm test -- tests/match-calendar-detail.test.js tests/match-calendar-kickoff.test.js tests/match-calendar-export.test.js tests/router-follow.test.js`。必要的浏览器回归补入 `e2e/match-calendar.spec.js`，使用隔离赛程，不修改发布数据。
  > 4. 沿用 T009 的变更分支覆盖率核验口径，对本次修复及整项功能分别核验至少 80%，保存于 `artifacts/add-match-calendar/coverage-T010/`。执行 `npm run build`，在最终构建上执行专项和全量浏览器回归，分别使用 `artifacts/add-match-calendar/browser-T010-feature/` 和 `artifacts/add-match-calendar/browser-T010-full/` 保存结果。复用现有样本采集机制，在 `artifacts/add-match-calendar/samples/<最终构建摘要>/` 登记并核对四份真实下载文件及逐份摘要。
  > 5. AC22 继续沿用 T009 已明确的双端真机验收安排，以最终构建的样本清单为准，由授权 QA 完成导入、取消、时区及文本显示检查和签认。保留发布必需、待人工验收状态，不代填结果。
