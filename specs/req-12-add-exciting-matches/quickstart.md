# 精彩比赛验证指南

## 准备

在仓库 2 的实现分支 `req/11-add-exciting-matches` 使用 Node.js 24 或更高版本，按 `package-lock.json` 执行 `npm ci`。首次运行浏览器测试且缺少 Chromium 时执行 `npx playwright install chromium`。本功能无需模型密钥。以下步骤供实施后运行，本次计划未执行测试。

## 从导航走到详情

1. 执行 `npm run dev`，打开终端显示的地址，在网站导航选择「精彩比赛」。检查默认标签、快照说明和原有导航。直接进入 `#/exciting-matches` 应显示同一页面。
2. 通过测试中的本地快照响应提供明确完赛的 3–2、4–0、1–0 三场比赛。两个比赛榜应分别显示 5、4、1 和 4、1、1。将其中一场替换为仅有数字比分、没有完赛依据的旧记录，核对它在四榜均无贡献。在新浏览器上下文中执行，避免沿用旧快照缓存。保留发布的 JSON 原样。
3. 使用至少 12 条有效记录的合成样例，在四榜切换、展开、收起，分别打开比赛、主队、客队和球队榜条目。核对详情身份；返回页面时检查默认状态。英文、主题、各视口和键盘的具体用例以[实施计划](plan.md)为准。
4. 在首次导航前监听请求。在测试上下文中分别模拟 AI 未配置及 AI 端点不可用，保持监听直到两类详情均完成渲染。检查榜单相关 AI 请求数为 0。另用新上下文分别让比赛、球队快照请求失败，核对加载失败文案及正常导航。页面各状态的预期见[交互契约](contracts/rankings-ui.md)。

## 实施时的定向验证

用 `npm test -- tests/exciting-matches-ranking.test.js` 验证真实的资格判断、完整榜单与球队累计。用 `npm test -- tests/exciting-matches-view.test.js` 验证页面状态和链接。用 `npm run test:e2e -- e2e/exciting-matches.spec.js` 验证真实导航、加载失败和跨设备操作。每项可单测的新增行为先运行目标断言，记录预期失败，再实现、复跑及回归。环境或模块加载错误须先修复。样例仅替换数据和外部服务，不替换排行或视图逻辑。

## 全项目交付检查

| 命令 | 判定依据 |
| --- | --- |
| `npm run build` | 赛事数据、词典校验成功，Vite 构建成功并生成 `dist/`。 |
| `npm test` | 全部适用 Vitest 用例实际执行，通过新增断言与已有回归。 |
| `npm run test:e2e` | 在本次构建上运行完整 Playwright 用例，核对具体场景结果和实际跳过项。 |
| `npm run test:coverage` | 取得本次源码对应的 V8 分支位置及命中次数，保留 `coverage/coverage-final.json`、`coverage/source-hashes.json` 和 `coverage/lcov.info`。 |
| `npm run coverage:added -- --base-commit bfe5771ad5eadc4c894ccf9140b2e3710bedf96b --output coverage/exciting-matches-added.json` | 使用冻结 Git 提交和本次源码核对变更范围。项目现有用例 `tests/added-coverage.test.js` 验证了该入口的可执行行口径。 |

分支验收以本次新增或修改的自有业务判断为范围，包括完赛与比分资格、球队引用、统计、同值排序、名次、截断、状态切换、加载与异常展示，以及路由集成新增的条件。将 Git 差异（含新增文件）对应到 V8 `branchMap`，按 `b` 中各分支出口是否实际命中计数。新文件计入全部业务分支；旧文件计入新增或修改判断的各出口。保留文件及位置、命中出口数和出口总数；用两者之比核对 **至少 80%**。纯 CSS、词典值和静态标记无可执行分支，通过浏览器和词典测试验证。无法可靠映射的范围注明原因，覆盖率记为未核验，不能用行数或全仓百分比替代。

分别记录通过、失败、跳过和未执行。浏览器版本扩展建议待批准，本功能无新增最终人工签认项。