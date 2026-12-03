# 实施计划 · 将单场比赛添加到日历

| 仓库 ID | 仓库 | 实施分支 | 日期 | 冻结规格 |
|---|---|---|---|---|
| 2 | `worldcup-2026` | `req/2-add-match-calendar` | 2026-11-30 | `spec.md`，规格 ID 6，第 1 代 |

## 摘要

访客在比赛详情中点击「添加到日历」或「Add to calendar」，即可下载仅含该场比赛的 `.ics` 文件。以第 1 场墨西哥对南非为例，赛程标记的 6 月 11 日下午 1 点（UTC−6）对应 `20260611T190000Z`，目标日历按北京时间显示 6 月 12 日 03:00。详情入口和文件均标明演示快照性质。用户自行决定是否导入。

## 上一轮结果与本次调整

运行 2 的执行记录显示基线准备命令成功。T001 的宿主终态为 `workflow_workspace_evidence_invalid`，没有核验提交，也没有可接续的业务测试或实现结果。记录的起始提交和结束提交均为 `de75d438906c9b7315e027d36bab3edd815ef665`。上一版要求生成基线清单、`baseline.json` 和 `sources/`，但 T001 的写入范围遗漏了这些输出，同时列入了只需读取的赛程、日期校验器和工具文件。这是可以从任务文本确认的范围缺口。宿主回执没有把失败唯一归因于某个文件。

本次把基线准备、复核及业务判定放在同一项 T001，把构建、测试及其生成物归入实际执行对应命令的任务。后续任务只读使用基线。T001 仍须取得业务 Red、Green、回归及本次独立核验回执。T002–T007 仍待实施。冻结规格的功能和验收条件全部保留。

## 技术背景与研究决定

项目为原生 JavaScript、ES Modules 和 Vite 单页应用，读取静态 JSON。Node.js 24+，依赖按 `package-lock.json` 安装。开发使用 `npm run dev`，单测使用 Vitest，浏览器测试使用 Playwright。`vite.config.js` 配置 V8 覆盖率，`playwright.config.js` 启动 `npm run preview`，因此浏览器验证前须先构建当前源码。规格未规定响应耗时或并发量阈值。

| 决定 | 源码依据与取舍 |
|---|---|
| 在浏览器本地生成单场文件 | `src/views/match-detail.js` 的 `matchDetailView(matchId)` 已使用 `getMatch`、`getTeams`、`L` 和 `translateStadium`。沿用详情的比赛和语言生成 `Blob`，无需新增服务、第三方依赖、日历账户或持久存储。 |
| 分开处理日期有效性与唯一时刻 | 当前 `isValidISODate` 可检查日历日期和闰年。固定偏移直接换算，地区时区使用显式指定 `timeZone` 的 `Intl.DateTimeFormat` 回算。按设备默认时区解释字符串会使相同比赛在不同设备得出不同结果。 |
| 按实际落盘结构声明基线 | 通过 CodeGraph 定位 `validateManifest`、`rebuildBaseline` 后核对冻结源码 `scripts/capture-coverage-baseline.mjs`。`--output` 接收目录，脚本在其下写 `baseline.json` 和 `sources/<生产文件路径>`。CodeGraph 的索引版本未知，索引中的快照副本只作定位线索。 |
| 分开核验新增行与变更分支 | `scripts/run-unit-coverage.mjs` 成功后会写 `coverage/source-hashes.json` 并绑定 `coverage-final.json` 摘要。新增行审计入口以 `package.json` 与既有计划为据。`scripts/check-added-coverage.mjs` 正文受保护，其报告能否直接给出所需分支口径须用实际输出核对。 |

## 宪法检查

