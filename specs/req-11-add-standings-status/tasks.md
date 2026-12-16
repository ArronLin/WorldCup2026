# 积分榜增加出线形势标识 · 实施任务

依据 [规格](spec.md)、[实施计划](plan.md)、[界面契约](contracts/standings-ui.md) 和 [验证指南](quickstart.md)。以下均为待执行任务。

## 准备与共用前置条件

复用现有赛事快照、Vitest 和 Playwright。环境检查、修改前基线和测试发现并入首次使用它们的任务。业务逻辑先执行目标断言并记录预期失败，再做最小实现并复跑。同一工作区的浏览器回归串行使用项目服务。

## 用户故事 1 · 识别当前出线形势（P1）

独立验收时，从导航查看所有有数据的小组，按球队核对名次、行标识、三类图例及说明。再改变排序、替换测试快照，检查标识随球队及新名次更新。

- [x] T001 [P] [US1] 按球队赛事名次展示类别和待定提示
  **验证步骤** <!-- specflow:detail -->
  > T001 执行者核实浏览器连接修改前版本，记录排序与语言往返基线。受保护的视图原例须逐例通过，新增名次归属断言须先按预期失败、实现后通过。
  > 1. 在宿主已准备的锁文件环境检查 node --version（24+）、npm ls vitest @playwright/test。修改前运行 git rev-parse HEAD，记录用于最终差异审计的提交。在修改任何受测输入前运行 `npm test -- tests/group-standings-view.test.js tests/standings-sort.test.js --reporter=verbose` 和 `npm run test:e2e -- e2e/standings-sort.spec.js --list`。保存路径、套件与逐例完整标题，参数化用例逐行展开。为两份受保护文件的每个原例生成一条 `> [protect]` JSON 记录。`behavior` 写该例验证的用户行为，`source` 填对应生产路径，`test` 填实际测试路径，`case` 原样取含套件名的运行器标题。将 `tests/group-standings-view.test.js` 的每条原例记录写入 `tasks.md` 的 T001 正文，将 `e2e/standings-sort.spec.js` 的每条原例记录写入 T003 正文。通过宿主同步到各任务的验收行之后，与已有保护行连续排列。每例独占一行，从行首写 `> [protect] `，紧接含 `behavior`、`source`、`test`、`case` 的有效 JSON 对象。同步后从两项任务正文重新解析保护行，以测试路径及运行器完整标题逐条对照修改前发现清单。每个原例必须在所属任务恰好出现一次；列出缺失、重复、错归或多出的记录，修正并复核后再修改受测文件。将分组清单及原始报告保存在 `artifacts/add-standings-status/baseline-browser` 下独立的清单子目录，供两项任务对照。
  >    浏览器执行前核对 `playwright.config.js`。仅在非 CI、地址为 `http://127.0.0.1:4173` 且能确认服务来自刚记录的修改前版本时复用。端口空闲时，先在修改前版本运行 `npm run build` 生成 `dist`，再由 Playwright 启动配置中的 `npm run preview -- --host 127.0.0.1`。若端口被其他版本、来源未明或配置禁止复用的服务占用，记录阻塞。运行 `npm run test:e2e -- e2e/standings-sort.spec.js --output=artifacts/add-standings-status/baseline-browser/run-01 --reporter=list`，重跑换用新子目录。保存提交、服务地址、复用或构建依据、逐例结果和退出码，并在同版本页面记录排序后中英文往返切换的实际排序状态。
  > 2. 在现有 Vitest 文件先增加具名用例，从数据边界传入真实视图，挂载自定义元素。四个名次分别断言类别、排名栏及球队身份。覆盖有名次的同分、同分未定、缺失、null、数字字符串、非法数值，两种语言分别验证待定文字、原始异常值未展示及类别缺失。测试词典边界提供契约文字。空组不渲染卡片。
  > 3. 四个统计按钮各验证两个方向，核对数值顺序、稳定并列、aria-sort、方向箭头、其他小组状态，以及每个球队代码对应的名次、类别和统计记录。用两版测试输入重绘同队由第二到第三、待定到有效的场景，重用原排序条件后逐队核对。
  > 4. 改生产代码前运行 npm test -- tests/group-standings-view.test.js --reporter=verbose，记录目标断言的预期差异和退出码。只改视图行生成处，再运行步骤 1 的两份单测。按路径和含套件名的完整标题，将 T001 基线保护清单与修改后的发现清单、执行报告逐例匹配。任一原例缺失、跳过、未执行或失败，T001 保持未完成并记录原因。已有测试、环境或语法错误单列处理。颜色的真实绘制由卡片任务接续验证。

