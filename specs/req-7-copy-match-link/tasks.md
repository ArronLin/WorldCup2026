# 复制比赛链接 · 实施任务

依据 [规格](spec.md)、[实施计划](plan.md)、[分享契约](contracts/match-sharing.md) 和[验证指南](quickstart.md)。下列验收均待执行。验证编号沿用计划；`protect` 行标明须在相应改动中保留的既有行为。

## 准备与公共前提

本功能沿用现有路由、词典与测试工具。Node.js、锁文件安装和现状测试随 T001 执行，浏览器准备随 T002 执行。每组可单测改动先运行新增断言，核实失败原因，再实现并复跑。已有行为先记录基线。

## 用户故事 1 · 分享当前比赛的直达链接（P1）

独立验收时从 A 复制链接，在新标签页打开；经「下一场」进入 B，再用无历史记录的浏览器上下文打开实际复制值，逐次比对比赛编号与对阵。

- [x] T001 [US1] 在 `src/views/match-detail.js` 和 `src/features/copy-match-info.js` 接入有效比赛的链接按钮，在 `tests/copy-match-info-view.test.js` 验证点击时生成完整网址
  **验证步骤** <!-- specflow:detail -->
  > 验证一次点击写入当前部署下的正确网址、兑现前后反馈及无效详情；保留现状、目标断言失败和实现后复跑的命令输出。
  > 1. 在绑定的 req/6-copy-match-link 工作区核对 node --version（24+）、package.json 与 package-lock.json，使用 npm ci 准备锁定依赖。运行 npm test -- tests/copy-match-info-view.test.js tests/match-detail-navigation.test.js 记录基线。
  > 2. 先在真实 matchDetailView 和文档点击委托上增加用例，按摘要和链接的专属选择器分别取控件。使用含端口、部署子路径与查询串的地址，独立给出预期绝对网址；触发真实按钮，控制剪贴板 Promise，核对一次写入、传入文本、兑现前无成功、兑现后仅链接成功。对不存在的比赛核对原返回入口仍在且无链接操作。运行同一定向命令并记录缺失行为的断言失败。
  > 3. 在有效详情内加入原生链接按钮与独立状态区，从匹配的详情片段构造 URL，移除查询串。使用中英文词典的按钮和成功文案。复跑上述两个测试文件，核对已有摘要选择器、导航数量、位置、目标和无效详情行为。记录具名测试、退出码及实际结果。
> [V001] AC1 / FR-002　在有端口及部署子路径的有效比赛 A 点击一次，只写入一次包含正确站点、路径及 A 片段的完整网址，移除无关查询串；写入兑现前没有成功提示，兑现后仅链接成功。
> [V029] AC16 / FR-003　无有效比赛时显示既有未找到页面，无比赛链接按钮或可误用的网址。
> [protect] {"behavior":"无效比赛仍可返回赛程","source":"src/views/match-detail.js","test":"tests/match-detail-navigation.test.js","case":"不存在比赛仍显示返回链接"}
> [protect] {"behavior":"有效详情保留唯一返回赛程入口","source":"src/views/match-detail.js","test":"tests/match-detail-navigation.test.js","case":"同时显示上一场和下一场时，返回赛程链接仍然唯一"}
> [protect] {"behavior":"跨阶段、缺号比赛可按编号相邻跳转","source":"src/views/match-detail.js","test":"tests/match-detail-navigation.test.js","case":"[V001] 无序缺号与跨阶段"}
> [protect] {"behavior":"跨位数按数值取相邻比赛","source":"src/views/match-detail.js","test":"tests/match-detail-navigation.test.js","case":"[V002] 跨位数编号"}
> [protect] {"behavior":"比赛时间逆序时保持编号顺序","source":"src/views/match-detail.js","test":"tests/match-detail-navigation.test.js","case":"[V005] 时间逆序仍按编号"}
> [protect] {"behavior":"逐场导航与赛事快照一致","source":"src/views/match-detail.js","test":"tests/match-detail-navigation.test.js","case":"[V006] 完整快照独立排序逐场核对"}
> [protect] {"behavior":"首场只显示下一场","source":"src/views/match-detail.js","test":"tests/match-detail-navigation.test.js","case":"[V009] 首场仅下一场"}
> [protect] {"behavior":"末场只显示上一场","source":"src/views/match-detail.js","test":"tests/match-detail-navigation.test.js","case":"[V010] 末场仅上一场"}
> [protect] {"behavior":"单场保留详情且无相邻导航","source":"src/views/match-detail.js","test":"tests/match-detail-navigation.test.js","case":"[V011] 单场无导航容器且保留详情"}
> [protect] {"behavior":"详情页显示当前语言的演示快照说明","source":"src/views/match-detail.js","test":"tests/copy-match-info-view.test.js","case":"详情快照说明可见 %s"}