| 条款 | 研究前检查 | 设计后复核及验收安排 |
|---|---|---|
| 001 赛事信息性质 | 演示快照须有来源性质说明 | 在入口旁和事件 `DESCRIPTION` 分别检查中英文说明。 |
| 002 核心浏览独立于 AI | 浏览、下载须适用于未配置和服务故障两种环境 | 两种环境各用中英文进入详情，读回下载文件并检查请求。 |
| 003、004 外传与密钥 | 下载只需本地赛程 | 下载期间 AI 请求为零，流程无需提交密钥、访问账户或申请日历权限。 |
| 005 人工签认 | SC-003 要求手机和电脑真实导入 | AC22 由授权 QA 在 T007 人工栏签认，当前待人工验收。 |
| 006–008 治理与评审 | 沿用冻结规则及已确认的变更分支覆盖率口径，宪法整体仍待首次批准 | 设计没有发现需申请例外的事项。实际覆盖率、设备兼容性和交付状态由实施证据确定。 |

## 赛程输入与导出判定

比赛以稳定 `id` 标识。冻结 `public/data/matches.json` 第 1 场含 `date=2026-06-11`、`time=1:00 p.m. UTC−6`、双方本地化名称及 `stadium=Estadio Azteca, Mexico City`，没有独立状态或时区字段。以下 `scheduleStatus`、`confirmedKickoff`、`timeZone` 为设计字段。使用隔离副本覆盖异常与改期，发布快照仅作读取。

| 输入 | 结果 | 详情和文件的可观察行为 |
|---|---|---|
| 第 1 场旧记录，或明确 `scheduled` | `ready` | 文件写入 `DTSTART:20260611T190000Z`。 |
| `cancelled`，包括保留原时间 | `cancelled` | 提示比赛已取消。 |
| `postponed`，尚无已确认新记录 | `postponed_unconfirmed` | 提示新开球时间尚未确认。 |
| `postponed` 且 `confirmedKickoff={"date":"2026-06-12","time":"14:00","timeZone":"UTC−6"}` | `ready` | 详情显示新时间，文件写入 `DTSTART:20260612T200000Z`。 |
| 已提供新记录但字段残缺、冲突、无效或无法消歧 | `invalid_kickoff` | 提示无法确定开球时间；只使用新记录自身的数据。 |
| 普通记录的日期、时间或时区缺失、冲突或无效，或显式状态不在三个合法值中 | `invalid_kickoff` | 提示无法确定开球时间。只有缺少状态字段才按旧赛程解释。 |

先判断取消或延期，再解析有效记录。校验日期、小时、分钟及偏移，支持现有十二小时制和改期样例的二十四小时制。普通赛程的时区可来自时间文本或同记录的时区字段。两处同时给值时核对一致性。地区时区按比赛日期枚举可能偏移，将候选 UTC 时刻回算为当地日期和时间，保留精确匹配。零匹配判无效，多匹配仅在显式偏移能选中唯一候选时导出。场馆和设备时区均不能补充缺失依据。

## 单场比赛 `.ics` 文件契约

| 项目 | 约定 |
|---|---|
| 用户操作 | 文件名 `worldcup-2026-match-<id>.ics`。实际下载 `Blob.type` 为 `text/calendar;charset=utf-8`。每次点击只处理当前挂载的比赛及当前语言。 |
| 容器 | 恰好一对 `BEGIN:VCALENDAR`、`END:VCALENDAR`。容器中 `VERSION:2.0`、`PRODID:-//WorldCup2026//Match Calendar//EN`、`CALSCALE:GREGORIAN` 各一次。 |
| 事件 | 恰有一个完整 `VEVENT`。`UID`、`DTSTAMP`、`DTSTART`、`SUMMARY`、`LOCATION`、`DESCRIPTION` 各一次。省略 `DTEND`、`DURATION` 和 `VALARM`。 |
| 标识与内容 | 同一比赛跨语言、重复下载及改期沿用同一 UID，不同比赛 UID 不同。生成时刻和开球时刻均用 UTC 基本格式。标题沿用双方名称或已有占位名，场馆未知时写「场馆待定」或「Venue TBD」，描述用当前语言说明演示快照性质。 |
| 字节 | UTF-8 编码，每个物理行含末行以 CRLF 结束。反斜杠、逗号、分号和换行按日历文本规则转义，再按字符边界折行。每行最多 75 个 UTF-8 字节，含续行起始空格，不计 CRLF。 |
| 失败和重试 | 受阻时显示原因。文件生成和下载发起分别捕获故障，释放已创建的对象 URL、移除临时节点，保留详情与重试入口。发起下载、取消下载或取消导入都不会显示已加入日历。旧文件保持下载时的内容。 |