**功能验收场景**

- 按积分降序排列时，各队按积分降序显示且保留原赛事名次和类别。（AC2、FR-003） · `V002`
- 按积分升序排列时，各队按积分升序显示且保留原赛事名次和类别。（AC2、FR-003） · `V003`
- 按进球降序排列时，各队按进球降序显示且保留原赛事名次和类别。（AC2、FR-003） · `V004`
- 按进球升序排列时，各队按进球升序显示且保留原赛事名次和类别。（AC2、FR-003） · `V005`
- 按失球升序排列时，各队按失球升序显示且保留原赛事名次和类别。（AC2、FR-003） · `V006`
- 按失球降序排列时，各队按失球降序显示且保留原赛事名次和类别。（AC2、FR-003） · `V007`
- 按净胜球降序排列时，各队按净胜球降序显示且保留原赛事名次和类别。（AC2、FR-003） · `V008`
- 按净胜球升序排列时，各队按净胜球升序显示且保留原赛事名次和类别。（AC2、FR-003） · `V009`
- 已手动排序的球队从第二变第三后，以相同排序条件展示新快照时，该队排名为 3 且背景与色条变为橙色。（AC3、FR-003） · `V010`
- 同分球队已有不同赛事名次时，各队按各自 `position` 显示类别。（AC4、FR-001） · `V011`
- 中文下同分未定、缺失或非法名次的球队均显示“排名待定”，无类别底色和色条。（AC4、AC5、FR-003） · `V012`
- 英文下同分未定、缺失或非法名次的球队均显示“Ranking pending”，无类别底色和色条。（AC4、AC5、FR-003） · `V013`
- 小组数据为空时页面跳过该卡片，无虚构球队行或资格结论。（AC15、FR-004） · `V027`

**已有功能回归**

- 仅四个统计表头可排序
  - 用例 · `仅支持四项指标` · `tests/standings-sort.test.js`
  - 关联源码 · `src/standings-sort.js`
- 积分表头按既有方向切换
  - 用例 · `points 首选、翻转和切回` · `tests/standings-sort.test.js`
  - 关联源码 · `src/standings-sort.js`
- 进球表头按既有方向切换
  - 用例 · `goalsFor 首选、翻转和切回` · `tests/standings-sort.test.js`
  - 关联源码 · `src/standings-sort.js`
- 失球表头按既有方向切换
  - 用例 · `goalsAgainst 首选、翻转和切回` · `tests/standings-sort.test.js`
  - 关联源码 · `src/standings-sort.js`
- 净胜球表头按既有方向切换
  - 用例 · `goalDifference 首选、翻转和切回` · `tests/standings-sort.test.js`
  - 关联源码 · `src/standings-sort.js`
- 积分按数值大小排序
  - 用例 · `points 按数值而非文字排序` · `tests/standings-sort.test.js`
  - 关联源码 · `src/standings-sort.js`
- 进球按数值大小排序
  - 用例 · `goalsFor 按数值而非文字排序` · `tests/standings-sort.test.js`
  - 关联源码 · `src/standings-sort.js`
- 失球按数值大小排序
  - 用例 · `goalsAgainst 按数值而非文字排序` · `tests/standings-sort.test.js`
  - 关联源码 · `src/standings-sort.js`
- 净胜球按有符号数值排序
  - 用例 · `净胜球正确处理负数、零和正数` · `tests/standings-sort.test.js`
  - 关联源码 · `src/standings-sort.js`
