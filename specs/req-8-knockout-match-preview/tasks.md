# 淘汰赛比赛详情悬停预览任务清单

依据 [功能规格](spec.md)、[实施计划](plan.md)、[展示模型](data-model.md)、[界面约定](contracts/bracket-preview.md) 和 [验证指南](quickstart.md)。仓库 `worldcup-2026`，实施分支 `req/7-knockout-match-preview`。以下均为待执行任务。

## 阶段一 · 环境准备

沿用锁文件、Vitest 和 Playwright Chromium。依赖安装和浏览器准备并入首次使用它们的 T001。

## 阶段二 · 公共基础

- [x] T001 在 tests/bracket-preview.test.js 和 src/features/bracket-preview.js 实现只读的同场字段投影，在 e2e/bracket-preview.spec.js 记录原页面交互基线
  **验证步骤** <!-- specflow:detail -->
  > T001 执行者用宿主 inspect-tasks 核对开工清单、授权、依赖与状态，记录差距和导航基线，保留同场六项字段及日期时区的先失败后通过证据。
  > 1. 环境准备前通过宿主 inspect-tasks 核对仓库 2 原生清单含 T001–T005。按任务号对照本清单和 plan.md 的交付顺序，记录预期与实际授权范围、依赖、当前状态及差距。只启动宿主已准入、范围已确认且前置依赖已满足的任务。随后在仓库 2 的隔离工作区核对实施分支和冻结源码，检查 Node.js 24+、锁文件、空闲端口 4173。执行 npm ci、npx playwright install chromium。依赖写入 node_modules/，浏览器安装在运行环境缓存。
  > 2. 在 e2e/bracket-preview.spec.js 编写名为‘原页面交互基线’的特征用例。使用真实比赛记录点击前后的地址、焦点、键盘顺序及激活结果，在独立触屏上下文记录轻触结果。绑定实际观察值为后续断言。在页面生产代码尚未变更时执行 npm run build，临时设置 CI=1，运行 npm run test:e2e -- e2e/bracket-preview.spec.js --grep 原页面交互基线 --output=test-results/bracket-preview-baseline；恢复原 CI。通过宿主记录结果、浏览器与同场编号。
  > 3. 先写 tests/bracket-preview.test.js，直接调用生产投影。新增模块可先提供仅可调用的最小接口，使测试被发现。在完整样例上逐字段比对独立期望，验证数组轮次、单对象轮次、重复 ID、冲突详情、无详情时同场回退及输入深比较。以真实详情页的日期格式和原始开球时刻、UTC 偏移对照。运行 npm test -- tests/bracket-preview.test.js，记录业务断言的预期值、实际值及退出码。
  > 4. 按 data-model.md 的身份、轮次、对阵双方、日期、时间、场地、状态及比分行完成最小投影。复跑同一命令及 npm test -- tests/data-contract.test.js，确认已发现的用例通过；若重构，再执行相同回归。保留本次构建、测试清单和运行输出。

**功能验收场景**

- 同场日期与详情页一致，原开球时刻及 UTC 偏移完整保留，无独立时间设置。 · `V002` · AC2、FR-002

**已有功能回归**

- 104 场比赛的编号唯一且球队引用可解析
  - 用例 · `contains 104 uniquely identified matches with known teams` · `tests/data-contract.test.js`
  - 关联源码 · `public/data/matches.json`


先在原页面记录同场点击、键盘焦点与激活、触屏轻触的可观察结果，供 T002 对照。字段投影按 `data-model.md` 表「从快照读取比赛」的「身份、轮次」「对阵双方」「日期、时间」「场地」「状态」「比分」逐项实现；该模型以展示项定义字段。用完整样例、重复 ID 和参赛方冲突样例先取得生产行为断言失败，再实现唯一同场匹配与只读格式化。已查冻结测试索引、数据契约与比赛导航测试，新增预览模块使用本任务的新单测。只读输入 `public/data/matches.json` 的数据契约由 `tests/data-contract.test.js` 的 `contains 104 uniquely identified matches with known teams` 回归核对，确认比赛编号唯一、日期有效、球队引用可解析。