## 仓库结构、任务依赖与写入范围

本阶段产物为 `plan.md`。任务阶段将下列路径逐项填入仓库 2 对应任务的 `scope.modify`。目录项仅涵盖所列工具在其中生成的文件。任务验证摘要和完成条件须与 Markdown 验证步骤对应。测试输出、退出码和源文件摘要优先通过宿主的执行记录保存；下表列出必须在仓库落盘的输出。安装依赖和浏览器使用宿主管理的执行环境，`npm ci` 依据锁文件准备 `node_modules/`，该安装树仅作运行依赖，由宿主隔离处理。采用预装环境时核对 Node 和锁文件版本。工具缓存同样留在宿主运行环境中。

| 任务及稳定 UID | 直接依赖 | 可写源码、测试及生成物（仓库相对路径） |
|---|---|---|
| T001 `calendar-kickoff-base` | 无 | `src/features/match-calendar/kickoff.js`、`tests/match-calendar-kickoff.test.js`、`artifacts/add-match-calendar/prechange-manifest.json`、`artifacts/add-match-calendar/prechange-baseline.json/baseline.json`、`artifacts/add-match-calendar/prechange-baseline.json/sources/`。最后一项目录保存清单列出的逐文件快照。 |
| T002 `calendar-file-export` | T001 | `src/features/match-calendar/export.js`、`tests/match-calendar-export.test.js`。单测在内存中独立读回文件。 |
| T003 `calendar-detail-download` | T002 | `src/views/match-detail.js`、`src/features/match-calendar/controller.js`、`public/i18n/zh.json`、`public/i18n/en.json`、`tests/match-calendar-detail.test.js`。现有 `tests/data-contract.test.js` 只读运行，其键集合断言已覆盖双语词典对齐。 |
| T004 `calendar-zone-resolution` | T001 | `src/features/match-calendar/kickoff.js`、`tests/match-calendar-kickoff.test.js`。 |
| T005 `calendar-detail-recovery` | T003、T004 | `src/views/match-detail.js`、`src/features/match-calendar/controller.js`、`tests/match-calendar-detail.test.js`。 |
| T006 `calendar-browser-recovery` | T005 | `e2e/match-calendar.spec.js`、`dist/`、`artifacts/add-match-calendar/browser-T006/`。后者用作 Playwright 的显式 `--output`。 |
| T007 `calendar-download-acceptance` | T006 | `dist/`、`coverage/`、`artifacts/add-match-calendar/added-coverage.json`、`artifacts/add-match-calendar/changed-branches.json`、`artifacts/add-match-calendar/samples/`、`artifacts/add-match-calendar/browser-T007-feature/`、`artifacts/add-match-calendar/browser-T007-full/`。样本由同一浏览器用例在交付模式保存，若需补交付断言，可改 `e2e/match-calendar.spec.js`。 |

`src/features/schedule-date-range/date-range.js`、`public/data/matches.json`、`package.json`、`package-lock.json`、现有覆盖率脚本、浏览器配置及冒烟用例均作只读输入。T007 按固定路径只读复用 T001 产物。Vite 构建会清理 `dist/`，Playwright 会清理指定的输出目录，覆盖率采集使用 `coverage/`。在宿主隔离的任务工作区运行这些命令，每次回归使用对应输出目录，下载交付样本单独保留。任务阶段须核对路径投影包含生成物及子树，并由宿主核验实际差异、索引、提交和执行记录。

## 快速验证与实施交接

### T001 · 基线与赛程判定（R2、R4，AC6、AC7、AC10–AC13）

