# 技术背景与研究决定

摘自已批准的[技术方案](plan.md)「技术背景与研究决定」一节。

项目为原生 JavaScript、ES Modules 和 Vite 单页应用，读取静态 JSON。Node.js 24+，依赖按 `package-lock.json` 安装。开发使用 `npm run dev`，单测使用 Vitest，浏览器测试使用 Playwright。`vite.config.js` 配置 V8 覆盖率，`playwright.config.js` 启动 `npm run preview`，因此浏览器验证前须先构建当前源码。规格未规定响应耗时或并发量阈值。

| 决定 | 源码依据与取舍 |
|---|---|
| 在浏览器本地生成单场文件 | `src/views/match-detail.js` 的 `matchDetailView(matchId)` 已使用 `getMatch`、`getTeams`、`L` 和 `translateStadium`。沿用详情的比赛和语言生成 `Blob`，无需新增服务、第三方依赖、日历账户或持久存储。 |
| 分开处理日期有效性与唯一时刻 | 当前 `isValidISODate` 可检查日历日期和闰年。固定偏移直接换算，地区时区使用显式指定 `timeZone` 的 `Intl.DateTimeFormat` 回算。按设备默认时区解释字符串会使相同比赛在不同设备得出不同结果。 |
| 按实际落盘结构声明基线 | 通过 CodeGraph 定位 `validateManifest`、`rebuildBaseline` 后核对冻结源码 `scripts/capture-coverage-baseline.mjs`。`--output` 接收目录，脚本在其下写 `baseline.json` 和 `sources/<生产文件路径>`。CodeGraph 的索引版本未知，索引中的快照副本只作定位线索。 |
| 分开核验新增行与变更分支 | `scripts/run-unit-coverage.mjs` 成功后会写 `coverage/source-hashes.json` 并绑定 `coverage-final.json` 摘要。新增行审计入口以 `package.json` 与既有计划为据。`scripts/check-added-coverage.mjs` 正文受保护，其报告能否直接给出所需分支口径须用实际输出核对。 |