- 切换指标后并列球队保持原顺序
  - 用例 · `切换指标后仍按初始顺序消解并列和无效值，并保留完整记录` · `tests/standings-sort.test.js`
  - 关联源码 · `src/standings-sort.js`
- 同值组排序保留所有球队
  - 用例 · `空组、单队、全同值和未排序状态` · `tests/standings-sort.test.js`
  - 关联源码 · `src/standings-sort.js`


在 `tests/group-standings-view.test.js` 先测真实视图，再改 `src/views/group-standings.js`。按 [data-model.md](data-model.md) 的 `row.position` 分类，按 [data-model.md](data-model.md) 的 `row.code` 核对球队身份。沿用原行节点与统计单元格，待定提示取自词典。记录修改前 Git 基线及既有排序、切换语言后的排序表现。测试正文受保护的两份文件在执行时用运行器发现和复跑原例，保留实际标题。

- [x] T002 [P] [US1] 补齐三类图例、排名说明和待定提示的双语文案
  **验证步骤** <!-- specflow:detail -->
  > 逐字核对中英文五项译文并运行项目词典校验，记录差异及命令结果。
  > 1. 在 Node.js 24+ 及锁文件依赖环境中，用 git diff -- public/i18n/zh.json public/i18n/en.json 核查实际新增键。两个词典的五个键须一一对应，键名与视图任务采用同一约定。
  > 2. 用 JSON.parse 读取两个实际文件，将新增值逐项与 contracts/standings-ui.md 的五行原文严格相等比较，核查标点、括号、空格及英文大小写。逐字检查说明表达当前形势，原有快照说明仍可用。
  > 3. 运行 npm run validate:data。保留五组对照结果、校验输出和退出码。此项为静态资源验证，真实语言切换在页面任务执行。

按 `contracts/standings-ui.md` 将五项文字逐字加入 `public/i18n/zh.json`、`public/i18n/en.json`，核对键集及原快照说明，运行词典校验。与 T001 并行时先验证词典数据，T001 的独立视图测试可在词典边界提供译文，集成时加载实际词典。

- [x] T003 [US1] 在每张小组卡片内显示行色条和完整图例
  **验证步骤** <!-- specflow:detail -->
  > T003 执行者逐例核对原页面交互全部通过，并以本次浏览器证据确认行色、常显图例、十列信息、排名刷新和球队详情入口。
  > 1. 前置两项完成后，在现有视图测试中先断言每张卡片的 .table-wrap 后直接出现一份有序的三类图例和说明。使用实际词典校验文字；无球队时保持跳过。运行 npm test -- tests/group-standings-view.test.js --reporter=verbose，记录目标结构缺失引起的失败，再改视图，并以同一命令复跑。
  > 2. 加入局部浅色样式，用真实页面的计算样式验证 A 至 L 的有效记录。期望从只读快照独立取得，逐队核对名次、底色与首格左缘的实际标记、原十列及第三名跨组一致。两版测试响应验证排序后的同队从第二变第三时实际颜色也更新；待定行恢复普通外观。未完赛夹具只在数据边界注入。核对来源说明、逐字图例、原分隔和球队详情导航，截图批注不出现在页面。
  > 3. 运行 npm run build 后，使用当前版本服务执行 npm run test:e2e -- e2e/standings-sort.spec.js --output=artifacts/add-standings-status/group-browser --reporter=list。运行 `npm run test:e2e -- e2e/standings-sort.spec.js --list` 取得修改后清单。从 T003 正文读取 `e2e/standings-sort.spec.js` 的原生保护行，按测试路径和含套件名的完整标题与 T001 留存的修改前页面发现清单双向核对，每个原例在 T003 恰有一条记录。再将每条原例分别匹配至修改后的发现清单及本次定向执行报告，并断言各活动表头状态。任一原例缺失、跳过、未执行或失败，T003 保持未完成并记录原因。报告目录为 artifacts/add-standings-status/group-browser，每次独立复跑在此目录下指定新的运行子目录。测试内用 testInfo.outputPath 和 testInfo.attach 保存逐例截图、球队名次和计算样式；路径由本次运行器决定，以便后续全量运行复用。记录实际结果、失败用例和退出码。

