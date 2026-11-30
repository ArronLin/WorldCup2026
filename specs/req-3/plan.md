# 实施计划 · 将单场比赛添加到日历

| 仓库 ID | 仓库 | 实施分支 | 日期 | 冻结规格 |
|---|---|---|---|---|
| 2 | `worldcup-2026` | `req/2-add-match-calendar` | 2026-11-30 | `spec.md`，规格 ID 6 |

## 摘要

访客在单场比赛详情点击「添加到日历」或「Add to calendar」，下载仅含当前比赛的 `.ics` 文件。详情和文件使用同一份有效赛程。以墨西哥对南非为例，快照中的当地时间是 6 月 11 日下午 1 点（UTC−6），文件写入 `20260611T190000Z`，北京时间显示为 6 月 12 日 03:00。取消、延期未定或开球时刻不明确时，详情用当前语言说明原因。导入由用户在目标日历中完成。

## 技术背景

冻结仓库的 `README.md`、`package.json`、`vite.config.js` 记录了原生 JavaScript、ES Modules、Vite、静态 JSON、Node.js 24+、Vitest、V8 覆盖率及 Playwright。沿用 `package-lock.json`。每次下载只处理当前详情的一场比赛，在浏览器内使用 `Intl.DateTimeFormat`、`TextEncoder`、`Blob` 和临时对象 URL。无需新增依赖、外部服务或持久存储。规格未设下载耗时或并发量门槛。

## 宪法检查

| 条款 | 研究前检查 | 设计后复核及验证安排 |
|---|---|---|
| 001 赛事信息性质 | 赛事数据是演示快照 | 在入口旁及文件 `DESCRIPTION` 标明数据性质，用中英文分别读回检查。 |
| 002 核心浏览独立于 AI | AI 未配置和故障时均须可浏览和下载 | 使用本地赛事数据；两种环境分别访问详情、下载并检查文件。 |
| 003、004 外传与密钥 | 单场文件下载无需会话、密钥或账户授权 | 检查下载期间零 AI 请求，无密钥输入或日历账户授权步骤。 |
| 005 人工签认 | SC-003 要求手机和电脑真实导入 | AC22 归 T007，由授权 QA 逐端逐样本签认，与自动化结果分栏。 |
| 006–008 治理与评审 | 采用冻结规则与已确认的变更分支覆盖率口径 | 设计复核无须申请例外。宪法整体待首次批准。任务绑定见规格 ID 6 的宿主回执。实现、覆盖率及客户端兼容性仍待取证。 |

## 产物与源码结构

本次设计产物为 `plan.md`。下列两节分别是赛程判定和导出文件的实施依据。快速验证与人工交接均收录在本文。

| 位置 | 计划改动或复用 |
|---|---|
| `src/views/match-detail.js` | 在 `matchDetailView(matchId)` 的 `.match-detail-meta` 加入入口、快照说明及阻止原因。冻结源码以 `L(ht.name)`、`L(at.name)` 和 `translateStadium(match.stadium)` 显示双方与场馆，当前日期和时间取自 `match.date`、`match.time`。改期后由详情和下载共用新的有效时刻。 |
| `src/features/match-calendar/kickoff.js`（新增） | 复用 `src/features/schedule-date-range/date-range.js` 的 `isValidISODate`，统一为详情和下载判定有效时刻。 |
| `src/features/match-calendar/export.js`（新增） | 序列化单事件文件，发起下载并释放临时资源。 |
| `src/features/match-calendar/controller.js`（新增） | 注册一次点击委托，按当前详情 ID 和语言取值。异步返回时复核挂载身份及语言，过期操作不得下载或改写新页面。 |
| `public/i18n/zh.json`、`public/i18n/en.json` | 对齐入口、阻止原因、待定场馆、快照说明及失败重试词条。 |
| `public/data/matches.json` | 第 1 场用作旧格式兼容样例；取消及改期用隔离测试数据。 |
| `tests/match-calendar-kickoff.test.js`、`tests/match-calendar-export.test.js`、`tests/match-calendar-detail.test.js`、`e2e/match-calendar.spec.js`（新增） | 分别验证赛程判定、文件字节、详情交互及实际下载。复用 `tests/data-contract.test.js`、`e2e/smoke.spec.js` 的约定。 |

### 赛程输入与导出判定

冻结快照 `public/data/matches.json` 第 1 场的 `id` 为 `1`，`date` 为 `2026-06-11`，`time` 原文为 `1:00 p.m. UTC−6`，没有 `scheduleStatus` 或独立的 `timeZone`。`home`、`away` 含中英文名称，`stadium` 为 `Estadio Azteca, Mexico City`。以下新增字段和状态值是本次设计约定。`scheduleStatus` 只接受 `scheduled`、`cancelled`、`postponed`。只有缺少该字段时才采用旧记录默认值。表中变体均以第 1 场为底本。

