# 验证赛程页一键重置筛选

## 准备与启动

使用仓库 2 的 `req/4-reset-schedule-filters` 实施工作区、Node.js 24 或更高版本，以及锁文件对应的 npm 依赖。在隔离工作区根目录执行 `npm ci`；缺少浏览器时执行 `npx playwright install chromium`。人工查看可用 `npm run dev`，打开终端显示的本地地址并进入 `/#/schedule`。使用独立浏览器上下文和合成赛事夹具，避免覆盖个人关注记录。

## 单测与覆盖率

1. 修改生产代码前，记录冻结实施起点及生产文件清单。在 `artifacts/reset-schedule-filters/coverage-manifest.json` 保存 `git-tree` 清单，包括 `schemaVersion: 1`、实际 `baseCommit`、脚本规定的 `productionPatterns` 以及各文件相对路径和 LF 规范化 SHA-256。从同一提交的 Git 对象计算摘要。随后执行 `npm run coverage:baseline -- --manifest artifacts/reset-schedule-filters/coverage-manifest.json --output artifacts/reset-schedule-filters/baseline`；检查 `baseline/baseline.json` 和 `baseline/sources/` 齐全。将该准备步骤归入首个行为任务。
2. 在计划指定的新测试文件写首个判定用例。运行 `npm test -- tests/schedule-reset.test.js`，记录被发现的用例、真实断言失败、命令及退出码。可先接通空行为入口以便收集测试。按相同步骤覆盖重置、独立清除、渲染与输入同步，再最小实现、复跑并回归。保留每组实际 Red 和 Green 输出。
3. 运行 `npm test`、`npm run test:coverage`。依据冻结基线与实际生产差异，将 `coverage/coverage-final.json` 中可定位的分支出口映射至新增或修改的自有业务逻辑，逐项记录位置、命中及归属；核对未导入的新增代码也进入分母。审计脚本的实际参数在实施时核对后使用。以命中出口数除以纳入出口总数，记录分子、分母和排除理由。门槛为 80%；映射不可靠时记为未核验。

## 浏览器验收

1. 运行 `npm run build`，再执行 `npm run test:e2e -- e2e/schedule-reset.spec.js --output=artifacts/reset-schedule-filters/browser`。每个组合使用独立上下文，测试标题含计划中的对应 V 编号。触控使用 `hasTouch` 上下文及 `tap`，键盘从邻近控件用 Tab 到达按钮，检查可见焦点再按键。
2. 在固定多组赛事数据上，先按语言记录分组、有序卡片 ID、显示场次数及关注名单。通过真实控件设置阶段、关注和日期，再输入无效草稿、提交产生错误。先证明页面已偏离基准，再按指定输入方式激活一次。等待异步卡片提交，按[界面契约](contracts/schedule-reset.md)比对所有字段和完整基准。测试同时观察 URL 和页面生命周期，排除刷新或导航造成的假通过。
3. 对单条件、无关注、仅草稿、残留错误、零匹配、成功空数据和加载失败分别构造独立场景。单测用真实状态转换覆盖仅残留错误等 UI 难以单独构造的状态。禁用场景用实际鼠标或触点坐标及键盘导航验证不可激活，同时观察动作调用次数、焦点及页面状态；避免用会预先拒绝禁用控件的定位器操作充当断言。
4. 在独立上下文分别移除 AI 配置、将测试 AI 服务配置为明确失败。对故障替身先独立确认响应失败。进入赛程、浏览数据和重置期间观察网络请求，断言重置产生的 AI 代理及外部模型请求数均为零。比较同一赛事基准、来源说明、语言与主题；全程使用测试配置。
5. 回归 `npm run test:e2e -- e2e/schedule-date-range.spec.js e2e/follow-teams.schedule.spec.js --output=artifacts/reset-schedule-filters/regression`，按需执行完整 `npm run test:e2e -- --output=artifacts/reset-schedule-filters/full-regression`。记录实际浏览器、用例名、状态和证据位置。触控模拟须标明环境。若既有约定要求真机或可见焦点的人工核验，关联同一交付任务，由授权 QA 记录设备、版本、操作、日期、结果和证据；签认前保持待验收。

本指南列出实施阶段的验证方法。本计划阶段尚未运行上述命令或取得人工签认。