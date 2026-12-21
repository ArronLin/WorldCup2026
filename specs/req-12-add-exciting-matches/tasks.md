# 精彩比赛实施任务

依据 `spec.md`、`plan.md`、`research.md`、`data-model.md`、`contracts/rankings-ui.md` 和 `quickstart.md`。共 5 项，共用基础 2 项，三个故事各 1 项。准备工作随对应任务执行。所有任务待实施。

## T001–T005 共用的开工与收尾检查

每项实施任务开工前调用项目既有 `inspect-tasks` 入口，核对本次获准执行的任务编号、当前状态、各前置任务的完成状态及拟写入的每个路径。依赖满足且路径全部获授权后方可实施。收尾时再次调用该入口，将实际写入路径（含生成物）、实际验证结果与授权范围及原生任务状态逐项比对。两次调用的实际命令、退出码、原始输出、发现的差异和处理结果均存入 `artifacts/add-exciting-matches/evidence/<任务编号>/`。差异未解决时保留未完成状态。实施期间任务正文保持冻结。

## 共用基础 · 排名与双语词典

- [ ] T001 [P] 从同一份有效完赛记录生成四个完整排行榜
  **验证步骤** <!-- specflow:detail -->
  > T001 开工核准依赖和拟写路径，手算四榜并比对真实函数，保存业务断言先失败后通过的输出；收尾核实写入范围、状态与证据。
  > 使用 Node.js 24+ 和按 package-lock.json 预装的依赖。缺依赖时在独立执行环境按 npm ci 准备，勿改清单、锁文件或与另一任务共用安装中的目录。只读核对快照形状、比分字段与独立完赛依据。构造深冻结的本地样本，标明合成状态字段与已核实生产语义。先在 tests/exciting-matches-ranking.test.js 写断言；以最小可导入接口运行 npm test -- tests/exciting-matches-ranking.test.js，确认是目标数值、资格或排序断言失败。
  > 显式未开始 0–0 和进行中 2–1 直接跳过；独有球队无条目。依次加入只有比分的旧场、只有点球比分、主客比分分别缺失、null、空串、数字字符串、负数、小数、NaN、Infinity、缺主客队及未知代码。逐种比较混合输入与仅有效输入的四榜，相应排除数增加，双方场次不变；仅无效时四榜为空。用完赛加时 1–1、点球 5–4 验证双方各进失一球，各计一场。主客交换、明确完赛 0–0 和未完赛零比分分开断言。
  > 对 3–2、4–0、1–0 校验两个比赛榜；对同队 2–1、1–0 校验累计 3、1、2。用不同日期、同日原序、球队字典顺序与字母排序相反的样例，以及跨第十位的并列组，比对全部 ID、值和竞赛名次。断言双方场次、无重复、源对象内容与顺序不变。最小实现后用 npm test -- tests/exciting-matches-ranking.test.js tests/data-contract.test.js 验证新逻辑及发布快照契约；如重构再回归。将命令、断言、退出码和运行时发现保存在 artifacts/add-exciting-matches/evidence/T001/。

在 `src/features/exciting-matches/ranking.js` 实现纯计算。按 `data-model.md` 的 `match.id`、`home.code`、`away.code` 和“有效比赛”“球队累计”“榜单条目”表中各字段定义实现身份、原序、比分、累计、计入场次、统计值与全榜名次。对照真实原始形状区分跳过与排除，返回排除数。用 `tests/exciting-matches-ranking.test.js` 对深冻结输入验证旧记录、临时比分、缺边、错误类型、独立完赛依据、加时和点球。手算双方进失球、升降序及同值顺序，核对源对象和顺序。共用计算的页面提示由 T003 验收。已查赛事契约和既有关注筛选测试；新模块用本任务的数值断言验证。


**功能验收场景**

- 未开始比赛带有占位比分 0–0：比赛和仅参加该场的球队均不入榜。 (AC4, FR-002) · `V002`
- 进行中比赛已有临时比分 2–1：四榜均不计入该场。 (AC4, FR-002) · `V003`
- 完赛且加时后 1–1、点球大战 5–4：总进球 2、比分差 0，双方各进 1 球失 1 球，各计 1 场。 (AC5, FR-002) · `V004`
- 三场有效比分为 3–2、4–0、1–0：总进球榜依次为 5、4、1，比分差榜依次为 4、1、1。 (AC2, FR-003) · `V009`
- 一队仅有未开始比赛，另一队有效完赛 0–0：只有后者具备失球榜资格，显示 0 失球、完赛 1 场。 (AC4, FR-003) · `V011`