实现依据为 `data-model.md` 的 `当前详情.已从快照找到的比赛`、`当前详情.规范详情片段`、`比赛链接.当前部署地址与当前详情片段组合的绝对网址`。两个词典补齐本任务使用的按钮及成功文案。保留原摘要选择器，把单测中宽泛的状态区定位改为操作专属定位。

- [x] T002 [US1] 在 `e2e/copy-match-link.spec.js` 验证新标签页、独立会话及两种 AI 环境下的比赛直达
  **验证步骤** <!-- specflow:detail -->
  > 在新标签页和全新会话直接打开真实剪贴板值；记录比赛 ID、对阵、快照提示及 AI 请求观察结果。
  > 1. 使用 T001 的锁定依赖、localhost 安全上下文及 Chromium，缺少浏览器时按 quickstart.md 安装 npx playwright install chromium。用 npm run build 生成当前 dist/，确认数据、词典校验及构建成功。确认 4173 可用于本次预览，设置 CI=1，由现有 playwright.config.js 启动当前构建。
  > 2. 在 e2e/copy-match-link.spec.js 从实际入口进入快照中有下一场的 A，给发送方测试上下文剪贴板读写权限。点击并读取实际复制值，在新标签页打开，按静态快照独立比对 ID 和双方队名。通过下一场进入 B 后重复，断言两次网址不同。使用无发送方存储、无历史记录的新上下文打开复制值，断言直接到达相同比赛。
  > 3. 分别建立未配置 AI、AI 接口在本地拦截返回故障的上下文，重复浏览、复制和独立打开。检查快照提示实际可见、监听分享过程的 AI 请求数为零。测试不使用密钥或外部模型。
  > 4. 运行 npm run test:e2e -- e2e/copy-match-link.spec.js e2e/copy-match-info.spec.js e2e/match-detail-navigation.spec.js --output=artifacts/copy-match-link/recipient-browser 。记录用例名、运行环境、退出码及任何失败上下文；核对无静默跳过。
> [V002] AC2 / FR-002　在新标签页打开从 A 实际复制的网址，直接显示 A 的 ID 和对阵。
> [V003] AC3 / FR-003　从 A 点「下一场」到 B 后复制并打开，网址与 A 不同，显示 B 的 ID 和对阵。
> [V004] AC4 / FR-002　在没有发送者历史及本地存储的新浏览器上下文打开复制值，直接显示相同比赛。
> [V030] AC17 / FR-008　AI 未配置时浏览详情、复制并独立打开同一比赛，页面可见赛事快照说明，分享不发起 AI 请求。
> [V031] AC17 / FR-008　AI 服务设为故障时浏览详情、复制并独立打开同一比赛，页面可见赛事快照说明，分享不依赖服务恢复。

已定位 `e2e/copy-match-info.spec.js` 和 `e2e/match-detail-navigation.spec.js`，正文受保护；保留这两个文件并运行既有用例。新增接收方用例从真实点击所得的剪贴板值导航。

## 用户故事 2 · 分别复制摘要与网址（P2）

