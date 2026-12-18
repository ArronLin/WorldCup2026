# 精彩比赛页面交互契约

## 入口与四榜

现有导航增加「精彩比赛」链接，地址为 `#/exciting-matches`。直达地址和从导航进入均打开比赛总进球榜。页面标题、标签、快照说明、名次、单位、展开控件及各种状态均随站点语言更新。

| 中文标签（显示顺序） | 英文标签 | 条目与指标 |
| --- | --- | --- |
| 进球最多的比赛 | Highest-scoring matches | 比赛，展示总进球 |
| 比分差距最大的比赛 | Matches with the largest goal difference | 比赛，展示比分差 |
| 进球最多的球队 | Teams with the most goals scored | 球队，展示累计进球和完赛场次 |
| 失球最少的球队 | Teams with the fewest goals conceded | 球队，展示累计失球和完赛场次 |

比赛行显示可读名次、对应奖牌、双方国旗与独立队名链接、正式比分、日期、阶段、指标和比赛详情链接。球队行显示可读名次、对应奖牌、国旗、队名链接、指标和场次。链接指向 `#/match/{id}` 和 `#/team/{code}`，同一行的比赛链接与两个队名链接互为兄弟元素。国旗使用本地资源；失败时隐藏失效图像，队名与链接仍可访问。

## 控件与布局

四个榜单选择器沿用网站的原生按钮组，活动按钮有可见选中样式并报告 `aria-pressed`。Tab 可依次到达按钮及链接，Enter 或空格激活按钮，Enter 打开链接。展开按钮报告 `aria-expanded`，展开收起后焦点留在按钮上。切换榜单后焦点留在所选按钮上，重绘时不把键盘焦点丢到页面起点。

每榜显示上限和名次来自 [数据模型](../data-model.md)。总数超过 10 条才显示「展开全部 / Show all」或「收起 / Show less」。标签可换行，比赛信息和操作区在窄屏分行，长英文队名可折行。320 像素及以上视口均可读取比分和操作入口。深浅主题沿用站点变量，活动态、文字名次及键盘焦点均可识别。

## 页面反馈

| 情形 | 中文文案 | 英文文案 |
| --- | --- | --- |
| 页面数据说明 | 赛事数据快照，非实时赛果 | Tournament data snapshot, not live results |
| 读取成功且无有效比赛 | 暂无已结束比赛数据 | No completed match data available |
| 有比赛因资料不完整而排除 | 部分比赛数据不完整，未计入排名 | Some matches have incomplete data and were excluded from the rankings |
| 读取失败 | 排行榜暂时无法加载 | Rankings are temporarily unavailable |

部分排除时继续展示全部有效排名；全部排除时提示与空状态同时出现。加载失败时仍可使用站点导航。页面浏览、切榜、展开及打开详情无需 AI，榜单不产生 AI 请求或凭据存取。