**已有功能回归**

- 发布快照的每场比赛都能识别双方球队和比赛日期
  - 用例 · `contains 104 uniquely identified matches with known teams` · `tests/data-contract.test.js`
  - 关联源码 · `public/data/matches.json`


- [ ] T002 [P] 提供全部排行榜控件、统计单位与状态的中英文文案
  **验证步骤** <!-- specflow:detail -->
  > T002 开工核准依赖和拟写路径，逐项比对双语文案及插值，保存翻译断言与词典契约结果；收尾核实写入范围、状态与证据。
  > 在已有锁定依赖的独立环境先写 tests/exciting-matches-i18n.test.js，运行 npm test -- tests/exciting-matches-i18n.test.js，记录尚缺文案的断言失败。测试内使用独立的预期值；从 public/i18n/zh.json 与 public/i18n/en.json 读取实际值，禁止用一个词典生成另一个词典的期望。
  > 逐字核对 contracts/rankings-ui.md 的四个中英文标签、快照说明、空榜、部分排除及加载失败。为导航、标题、标签组、可读名次、总进球、比分差、累计进球、累计失球、有效完赛场次、比赛详情、显示条数、展开全部、收起逐项核对自然语言语义与完整值；用 1、2、10、12 验证实际插值、可读单位和显示数量。两个词典都提供对应值且无裸键或语言回退。
  > 补齐词典后执行 npm test -- tests/exciting-matches-i18n.test.js tests/data-contract.test.js 和 npm run validate:data；保留命令、业务失败、最终断言与退出码到 artifacts/add-exciting-matches/evidence/T002/。

在 `public/i18n/zh.json`、`public/i18n/en.json` 实现导航、标题、标签组及四标签、名次、四项指标、计入场次、已显示条数、比赛详情、展开和收起、快照说明、空榜、部分排除及加载失败文案。`tests/exciting-matches-i18n.test.js` 独立核对两份词典每个实际值、占位符和插值结果；有契约原文的逐字比对。复用已有日期、阶段、队名和语言主题控件。


**已有功能回归**

- 切换语言后同一界面仍有对应翻译键
  - 用例 · `keeps Chinese and English translation keys aligned` · `tests/data-contract.test.js`
  - 关联源码 · `public/i18n/en.json`


## 用户故事 1 · 查找精彩比赛（P1）

