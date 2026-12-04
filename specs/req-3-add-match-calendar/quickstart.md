# 快速验证与实施交接

摘自已批准的[技术方案](plan.md)「快速验证与实施交接」一节。各任务的具体步骤见[任务清单](tasks.md)。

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
