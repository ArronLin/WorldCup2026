# 修复记录

已为 `public/data/matches.json` 中经确认的 104 场比赛补录 `status: "finished"`。逐条比较基线证实其余字段和记录顺序一致。

在 `tests/data-contract.test.js` 加入完赛状态断言，在 `e2e/exciting-matches.spec.js` 加入不拦截数据请求的导航回归。保留上一轮的排名及退出导航断言。变更限于三个获准文件，生产变更仅涉及静态数据，新增业务逻辑分支覆盖率门槛不适用。