独立验收时分别按两个顺序完成写入，再让两个请求交错返回。核对实际写入、各自反馈、重复点击次数与重试结果。

- [x] T003 [US2] 在 `src/features/copy-match-info.js` 隔离两个按钮的写入与反馈，在 `tests/copy-match-info-view.test.js` 覆盖重入、重试与交错完成
  **验证步骤** <!-- specflow:detail -->
  > 用可控写入分别核对两种顺序、交错兑现、重复触发和成功失败后的重试；保存真实失败断言与复测结果。
  > 1. 使用已安装依赖，先跑 npm test -- tests/copy-match-info-view.test.js 。修改测试矩阵，仅将 repeat 的旧期望替换为同一按钮在途一次写入，保留 match、language、leave 和原摘要用例。渲染比赛详情，由 `initCopyMatchInfo` 注册 `document` 点击监听，分别定位两个按钮及各自的状态区和回退控件，只隔离外部剪贴板。V009 先点击摘要按钮，V010 先点击链接按钮。每例让首次 `writeText` 保持待决，断言原按钮已禁用、写入次数为 1。在 `document` 注册冒泡观察监听后，从原按钮执行 `button.dispatchEvent(new MouseEvent('click', { bubbles: true }))`。断言观察监听收到此次点击且 `event.target === button`，写入次数仍为 1。再点击另一个空闲按钮，断言写入次数增至 2，并逐字核对第二次写入值为该按钮对应的当前网址或摘要。
  > 2. 在两个逐次完成顺序下验证每次文本及最终内容；在两种一成功一失败组合下验证原成功提示保留、失败方只显示自己的回退值。两个按钮分别测试未决期间原生禁用、从事件委托再次触发仍只有一次写入、另一个按钮可用；分别覆盖成功后失败、失败后成功，核对解锁、清理旧提示及回退值。
  > 3. 为两种点击顺序分别反向兑现请求；另外将模拟剪贴板实际成功写入时点与 Promise 兑现时点分开，核对实际最终内容、各自反馈和总写入次数。运行同一命令，记录目标断言失败后实施同步在途守卫、按操作独立清理和恢复；失败保留点击时文本。复跑同一文件及 npm test -- tests/match-detail-navigation.test.js ，记录各组合及既有摘要失败回退结果。
> [V005] AC5 / FR-004　先完成摘要、再完成链接，两次内容分别为现有摘要和当前网址，各自显示成功，最终剪贴板为网址。
> [V006] AC6 / FR-004　先完成链接、再完成摘要，两次内容分别为当前网址和现有摘要，各自显示成功，最终剪贴板为摘要。
> [V007] AC7 / FR-004　摘要成功、链接失败，仅链接出现手动复制网址，摘要成功反馈保留。
> [V008] AC7 / FR-004　链接成功、摘要失败，仅摘要出现手动复制摘要，链接成功反馈保留。
> [V009] AC8 / FR-004　摘要待决时重复触发摘要，只发起一次摘要写入；空闲的链接按钮仍可写入并独立显示结果。
> [V010] AC8 / FR-004　链接待决时重复触发链接，只发起一次链接写入；空闲的摘要按钮仍可写入并独立显示结果。
> [V011] AC9 / FR-004　摘要成功后恢复可用，再次点击发起新写入；若重试失败，摘要的旧成功提示消失。
> [V012] AC9 / FR-004　摘要失败后恢复可用，再次点击能成功，先前回退文本清空。
> [V013] AC9 / FR-004　链接成功后恢复可用，再次点击发起新写入；若重试失败，旧成功提示消失并显示本次网址。
> [V014] AC9 / FR-004　链接失败后恢复可用，再次点击能成功，先前回退网址清空。
> [V015] AC10 / FR-004　先点击摘要再点击链接，链接先完成、摘要后完成；两个反馈均归属正确，最终内容等于最后实际成功写入值。另控制兑现顺序与实际写入顺序不同，断言反馈不会重新写入剪贴板。
> [V016] AC10 / FR-004　先点击链接再点击摘要，摘要先完成、链接后完成；各自反馈独立，最终剪贴板等于最后实际成功写入值。
> [protect] {"behavior":"摘要取自点击时的可见字段并在写入兑现后提示成功","source":"src/features/copy-match-info.js","test":"tests/copy-match-info-view.test.js","case":"同步发起唯一写入，在兑现后才显示成功"}
> [protect] {"behavior":"缺少日期和场馆时仍能复制对阵，换场后取新场内容","source":"src/features/copy-match-info.js","test":"tests/copy-match-info-view.test.js","case":"只有队名时也能复制，切换详情后使用另一场内容"}
> [protect] {"behavior":"摘要写入失败时保留可选择的只读文本","source":"src/features/copy-match-info.js","test":"tests/copy-match-info-view.test.js","case":"失败回退 %s"}
> [protect] {"behavior":"失败回退保留点击时的原始摘要和特殊字符","source":"src/features/copy-match-info.js","test":"tests/copy-match-info-view.test.js","case":"等待中字段改变仍回退原始纯文本"}

