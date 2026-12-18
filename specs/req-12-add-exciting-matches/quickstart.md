# 精彩比赛验证指南

## 准备环境

在仓库 2 的实施分支 `req/11-add-exciting-matches` 根目录使用 Node.js 24 或更高版本。以锁文件安装依赖 `npm ci`；若环境尚无 Playwright Chromium，运行 `npx playwright install chromium`。赛事数据使用仓库快照，异常和边界比赛使用测试夹具，无需 AI 凭据。

## 随行为变更执行

1. 先在拟新增的 `tests/exciting-matches-rankings.test.js` 写资格、排序、累计与并列断言，执行 `npm test -- tests/exciting-matches-rankings.test.js`。每组先确认目标行为断言失败，再最小实现并复跑。缺模块、无测试、依赖或语法错误需先解决，再取得业务 Red。
2. 对页面状态、反馈和独立链接使用 `npm test -- tests/exciting-matches-view.test.js`。以有效 2–1 和口径不明的点球场次混合输入，预期比赛榜只有前者、球队榜只累计前者双方各一场，并出现部分数据提示。删除有效场次后，空文案和排除提示须同时出现。
3. 完成页面接入后执行 `npm run test:e2e -- e2e/exciting-matches.spec.js`。以 [页面契约](contracts/rankings-ui.md) 核对实际路由、键盘焦点、语言、主题、国旗回退和各榜独立展开状态。测试在浏览器数据读取边界提供夹具，保留真实导航和渲染；同一排名场景分别在无 AI 配置、AI 服务会失败的条件下运行，监听请求并断言榜单相关 AI 请求为零。
4. 本地查看可运行 `npm run dev`，打开终端给出的地址，用现有导航进入「精彩比赛」。从默认榜展开，再切换至球队榜并返回，比赛榜应保持展开；打开一支球队再返回榜单，应回到默认榜和前 10 条。测试条件和期望名次见 [数据模型](data-model.md)。

## 项目级交付检查

全部行为合入后统一执行一次以下检查。以进程结果、实际被发现的用例及其断言为依据。

```sh
npm run build
npm test
npm run test:e2e
npm run test:coverage
npm run coverage:added -- --base-commit bfe5771ad5eadc4c894ccf9140b2e3710bedf96b --output coverage/exciting-matches-added.json
```

构建须通过静态数据校验和 Vite 打包；完整 Vitest、Playwright 回归须通过。以冻结提交和实施差异界定变更范围，包含新增文件。`tests/added-coverage.test.js` 表明现有 `coverage:added` 验证新增可执行行，应单独查看 `coverage/coverage-final.json` 中 V8 的 `branchMap` 和 `b`。将变更的业务判断映射到对应的分支结果，按文件记录命中结果数和总结果数，含零命中分支。所有纳入文件合计的命中数除以总数须至少 80%，先比较原始分数再展示百分比。不能可靠定位变更分支、缺少文件或缺少分支结果时记录未核验和具体缺口。

覆盖范围含资格判断、累计、并列排序、状态切换、异常渲染及导航中的新增可执行判断。仅纯样式、译文和声明式标记排除，用浏览器及双语词典验证弥补。完整浏览器版本扩展范围仍待批准，本次无新增人工签认项。以上均为待执行步骤。