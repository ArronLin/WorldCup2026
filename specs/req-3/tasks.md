# 实施任务 · 将单场比赛添加到日历

仓库 `worldcup-2026`，实施分支 `req/2-add-match-calendar`，冻结规格 ID `6`。任务依据为 `spec.md` 和 `plan.md`。共 7 项，均待执行。每项任务的具体命令见本文件对应任务的「验证步骤」。`specflow.tasks.json` 保存稳定 UID、文件范围、直接依赖、R/AC 引用、验证摘要（`verification`）和完成条件（`definition_of_done`）。

## 阶段一、二 · 实施前准备与共用赛程判定

- [ ] T001 在 `src/features/match-calendar/kickoff.js` 按 `plan.md`「赛程输入与导出判定」实现状态判定和显式偏移换算，并在修改生产代码前固定覆盖率基线
  **验证步骤** <!-- specflow:detail -->
  > 固定可追溯的实施前基线，用第 1 场和隔离改期样例逐行验证赛程判定，保存基线和测试先行证据。
  > 1. 在 req/2-add-match-calendar 的仓库根目录用 Node.js 24+ 执行 npm ci。修改生产代码前运行 git rev-parse HEAD，记录完整起始提交。取得该提交的构建清单。若需生成，执行 git ls-tree -r --name-only <起始提交> -- src netlify/functions，选取全部匹配 src/**/*.js 和 netlify/functions/**/*.mjs 的文件，用 git show <起始提交>:<路径> 读取完整 UTF-8 正文，保留末尾换行，将 CRLF 规范为 LF 后计算 SHA-256。
  > 2. 依据 scripts/capture-coverage-baseline.mjs 的 validateManifest、rebuildBaseline，将清单保存为 artifacts/add-match-calendar/prechange-manifest.json。包含 schemaVersion 为 1、mode 为 git-tree、完整 baseCommit、按上述顺序排列的 productionPatterns，以及按路径排序且含 path 和 sha256 的 files。执行 npm run coverage:baseline -- --manifest artifacts/add-match-calendar/prechange-manifest.json --output artifacts/add-match-calendar/prechange-baseline.json。核对退出码为 0、输出目录内 baseline.json 和同级 sources/ 可读、baseCommit 和 manifestSha256 与输入一致。为 T007 留存命令实参、实际路径和摘要。基线失败时先修复。
  > 3. 在 tests/match-calendar-kickoff.test.js 编写调用生产入口的判定测试，执行 npm test -- tests/match-calendar-kickoff.test.js，确认失败来自预期业务断言。排除收集、语法和依赖错误后，在 kickoff.js 复用 isValidISODate 实现最小判定，复跑同一命令，按需重构并回归。
  > 4. 用 public/data/matches.json 第 1 场原记录及隔离副本断言：缺少状态或明确为 scheduled 的 2026-06-11、1:00 p.m. UTC−6 均返回 ready 和 20260611T190000Z。取消且保留原时间返回 cancelled。延期未确认且保留原时间返回 postponed_unconfirmed。延期且 confirmedKickoff 自身为 2026-06-12、14:00、UTC−6 时返回 ready 和 20260612T200000Z。新对象残缺、无效或冲突时返回 invalid_kickoff，不从旧记录补值。未知状态或普通赛程日期、时间、时区缺失、无效或冲突也返回 invalid_kickoff。保存逐例断言及失败、通过、回归输出。判定规则与预期结果见 `plan.md`「赛程输入与导出判定」。

T001–T005 均先实际运行针对生产入口的测试，保存目标业务断言失败的输出，再做最小实现并复跑同一测试，按需重构并回归。依赖、语法和测试收集错误须先排除。纯重构先用已有测试或特征测试确认现状。

## 阶段三 · US1 下载当前比赛（P1）