- [ ] T003 接入赛事导航，让有效比赛在数据不完整时仍可浏览
  **验证步骤** <!-- specflow:detail -->
  > T003 开工核准依赖和拟写路径，从真实导航验证四类快照及三个详情入口，保存断言和浏览器附件；三项语言回归须前后两轮逐例通过，收尾核实写入范围、状态与证据。
  > 先核对实际导航注册、异步路由卸载、store 读取缓存与验证，以及球队详情取快照和射手、比赛详情取相邻场的调用链。index.html 已提供动态 #navLinks 容器，无需写入。检查锁定 Chromium、空闲端口 4173、两项基础交付。在变更前发现并执行 tasks.md 登记的保护测试。先运行 `npm run build`，以 CI=1 在独占预览端口运行 `npm run test:e2e -- e2e/match-detail-navigation.spec.js e2e/smoke.spec.js e2e/follow-teams.empty-retry.spec.js e2e/follow-teams.language.spec.js --output=artifacts/add-exciting-matches/browser/T003/<变更前轮次>`。将逐例报告保存在 T003 证据目录，重跑使用独立轮次。正文受限的 tests/router-follow.test.js、e2e/match-detail-navigation.spec.js 及运行时才可确认的标题用 npx vitest list 和 npx playwright test --list 作定向发现，清单写至 artifacts/add-exciting-matches/evidence/T003/inventory/T003.protect.md；用实施前后真实运行报告逐项核对。
  > 先编写 jsdom 与 Playwright 断言，npm test -- tests/exciting-matches-view.test.js 和本任务浏览器目标用例实际取得功能失败，然后最小接入。夹具只替换 HTTP 数据；全新上下文首次导航前分别拦截比赛、球队 JSON，使用真实路由、读取器、缓存、验证和视图。混合与全部无效两组对每一种输入分别测试：无独立完赛依据的旧成对比分、主客比分分别缺失、null、负数、小数、空串或数字字符串、只有点球比分、缺主队或客队、任一代码未在词典。非有限数在真实 JSON 解码边界用数值溢出响应验证，不能编码的 NaN 在解码后交给同一生产入口单测。每次分别打开四榜，与仅用有效样例复算的完整数值、名次、双方场次及独有球队缺席比较，核对部分提示。全部排除时还要显示空状态且无记录、奖牌、展开或读取失败；仅未开赛、进行中及真实空快照没有排除提示。两种读取分别注入拒绝、非成功响应及错误顶层结构，断言加载失败、无旧榜且可使用原导航。
  > 如原始读入失败影响部分数据，先在该真实边界取得断言失败，再最小调整读取或派生视图；保留原始排除信息、成功的合法赛程、真实读取失败及重试。保持同一混合响应直至详情渲染，特意安排缺边记录紧邻有效比赛编号，含可复核的有效射手与球队场次。分别从排行点击比赛、主队和客队；检查最终路由身份、真实标题、比分或球队比赛列表和射手统计、关注控件；主客队链接不触发比赛跳转。查清 getTeamTopScorers 对所有相关比赛的实际取值，保护其有效贡献。相邻导航、详情、球队过滤或整批读取的修复以路径上的失败断言为依据。全程核对源快照不变。
  > 导航与直接打开均选中总进球榜，显示四标签、快照文案、双方旗名、比分、日期、阶段、统计值；切换比赛榜核对总进球及比分差。以并列首二和首三验证可读名次与确实存在的奖牌。离开页面后才兑现延迟响应，断言不会覆盖随后路由。
  > 运行 npm test -- tests/exciting-matches-view.test.js tests/router-follow.test.js tests/match-detail-navigation.test.js tests/follow-team-detail.test.js。每次浏览器运行前用 npm run build 生成当次 dist/，CI=1 使用本次构建和独占预览端口。以 npm run test:e2e -- e2e/exciting-matches.spec.js e2e/match-detail-navigation.spec.js e2e/smoke.spec.js e2e/follow-teams.empty-retry.spec.js e2e/follow-teams.language.spec.js --output=artifacts/add-exciting-matches/browser/T003/<轮次> 统一执行本任务已编写用例与保护用例；轮次用实际唯一名称。新用例均以 testInfo.outputPath 和 testInfo.attach 保存截图、断言上下文等附件。保存命令、报告、失败及恢复记录至 artifacts/add-exciting-matches/evidence/T003/。逐题比对只读文件 `e2e/follow-teams.language.spec.js` 的三条保护记录与变更前后两轮报告。每轮三项均须实际执行并通过，跳过和未执行单列。
  > V005, V007, V020 · 在校验前注入原始输入，逐类覆盖规格所列的无效记录（包括适用的关联缺失）。经过真实读取与校验，核对该场景的可见结果，不用校验后的快照替代。

依赖 T001、T002。在 `src/app.js`、`src/router.js` 的实际注册处接入 `#/exciting-matches` 与动态 `#navLinks`，在 `src/views/exciting-matches.js` 读取两份快照、显示四个可选择标签、比赛榜和基础球队条目。按 `data-model.md` 的输入资格表处理顶层失败、跳过和排除。构建比赛、主队、客队三个同级链接。按 `contracts/rankings-ui.md` 验证默认页、快照说明、真实名次、奖牌、两榜顺序、缺旗回退及原导航。基本球队条目可显示共用结果及提示，完整球队详情交互由 T004 交付。

在 `tests/exciting-matches-view.test.js`、`e2e/exciting-matches.spec.js` 从首次读取前替换原始 HTTP 响应。对每种无效输入分别构造混合及全部无效样例，核对四榜和提示。对非有限值在 JSON 解码边界补测。切换到其他路由后再释放延迟响应，确认旧写入无效。`src/store.js` 正文未提供，实施时检查 fetch、缓存、验证、归一化、`getMatches/getTeams/getMatch/getTournamentSnapshot/getTeamTopScorers` 的实际路径。在原始响应处证明读入结果；若实测整批拒绝或静默丢失排除信息，在该文件将排行榜所需的原始读取与其他消费契约隔开，保留失败和重试语义。`src/views/match-detail.js` 的相邻链接读取双方代码，`src/views/team-detail.js` 的球队筛选同样直接读取双方代码。使用同一混合响应，从有效比赛分别进入三个详情（将缺主或客队记录置于相邻编号），断言实际标题、身份、双方比分或球队赛程和射手内容；沿真实路径最小修复不安全取值与聚合，保留完整合法比赛及与排名无关的原有赛程。禁止替换详情或读取器制造通过。


**功能验收场景**