按 `data-model.md` 的 `单次复制.所属详情实例`、`单次复制.操作种类`、`单次复制.本次写入文本`、`单次复制.操作身份`、`操作反馈.空闲、进行中、成功或失败`、`操作反馈.失败时附本次可供选择的文本` 实现。只替换旧回调矩阵中与 AC8 冲突的 `repeat` 分支，保留其余场景。

## 用户故事 3 · 双语反馈与手动复制（P2）

独立验收时在中英文界面分别拒绝写入或移除剪贴板接口，选中完整网址；在 A 有反馈或写入待决时切换至 B，核对两个按钮的状态及新网址。

- [x] T004 [US3] 在 `public/i18n/zh.json`、`public/i18n/en.json`、`src/views/match-detail.js` 和 `src/features/copy-match-info.js` 完成双语回退及详情失效处理
  **验证步骤** <!-- specflow:detail -->
  > T004 执行者按步骤 2、3 逐例记录双语四例的结果：全程无额外权限请求或授权提示，显示本地化手动说明、无成功提示，选区全文等于当前比赛完整网址，换场后旧回调隔离检查通过。
  > 1. 用已安装依赖在 tests/copy-match-info-view.test.js 先写具名断言，运行 npm test -- tests/copy-match-info-view.test.js tests/match-detail-navigation.test.js 。记录新增缺失行为的失败；已满足的组合保留为通过的回归。真实词典驱动中文→英文→中文，每次验证两个操作名称、链接成功、失败说明及目标相同。
  > 2. 分别模拟接口缺失、异步拒绝，并覆盖同步异常。将 AC12 分为四个具名用例：V019 中文拒绝、V020 中文缺少接口、V021 英文拒绝、V022 英文缺少接口。每例均断言当前语言的手动说明可见、无成功提示、只读网址框有本地化可访问名称。每例均执行步骤 3 的全过程授权检查与选区全文比较。保留摘要原有手动文本。在 A 同时有摘要成功和链接回退时前往 B，验证两套状态与值清空；分别控制旧摘要、旧链接在切换后成功和失败，检查 B 的反馈及在途锁不受影响。保留离页、语言重绘和 A→B→A 的原实例失效断言。
  > 3. 实施后复跑同一定向单测。使用已有 Chromium 和独立 localhost 上下文，运行 npm run build，再在 CI=1、4173 空闲时运行 npm run test:e2e -- e2e/copy-match-link.spec.js --output=artifacts/copy-match-link/fallback-browser 。在 `e2e/copy-match-link.spec.js` 为上述四例各创建一个未授予剪贴板权限的独立浏览器上下文。首次点击前开始监听并累计额外权限请求及页面授权提示，持续至聚焦只读框并全选网址，期间不授予权限。任何请求或提示一经出现即判该例失败，即使随后消失。每例读取 `input.value.slice(input.selectionStart, input.selectionEnd)`，与按部署地址和当前比赛 ID 独立确定的预期完整网址逐字比较。逐例记录权限请求数、提示出现次数、实际选区、预期网址及断言结果。通过实际按钮另验换场清理、同场切换语言及两种顺序的摘要/网址写入。保存具名用例、退出码及失败上下文。