| 场景 | 输入 | 判定 | 详情与下载 |
|---|---|---|---|
| 旧赛程或明确正常 | 原记录，或加 `scheduleStatus=scheduled` | `ready` | 从 `time` 读出显式偏移。文件写入 `DTSTART:20260611T190000Z`。 |
| 已取消 | `scheduleStatus=cancelled`，保留原时间 | `cancelled` | 取消状态优先于任何时间记录。说明比赛已取消，文件生成和下载均为 0 次。 |
| 延期未定 | `scheduleStatus=postponed`，缺少 `confirmedKickoff`，保留原时间 | `postponed_unconfirmed` | 说明新时间尚未确认，文件生成和下载均为 0 次。 |
| 已确认改期 | `scheduleStatus=postponed`，`confirmedKickoff={"date":"2026-06-12","time":"14:00","timeZone":"UTC−6"}` | `ready` | 详情显示新时间。文件写入 `DTSTART:20260612T200000Z`。 |
| 改期记录无效 | `postponed` 且提供了新对象，但自身 `date`、`time`、`timeZone` 残缺、无效、相互冲突或无法唯一确定时刻 | `invalid_kickoff` | 说明无法确定开球时间，不从旧记录补日期、时间或时区。 |
| 普通赛程时间无效 | `scheduled` 或缺少状态，日期、时间、时区缺失、无效或矛盾，无法确定唯一时刻 | `invalid_kickoff` | 说明无法确定开球时间，禁止生成与下载。 |
| 未知状态 | `scheduleStatus` 已提供但不是合法值 | `invalid_kickoff` | 禁止生成与下载，显示无法确定开球时间的双语原因。 |

普通赛程可从 `time` 中的显式偏移或同条记录的 `timeZone` 得到依据。显式偏移直接换算。若同时声明地区时区，两项必须一致。对于地区时区，用 `Intl.DateTimeFormat` 显式指定该地区，将候选 UTC 时刻回算为当地日期和时间。春季跳时产生零个匹配即无效。秋季回拨有两个匹配时，只有给定偏移能选出唯一匹配才可导出。禁止使用设备默认时区或场馆位置补猜。

### 单场比赛 `.ics` 文件契约

| 项目 | 约定 |
|---|---|
| 下载 | 文件名 `worldcup-2026-match-<id>.ics`，实际下载 Blob 的 `type` 为 `text/calendar;charset=utf-8`。 |
| 日历容器 | 恰好一对 `BEGIN:VCALENDAR`、`END:VCALENDAR`。容器层的 `VERSION:2.0`、`PRODID:-//WorldCup2026//Match Calendar//EN`、`CALSCALE:GREGORIAN` 各出现一次。 |
| 比赛事件 | 容器内恰有一个 `BEGIN:VEVENT` 至 `END:VEVENT` 组件。事件中 `UID`、`DTSTAMP`、`DTSTART`、`SUMMARY`、`LOCATION`、`DESCRIPTION` 各出现一次。省略 `DTEND`、`DURATION` 和提醒组件 `VALARM`。 |
| 标识与时间 | `UID` 由赛事和稳定比赛 ID 确定，不同比赛取不同值，同场跨语言、重复下载及改期沿用同一值。`DTSTAMP` 为生成时刻，`DTSTART` 为上表确定的有效开球时刻，两者均采用 UTC 基本格式 `YYYYMMDDTHHMMSSZ`。 |
| 展示内容 | `SUMMARY` 包含详情中双方名称，沿用已有占位名。`LOCATION` 使用详情场馆，未知时按当前语言写「场馆待定」或「Venue TBD」。`DESCRIPTION` 用当前语言说明演示快照性质。 |
| 字节 | UTF-8 编码，每个物理行（含末行）以 CRLF 结束。先转义文本值中的反斜杠、逗号、分号及换行，再按字符边界折行。每个物理行最多 75 个 UTF-8 字节，计入续行开头的单个空格，不计 CRLF。用户文本中的换行不能开启属性或组件。 |

## 实施顺序与验收映射