- 旧快照有成对数字比分但无独立完赛依据：该场不进入四榜，不增加双方进球、失球和场次，显示部分数据提示。 (AC4, AC6, FR-002) · `V001`
- 有效比赛旁有一场仅能确认点球大战比分的完赛记录：四榜与仅有有效比赛时一致，排除场次的独有球队不入榜，页面提示部分比赛未计入，源记录保持原样。 (AC6, FR-002, FR-008) · `V005`
- 已完赛比赛缺少任一主比分：显示部分排除提示，不从另一字段补分，不产生比赛条目或球队贡献。 (AC7, FR-002) · `V006`
- 已完赛比赛的比分为负数、小数、字符串或非有限数：每种输入均排除整场并显示提示，其他有效记录正常排名。 (AC7, FR-002) · `V007`
- 已完赛比赛缺少主队、客队或任一代码无法匹配球队：整场被排除，已识别的一方也不增加场次，页面显示提示。 (AC7, FR-002) · `V008`
- 前两条并列第一：显示可读名次 1、1、3，对应金、金、铜。 (AC9, FR-004) · `V012`
- 前三条并列第一：显示可读名次 1、1、1、4，前三条均为金牌，第 4 名显示数字，无银牌或铜牌。 (AC9, FR-004) · `V013`
- 从网站导航选择「精彩比赛」：新页显示快照说明及四个约定标签，默认选中「进球最多的比赛」，原导航仍可使用。 (AC1, FR-001, FR-008) · `V015`
- 打开有效比赛条目：展示双方国旗、队名、最终比分、比赛日期、阶段、可读名次和本榜数值；比赛链接进入对应比赛详情。 (AC15, FR-006) · `V016`
- 分别激活比赛条目的主队和客队名称：各自直接打开对应球队详情，均不触发比赛跳转。 (AC15, FR-006) · `V017`
- 所有候选比赛均因数据不完整被排除：同时显示「部分比赛数据不完整，未计入排名」和「暂无已结束比赛数据」，无奖牌、记录或展开按钮，不显示加载失败。 (AC8, FR-008) · `V020`
- 比赛快照读取失败：显示「排行榜暂时无法加载」，不展示空榜或旧榜，原导航仍可用。 (AC17, FR-008) · `V021`
- 球队快照读取失败：显示「排行榜暂时无法加载」，不将所有比赛误报为缺少球队，原导航仍可用。 (AC17, FR-008) · `V022`
- 成功读取空快照：显示「暂无已结束比赛数据」，无奖牌、记录、部分数据提示或展开按钮。 (AC12, AC17, FR-008) · `V024`

**已有功能回归**

- 赛程筛选和语言切换后仍能使用原导航
  - 用例 · `routes, language switch and schedule filters are available` · `e2e/smoke.spec.js`
  - 关联源码 · `src/app.js`
- 既有模拟聊天仍可按需打开并回答问题
  - 用例 · `mock chat loads lazily and accepts a question` · `e2e/smoke.spec.js`
  - 关联源码 · `src/app.js`
- 缺号跨阶段比赛的前后场仍正确
  - 用例 · `[V001] 无序缺号与跨阶段` · `tests/match-detail-navigation.test.js`
  - 关联源码 · `src/views/match-detail.js`
- 双向导航保留唯一返回赛程入口
  - 用例 · `同时显示上一场和下一场时，返回赛程链接仍然唯一` · `tests/match-detail-navigation.test.js`
  - 关联源码 · `src/views/match-detail.js`
- 跨位数按数值编号导航
  - 用例 · `[V002] 跨位数编号` · `tests/match-detail-navigation.test.js`
  - 关联源码 · `src/views/match-detail.js`
- 日期逆序仍按比赛编号导航
  - 用例 · `[V005] 时间逆序仍按编号` · `tests/match-detail-navigation.test.js`
  - 关联源码 · `src/views/match-detail.js`
- 完整快照的逐场相邻入口正确
  - 用例 · `[V006] 完整快照独立排序逐场核对` · `tests/match-detail-navigation.test.js`
  - 关联源码 · `src/views/match-detail.js`
- 首场提供下一场入口
  - 用例 · `[V009] 首场仅下一场` · `tests/match-detail-navigation.test.js`
  - 关联源码 · `src/views/match-detail.js`
- 末场提供上一场入口
  - 用例 · `[V010] 末场仅上一场` · `tests/match-detail-navigation.test.js`
  - 关联源码 · `src/views/match-detail.js`
- 唯一比赛仍显示详情
  - 用例 · `[V011] 单场无导航容器且保留详情` · `tests/match-detail-navigation.test.js`
  - 关联源码 · `src/views/match-detail.js`