> [V017] AC11 / FR-001、FR-007　中文详情同时显示「复制对阵信息」「复制比赛链接」，链接成功提示使用中文并归属链接按钮。
> [V018] AC11 / FR-001、FR-007　英文详情同时显示 `Copy match info`、`Copy match link`，链接成功提示使用英文并归属链接按钮。
> [V019] AC12 / FR-005　中文、写入被拒绝：无成功提示，中文手动说明可见，完整当前网址可全选复制。
> [V020] AC12 / FR-005　中文、无剪贴板接口：无成功提示，中文手动说明可见，完整当前网址可全选复制。
> [V021] AC12 / FR-005　英文、写入被拒绝：无成功提示，英文手动说明可见，完整当前网址可全选复制。
> [V022] AC12 / FR-005　英文、无剪贴板接口：无成功提示，英文手动说明可见，完整当前网址可全选复制。
> [V023] AC13 / FR-006　A 的摘要成功且链接回退网址可见，通过下一场进入 B；两套提示及回退值清空，B 只复制 B 的网址。
> [V024] AC14 / FR-006　A 的摘要延迟成功，切至 B 后旧回调不能显示成功或改变 B 的操作状态。
> [V025] AC14 / FR-006　A 的摘要延迟失败，切至 B 后旧回调不能显示失败或回退摘要。
> [V026] AC14 / FR-006　A 的链接延迟成功，切至 B 后旧回调不能显示成功或解锁 B 的在途按钮。
> [V027] AC14 / FR-006　A 的链接延迟失败，切至 B 后旧回调不能显示失败或 A 的网址。
> [V028] AC15 / FR-007　同场从中文切换英文再切回中文，每次核对按钮、成功及手动复制说明随语言变化，取得的网址始终指向同一比赛。
> [protect] {"behavior":"摘要中英文切换、缺译队名回退和场馆本地化","source":"src/features/copy-match-info.js","test":"tests/copy-match-info-view.test.js","case":"真实词典双向切换、缺译回退与分享文本"}
> [protect] {"behavior":"切场、换语言、离页清空摘要回退并阻止旧按钮写入","source":"src/features/copy-match-info.js","test":"tests/copy-match-info-view.test.js","case":"切换 %s 即时清除并阻止旧节点写入"}
> [protect] {"behavior":"导航、换语言和离页后的旧回调无法覆盖新实例","source":"src/features/copy-match-info.js","test":"tests/copy-match-info-view.test.js","case":"隔离旧回调 %s %s %s"}
> [protect] {"behavior":"离开原详情即清空成功状态","source":"src/features/copy-match-info.js","test":"tests/copy-match-info-view.test.js","case":"成功反馈切换 %s 即时清除"}
> [protect] {"behavior":"回到原片段或原语言仍不能复活旧实例","source":"src/features/copy-match-info.js","test":"tests/copy-match-info-view.test.js","case":"重绘前旧回调 %s %s 不复活"}
> [protect] {"behavior":"中文上一场对阵名称与目标详情一致","source":"src/views/match-detail.js","test":"tests/match-detail-navigation.test.js","case":"[V012] zh previous"}
> [protect] {"behavior":"中文下一场对阵名称与目标详情一致","source":"src/views/match-detail.js","test":"tests/match-detail-navigation.test.js","case":"[V013] zh next"}
> [protect] {"behavior":"英文上一场对阵名称与目标详情一致","source":"src/views/match-detail.js","test":"tests/match-detail-navigation.test.js","case":"[V014] en previous"}
> [protect] {"behavior":"英文下一场对阵名称与目标详情一致","source":"src/views/match-detail.js","test":"tests/match-detail-navigation.test.js","case":"[V015] en next"}
> [protect] {"behavior":"中文待定席位与快照说明可辨认","source":"src/views/match-detail.js","test":"tests/match-detail-navigation.test.js","case":"[V018] zh undecided position and snapshot"}
> [protect] {"behavior":"英文待定席位与快照说明可辨认","source":"src/views/match-detail.js","test":"tests/match-detail-navigation.test.js","case":"[V019] en undecided position and snapshot"}