- [ ] T002 [P] [US1] 在 `src/features/match-calendar/export.js` 按 `plan.md`「单场比赛 `.ics` 文件契约」生成单事件文件，发起下载并释放临时资源
  **验证步骤** <!-- specflow:detail -->
  > 检查实际下载 Blob 的类型、物理行字节和展开后的日历属性，保存独立读回及资源清理证据。
  > 1. T001 完成后，在 tests/match-calendar-export.test.js 针对生产导出入口编写测试。执行 npm test -- tests/match-calendar-export.test.js，取得预期业务断言失败后在 export.js 实现并复跑，按需重构并回归。仅隔离时钟和浏览器下载边界，独立读回真实序列化结果。
  > 2. 检查文件名 worldcup-2026-match-<id>.ics，先比较传给下载边界的实际 Blob.type 与 text/calendar;charset=utf-8。再读取字节，检查每个物理行及末行以 CRLF 结束，物理行不超过 75 个 UTF-8 字节，计入续行的单个起始空格，不计 CRLF，且多字节字符完整。
  > 3. 展开折行并解析属性后，断言恰有一个完整 VCALENDAR，容器属性 VERSION:2.0、PRODID:-//WorldCup2026//Match Calendar//EN、CALSCALE:GREGORIAN 各一次，内部恰有一个完整 VEVENT。UID、DTSTAMP、DTSTART、SUMMARY、LOCATION、DESCRIPTION 各一次。两个时间字段均为 UTC 基本格式，分别核对固定生成时刻及有效开球时刻，第 1 场读回 DTSTART:20260611T190000Z。检查省略 DTEND、DURATION、VALARM。
  > 4. 反转义后逐值检查双方名称或占位名、场馆或本地化待定文案及演示快照说明。覆盖中文、重音、反斜杠、逗号、分号、换行与形似组件边界的文本，并核对每份文件的事件数。同场跨语言、重复下载及改期沿用同一 UID，不同比赛 UID 不同。保留旧文件字节，在隔离数据上改期，再次下载并断言旧文件未变、新文件采用新时刻。检查成功和异常后移除临时节点并释放已创建的对象 URL。保存业务失败、通过和回归输出。实际 Blob 的 MIME 类型、物理行字节限制和日历属性要求见 `plan.md`「单场比赛 `.ics` 文件契约」。

- [ ] T003 [US1] 在 `src/views/match-detail.js` 和 `src/features/match-calendar/controller.js` 接入当前比赛的双语下载入口与快照说明
  **验证步骤** <!-- specflow:detail -->
  > 从 A 导航到 B 并切换语言，读回真实文件，同时验证重复挂载、过期操作及双语词条。
  > 1. T002 完成后，在 tests/match-calendar-detail.test.js 针对真实 matchDetailView(matchId) 和点击处理器编写测试，执行 npm test -- tests/match-calendar-detail.test.js。记录预期业务断言失败后接入控制器，复跑同一测试并回归。
  > 2. 在 .match-detail-meta 检查当前语言的「添加到日历」或「Add to calendar」以及演示快照说明。以未登录访客从 A 导航至 B，逐语言点击并读回实际文件，断言仅有 B 的一个事件。对照详情中的 L(ht.name)、L(at.name)、translateStadium(match.stadium) 检查双方及场馆，覆盖占位名、场馆待定或 Venue TBD，核对开球时刻和本地化快照说明。
  > 3. 重复挂载后一次点击仅触发一次下载，重复点击逐份核对。异步读取未完成时分别导航或切换语言，再使旧操作成功或失败，断言过期操作不下载，也不改写新详情。检查流程未要求日历账户授权，未写入账户或声称已导入。
  > 4. 在 public/i18n/zh.json 和 public/i18n/en.json 对齐入口、受阻原因、待定场馆、快照及重试词条。执行 npm test -- tests/data-contract.test.js 验证键集合，保存文件读回、业务失败、通过和回归证据。

**独立验证**　未登录访客从比赛 A 进入 B，分别使用「添加到日历」和「Add to calendar」。一次点击取得一份只含 B 的文件，双方名称、场馆或待定文案与当前详情一致，页面和事件均说明演示快照性质。

## 阶段四 · US2 查看正确的本地开球时间（P1）