## 阶段三 · 用户故事 1：悬停查看比赛详情（P1）

独立验收使用两场内容不同的比赛，从真实页面进入、悬停、移入面板、切换、移出及离开路由。逐次检查内容、耗时、唯一面板与原导航行为。

- [x] T002 [US1] 在 src/views/bracket.js 与 src/features/bracket-preview.js 接入六轮比赛并管理单个面板，在 tests/bracket-preview.test.js 与 e2e/bracket-preview.spec.js 验证悬停生命周期
  **验证步骤** <!-- specflow:detail -->
  > T002 执行者核验六轮 32 场逐次打开和关闭均 ≤500 毫秒，两场完整样例连续切换至少 20 次无串场，保留跨区阅读、清理、原导航与两种 AI 环境的证据。
  > 1. 沿用 T001 的依赖和原页面基线，检查实际节点、路由生命周期和滚动容器；运行 npm run test:e2e -- e2e/match-detail-navigation.spec.js --list 取得相关导航用例的实际完整标题，交由宿主在 T002 下按例登记 [protect] 行，核对责任任务、只读源码路径、测试路径和标题，保留发现清单与实际回归结果。使用 jsdom 对生产控制器先测子节点移动、进入面板、旧定时器晚到、切换、销毁、目标替换及鼠标静止时移除目标。运行 npm test -- tests/bracket-preview.test.js，取得预期业务失败。
  > 2. 在实际页面外侧容器挂载单个面板，绑定当前比赛 ID 与页面实例，按 data-model.md 的生命周期释放监听和定时器。通过当前语言词条显示基本字段，快照文本按纯文本渲染，不接管点击、按键或触屏。先运行真实页面失败用例，再最小接入和复跑。每次浏览器验证前 npm run build，在独占 4173、临时 CI=1 下运行 npm run test:e2e -- e2e/bracket-preview.spec.js e2e/match-detail-navigation.spec.js --output=test-results/bracket-preview-hover/轮次（将轮次替换为本次独立目录名），结束恢复 CI。
  > 3. 使用真实快照，从关闭状态逐一悬停六轮 32 场（含季军赛和决赛），逐次测量鼠标事件至正确比赛 ID 的唯一面板首个可见帧，核对每次 ≤500 毫秒、地址和焦点保持原值。每场移至空白处并记录关闭用时。另用两场六项字段完整、内容不同的测试夹具连续切换至少 20 次，逐次核对六项独立期望、唯一面板和当前 ID，等旧回调到期后确认新面板仍可见。缓慢移入并停留超过宽限期；移出两区后测不可见帧，每次至多 500 毫秒。分别验证离页、节点移除、重绘替换。
  > 4. 独立无配置和固定返回 503 的上下文中，经正常入口完成浏览、打开、切换、关闭。用无凭据探针确认 503 后清空计数，两组均断言预览期间零 AI 请求、无密钥提示。按 T001 对照鼠标、键盘、触屏和跨页结果，深比较操作前后的输入。运行 npm test -- tests/bracket-preview.test.js tests/match-detail-navigation.test.js，记录全部命名用例、逐次耗时、请求计数与退出码。

**功能验收场景**