补充 `tests/copy-match-info-view.test.js` 与 `e2e/copy-match-link.spec.js`。按 `data-model.md` 的 `当前详情.语言`、`当前详情.详情根节点实例` 限制异步回写；在原实例失效时清理两个操作。

## 综合回归与覆盖率

- [x] T005 按 `quickstart.md` 执行完整单测、构建和浏览器回归，用 `coverage/coverage-final.json` 核验本次变更的业务分支覆盖率
  **验证步骤** <!-- specflow:detail -->
  > 执行全量单测、构建和浏览器回归，逐项核对业务变更的分支出口，记录实际命中数、分母与验收缺口。
  > 1. 在各故事完成的同一工作区使用已安装依赖和 Chromium。运行 npm test 和 npm run build，核对数据、两套词典、单元测试及构建结果。设置 CI=1 且确保 4173 空闲，执行 npm run test:e2e -- --output=artifacts/copy-match-link/regression-browser 。保存宿主执行记录中的命令、退出码、具名用例、失败和跳过原因。
  > 2. 运行 npm run test:coverage，核对 coverage/ 下实际生成的 coverage-final.json、source-hashes.json 及配置的报告。按 quickstart.md 的冻结 Git 基线对照 git diff 与新增文件，逐项将变更的链接构造、写入分派、重入守卫、回退和上下文失效分支映射到 branchMap 和 b。对每个文件记录位置、命中出口及纳入出口，合计分子除以分母应至少 80%。仅排除静态标记及词典文案，并关联真实双语行为用例。
  > 3. 按计划逐项核对验收情形及各任务的既有行为保护。缺少可靠分支映射时记为未核验并说明原因；失败和跳过分别记录。通过宿主的任务清单检查核对范围与状态，保留待修复项。

## 依赖与交付顺序

T001 → T002 → T003 → T004 → T005。用户故事 1 共 2 项，故事 2、3 各 1 项，综合验收 1 项，共 5 项。T001、T002 构成首个可独立演示的范围。各故事的只读断言可由工具并发运行；交付任务共享源码、测试环境或构建输出，按顺序执行。所有任务使用连续编号、复选框及具体路径；故事任务均带故事标记。

## Phase 1: Convergence

新增 1 项待实施任务，追溯至 FR-003，关联 T001、T003、T004。沿用 T001–T005 的既有执行回执，修复后重新核对受影响的复制、导航和分支覆盖率。前置依赖为已完成的复制入口及上下文失效处理（T001、T004）。