1. 在登记分支、首次修改生产源码前记录 `git rev-parse HEAD`。若已有清单、基线及快照，逐项核对起始提交、清单完整性、摘要和 `sources/` 内容。相符时复用；缺失时从同一冻结提交重建。摘要不符时保留原证据并交由宿主核对绑定，避免覆盖旧记录。
2. 用 `git ls-tree -r --name-only <起始提交> -- src netlify/functions` 枚举 `src/**/*.js` 与 `netlify/functions/**/*.mjs`，逐项用 `git show <起始提交>:<路径>` 读取 UTF-8 正文，保留末尾换行，CRLF 规范为 LF 后计算 SHA-256。清单写 `schemaVersion: 1`、`mode: git-tree`、完整 `baseCommit`、依次为上述两项的 `productionPatterns`、按路径排序的 `files`（`path`、`sha256`）。
3. 重建命令为 `npm run coverage:baseline -- --manifest artifacts/add-match-calendar/prechange-manifest.json --output artifacts/add-match-calendar/prechange-baseline.json`。核对退出码、实际 `baseline.json` 的 `baseCommit` 和 `manifestSha256`，并逐文件核验同级 `sources/`。记录本次复核回执，供 T007 比对。
4. 运行 `npm test -- tests/match-calendar-kickoff.test.js`，按「赛程输入与导出判定」逐行断言。新增模块可先提供可加载的最小入口以便测试到达业务断言。保留预期业务断言失败，再实现固定偏移和状态判定，复跑同一命令并回归。两个 `ready` 正例分别断言 `20260611T190000Z` 和 `20260612T200000Z`。基线准备完成后继续实施，待业务测试和独立核验完成才提交 T001 结果。

### T002–T005 · 单测与详情集成

各项对新增可单测行为执行同一用例的业务 Red、最小实现、Green 和回归，记录命令、退出码及实际断言。依赖、语法和收集错误须先排除。纯重构先用已有测试确认现状。仅隔离时钟、网络及浏览器下载边界。

- **T002（R1–R3，AC1、AC2、AC5、AC14–AC16、AC20、AC21）**　运行 `npm test -- tests/match-calendar-export.test.js`。按「单场比赛 `.ics` 文件契约」检查实际 Blob 的 MIME、文件名、每行字节及终止符，再独立展开并解析属性。以中文、重音、标点、反斜杠、换行和形似组件边界的文本验证可读性与事件数。核对同场与不同场的 UID、改期前后文件、成功与异常时资源释放。
- **T003（R1、R3，AC1–AC5、AC14、AC15、AC19、AC20）**　运行 `npm test -- tests/match-calendar-detail.test.js` 和 `npm test -- tests/data-contract.test.js`。入口置于 `.match-detail-meta`，复用当前详情的双方、场馆和语言。访客从 A 进入 B，切换中英文、重复挂载后点击，每次只取得 B 的一个事件。旧异步操作恢复时核对当前挂载及语言，过期成功或失败都不得触发下载或改写新页面。
- **T004（R2、R4，AC6–AC9、AC12、AC13）**　分别在两个独立 PowerShell 进程设置 `$env:TZ='UTC'` 和 `$env:TZ='Asia/Shanghai'`，核对进程时区后分别执行 `npm test -- tests/match-calendar-kickoff.test.js`。两处均按固定预期验证正负及半小时偏移、午间、午夜、跨日/月/年、纽约冬夏偏移。`America/New_York` 的 `2026-03-08 02:30` 无匹配，`2026-11-01 01:30` 无偏移时有歧义，UTC−4、UTC−5 分别得 `05:30Z`、`06:30Z`。非法地区、冲突偏移均受阻。
- **T005（R3、R4，AC4、AC10–AC13、AC17、AC19）**　运行 `npm test -- tests/match-calendar-detail.test.js`。直接调用真实点击处理器，文件生成入口用调用原实现的观察器计数，下载发起单独计数。中英文各自验证取消、延期未定、无效时刻的两项计数均为 0，按钮外显示对应原因。确认改期时两项计数均为 1，详情显示新时间，读回 `DTSTART:20260612T200000Z`。分别诱发生成和下载发起错误，恢复后从原入口重试并读回文件。