- 鼠标从比赛缓慢进入面板并停留超过关闭宽限期，仍可读至末项。 · `V003` · AC3、FR-004
- 移到比赛和浮层以外的空白处，500 毫秒内面板消失且没有残留。 · `V004` · AC4、FR-004
- 连续切换目标至少 20 次，每次只有新目标一个可见预览，各字段都属于新场次；此前的延迟操作不会关闭它。 · `V005` · AC5、SC-003
- 打开后离开淘汰赛路由，新页面没有旧预览。 · `V006` · AC6
- 鼠标静止时移除目标比赛，旧预览关闭。 · `V007` · AC6
- 页面重绘替换目标节点，旧实例关闭，重新悬停后仅显示当前实例。 · `V008` · AC6
- AI 未配置，从进入淘汰赛到浏览、打开、切换、关闭均成功，零 AI 请求且无需密钥。 · `V019` · AC15
- AI 服务固定返回 503，完成进入、浏览、打开、切换、关闭，预览流程零 AI 请求且无需密钥。 · `V020` · AC15
- 鼠标悬停后点击原比赛入口，行为与实施前的同场点击一致。 · `V039` · AC18
- 按实施前记录的键盘路径操作原比赛入口，焦点顺序和激活结果一致。 · `V040` · AC18
- 触屏轻触原比赛入口，行为与实施前一致，不触发悬停面板。 · `V041` · AC18
- 打开、切换、关闭后比赛输入快照与操作前逐字段相同，返回其他页面时仍能按原流程浏览。 · `V042` · AC18

**已有功能回归**

- 详情页同时显示前后场次时仅有一个返回赛程链接
  - 用例 · `同时显示上一场和下一场时，返回赛程链接仍然唯一` · `tests/match-detail-navigation.test.js`
  - 关联源码 · `src/views/match-detail.js`


按 `data-model.md` 的「鼠标与生命周期」表测试活动 ID、节点、页面实例、面板与计时器。浮层置于滚动容器外，比赛与浮层之间留连续可命中的路径。只处理鼠标悬停，保留原有事件处理。既有浏览器导航文件正文受限，实施时用 Playwright `--list` 发现实际标题并复跑 `e2e/match-detail-navigation.spec.js`，与 T001 的基线逐项比较。详情页为只读的导航目的地，复跑 `tests/match-detail-navigation.test.js` 的 `同时显示上一场和下一场时，返回赛程链接仍然唯一`，核对 `src/views/match-detail.js` 的返回入口。

- [x] T003 [US1] 在 src/styles/pages.css 与 src/features/bracket-preview.js 实现边缘定位和长内容阅读，在 tests/bracket-preview.test.js 与 e2e/bracket-preview.spec.js 验证四边和站点设置切换
  **验证步骤** <!-- specflow:detail -->
  > 验证四边、四种语言主题组合及两种桌面尺寸，记录每例的可见范围、滚动末项和下一场命中结果。
  > 1. 在已接入真实页面的基础上为生产定位逻辑编写空间选择、翻转、宽高上限、滚动和调整窗口后的重定位或目标失效关闭断言。运行 npm test -- tests/bracket-preview.test.js，保留预期业务失败。按 contracts/bracket-preview.md 最小实现定位，CSS 复用站点主题变量并限定于淘汰赛面板。复跑单测。
  > 2. 新增参数化真实鼠标用例，每个测试名写入边缘、语言、主题和尺寸。确认 npm run test:e2e -- e2e/bracket-preview.spec.js --list 能发现 16 个边缘组合各两个尺寸以及设置切换用例。使用真实长文本、坐标命中、可见边界和滚动到底后的断言验证纯视觉样式。
  > 3. 执行 npm run build；确认端口 4173 空闲，临时设置 CI=1，运行 npm run test:e2e -- e2e/bracket-preview.spec.js e2e/smoke.spec.js --output=test-results/bracket-preview-layout，随后恢复 CI。分别切换中文到英文、浅色到深色，再次悬停并核对实际标签及计算样式。核实横向滚动时浮层随当前目标定位，并能从长内容移入另一场。保留运行清单、尺寸、失败上下文和退出码。

**功能验收场景**