1. **T001、T004 · 确定开球时刻（R2、R4，AC6–AC13）。** T001 引用「赛程输入与导出判定」，逐行断言状态与 UTC 值，尤其核对第 1 场原值和改期正例。T004 引用同表，在设备时区 UTC 和 Asia/Shanghai 下分别启动测试进程，核对固定预期。覆盖正负及半小时偏移、午间、午夜、跨日/月/年，纽约冬夏偏移、春季不存在的 02:30 和秋季重复的 01:30。回拨覆盖无偏移、偏移可消歧及偏移冲突三种输入。
2. **T002 · 生成文件（R1–R3，AC1、AC2、AC5、AC14–AC16、AC20、AC21）。** `tests/match-calendar-export.test.js` 引用「单场比赛 `.ics` 文件契约」。先比较实际 Blob 的 `type`，再独立读取字节。先检查 CRLF、末行和每个物理行的 UTF-8 字节上限，再展开折行、反转义，逐项断言容器与事件数量、属性值和省略项。第 1 场必须读回 `DTSTART:20260611T190000Z`。覆盖中文、重音、标点、反斜杠、换行及形似事件边界的文本。重复下载各得一个事件，改期后新文件采用新时刻、旧文件字节保持原值。核对成功和异常路径的临时节点与对象 URL 清理。
3. **T003、T005、T006 · 接入详情与恢复（R1–R4，AC1–AC5、AC10–AC20）。** 从 A 进入 B，切换语言，读回文件核对比赛、双方、时间及场馆。一次点击发起一次下载。覆盖重复挂载、异步读取期间导航和语言重绘。分别注入生成或下载发起故障，核对双语提示，恢复后从原入口重试并取得有效文件。AI 未配置和服务故障两种环境分别以中英文进入详情并下载，观察请求并断言操作期间零 AI 请求。用户取消后仍可浏览，页面不声称已加入日历。
4. **T007 · 下载交付与导入（R1–R3，AC1、AC2、AC4–AC6、AC15、AC16、AC22）。** 保留 UID `calendar-download-acceptance`。自动化验证下载及实际文件内容，授权 QA 验证真实客户端导入，两栏独立记录。

T001–T005 对新增或修改的可单测行为先运行调用生产入口的测试，记录按预期失败的业务断言，再最小实现并复跑同一测试，按需重构和回归。环境、依赖或语法错误须先排除。纯重构先用已有测试或特征测试确认现状。只在时钟、网络或浏览器下载等外部边界隔离依赖。

### T005 · 文件生成与下载发起分别计数

在 `tests/match-calendar-detail.test.js` 直接调用生产点击处理器，覆盖按钮禁用时处理器自身的判断。文件生成观察器调用原实现，下载发起边界独立计数。每例清零，并用中英文分别核对按钮外的原因。若先生成再阻止下载，生成次数断言必须失败。

| 比赛输入 | 文件生成次数 | 下载发起次数 | 另行核对 |
|---|---:|---:|---|
| 已取消且保留原时间 | 0 | 0 | 比赛已取消 |
| 已延期，新时间未确认且保留原时间 | 0 | 0 | 新时间尚未确认 |
| 无法确定唯一时刻 | 0 | 0 | 无法确定开球时间 |
| 表中的已确认改期正例 | 1 | 1 | 详情显示新时间，实际文件读回 `DTSTART:20260612T200000Z` |

## 快速验证

实施时在登记分支的仓库根目录使用 Node.js 24+ 执行 `npm ci`。首次缺少测试浏览器时执行 `npx playwright install chromium`。以下验证均待执行。

### T001 · 固定实施前基线

1. 修改生产代码前，运行 `git rev-parse HEAD`，记录完整起始提交。取得该提交的构建清单。无现成清单时，以 `git ls-tree -r --name-only <起始提交> -- src netlify/functions` 枚举 Git 树，选取全部匹配 `src/**/*.js` 或 `netlify/functions/**/*.mjs` 的文件。用 `git show <起始提交>:<路径>` 读取完整 UTF-8 正文，保留末尾换行，将 CRLF 规范为 LF 后计算 SHA-256。
2. 将清单保存为 `artifacts/add-match-calendar/prechange-manifest.json`。按 `scripts/capture-coverage-baseline.mjs` 的 `validateManifest`、`rebuildBaseline` 准备 `schemaVersion: 1`、`mode: "git-tree"`、完整 `baseCommit`、依次为上述两项的 `productionPatterns`，以及按路径排序、每项含 `path` 和 `sha256` 的 `files`。
3. 执行 `npm run coverage:baseline -- --manifest artifacts/add-match-calendar/prechange-manifest.json --output artifacts/add-match-calendar/prechange-baseline.json`。输出参数指定目录。退出码为 0、实际文件 `artifacts/add-match-calendar/prechange-baseline.json/baseline.json` 及同级 `sources/` 可读，且 `baseCommit`、`manifestSha256` 与输入一致时，基线准备完成。保存命令、摘要和实际路径供 T007 比对。

### T007 · 自动化验收