- 无此比赛时可以返回赛程
  - 用例 · `不存在比赛仍显示返回链接` · `tests/match-detail-navigation.test.js`
  - 关联源码 · `src/views/match-detail.js`
- 上一场显示中文队名
  - 用例 · `[V012] zh previous` · `tests/match-detail-navigation.test.js`
  - 关联源码 · `src/views/match-detail.js`
- 下一场显示中文队名
  - 用例 · `[V013] zh next` · `tests/match-detail-navigation.test.js`
  - 关联源码 · `src/views/match-detail.js`
- 上一场显示英文队名
  - 用例 · `[V014] en previous` · `tests/match-detail-navigation.test.js`
  - 关联源码 · `src/views/match-detail.js`
- 下一场显示英文队名
  - 用例 · `[V015] en next` · `tests/match-detail-navigation.test.js`
  - 关联源码 · `src/views/match-detail.js`
- 中文详情保留待定队位与快照说明
  - 用例 · `[V018] zh undecided position and snapshot` · `tests/match-detail-navigation.test.js`
  - 关联源码 · `src/views/match-detail.js`
- 英文详情保留待定队位与快照说明
  - 用例 · `[V019] en undecided position and snapshot` · `tests/match-detail-navigation.test.js`
  - 关联源码 · `src/views/match-detail.js`
- 球队详情保留关注控件和原有比赛
  - 用例 · `renders a real accessible follow control and preserves all original team matches` · `tests/follow-team-detail.test.js`
  - 关联源码 · `src/views/team-detail.js`
- 缺少球队参数可返回球队列表
  - 用例 · `rejects missing, invalid and unknown team codes: undefined` · `tests/follow-team-detail.test.js`
  - 关联源码 · `src/views/team-detail.js`
- 空球队代码可返回球队列表
  - 用例 · `rejects missing, invalid and unknown team codes:` · `tests/follow-team-detail.test.js`
  - 关联源码 · `src/views/team-detail.js`
- 小写球队代码显示找不到球队
  - 用例 · `rejects missing, invalid and unknown team codes: arg` · `tests/follow-team-detail.test.js`
  - 关联源码 · `src/views/team-detail.js`
- 未知球队代码显示找不到球队
  - 用例 · `rejects missing, invalid and unknown team codes: XXX` · `tests/follow-team-detail.test.js`
  - 关联源码 · `src/views/team-detail.js`
- 非法球队代码无法进入关注操作
  - 用例 · `rejects missing, invalid and unknown team codes: ARG<script>` · `tests/follow-team-detail.test.js`
  - 关联源码 · `src/views/team-detail.js`
- 读取失败可重试并保留已关注球队
  - 用例 · `separates data failure from unknown team and never initializes or clears a saved list` · `tests/follow-team-detail.test.js`
  - 关联源码 · `src/views/team-detail.js`
- 关注存储异常时仍能浏览比赛
  - 用例 · `shows corrupted/read/write failures as warnings without suppressing valid browsing` · `tests/follow-team-detail.test.js`
  - 关联源码 · `src/views/team-detail.js`
- 禁用本地存储时仍可临时关注
  - 用例 · `boots the actual app and permits temporary follow when all localStorage access is denied` · `tests/follow-team-detail.test.js`
  - 关联源码 · `src/app.js`
- 赛程能区分未关注与无比赛状态
  - 用例 · `no follows and no matches are separate, and removing the last follow updates returning schedule` · `e2e/follow-teams.empty-retry.spec.js`
  - 关联源码 · `src/store.js`
- 赛程读取失败后可重试并保留关注
  - 用例 · `schedule 503 retries without losing saved follows` · `e2e/follow-teams.empty-retry.spec.js`
  - 关联源码 · `src/store.js`
- 中英文往返切换保留球队详情、赛程筛选、结果和快照说明
  - 用例 · `Chinese-English-Chinese preserves details, filters, results and static notice` · `e2e/follow-teams.language.spec.js`
  - 关联源码 · `src/app.js`
- 两种赛程空状态及未保存提示可随中英文双向切换
  - 用例 · `both empty states and unsaved warning translate in both directions` · `e2e/follow-teams.language.spec.js`
  - 关联源码 · `src/app.js`
- 无 AI 时英文用户可从球队经赛程进入比赛详情，两种主题的窄屏控件均可用
  - 用例 · `English full journey works without AI; controls fit a narrow screen in both themes` · `e2e/follow-teams.language.spec.js`
  - 关联源码 · `src/views/team-detail.js`


## 用户故事 2 · 比较球队表现（P1）