**功能验收场景**

- 遍历 A 至 L 的全部有效球队，第一、二名各呈淡绿底和绿色左条，第三名呈橙色、第四名呈灰色的对应底色与左条，十列信息完整。（AC1、AC9、FR-001、FR-002） · `V001`
- 浅色中文下每组表格下方直接显示三类中文色样说明及完整中文免责声明。（AC6、AC7、AC9、FR-004、FR-005） · `V014`
- 浏览未完赛的演示快照时，各组第三名均为橙色，来源说明可查，文案不宣称实时官方赛果或已确定资格。（AC9、AC17、FR-005） · `V030`
- 从导航打开积分榜并点击球队行时，原十列表头、字段、分隔、球队详情入口及主题语言控件可用，页面无截图批注。（AC18、FR-002、FR-007） · `V031`


在 `src/views/group-standings.js` 的 `.table-wrap` 后输出图例，在 `src/styles/pages.css` 添加局部底色、首格色条及共用色样。在 `tests/group-standings-view.test.js` 先验证真实图例结构与空组行为，再用 `e2e/standings-sort.spec.js` 验证浏览器实际显示、刷新后的颜色和导航。

## 用户故事 2 · 在浅色与深色主题下阅读（P2）

独立验收时在同一页面往返切换主题，比较实际渲染颜色、对比度、名次和数值。

- [x] T004 [US2] 让两种主题的行标识和图例满足对比度要求
  **验证步骤** <!-- specflow:detail -->
  > 双向切换实际主题，留存切换前后数据和实测对比度，逐项核对正文及类别标记的最低值。
  > 1. 在已有卡片和 Chromium 可用的环境，用 Playwright 记录同一页面的球队代码、名次、类别、各统计值及文档实例，操作真实主题入口从浅至深再切回。等待主题过渡完成，逐项比对数据，确认未重新加载，图例含真实中文词典的完整说明。
  > 2. 在积分榜局部 CSS 中调整各主题变量。在普通与悬停状态采样三类行、待定行、卡片文字与实际背景；按绘制顺序合成透明层，再以相对亮度计算比值。断言球队名、排名、统计、待定及图例文字至少 4.5:1，左条与色样对相邻背景至少 3:1。断言图例与行使用相同类别色、低饱和底色与色条可区分。保留最小值和对应元素。
  > 3. 执行 npm run build，然后执行 npm run test:e2e -- e2e/standings-sort.spec.js --output=artifacts/add-standings-status/theme-browser --reporter=list，使用当前版本预览。报告目录为 artifacts/add-standings-status/theme-browser，独立重跑用新的运行子目录。使用 testInfo.outputPath 和 testInfo.attach 保存两次切换的实际颜色、比值及截图，记录各用例状态。纯 CSS 调整由浏览器实测验收。

**功能验收场景**

- 深色中文下每组表格下方直接显示三类中文色样说明及完整中文免责声明。（AC6、AC7、AC9、FR-004、FR-005） · `V015`
- 浅色切至深色时颜色同步更新且无需刷新，球队名次、类别和统计值一致，正文对比度至少 4.5:1、色条和色样至少 3:1。（AC10、AC11、FR-006） · `V018`
- 深色切回浅色时颜色同步更新且无需刷新，球队名次、类别和统计值一致，正文对比度至少 4.5:1、色条和色样至少 3:1。（AC10、AC11、FR-006） · `V019`


在 `src/styles/pages.css` 适配两套主题，用 `e2e/standings-sort.spec.js` 测量普通行与悬停行、首格色条及图例的实际相邻背景，计算透明叠色后的对比度。

## 用户故事 3 · 使用英文或窄屏浏览（P2）

独立验收时往返切换中英文，在 320 CSS 像素下滚至最后一列。分别在 AI 未配置和实际触发模拟服务错误后，从导航进入积分榜并排序。