- [ ] T004 [P] [US2] 在 `src/features/match-calendar/kickoff.js` 按 `plan.md`「赛程输入与导出判定」解析地区时区，并在 `tests/match-calendar-kickoff.test.js` 验证日期边界和夏令时
  **验证步骤** <!-- specflow:detail -->
  > 在 UTC 和 Asia/Shanghai 两个独立测试进程中验证固定预期，保存换日、夏令时及无效时刻的断言结果。
  > 1. T001 完成后，在 tests/match-calendar-kickoff.test.js 补充真实生产入口的边界测试。在一个 PowerShell 会话设置 $env:TZ='UTC' 并运行 npm test -- tests/match-calendar-kickoff.test.js。在另一个会话设置 $env:TZ='Asia/Shanghai' 并运行 npm test -- tests/match-calendar-kickoff.test.js。核对两进程实际时区。取得预期业务失败后，在 kickoff.js 使用 Intl.DateTimeFormat 显式指定赛程地区，将候选 UTC 时刻回算为当地日期和时间。
  > 2. 在两个环境分别复跑同一命令。用固定预期验证正负及半小时偏移、午间、午夜和跨日、月、年。第 1 场均得到 20260611T190000Z，UTC 显示 6 月 11 日 19:00，北京时间显示 6 月 12 日 03:00。改期只使用新记录自身的日期、时间和时区。
  > 3. 覆盖 America/New_York 的冬夏偏移。2026-03-08 02:30 无匹配。2026-11-01 01:30 无偏移时无法消歧，分别给出 UTC−4 和 UTC−5 时应得到 05:30Z 和 06:30Z。拒绝冲突偏移、非法地区时区和未消歧时段。逐例断言固定 UTC 或 invalid_kickoff，保存两个环境的业务失败、通过和回归结果。判定规则与预期结果见 `plan.md`「赛程输入与导出判定」。

**独立验证**　在两个设备时区下，同一赛程得到相同 UTC 时刻。第 1 场在北京时间跨至次日。夏令时缺失时段和未消歧的重复时段均阻止导出，能消歧的显式偏移选中对应的唯一时刻。

## 阶段五 · US3 避免导入失效时间（P2）

- [ ] T005 [US3] 在 `src/features/match-calendar/controller.js` 和 `src/views/match-detail.js` 显示阻止原因、已确认的新时间，并支持生成或下载失败后重试
  **验证步骤** <!-- specflow:detail -->
  > 分别统计文件生成和下载发起次数，核对双语原因、有效改期的实际 DTSTART 和两类故障后的重试结果。
  > 1. T003 和 T004 完成后，在 tests/match-calendar-detail.test.js 直接调用生产点击处理器，覆盖按钮已禁用时处理器自身的判断。生成入口用调用原实现的观察器计数，下载发起边界独立计数，每例清零。执行 npm test -- tests/match-calendar-detail.test.js，保留目标业务失败，再在控制器和详情实现并复跑。
  > 2. 分别用中英文检查取消且保留原时间、延期未定且保留原时间、无法确定唯一时刻三类输入，包括改期新对象缺少时区和普通赛程字段冲突。逐例断言生成 0 次、下载发起 0 次，按钮外提示与原因相符。若先生成再拦截下载，生成次数断言必须失败。
  > 3. 使用 plan.md 的已确认改期正例，断言生成 1 次、下载发起 1 次，详情显示新时间，实际文件读回 DTSTART:20260612T200000Z。
  > 4. 分别注入生成异常与下载发起异常，检查当前语言的失败提示、资源释放、详情仍可浏览且无虚假完成提示。恢复后从原入口重试，重新判定当前比赛并读回有效文件。保存每例计数、文件及同一测试的失败、通过、回归输出。

- [ ] T006 [US3] 在 `e2e/match-calendar.spec.js` 验证异常赛程、失败重试以及 AI 未配置或服务故障时的双语下载
  **验证步骤** <!-- specflow:detail -->
  > 通过真实赛程导航取得下载文件，记录四种语言与 AI 环境组合的文件、请求观察及异常恢复断言。
  > 1. T005 完成后，在 e2e/match-calendar.spec.js 复用 e2e/smoke.spec.js 的 /#/schedule 导航和 #langToggle，异常赛程使用隔离且标为测试数据的样例。缺少 Chromium 时执行 npx playwright install chromium，再运行 npm run test:e2e -- e2e/match-calendar.spec.js。
  > 2. 中英文分别验证取消、延期未定及时间无效的按钮外原因与零下载。有效改期等待实际下载，读回 DTSTART:20260612T200000Z。分别诱发生成和下载发起异常，核对本地化失败提示，恢复后重试并保存有效文件。取消下载后详情仍可浏览，无账户授权或虚假导入成功提示。
  > 3. 在 AI 未配置及外部服务边界返回故障两种环境中，分别以中文、英文从赛程打开详情。操作前注册请求观察，断言下载期间 AI 请求为零，无启用 AI 或提交密钥的步骤。打开实际下载文件核对当前比赛和开球时刻。逐组合保存环境、语言、文件、请求观察及断言输出，按实际结果登记通过、失败、跳过或阻塞。

**独立验证**　受阻的比赛不生成文件，用户能看到对应原因。有效改期的详情和下载均采用新时间。两类下载故障可从原入口重试。AI 未配置和服务故障时，两个语言界面均可浏览详情并下载。

