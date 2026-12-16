# 积分榜标识设计依据

依据为仓库 2 冻结索引 `4e1049ae821a49a8e3ee36eee068be57542de81aeccb37fdb37ad2086c0c334e`。CodeGraph 定位了 `standingsView` 和 `StandingsGroup`，下列行为已用当前视图源码核对。

| 决定 | 源码依据和理由 | 考虑过的方案 |
| --- | --- | --- |
| 渲染每队时读取 `row.position` | `src/views/group-standings.js` 由 `getStandings()` 取得分组，排名栏直接读取此字段。当前仅将数字 1、2 分到 `qual-line`，其余全部归入 `elim-line`，会混淆第三、第四和待定。改成显式映射，合法名次才写对应类别。 | 按数组下标、显示行号或统计值重算都可能给球队分错类别。同分沿用数据给出的名次。 |
| 将类别留在球队的 `tr` 上 | `StandingsGroup.#sort` 缓存行节点及四项指标，调用 `sortStandings` 后移动原节点。`src/standings-sort.js` 对相等指标保持初始顺序，只处理显示排序。每次收到新数据渲染时重新取名次，排序沿用组件既有生命周期。 | `nth-child` 会在手动排序后改色；另建持久排名缓存会让旧名次残留。 |
| 图例放在 `.table-wrap` 后、小组卡片内 | 视图遍历 A 至 L，缺组或空数组直接跳过。表格关闭后即可加图例，保留原空组行为和十列表格。`src/styles/pages.css` 已有页面专用卡片及排序按钮样式。采用积分榜局部样式及两套主题色值。 | 将说明放进表格会随横向滚动离开视口；浮层需要额外交互。 |
| 使用原有双语词典 | `src/i18n.js` 的 `t` 按扁平键读取词典，切换成功后触发 `langchange`。在 `public/i18n/zh.json`、`public/i18n/en.json` 增加对应条目，复用既有渲染入口。 | 在视图内判断语言会复制词典职责。 |

`src/store.js`、`tests/group-standings-view.test.js`、`e2e/standings-sort.spec.js` 的路径已核实，正文受保护。设计只依赖视图已证实的数据消费和排序契约。实施时先运行现有测试记录基线，再增加具有目标断言的用例。刷新验证用两版测试快照触发真实视图渲染，无需修改赛事数据、数据加载器或引入自动刷新。