- [x] T005 [US3] 让中英文图例在窄屏完整可读并保留核心浏览
  **验证步骤** <!-- specflow:detail -->
  > 用四种主题语言组合验证窄屏布局，并分别记录 AI 未配置及服务故障后的浏览结果和零新增请求。
  > 1. 使用真实导航、语言和排序控件，在同一页从中文切到英文再切回。逐字核对三项图例、说明和待定文字；用球队代码比较类别及修改前记录的语言切换排序行为。
  > 2. 在 320 CSS 像素下分别执行浅中、深中、浅英、深英四例。核对左条可见，在表格内部滚至最右侧实际读取积分列，逐列验证十个字段可达；对比图例与卡片、页面宽度及文字边界，验证滚动表格时图例留在卡片内。用长队名、长译文和放大文字复查换行、可读性及色条、旗帜、队名互不遮挡。由 src/styles/pages.css 局部规则修复实际布局问题。
  > 3. 使用两份隔离的浏览器会话。一份无 AI 配置，另一份通过现有聊天入口主动发起请求，仅在测试网络边界返回服务错误，并先断言请求确实发生且用户看到失败。随后分别开始计数，导航至积分榜、遍历全部有数据的小组并排序。两例均按快照核对球队、标识、图例，断言这段操作发往 AI 的请求数等于零。
  > 4. 运行 npm run build，在当前构建上运行 npm run test:e2e -- e2e/standings-sort.spec.js e2e/smoke.spec.js --output=artifacts/add-standings-status/mobile-browser --reporter=list。报告目录为 artifacts/add-standings-status/mobile-browser；独立复跑用新运行子目录。使用 testInfo.outputPath 和 testInfo.attach 按运行器实例保留布局测量、截图和去除凭据的请求计数，记录受保护冒烟用例及全部新增用例的结果。

**功能验收场景**

- 浅色英文下每组表格下方直接显示三类英文色样说明及完整英文免责声明。（AC6、AC8、AC9、FR-004、FR-005） · `V016`
- 深色英文下每组表格下方直接显示三类英文色样说明及完整英文免责声明。（AC6、AC8、AC9、FR-004、FR-005） · `V017`
- 中文切至英文时全部新增文字切为英文，类别一致且排序状态符合原语言切换行为。（AC12、FR-007） · `V020`
- 英文切回中文时全部新增文字切为中文，类别一致且排序状态符合原语言切换行为。（AC12、FR-007） · `V021`
- 320 CSS 像素浅色中文下色条可见、十列均可访问、图例完整换行且页面无新增横向溢出。（AC13、FR-007） · `V022`
- 320 CSS 像素深色中文下色条可见、十列均可访问、图例完整换行且页面无新增横向溢出。（AC13、FR-007） · `V023`
- 320 CSS 像素浅色英文下色条可见、十列均可访问、图例完整换行且页面无新增横向溢出。（AC13、FR-007） · `V024`
- 320 CSS 像素深色英文下色条可见、十列均可访问、图例完整换行且页面无新增横向溢出。（AC13、FR-007） · `V025`
- 使用长队名和较长译文并放大文字后，图例完整换行，色条与旗帜、队名互无遮挡。（AC14、FR-007） · `V026`
- AI 未配置时进入积分榜并排序，所有有数据的小组、标识及图例可用，积分榜产生的 AI 请求为零。（AC16、FR-008） · `V028`
- AI 请求已实际触发模拟服务错误后进入积分榜并排序，所有有数据的小组、标识及图例可用，积分榜产生的 AI 请求为零。（AC16、FR-008） · `V029`

**已有功能回归**

- 切换语言后导航显示当前语言
  - 用例 · `routes, language switch and schedule filters are available` · `e2e/smoke.spec.js`
  - 关联源码 · `src/i18n.js`
- 主动打开模拟聊天后可以提问
  - 用例 · `mock chat loads lazily and accepts a question` · `e2e/smoke.spec.js`
  - 关联源码 · `src/features/chat/index.js`


在 `src/styles/pages.css` 限定卡片与图例的收缩和换行。在 `e2e/standings-sort.spec.js` 从真实控件进入各场景，记录文字边界、横向滚动结果、故障响应及积分榜请求数。