- [ ] T004 让用户按累计进失球比较球队并进入对应详情
  **验证步骤** <!-- specflow:detail -->
  > T004 开工核准依赖和拟写路径，复算两种球队榜，验证缺旗时可进入同队详情并保存断言、截图和运行结果；收尾核实写入范围、状态与证据。
  > 在 T003 的真实加载路径上新增视图与浏览器断言，用 npm test -- tests/exciting-matches-view.test.js 运行目标断言，记录数值、场次、链接或回退的业务失败。合成比赛包含一队两场分别 2–1、1–0、一支有效零失球队、仅参加排除场次的队，以及仅未开赛的队；按全部有效比赛独立计算双方进球、失球、计入场次。使用足以让球队榜和比赛榜均超过十条的场次及球队，保证可见球队有来自第十一场以后的贡献；在默认十条上核对进球降序、失球升序、同值球队原序、全量累计、可读名次。
  > 在两种球队榜分别查看国旗、名称、名次、单位和场次，从同一混合快照进入对应球队详情，检查实际队名、赛程而非仅看 hash。分别模拟无国旗资源和图像加载错误，在比赛与球队条目检查无破图且名字、链接可操作。使用 T002 的实际中英文词典。
  > 最小实现后复跑 npm test -- tests/exciting-matches-view.test.js；执行 npm run build，以 CI=1 占用独立 4173 预览当前 dist/，运行 npm run test:e2e -- e2e/exciting-matches.spec.js --output=artifacts/add-exciting-matches/browser/T004/<轮次>。每轮使用独立子目录，新增用例通过 testInfo.outputPath 和 testInfo.attach 保留附件。将业务失败和通过日志写入 artifacts/add-exciting-matches/evidence/T004/。

依赖 T003。在 `src/views/exciting-matches.js` 完成球队榜两种统计单位、计入场次、名次、旗帜和独立链接。在 `tests/exciting-matches-view.test.js` 和 `e2e/exciting-matches.spec.js` 用原始比赛与球队响应核对两个榜及详情。队名和代码必须来自同一条记录；验证球队仅打无效比赛、有效零封、多个同值和旗帜请求失败的情况。用超过十场的小样本同时核对所有有效场次累计，默认最多显示前十条。T005 接续展开交互。


**功能验收场景**

- 某队两场以 2–1、1–0 完赛：进球榜累计 3 球，失球榜累计 1 球，计入 2 场；球队进球降序、失球升序，前 10 条截断不改变累计值。 (AC3, FR-003) · `V010`
- 打开球队榜条目：显示国旗、队名、名次、累计值及完赛场次，球队名称链接打开该队详情。 (AC16, FR-006) · `V018`
- 国旗资源不可用：失效图片不显示，球队名称仍可阅读并可进入详情。 (AC16, FR-006) · `V019`


## 用户故事 3 · 展开榜单并跨设备浏览（P2）