| 步骤 | 操作与可观察结果 |
|---|---|
| 单测与构建 | `npm test` 实际发现并执行新增用例。`npm run build` 完成数据和词典校验并构建。 |
| 浏览器 | `npm run test:e2e -- e2e/match-calendar.spec.js`，再运行 `npm run test:e2e`。访客一次操作产生实际下载，切换比赛后文件仅含当前比赛。受阻时零下载，失败后可重试。 |
| 采集与审计 | `npm run test:coverage`，再执行 `npm run coverage:added -- --baseline artifacts/add-match-calendar/prechange-baseline.json/baseline.json --output artifacts/add-match-calendar/added-coverage.json`。保存实参、退出码和报告，核对实际读取的基线、提交和源码摘要与 T001 一致。 |
| 下载样本 | `npm run dev`，按终端地址打开第 1 场并分别下载中英文文件。另用标为测试数据的快照生成场馆待定、中文、重音及标点样本。逐份保存文件，记录构建标识、比赛 ID、语言、UID、预期时刻和摘要。 |

**变更范围单元测试分支覆盖率。** 新增行审计单列。以 T001 的同一基线对照实际采集的源码，用 `coverage/coverage-final.json` 的 `branchMap` 和 `b` 逐出口统计新增或修改的自有业务判断。分子为单测命中的变更分支出口，分母为全部可计量的变更业务分支出口，含零命中出口与未加载的新业务模块。逐文件记录位置、出口、命中数、采集源码摘要及排除理由。纳入状态、时区、序列化、下载资源清理、重试和详情控制。用未舍入比值按至少 80% 判定。纯词典、声明式标记和测试夹具以词条对齐、DOM 或下载行为验证。基线、映射、零命中出口或分母无法可靠核实时，记录「未核验」及具体缺口。

### T007 · AC22 双端真机导入

**发布必需，待人工验收。** 授权 QA 在 iPhone 的 Apple 日历和 Windows 的 Thunderbird 日历验证同一组实际下载样本。

1. 每端每份样本使用独立空日历，包括同场同 UID 的中英文文件。记录样本 UID、文件摘要、目标日历标识和导入前计数 0，保存截图。
2. 导入后核对恰有当前比赛的一个事件，保存 0 → 1 截图。检查双方名称、场馆或待定文案、演示快照说明、中文及特殊字符。第 1 场在 UTC 显示 6 月 11 日 19:00，在北京时间显示 6 月 12 日 03:00。
3. 每端另用独立空日历取消一次导入，记录目标日历、样本 UID 及 0 → 0 的前后截图。
4. 授权执行人在 T007 人工栏签录姓名、日期、设备、系统与客户端版本、显示时区、逐份实际结果及证据。双端逐样本通过且证据、签认齐备后方可确认 AC22。失败项保持未完成，缺少设备、证据或签认时保留待人工验收。

## 任务阶段交接

沿用 T001–T007 原编号、稳定 UID、文件范围、直接依赖及 R/AC 引用。依赖顺序为 T001 → T002 → T003，T001 → T004，T003 与 T004 → T005 → T006 → T007。T003 复用当前详情显示值，T005 保留双计数与有效改期文件读回，T007 使用 T001 的同一基线。

本轮已批准的三项文档修订归任务阶段落实。复核任务编号与章节引用即可，不改变验收条件。

1. 在 `specflow.tasks.json` 的 T001（`calendar-kickoff-base`）、T004（`calendar-zone-resolution`）各自的 `verification` 末尾追加“判定规则与预期结果见 `plan.md`「赛程输入与导出判定」。”在 T002（`calendar-file-export`）的 `verification` 末尾追加“实际 Blob 的 MIME 类型、物理行字节限制和日历属性要求见 `plan.md`「单场比赛 `.ics` 文件契约」。”按任务编号与 `tasks.md` 对照，逐项核对章节标题。
2. `tasks.md` 首段末句改为“每项任务的具体命令见本文件对应任务的「验证步骤」。`specflow.tasks.json` 保存稳定 UID、文件范围、直接依赖、R/AC 引用、验证摘要（`verification`）和完成条件（`definition_of_done`）。”以 T004 复核导航：从 Markdown 的验证步骤找到 `UTC`、`Asia/Shanghai` 两种环境设置及 `npm test -- tests/match-calendar-kickoff.test.js`，再按 T004 找到 JSON 验证摘要。
3. `tasks.md` 的 T007「验证步骤」人工栏保留第 5、6 步。第 6 步末追加“双端逐样本通过且证据、签认齐备后方可确认 AC22。失败项保持未完成，缺少设备、证据或签认时保留待人工验收。”表格后原有两段人工交接统一替换为“AC22 双端真机导入与签认见 T007「验证步骤」人工栏第 5、6 步。”从该引用回读核对双端环境、逐样本独立空日历、计数截图和签认字段。AC22 仍归 `calendar-download-acceptance`，与自动化检查分栏。结构化任务的 `verification` 和 `definition_of_done` 保留相应人工义务及完成条件。

## 宿主绑定与评审复核

全零指纹来自绑定前候选。冻结规格 ID 6 的宿主回执已确认，T001–T007 的 14 个指纹均由宿主自动计算并校验通过。