## 阶段六 · 下载交付与验收

- [ ] T007 在 `e2e/match-calendar.spec.js` 交付双语实际下载样本，核验变更分支覆盖率，并在本项登记 AC22 双端导入结果
  **验证步骤** <!-- specflow:detail -->
  > 核对实际下载、回归和变更分支覆盖率，由授权 QA 对同组文件分别完成手机和电脑的导入签认。
  > 自动化栏（待执行）
  > 1. T006 完成后，运行 npm test、npm run build、npm run test:e2e -- e2e/match-calendar.spec.js、npm run test:e2e。确认新增用例被发现并执行，分别记录环境、实参、退出码和结果。通过真实导航从 A 进入 B 并切换语言，保存实际下载并核对一次操作只下载 B 的一个事件。
  > 2. 执行 npm run dev，进入第 1 场分别保存中英文实际下载文件。另用明确标注的隔离数据生成场馆待定、中文、重音及标点样本，逐份登记构建标识、比赛 ID、语言、UID、预期 UTC 及文件摘要。
  > 3. 运行 npm run test:coverage，再运行 npm run coverage:added -- --baseline artifacts/add-match-calendar/prechange-baseline.json/baseline.json --output artifacts/add-match-calendar/added-coverage.json。核对报告实际读取的基线路径、起始提交和源码摘要与 T001 一致，留存命令实参、退出码和报告，将新增行审计单列。
  > 4. 以同一基线对照采集时源码，从 coverage/coverage-final.json 的 branchMap 和 b 逐出口核算状态、时区、序列化、资源清理、重试、详情控制中的变更业务判断。分子为单测命中的变更业务出口数，分母为全部可计量变更业务出口数，包括零命中出口及未加载的新业务模块。逐文件登记源码位置、源码摘要、出口与命中数，用未舍入比值核验至少 80%。纯词典、声明式标记和夹具逐项说明排除理由及词条、DOM 或下载替代验证。基线、映射、零命中出口或分母无法可靠核实时，登记未核验和具体缺口。
  > 人工栏（AC22，发布必需，待人工验收）
  > 5. 授权 QA 在 iPhone 的 Apple 日历和 Windows 的 Thunderbird 日历使用同一组实际下载文件。每端每份样本使用独立空日历，包括同场同 UID 的中英文文件。登记样本 UID、文件摘要、目标日历标识和导入前计数 0，保存截图。导入后保存 0 → 1 截图，核对当前比赛归属、双方、场馆或待定文案、演示快照说明、中文、重音和特殊字符。第 1 场在 UTC 显示 6 月 11 日 19:00，在北京时间显示 6 月 12 日 03:00。
  > 6. 每端另建独立空日历取消一次导入，记录样本 UID、目标日历标识及 0 → 0 的前后截图。授权执行人在 T007 人工栏签录姓名、日期、设备、系统与客户端版本、显示时区、逐份实际结果及证据位置。双端逐样本通过且证据、签认齐备后方可确认 AC22。失败项保持未完成，缺少设备、证据或签认时保留待人工验收。

稳定 UID 为 `calendar-download-acceptance`。

| 验收项 | 状态 | 所需证据 |
|---|---|---|
| 自动化下载、构建、回归与覆盖率 | 待执行 | 实际样本、命令及退出码、T001 同一基线、逐文件变更分支出口和命中数。 |
| AC22 真机导入 | 发布必需，待人工验收 | 授权 QA 的双端逐样本实测及签认。 |

AC22 双端真机导入与签认见 T007「验证步骤」人工栏第 5、6 步。

## 依赖与增量交付

`T001 → T002 → T003`，`T001 → T004`，`T003 + T004 → T005 → T006 → T007`。

| 范围 | 项数 | 交付顺序与并行机会 |
|---|---:|---|
| 共用基础 | 1 | T001 先固定基线并交付基础判定。 |
| US1 | 2 | T002 完成后接入 T003。T001–T003 构成最小演示范围，可用第 1 场验证访客下载。 |
| US2 | 1 | T001 完成后，T004 可与 T002 并行，也可与随后开始的 T003 并行。 |
| US3 | 2 | T005 等待 T003、T004。T006 使用 T005 的恢复行为执行浏览器验证。 |
| 交付 | 1 | T007 等待 T006。实际下载样本就绪后，自动化回归与双端人工导入可分别取证。 |

实施时用 `inspect-tasks` 核对准入与依赖，按实际执行结果登记任务状态。