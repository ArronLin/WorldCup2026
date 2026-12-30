# 球队战绩对比设计决策

依据为冻结规格 17、仓库 2 本次绑定源码与配置。规格记录的冻结提交为 `c6a816ce0fa3fa9a82b30c2d3f861a8fce0268c5`。下列测试文件说明已有断言，未据此认定测试已通过。

## 1. 入口和返回路径

**决定**　在 `#/team/{code}` 的球队详情中打开页内比较区。保留站点外框及原详情，比较时暂时隐藏原详情主体，关闭后恢复原球队及入口焦点。初次仅左侧有值。更换左队不改变返回目标。

**依据**　CodeGraph 定位到 `src/views/team-detail.js` 的 `teamDetailView`、`src/views/match-detail.js` 的 `matchDetailView` 和 `src/store.js` 的 `getMatches`。索引版本未知，已排除 `artifacts/` 历史副本。当前球队视图先加载快照，再校验三位大写代码和球队字典，失败或找不到球队会提前返回。成功后输出球队头部、关注控件、原统计、射手和比赛卡。`tests/follow-team-detail.test.js` 直接调用该视图，并从 `#/team/ARG` 启动应用。新增入口只挂在已识别的球队上，沿用原有错误和未找到分支。

**备选**　独立路由需要改变导航和参数解析，规格未要求可分享地址或刷新恢复。弹窗还需要处理焦点圈定和窄屏长列表，页内切换已满足两步进入的目标。

## 2. 快照与局部失败

**决定**　沿用详情的 `getTournamentSnapshot({ allowIncompleteMatches: true })` 数据通道。正常选队及交换复用就绪数据。活动比较在同一球队视图重绘时先识别当前会话，再处理读取失败，避免通用错误页吞掉组合。比较重试单独传 `retry: true`，不借用关注功能的重试标记。只接受当前视图、当前请求的结果。

**依据**　`src/views/team-detail.js` 已使用该宽容读取选项。`tests/store-results.test.js` 区分就绪空数组与网络、HTTP、解析、结构失败，覆盖失败缓存、定向重试及迟到响应。旧 `getMatches()` 在失败时可能返回空数组。`README.md` 明确 `public/data/` 是学习演示用静态快照。`tests/data-contract.test.js` 要求随包 104 场具有唯一标识、已完赛状态、有效日期和已知双方。未完赛与异常输入需要可控样本。

**备选**　直接再次请求 JSON 会绕过缓存和错误约定。将比较数据拼入关注存储会引入不需要的持久化。采用同一快照和内存状态，局部失败可保留身份、重试和返回路径。

## 3. 战绩和交手共用事实

**决定**　按本届比赛逐场识别 `status === 'finished'`，分开判断能否计分和是否属于两队交手。常规及加时结束分取 `homeScore`、`awayScore`，点球大战单独展示。主比分不等却附点球大战、仅有点球比分或主比分非法均排除。交手按原主客顺序保留异常场次。异常比分行省略可选链接，避免原详情显示歧义分数。

**依据**　`public/data/matches.json` 摘录中第 1 场为 `MEX` 对 `RSA`，状态 `finished`，数字比分 2 和 0，仅作演示。`src/views/match-detail.js` 用比赛 ID 读取详情，分开输出主比分、`extraTime`、`penaltyShootout.home/away`。`src/features/exciting-matches/ranking.js` 也要求显式完赛且点球前比分相等。其关于旧数据缺状态的注释不代表本次快照。`e2e/exciting-matches.spec.js` 已有以网络夹具校验混合数据、进入真实详情的先例。

**备选**　球队页的 `team.stats` 没有逐场纳入依据。排行榜产物缺少逐队排除数、胜平负及异常交手，且排除口径不同。维持两者现状，比较功能用一个纯计算模块从原始记录推导全部指标，无需改动共享排名、比赛详情或赛事文件。

## 4. 数字、横条与交互状态

**决定**　用整数商和余数完成非负比率的四舍五入，文字、长度和判优共用量化值。每项两条等宽轨道，净胜球从中线向左右延伸。没有可用比率时保留空轨和破折号。整组判优开关先于单项方向。具体计算见 [数据模型](data-model.md)。

**依据**　FR-003 至 FR-005 要求显示同值时中性、负数保留方向、切换整组一致。`src/i18n.js` 从 `i18n/{lang}.json` 读取扁平键，最新语言请求生效后更新 `window.__lang` 并发出 `langchange`。`tests/data-contract.test.js` 核对 `public/i18n/zh.json`、`public/i18n/en.json` 键相同。比较会话用稳定代码标识球队，重绘时读取最新译名。主题沿用站点变量。

**备选**　用未舍入浮点数判优会造成显示相等却标优。把队名或排序后的位置当作身份会在切换语言或交换时错配。分别异步更新各栏还会短暂混入旧组合。

## 5. 验证与证据边界

**决定**　统计采用 Vitest 表驱动测试，视图与读数故障用 jsdom 加真实快照读取，跨页、键盘、布局及请求边界用 Playwright。复用锁文件与项目脚本，不引入运行依赖或修改持续集成。对照 V8 报告的 `branchMap` 和 `b` 核对变更分支。详见 [验证指南](quickstart.md)。

**依据**　`package.json`、`vite.config.js` 和 `scripts/run-unit-coverage.mjs` 表明不加筛选的覆盖率命令执行同一套 `vitest run` 并绑定源码及报告摘要。`tests/added-coverage.test.js` 证明已有可执行行审计用例，不能据此认定已实现变更分支审计。`playwright.config.js` 默认预览 `127.0.0.1:4173`，非持续集成环境可能复用已运行服务。

**备选**　全仓覆盖率、行审计通过或历史报告均不能证明本次分支门槛。采用同次采集的原始分支记录，映射不可靠时明确记为未核验。

**证据限制**　主机保护了 `src/store.js`、`src/app.js`、`src/router.js`、`tests/fixtures/follow-dom.js`、`tests/exciting-matches-view.test.js` 和 `scripts/check-added-coverage.mjs` 正文。设计只依赖已核对的调用方和可观察契约。以真实读取和页面重绘测试验证比分异常不会在到达比较前被吞掉，失败时定位最早拒绝点，禁止用模拟业务结果或修改正式快照掩盖问题。计划无待定产品选择，运行效果、覆盖率与浏览器证据留待实施采集。