- 中文浅色、上边缘，中文字段均在视口内可达，长内容可滚动，能移入下一场。 · `V021` · AC13、AC16
- 中文浅色、下边缘，中文字段均在视口内可达，长内容可滚动，能移入下一场。 · `V022` · AC13、AC16
- 中文浅色、左边缘，中文字段均在视口内可达，长内容可滚动，能移入下一场。 · `V023` · AC13、AC16
- 中文浅色、右边缘，中文字段均在视口内可达，长内容可滚动，能移入下一场。 · `V024` · AC13、AC16
- 中文深色、上边缘，中文字段按深色主题可读，长内容可达，能移入下一场。 · `V025` · AC13、AC16
- 中文深色、下边缘，中文字段按深色主题可读，长内容可达，能移入下一场。 · `V026` · AC13、AC16
- 中文深色、左边缘，中文字段按深色主题可读，长内容可达，能移入下一场。 · `V027` · AC13、AC16
- 中文深色、右边缘，中文字段按深色主题可读，长内容可达，能移入下一场。 · `V028` · AC13、AC16
- 英文浅色、上边缘，英文字段按浅色主题可读，长内容可达，能移入下一场。 · `V029` · AC13、AC16
- 英文浅色、下边缘，英文字段按浅色主题可读，长内容可达，能移入下一场。 · `V030` · AC13、AC16
- 英文浅色、左边缘，英文字段按浅色主题可读，长内容可达，能移入下一场。 · `V031` · AC13、AC16
- 英文浅色、右边缘，英文字段按浅色主题可读，长内容可达，能移入下一场。 · `V032` · AC13、AC16
- 英文深色、上边缘，英文字段按深色主题可读，长内容可达，能移入下一场。 · `V033` · AC13、AC16
- 英文深色、下边缘，英文字段按深色主题可读，长内容可达，能移入下一场。 · `V034` · AC13、AC16
- 英文深色、左边缘，英文字段按深色主题可读，长内容可达，能移入下一场。 · `V035` · AC13、AC16
- 英文深色、右边缘，英文字段按深色主题可读，长内容可达，能移入下一场。 · `V036` · AC13、AC16
- 打开中文预览后切换英文，再次悬停时所有界面文案为英文。 · `V037` · AC17
- 打开浅色预览后切换深色，再次悬停时使用当前深色主题。 · `V038` · AC17

**已有功能回归**

- 切换语言后路由与赛程筛选仍可用
  - 用例 · `routes, language switch and schedule filters are available` · `e2e/smoke.spec.js`
  - 关联源码 · `src/i18n.js`


每个边缘组合在 1280×720、1024×768 分别执行，记录实际尺寸。横向滚动或窗口变化后检查定位；使用当前主题变量、限制宽高并允许面板内滚动。复跑 `e2e/smoke.spec.js` 的 `routes, language switch and schedule filters are available`，核对站点经 `src/i18n.js` 切换语言后的导航与赛程筛选。

## 阶段四 · 用户故事 2：识别待定与缺失信息（P2）

独立验收以明确标注的合成输入运行实际预览。逐字段验证七类规定样例，并在面板内检查双语来源说明。