- [ ] T005 完成可用键盘浏览的四榜切换、展开与跨设备布局
  **验证步骤** <!-- specflow:detail -->
  > T005 开工核准依赖和拟写路径，验证切榜焦点及展开、收起按钮焦点，完成浏览状态、12 种显示环境、两种 AI 环境、构建、全量回归与分支覆盖检查；留存附件及分支明细，收尾逐项核实五项任务的写入范围、状态与证据。
  > 先在 npm test -- tests/exciting-matches-view.test.js 和当前构建的目标 Playwright 用例取得预期业务失败。比较每榜 0、1、9、10、11、12 条的完整 ID、可见序列、按钮及显示数量；第十和十一条并列时默认正好十条，展开后同名次、无重复或遗漏。展开一个榜切至其他榜再返回，改变语言与主题，再收起，检查四个独立布尔值、被选标签、数值、同值日期和源序。离开后重入检查四榜恢复默认，迟到响应不污染下一页。对各榜目标逐条从默认状态计数，最多一次切换、一次展开、一次点击进入对应真实详情。
  > 建立中文/英文 × 浅/深 × 320/768/1280 共十二个独立浏览器环境。每个环境均测试四榜，使用可展开的比赛和球队数据，分别以指针及真实键盘从页面入口经 Tab 到标签组、方向键移动并选中、Tab 到展开按钮、用 Enter 或空格展开收起、Tab 到正确详情链接并回车；核对焦点在重绘后仍可见，活动标签语义与面板关联正确，实际渲染详情身份正确。在 `e2e/exciting-matches.spec.js` 使用有 12 条记录的榜单，每次键盘操作触发重绘后、下一次按键前立即检查实际焦点。方向键切榜后按预期标签名定位，同时断言 `aria-selected=true` 和 `toBeFocused()`。键盘展开后立即对当前榜的「收起」按钮断言 `toBeFocused()`，收起后立即对该榜的「展开全部」按钮断言 `toBeFocused()`；英文使用对应名称。全程不调用 `focus()`，任何其他控件持有焦点均须在继续按 Tab 前触发失败。对标题、标签、名次、按钮、单位、队名和阶段逐项比对实际语言；用空集、混合、全排除及任一读取失败的数据检查各状态文案。测整页滚动宽度、文本与控件边界和点击命中，检查标签换行、长队名、比分、奖牌和焦点在两种主题下可辨。
  > 用两个全新浏览器上下文分别模拟无 AI 配置及 AI 代理或直连端点故障。预先登记故障响应与监听器，在首次应用导航前覆盖全部相关请求，准备环境的流量单列；直到启动、首次异步渲染、四榜切换、展开收起、语言主题切换和分别进入实际比赛及球队详情并完成渲染，全程不清零、不卸载监听。检查请求数为零、浏览步骤完成，无新增密钥输入或凭据读写；比较操作前后源比赛与球队对象及发布文件，合法的语言、主题存储单列。
  > 最终变更完成后，核对 Node.js 24+、锁定依赖、Chromium 和独占端口 4173，运行 npm run build，校验数据与词典并检查 dist/。用 npm run test:coverage 一次执行完整 Vitest 和 V8 采集；用 CI=1 运行 npm run test:e2e -- --output=artifacts/add-exciting-matches/browser/T005/<轮次> 在本次 dist/ 上执行完整 Playwright。Red、修复及最终轮次各有独立输出；新测试以 testInfo.outputPath 分配用例内文件，再用 testInfo.attach 附上截图、请求统计和相关断言。最终相同输入不重复执行定向套件。
  > 确认 coverage/coverage-final.json、coverage/lcov.info、coverage/source-hashes.json 对应本轮源码，执行 npm run coverage:added -- --base-commit bfe5771ad5eadc4c894ccf9140b2e3710bedf96b --output coverage/exciting-matches-added.json。保留其实际行口径，再用 Git 差异含新增文件、branchMap 和 b 按位置统计新增或变更业务判断的所有出口及命中数，记录至 coverage/exciting-matches-branches.json。范围含读取、资格、统计、详情防护、路由、视图异常、排序、截断和状态判断。逐项说明静态 HTML、CSS 和词典的排除及行为验证，以命中出口数/总出口数核对至少 80%；无法可靠映射则标为未核验并说明缺口。保留命令、结果、失败、跳过和未执行项于 artifacts/add-exciting-matches/evidence/T005/。最后调用 `inspect-tasks` 逐项核对 T001–T005 的原生状态、开工与收尾记录、实际写入路径和验证证据。任一任务缺证、越界或状态不符，整体交付保持未完成，将差异记入 T005 证据目录。
  > V046, V047 · 在首次触发前开始监听并记录基线，单独核对准备阶段的请求。从首次触发到全部操作完成，断言目标请求总数为零，不能在进入页面或首次结果出现后重置计数。

依赖 T004。在 `src/views/exciting-matches.js` 落实 `data-model.md`“页面状态与生命周期”的当前标签和各榜展开值，处理语言重绘、焦点恢复和重入。在 `src/styles/pages.css` 限定新页样式。用 `tests/exciting-matches-view.test.js`、`e2e/exciting-matches.spec.js` 比较完整 ID 序列及第十、十一条名次。每种语言×主题×宽度都用指针和真实 Tab、方向键、Enter、空格遍历四榜、展开、收起和进入详情；断言焦点、活动面板、标签换行、文字、奖牌、按钮可点击区域及整页宽度。分别从空、混合、全部排除、读取失败响应检查语言值。两种 AI 环境各在全新上下文首次导航前监听代理和直连请求及密钥访问，贯穿启动、四榜操作、语言主题重绘、两种真实详情完成渲染；计数全程不清零。


**功能验收场景**

