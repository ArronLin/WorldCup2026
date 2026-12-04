# 单场比赛 `.ics` 文件契约

摘自已批准的[技术方案](../plan.md)「单场比赛 `.ics` 文件契约」一节。

| 项目 | 约定 |
|---|---|
| 用户操作 | 文件名 `worldcup-2026-match-<id>.ics`。实际下载 `Blob.type` 为 `text/calendar;charset=utf-8`。每次点击只处理当前挂载的比赛及当前语言。 |
| 容器 | 恰好一对 `BEGIN:VCALENDAR`、`END:VCALENDAR`。容器中 `VERSION:2.0`、`PRODID:-//WorldCup2026//Match Calendar//EN`、`CALSCALE:GREGORIAN` 各一次。 |
| 事件 | 恰有一个完整 `VEVENT`。`UID`、`DTSTAMP`、`DTSTART`、`SUMMARY`、`LOCATION`、`DESCRIPTION` 各一次。省略 `DTEND`、`DURATION` 和 `VALARM`。 |
| 标识与内容 | 同一比赛跨语言、重复下载及改期沿用同一 UID，不同比赛 UID 不同。生成时刻和开球时刻均用 UTC 基本格式。标题沿用双方名称或已有占位名，场馆未知时写「场馆待定」或「Venue TBD」，描述用当前语言说明演示快照性质。 |
| 字节 | UTF-8 编码，每个物理行含末行以 CRLF 结束。反斜杠、逗号、分号和换行按日历文本规则转义，再按字符边界折行。每行最多 75 个 UTF-8 字节，含续行起始空格，不计 CRLF。 |
| 失败和重试 | 受阻时显示原因。文件生成和下载发起分别捕获故障，释放已创建的对象 URL、移除临时节点，保留详情与重试入口。发起下载、取消下载或取消导入都不会显示已加入日历。旧文件保持下载时的内容。 |