- [x] T006 [US1] [实现] 在 `src/features/copy-match-info.js` 修复带前导零的有效比赛详情地址上的复制操作，保持规范分享网址和旧详情失效行为（FR-003，partial）
  **验证步骤** <!-- specflow:detail -->
  > T006 执行者按步骤 2–6 核验两种入口的链接与摘要复制、V033 换场隔离及 A→B→A 两条旧回调用例逐例通过。修复后构建、定向及全量浏览器回归须通过，实读 A、B 网址分别直达正确编号和对阵，变更分支覆盖率至少 80%。
  > 1. 在承接前置实现的工作区使用 Node.js 24+ 和已安装的锁定依赖。核对 src/app.js、src/store.js 的路由与比赛查找规则，以及 src/views/match-detail.js 生成的规范片段。运行 npm test -- tests/copy-match-info-view.test.js tests/match-detail-navigation.test.js --reporter=verbose 记录基线。
  > 2. 在 tests/copy-match-info-view.test.js 分别以 #/match/01、#/match/01/ 打开第 1 场，触发真实按钮和点击处理器。仅控制外部剪贴板，逐次断言链接恰好写入一次、值等于部署地址加 #/match/1，摘要恰好写入一次且与页面摘要一致。核对两个独立状态区仅在各自写入成功后提示成功。另让旧详情的复制保持待决，通过下一场进入 B，再完成旧请求，核对 B 没有旧提示或回退网址，再次复制得到 B 的完整网址。先复跑定向命令，记录预期一次写入、实际零次的业务断言失败。
  > 3. 在 src/features/copy-match-info.js 最小修正有效比赛的上下文匹配，沿用详情生成的规范分享片段及现有节点、语言和失效检查。复跑步骤 1 的定向命令，记录新增用例与既有复制、无效详情及导航用例的实际结果和退出码。从 `--reporter=verbose` 输出分别记录「重绘前旧回调 match resolve 不复活」和「重绘前旧回调 match reject 不复活」的完整标题及结果。核对 A→B→A 后点击旧 A 节点不会增加写入次数，旧请求成功时不会恢复成功提示，失败时不会恢复失败提示或回退文本。两例分别须通过，缺失、跳过或失败均记录为缺口。V033 单独核对 A→B。
  > 4. 运行 npm run test:coverage。按 quickstart.md 的基线核对实际源码变更，将 coverage/coverage-final.json 的 branchMap 和 b 映射到变更的自有业务分支，记录位置、命中出口数、纳入出口数和比例，核对至少 80%。无法可靠映射时记录未核验及原因。
  > 5. 用修复后的源码执行 `npm run build`，确认生成本次 `dist/`。使用已安装的 Chromium，确认 4173 端口空闲，设置 `CI=1`，由 Playwright 启动本次构建。先运行 `npm run test:e2e -- e2e/copy-match-link.spec.js --output=artifacts/copy-match-link/t006-browser/targeted`，再运行 `npm run test:e2e -- --output=artifacts/copy-match-link/t006-browser/full`。分别记录构建、定向及全量运行的退出码和浏览器用例结果。
  > 6. 在本次构建上用允许读写剪贴板的发送页从 `#/match/01` 进入 A，点击链接按钮，读取系统剪贴板，在接收方新标签页打开实读网址。回到发送页点击「下一场」进入 B，重复复制、读取和打开。断言两个实读网址不同，并分别用赛事快照核对接收页显示的比赛编号及双方队名。将两个实读网址、各自预期与实见编号和队名、断言结果及命令退出码记入 T006 本次浏览器回执。如果既有套件未从前导零入口执行此路径，使用同一构建和 Playwright 另行执行并留证。AC3 以此次接收方直达结果验收。V033 验证旧回调隔离及新网址。T002、T004、T005 的浏览器回执仅对应各自当时的构建。
> [V032] FR-003　从 `#/match/01` 或 `#/match/01/` 打开第 1 场，点击链接按钮恰好写入一次包含 `#/match/1` 的当前部署完整网址，并显示链接成功反馈。点击摘要按钮写入该场既有格式的摘要，并显示独立的成功反馈。
> [V033] FR-003、FR-006　从带前导零的比赛详情发起复制并保持待决，切至另一场后兑现旧写入。新详情不出现旧反馈或旧网址，再次复制得到新比赛的完整网址。
> [protect] {"behavior":"A→B→A 后，旧 A 写入成功也不能恢复成功提示或再次发起写入","source":"src/features/copy-match-info.js","test":"tests/copy-match-info-view.test.js","case":"重绘前旧回调 match resolve 不复活"}
> [protect] {"behavior":"A→B→A 后，旧 A 写入失败也不能恢复失败提示、回退文本或再次发起写入","source":"src/features/copy-match-info.js","test":"tests/copy-match-info-view.test.js","case":"重绘前旧回调 match reject 不复活"}