- 存在同值比赛和球队，用户改变语言、主题或展开状态：同值比赛按日期升序，同日保持比赛原序；同值球队保持球队原序，名次及数值不变。 (AC10, FR-004) · `V014`
- 从默认页寻找任一有效比赛或球队：最多切换一次榜单、展开一次并激活一次详情入口，详情身份对应正确。 (AC21, FR-006) · `V023`
- 某榜仅 1 条：显示 1 条及其真实名次，无额外奖牌、展开或收起按钮。 (AC12, AC16, FR-005) · `V025`
- 某榜有 9 条：全部显示，无展开或收起按钮。 (AC12, FR-005) · `V026`
- 某榜有 10 条：全部显示，无展开或收起按钮。 (AC12, FR-005) · `V027`
- 某榜有 11 条：默认显示 10 条，展开后显示全部 11 条，无遗漏或重复。 (AC12, FR-005) · `V028`
- 某榜有 12 条：依次查看、展开、收起，显示 10、12、10 条，按钮依次为「展开全部」「收起」「展开全部」。 (AC11, FR-005) · `V029`
- 第 10、11 条统计值相同：默认只显示前 10 条，展开后第 11 条与第 10 条保留相同的全榜名次。 (AC13, FR-004, FR-005) · `V030`
- 展开一个榜后切换其他榜再返回：各榜独立保留展开状态，其他榜仍按各自状态显示。 (AC14, FR-005) · `V031`
- 在已展开的非默认榜切换语言及主题：所选榜、展开状态、完整排名均保留，新文案采用当前语言。 (AC14, AC18, FR-007) · `V032`
- 离开页面再返回：恢复总进球比赛榜，各榜默认最多 10 条。 (AC14, FR-005) · `V033`
- 中文浅色、320 像素下操作四榜：可切换、展开并进入正确详情，标签换行，焦点和入口可见，无横向溢出。 (AC18, AC19, FR-007) · `V034`
- 中文浅色、768 像素下操作四榜：可切换、展开并进入正确详情，焦点和入口可见，无横向溢出。 (AC18, AC19, FR-007) · `V035`
- 中文浅色、1280 像素下操作四榜：可切换、展开并进入正确详情，焦点和入口可见，无横向溢出。 (AC18, AC19, FR-007) · `V036`
- 中文深色、320 像素下操作四榜：可切换、展开并进入正确详情，焦点和入口可见，无横向溢出。 (AC18, AC19, FR-007) · `V037`
- 中文深色、768 像素下操作四榜：可切换、展开并进入正确详情，焦点和入口可见，无横向溢出。 (AC18, AC19, FR-007) · `V038`
- 中文深色、1280 像素下操作四榜：可切换、展开并进入正确详情，焦点和入口可见，无横向溢出。 (AC18, AC19, FR-007) · `V039`
- 英文浅色、320 像素下操作四榜：可切换、展开并进入正确详情，英文控件和焦点可见，无横向溢出。 (AC18, AC19, FR-007) · `V040`
- 英文浅色、768 像素下操作四榜：可切换、展开并进入正确详情，英文控件和焦点可见，无横向溢出。 (AC18, AC19, FR-007) · `V041`
- 英文浅色、1280 像素下操作四榜：可切换、展开并进入正确详情，英文控件和焦点可见，无横向溢出。 (AC18, AC19, FR-007) · `V042`
- 英文深色、320 像素下操作四榜：可切换、展开并进入正确详情，英文控件和焦点可见，无横向溢出。 (AC18, AC19, FR-007) · `V043`
- 英文深色、768 像素下操作四榜：可切换、展开并进入正确详情，英文控件和焦点可见，无横向溢出。 (AC18, AC19, FR-007) · `V044`
- 英文深色、1280 像素下操作四榜：可切换、展开并进入正确详情，英文控件和焦点可见，无横向溢出。 (AC18, AC19, FR-007) · `V045`
- AI 未配置，从启动到进入四榜、切换、展开收起、切换语言主题并打开两类详情直至渲染完成：浏览可用，榜单 AI 请求为 0，无新增密钥输入或存储，源比赛和球队未被修改。 (AC20, FR-009) · `V046`
- AI 服务设为故障，从启动到进入四榜、切换、展开收起、切换语言主题并打开两类详情直至渲染完成：浏览可用，榜单 AI 请求为 0，无新增密钥输入或存储，源比赛和球队未被修改。 (AC20, FR-009) · `V047`

**交付验证**

- 全量浏览器回归（Playwright）
- 全量单测与覆盖率（`npm run test:coverage`）


## 依赖与交付顺序

T001 与 T002 可在已备好锁定依赖的独立执行环境并行。两者完成后依次执行 T003 → T004 → T005，后三项共用视图、测试文件和预览端口。首个可演示增量为 T003 的比赛发现及详情；T004 增加球队比较，T005 完成整页验收。最终构建、全套浏览器回归和变更范围单测分支覆盖率随 T005 交付。本次未新增人工签认项。