- [x] T004 [US2] 在 src/features/bracket-preview.js、public/i18n/zh.json 和 public/i18n/en.json 完成缺失字段与快照说明，在 tests/bracket-preview.test.js 和 e2e/bracket-preview.spec.js 核对实际展示
  **验证步骤** <!-- specflow:detail -->
  > T004 执行者核验真实快照 32 场的时限与六项字段、七类样例及中英文 18 个组合，保留逐侧席位、占位文案、来源说明和纯文本断言的运行结果。
  > 1. 在现有字段单测中加入标注为合成的数据输入；两侧席位分别断言，覆盖明确待定和仅缺失的时刻与场地、保留可用日期、候选字段优先级、不可识别状态、未开赛或已结束无比分、只有半侧比分、负数、非整数、有效零值、完整比分文本与点球。在同一比赛的不同记录各仅有半侧比分时，断言不会拼接。运行 npm test -- tests/bracket-preview.test.js，保留新增行为的实际失败。
  > 2. 依照 data-model.md 中对应展示项最小实现降级和来源说明；需要新词条时中英文成对添加。复跑相同单测以及 npm test -- tests/data-contract.test.js tests/match-detail-navigation.test.js。核对原中文及英文席位、快照说明、词典键的既有断言。
  > 3. 在浏览器仅替换数据输入。用符合生产格式的七类规格样例，将 V009–V017 各按 zh、en 参数化，逐次悬停打开实际面板。主客两侧分别对照独立期望：已知球队使用当前语言，有名席位保留原文及特殊字符，无名席位使用“待定”或“To be determined”。逐项精确比对时间、场地、状态、比分，显式待定使用当前语言的待定词条，仅缺值显示“暂无数据”或“No data available”。核对保留的日期、明确状态、有效 0:0 及点球说明。英文出现中文回退占位即失败。两种语言分别检查纯文本和演示快照来源说明，按编号和语言记录全部 18 个用例的实际标题与结果。随后撤销夹具替换，在全新上下文用真实快照执行完整 V001。按比赛 ID 从原始数据独立计算六项期望值，逐一从关闭状态打开六轮 32 场，以六项内容均正确的唯一面板首个可见帧逐次核对 ≤500 毫秒和地址不变。详情和对阵图均无明确状态时显示当前语言的缺失占位，保留已有比分。运行 npm run build，再于空闲 4173、临时 CI=1 下运行 npm run test:e2e -- e2e/bracket-preview.spec.js --output=test-results/bracket-preview-fields，恢复 CI。记录每个样例的逐字段匹配、语言和测试结果。

**功能验收场景**

- 遍历六轮全部比赛，每次从关闭状态用鼠标打开；至少 20 次逐次测得 500 毫秒内可见、地址不变，六项字段与当前 ID 的独立期望一致。 · `V001` · AC1、FR-001、SC-001
- 一方已知、另一方有待定席位名称，两侧分别显示球队与原席位名。 · `V009` · AC7
- 双方待定，一侧有席位名、另一侧无名称，分别显示原席位名和“待定”。 · `V010` · AC7
- 开球时刻明确待定时显示“待定”，已知比赛日期和场地仍可读。 · `V011` · AC8
- 场地明确待定时显示“待定”，已知时间保持可读。 · `V012` · AC8
- 场地仅缺数据时显示“暂无数据”，已知双方和时间仍可读。 · `V013` · AC8
- 未开赛且无比分时显示未开赛、比分“暂无数据”。 · `V014` · AC9
- 有效 0:0 与明确状态同时展示；含点球说明的样例保留点球信息。 · `V015` · AC10
- 已结束但无比分时保留结束状态，比分“暂无数据”，不补出胜者。 · `V016` · AC11
- 比分已知而状态缺失时展示原比分，状态“暂无数据”。 · `V017` · AC12
- 打开面板即可读到演示快照、非实时官方赛果的说明，内容来自站内快照。 · `V018` · AC14

**已有功能回归**

- 站点中英文词条逐键对应
  - 用例 · `keeps Chinese and English translation keys aligned` · `tests/data-contract.test.js`
  - 关联源码 · `public/i18n/zh.json`
- 详情页中文待定席位按纯文本显示且保留快照说明
  - 用例 · `[V018] zh undecided position and snapshot` · `tests/match-detail-navigation.test.js`
  - 关联源码 · `public/i18n/zh.json`
- 详情页英文待定席位按纯文本显示且保留快照说明
  - 用例 · `[V019] en undecided position and snapshot` · `tests/match-detail-navigation.test.js`
  - 关联源码 · `public/i18n/en.json`
- 中文上一场的方向文案、球队名称及详情字段
  - 用例 · `[V012] zh previous` · `tests/match-detail-navigation.test.js`
  - 关联源码 · `public/i18n/zh.json`
- 中文下一场的方向文案、球队名称及详情字段
  - 用例 · `[V013] zh next` · `tests/match-detail-navigation.test.js`
  - 关联源码 · `public/i18n/zh.json`