### T006–T007 · 实际下载与覆盖率

1. T006 在隔离工作区执行 `npm run build`，随后以 `CI=1` 环境运行 `npm run test:e2e -- e2e/match-calendar.spec.js --output artifacts/add-match-calendar/browser-T006`。复用赛程导航和语言切换。中英文分别覆盖 AI 未配置及服务边界故障四种组合，核对可浏览详情、实际文件和下载期间零 AI 请求。另用隔离赛程验证阻止、已确认改期、两类故障重试和用户取消（R1–R4，AC1–AC5、AC10–AC20）。
2. T007 运行 `npm test`、`npm run build`，再在隔离的当前构建上运行 `npm run test:e2e -- e2e/match-calendar.spec.js --output artifacts/add-match-calendar/browser-T007-feature` 及 `npm run test:e2e -- --output artifacts/add-match-calendar/browser-T007-full`。从真实下载保存第 1 场中英文文件及明确标为测试数据的场馆待定、中文、重音和特殊字符样本，登记构建标识、比赛 ID、语言、UID、预期 UTC、文件摘要，供双端使用（R1–R3，AC1、AC2、AC4–AC6、AC15、AC16、AC22）。
3. 执行 `npm run test:coverage`，再执行 `npm run coverage:added -- --baseline artifacts/add-match-calendar/prechange-baseline.json/baseline.json --output artifacts/add-match-calendar/added-coverage.json`。核对实际基线、提交、清单和源码摘要与 T001 一致。现有脚本的新增行结果单列。
4. 对照基线与采集源码，以 `coverage/coverage-final.json` 的 `branchMap`、`b` 及 `coverage/source-hashes.json` 统计变更范围单元测试分支覆盖率。`changed-branches.json` 逐文件记录变更业务判断的位置、源文件摘要、分支出口、命中数和排除理由。分子为单测命中的变更出口，分母含全部可计量的变更出口、零命中出口及未加载新业务模块的出口。包含状态、时区、序列化、资源清理、重试、详情控制。用未舍入比值核验至少 80%。纯词典、声明式标记与夹具分别用键对齐、DOM 或实际下载替代验证。基线、映射或分母缺失时记录「未核验」及具体原因。

### T007 · AC22 双端真机导入

**发布必需，待人工验收。** 授权 QA 在 iPhone 的 Apple 日历和 Windows 的 Thunderbird 日历上逐份验证同一组下载样本。每端每份样本使用独立空日历，包括同 UID 的中英文文件。记录目标日历、样本 UID 和摘要，保存成功导入前后计数 0 → 1 的截图。核对当前比赛、双方、开球日期与时刻、场馆或待定文案、演示快照说明、中文及特殊字符。第 1 场分别核对 UTC 的 6 月 11 日 19:00 与北京时间的 6 月 12 日 03:00。每端另用独立空日历取消一次导入，留存 0 → 0 的前后截图。

授权执行人在 T007 人工栏签录姓名、日期、设备、系统与客户端版本、显示时区、逐样本结果及证据。双端逐样本通过且证据、签认齐备后方可确认 AC22。失败保持未完成，缺少设备、证据或签认时保持待人工验收。

## 任务阶段交接

保留上述七项 UID、适用 R/AC、直接依赖和已有评审决定。`tasks.md` 各任务「验证步骤」给出具体命令，`specflow.tasks.json` 保存相应 UID、范围、依赖、R/AC、`verification` 和 `definition_of_done`。T001、T004 的验证摘要引用「赛程输入与导出判定」，T002 的验证摘要引用「单场比赛 `.ics` 文件契约」。T001 的范围和完成条件均须列出清单、基线文件及源码快照子树。T007 的 Markdown 人工栏第 5、6 步及结构化验证摘要、完成条件均保留双端环境、逐样本检查、证据、签认和待验收状态，表后仅引用该栏。任务有效性及绑定指纹由宿主重新计算。本计划阶段未执行实现测试、采集覆盖率或进行客户端导入。