## 最终回归与覆盖率

- [x] T006 核验全量回归和变更业务分支覆盖率
  **验证步骤** <!-- specflow:detail -->
  > T006 执行者核实同一最终版本的全量单测、数据校验、构建、定向及全量浏览器回归均通过，变更业务分支覆盖率可核验且至少 80%，再用 `inspect-tasks` 核对范围、依赖和状态。
  > 1. 使用首次任务记录的修改前 Git 提交和最终源码，在锁文件环境中运行 npm test、npm run build。记录单测发现数、结果和退出码，确认数据及双语词典校验、Vite 构建成功，构建产物在 dist。
  > 2. 从本次构建启动预览，顺序运行 npm run test:e2e -- e2e/standings-sort.spec.js --output=artifacts/add-standings-status/final-feature --reporter=list 及 npm run test:e2e -- --output=artifacts/add-standings-status/final-suite --reporter=list。两个报告目录分别归属本次定向和全量运行，每次独立复跑在相应目录下使用新的运行子目录。核对计划的 31 项具名验收与已有行为保护结果；逐例附件使用本次运行器的 testInfo.outputPath 和 testInfo.attach。分别记录通过、失败、跳过或环境阻塞；不得沿用先前附件充当新结果。
  > 3. 执行 npm run test:coverage，再以首次任务的真实提交替换 BASE，执行 npm run coverage:added -- --base-commit BASE --output coverage/standings-added.json。此 Git 基线方式读取提交内容，无需生成基线源码副本。核对 coverage/coverage-final.json、coverage/source-hashes.json、coverage/lcov.info 及新增行审计输出属于当前源码。新增行审计仅辅助定位。
  > 4. 用 git diff BASE -- src/views/group-standings.js 定位本次修改的可执行业务逻辑，将完整条件表达式及各分支出口对应至 V8 JSON 中的 branchMap 和 b。逐项记录源码位置、纳入理由、各出口实际命中次数及遗漏分支。在 artifacts/add-standings-status/branch-audit.json 保存基线标识、文件位置、命中出口数、总出口数及未舍入比值；以命中数除以总数至少 80% 验收。静态翻译、纯 CSS 和纯标记按实际内容说明排除理由及相应浏览器证据。若映射或采集不可靠，明确记录未核验和缺口；低于门槛时回到负责的实现任务补足测试后重新采集。
  > 5. 再次运行项目已有的 `inspect-tasks`。按任务编号逐项对照实际改动、授权路径、依赖完成依据、逐例验证证据及原生清单状态。将计划 31 项验收逐例追溯到 AC1 至 AC18，并核对所有原例保护记录。发现越界、依赖未满足、验证失败、缺失、跳过或阻塞时，在原生清单保留相应任务未完成并注明原因。只有前置项全部有完成依据、上述检查全部通过且清单与证据一致时，才能完成 T006 和整体交付。

按 `quickstart.md` 运行 `package.json` 的全量单测、构建和浏览器入口。依据 `coverage/coverage-final.json` 的分支位置与命中数核验变更范围，记录命中数、分母、比例和排除理由。缺少可靠映射时记为未核验。

## 依赖与交付顺序

每次领取前通过项目已有的 `inspect-tasks` 核对任务编号、宿主授权范围、前置依赖和原生清单状态。只领取当前获准、依赖已完成且仍为待办的任务。同一工作区先完成 T001 的修改前基线采集，再开始改动词典，以保留原版本证据。

T001 与 T002 可并行，两项完成后进入 T003。T003 完成即可独立验收用户故事 1，作为首个可演示版本。T004 和 T005 共用样式、浏览器测试文件及测试服务，依次执行，最后运行 T006。故事 2 和故事 3 各自使用独立页面会话验证，均复用故事 1 的真实积分榜。

共 6 项。用户故事 1 有 3 项，用户故事 2、3 各 1 项，最终回归 1 项。当前未执行实现、构建、覆盖率或浏览器验收。