- 英文上一场的方向文案、球队名称及详情字段
  - 用例 · `[V014] en previous` · `tests/match-detail-navigation.test.js`
  - 关联源码 · `public/i18n/en.json`
- 英文下一场的方向文案、球队名称及详情字段
  - 用例 · `[V015] en next` · `tests/match-detail-navigation.test.js`
  - 关联源码 · `public/i18n/en.json`


按 `data-model.md` 的「对阵双方」「日期、时间」「场地」「状态」「比分」「数据说明」各行落实相应字段规则；完整性、显式待定、不可识别状态、缺半侧比分与点球说明均进入生产逻辑断言。复用站内词条；新增文案成对添加。使用只读的 `src/views/match-detail.js` 消费端回归核对上述两种语言的席位与来源说明。

## 阶段五 · 交付核验

- [x] T005 核验 src/features/bracket-preview.js、src/views/bracket.js 的变更分支覆盖率，运行全量回归并核对 coverage/、dist/ 和 test-results/ 的实际输出
  **验证步骤** <!-- specflow:detail -->
  > T005 执行者核验构建、全量回归及变更分支覆盖率 ≥80%，再用宿主 inspect-tasks 对照五项任务的实际改动、依赖、证据与原生状态。
  > 1. 在依赖已安装、前序变更齐备的独立工作区运行 npm test、npm run build；分别记录退出码、数据校验结果和有效用例数。确认 dist/ 来自本次构建，并保留构建目录内的全部清单与资源。
  > 2. 确认 Chromium 可用、端口 4173 可独占，临时设置 CI=1，运行 npm run test:e2e -- --list，再运行 npm run test:e2e -- --output=test-results/bracket-preview-final，结束后恢复原 CI。将实际发现及运行的用例与计划逐项对照，包括两种尺寸的边缘矩阵、两种 AI 环境和原导航回归。保留 .last-run.json、运行生成的全部快照及失败上下文。
  > 3. 执行 npm run test:coverage。核对 coverage/source-hashes.json、coverage/coverage-final.json、LCOV 与实际采集的源码一致。对照 quickstart.md 指定冻结提交的 Git 差异，包含新模块全文及既有 src/views/bracket.js 的新增或修改判断，按 branchMap 与 b 中对应位置、各出口命中数列出分母和分子；涵盖字段降级、零值、状态、定时器、清理和动态定位。将范围、逐分支结果、排除原因和浏览器替代验证记录在 coverage/bracket-preview-branches.json。
  > 4. 以单元测试实际命中的出口数除以纳入的出口总数，核对至少 80%。采集或映射不完整记为未核验，缺失的业务断言、超时或回归失败记为未完成。由宿主分别保留通过、失败、跳过及未执行结果，不代填人工签收。
  > 5. 回归和覆盖率核验后通过宿主再次调用 inspect-tasks，按 T001–T005 逐项对照授权范围与实际改动、前置依赖完成情况、运行证据和原生状态。将期望、实际及差距记入对应原生任务。有阻塞或缺证据的任务保持未完成，影响交付的差距关闭并经宿主核实后方可收尾。

对照冻结版本和 V8 分支明细核对命中出口与分母，目标至少 80%。CSS、静态标记和词典通过浏览器验收。依据实际运行分别记录通过、失败、跳过、未执行或覆盖率未核验。本需求未设置正式人工签收。

## 依赖与交付顺序

T001 → T002 → T003 → T004 → T005。T001 提供字段投影与改动前的交互对照；T002 接入真实页面后验证 T003 的边缘阅读；T004 与 T003 共用生产模块、测试文件、构建目录和验收端口，顺序执行。T005 在两项故事的代码与验证用例就绪后核验整体结果。

共 5 项任务：公共基础 1 项，故事 1 两项，故事 2 一项，交付核验 1 项。最小可验证增量为 T001–T003；完整验收再纳入 T004、T005。两项故事的参数化用例可在各自 Playwright 运行内由现有工作进程并行；跨任务共享修改文件和端口，因此不标 `[P]`。