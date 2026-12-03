# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: follow-teams.storage.spec.js >> all storage denied still starts and allows temporary follows
- Location: e2e\follow-teams.storage.spec.js:16:1

# Error details

```
Error: expect(locator).toContainText(expected) failed

Locator: locator('[role=status]')
Expected substring: "无法保存"
Error: strict mode violation: locator('[role=status]') resolved to 2 elements:
    1) <p role="status" class="follow-notice">无法读取关注记录，可在本次浏览中临时关注。 · 无法保存，刷新后可能丢失。</p> aka getByText('无法读取关注记录，可在本次浏览中临时关注。 · 无法保存，刷新后可能丢失。')
    2) <p role="status" aria-live="polite" aria-atomic="true" id="scheduleDateStatus" class="visually-hidden"></p> aka locator('#scheduleDateStatus')

Call log:
  - Expect "toContainText" with timeout 5000ms
  - waiting for locator('[role=status]')

```

# Page snapshot

```yaml
- generic [ref=e1]:
  - banner [ref=e2]:
    - generic [ref=e3]:
      - link "2026 FIFA World Cup WORLD CUP 2026" [ref=e4] [cursor=pointer]:
        - /url: "#/"
        - img "2026 FIFA World Cup" [ref=e5]
        - generic [ref=e6]: WORLD CUP 2026
      - navigation [ref=e7]:
        - link "首页" [ref=e8] [cursor=pointer]:
          - /url: "#/"
        - link "赛程" [ref=e9] [cursor=pointer]:
          - /url: "#/schedule"
        - link "积分榜" [ref=e10] [cursor=pointer]:
          - /url: "#/groups"
        - link "淘汰赛" [ref=e11] [cursor=pointer]:
          - /url: "#/bracket"
        - link "球队" [ref=e12] [cursor=pointer]:
          - /url: "#/teams"
        - link "历届" [ref=e13] [cursor=pointer]:
          - /url: "#/history"
        - link "奖项" [ref=e14] [cursor=pointer]:
          - /url: "#/awards"
      - textbox "Search" [ref=e16]:
        - /placeholder: 搜索球队、球员、比赛…
      - generic [ref=e17]:
        - button "打开 AI 助手" [ref=e18] [cursor=pointer]
        - button "Toggle theme" [ref=e21] [cursor=pointer]
        - button "Switch language" [ref=e25] [cursor=pointer]:
          - generic [ref=e26]: EN
  - main [ref=e29]:
    - generic [ref=e30]:
      - link "返回" [ref=e31] [cursor=pointer]:
        - /url: "#/teams"
      - generic [ref=e34]:
        - img "ARG" [ref=e35]
        - generic [ref=e36]:
          - heading "阿根廷" [level=2] [ref=e37]
          - paragraph [ref=e38]: "CONMEBOL · 小组 J · 排名 #1"
      - button "取消关注" [active] [pressed] [ref=e40] [cursor=pointer]
      - status [ref=e41]: 无法读取关注记录，可在本次浏览中临时关注。 · 无法保存，刷新后可能丢失。
      - paragraph [ref=e42]: 当前展示静态演示数据，不代表实时赛况或官方信息。
      - heading "数据统计" [level=2] [ref=e43]
      - table [ref=e45]:
        - rowgroup [ref=e46]:
          - row [ref=e47]:
            - columnheader "赛" [ref=e48]
            - columnheader "胜" [ref=e49]
            - columnheader "平" [ref=e50]
            - columnheader "负" [ref=e51]
            - columnheader "得" [ref=e52]
            - columnheader "失" [ref=e53]
            - columnheader "净" [ref=e54]
            - columnheader "分" [ref=e55]
        - rowgroup [ref=e56]:
          - row [ref=e57]:
            - cell "3" [ref=e58]
            - cell "3" [ref=e59]
            - cell "0" [ref=e60]
            - cell "0" [ref=e61]
            - cell "8" [ref=e62]
            - cell "1" [ref=e63]
            - cell "+7" [ref=e64]
            - cell "9" [ref=e65]
      - heading "队内射手" [level=2] [ref=e66]
      - generic [ref=e67]:
        - generic [ref=e68]:
          - generic [ref=e69]:
            - strong [ref=e70]: "1."
            - text: 梅西
          - generic [ref=e71]: "8"
        - generic [ref=e72]:
          - generic [ref=e73]:
            - strong [ref=e74]: "2."
            - text: 劳塔罗·马丁内斯
          - generic [ref=e75]: "3"
        - generic [ref=e76]:
          - generic [ref=e77]:
            - strong [ref=e78]: "3."
            - text: 费尔南德斯
          - generic [ref=e79]: "2"
        - generic [ref=e80]:
          - generic [ref=e81]:
            - strong [ref=e82]: "4."
            - text: 洛塞尔索
          - generic [ref=e83]: "1"
        - generic [ref=e84]:
          - generic [ref=e85]:
            - strong [ref=e86]: "5."
            - text: 利桑德罗·马丁内斯
          - generic [ref=e87]: "1"
        - generic [ref=e88]:
          - generic [ref=e89]:
            - strong [ref=e90]: "6."
            - text: 罗梅罗
          - generic [ref=e91]: "1"
        - generic [ref=e92]:
          - generic [ref=e93]:
            - strong [ref=e94]: "7."
            - text: 麦卡利斯特
          - generic [ref=e95]: "1"
        - generic [ref=e96]:
          - generic [ref=e97]:
            - strong [ref=e98]: "8."
            - text: 阿尔瓦雷斯
          - generic [ref=e99]: "1"
      - heading "比赛" [level=2] [ref=e100]
      - generic [ref=e101]:
        - link "6月16日 小组赛 阿根廷 ARG 3 - 0 ALG 阿尔及利亚 箭头体育场，堪萨斯城 主场" [ref=e102] [cursor=pointer]:
          - generic [ref=e103]:
            - generic [ref=e104]: 6月16日
            - generic [ref=e105]: 小组赛
          - generic [ref=e106]:
            - generic [ref=e107]:
              - generic [ref=e108]: 阿根廷
              - img "ARG" [ref=e109]
            - generic [ref=e110]:
              - generic [ref=e111]: "3"
              - generic [ref=e112]: "-"
              - generic [ref=e113]: "0"
            - generic [ref=e114]:
              - img "ALG" [ref=e115]
              - generic [ref=e116]: 阿尔及利亚
          - generic [ref=e117]:
            - generic [ref=e118]: 箭头体育场，堪萨斯城
            - generic [ref=e119]: 主场
        - link "6月22日 小组赛 阿根廷 ARG 2 - 0 AUT 奥地利 AT&T体育场，阿灵顿 主场" [ref=e120] [cursor=pointer]:
          - generic [ref=e121]:
            - generic [ref=e122]: 6月22日
            - generic [ref=e123]: 小组赛
          - generic [ref=e124]:
            - generic [ref=e125]:
              - generic [ref=e126]: 阿根廷
              - img "ARG" [ref=e127]
            - generic [ref=e128]:
              - generic [ref=e129]: "2"
              - generic [ref=e130]: "-"
              - generic [ref=e131]: "0"
            - generic [ref=e132]:
              - img "AUT" [ref=e133]
              - generic [ref=e134]: 奥地利
          - generic [ref=e135]:
            - generic [ref=e136]: AT&T体育场，阿灵顿
            - generic [ref=e137]: 主场
        - link "6月27日 小组赛 约旦 JOR 1 - 3 ARG 阿根廷 AT&T体育场，阿灵顿 客场" [ref=e138] [cursor=pointer]:
          - generic [ref=e139]:
            - generic [ref=e140]: 6月27日
            - generic [ref=e141]: 小组赛
          - generic [ref=e142]:
            - generic [ref=e143]:
              - generic [ref=e144]: 约旦
              - img "JOR" [ref=e145]
            - generic [ref=e146]:
              - generic [ref=e147]: "1"
              - generic [ref=e148]: "-"
              - generic [ref=e149]: "3"
            - generic [ref=e150]:
              - img "ARG" [ref=e151]
              - generic [ref=e152]: 阿根廷
          - generic [ref=e153]:
            - generic [ref=e154]: AT&T体育场，阿灵顿
            - generic [ref=e155]: 客场
        - link "7月3日 三十二强 阿根廷 ARG 3 - 2 CPV 佛得角 硬石体育场，迈阿密花园 主场" [ref=e156] [cursor=pointer]:
          - generic [ref=e157]:
            - generic [ref=e158]: 7月3日
            - generic [ref=e159]: 三十二强
          - generic [ref=e160]:
            - generic [ref=e161]:
              - generic [ref=e162]: 阿根廷
              - img "ARG" [ref=e163]
            - generic [ref=e164]:
              - generic [ref=e165]: "3"
              - generic [ref=e166]: "-"
              - generic [ref=e167]: "2"
            - generic [ref=e168]:
              - img "CPV" [ref=e169]
              - generic [ref=e170]: 佛得角
          - generic [ref=e171]:
            - generic [ref=e172]: 硬石体育场，迈阿密花园
            - generic [ref=e173]: 主场
        - link "7月7日 十六强 阿根廷 ARG 3 - 2 EGY 埃及 梅赛德斯奔驰体育场，亚特兰大 主场" [ref=e174] [cursor=pointer]:
          - generic [ref=e175]:
            - generic [ref=e176]: 7月7日
            - generic [ref=e177]: 十六强
          - generic [ref=e178]:
            - generic [ref=e179]:
              - generic [ref=e180]: 阿根廷
              - img "ARG" [ref=e181]
            - generic [ref=e182]:
              - generic [ref=e183]: "3"
              - generic [ref=e184]: "-"
              - generic [ref=e185]: "2"
            - generic [ref=e186]:
              - img "EGY" [ref=e187]
              - generic [ref=e188]: 埃及
          - generic [ref=e189]:
            - generic [ref=e190]: 梅赛德斯奔驰体育场，亚特兰大
            - generic [ref=e191]: 主场
        - link "7月11日 四分之一决赛 阿根廷 ARG 3 - 1 SUI 瑞士 箭头体育场，堪萨斯城 主场" [ref=e192] [cursor=pointer]:
          - generic [ref=e193]:
            - generic [ref=e194]: 7月11日
            - generic [ref=e195]: 四分之一决赛
          - generic [ref=e196]:
            - generic [ref=e197]:
              - generic [ref=e198]: 阿根廷
              - img "ARG" [ref=e199]
            - generic [ref=e200]:
              - generic [ref=e201]: "3"
              - generic [ref=e202]: "-"
              - generic [ref=e203]: "1"
            - generic [ref=e204]:
              - img "SUI" [ref=e205]
              - generic [ref=e206]: 瑞士
          - generic [ref=e207]:
            - generic [ref=e208]: 箭头体育场，堪萨斯城
            - generic [ref=e209]: 主场
        - link "7月15日 半决赛 英格兰 ENG 1 - 2 ARG 阿根廷 梅赛德斯奔驰体育场，亚特兰大 客场" [ref=e210] [cursor=pointer]:
          - generic [ref=e211]:
            - generic [ref=e212]: 7月15日
            - generic [ref=e213]: 半决赛
          - generic [ref=e214]:
            - generic [ref=e215]:
              - generic [ref=e216]: 英格兰
              - img "ENG" [ref=e217]
            - generic [ref=e218]:
              - generic [ref=e219]: "1"
              - generic [ref=e220]: "-"
              - generic [ref=e221]: "2"
            - generic [ref=e222]:
              - img "ARG" [ref=e223]
              - generic [ref=e224]: 阿根廷
          - generic [ref=e225]:
            - generic [ref=e226]: 梅赛德斯奔驰体育场，亚特兰大
            - generic [ref=e227]: 客场
        - link "7月19日 决赛 西班牙 ESP 1 - 0 ARG 阿根廷 大都会球场，东拉瑟福德 客场" [ref=e228] [cursor=pointer]:
          - generic [ref=e229]:
            - generic [ref=e230]: 7月19日
            - generic [ref=e231]: 决赛
          - generic [ref=e232]:
            - generic [ref=e233]:
              - generic [ref=e234]: 西班牙
              - img "ESP" [ref=e235]
            - generic [ref=e236]:
              - generic [ref=e237]: "1"
              - generic [ref=e238]: "-"
              - generic [ref=e239]: "0"
            - generic [ref=e240]:
              - img "ARG" [ref=e241]
              - generic [ref=e242]: 阿根廷
          - generic [ref=e243]:
            - generic [ref=e244]: 大都会球场，东拉瑟福德
            - generic [ref=e245]: 客场
  - status [ref=e246]
  - contentinfo [ref=e247]:
    - paragraph [ref=e248]: 2026 FIFA 世界杯 · 数据来源：Wikipedia / football-data.org · 仅供学习参考
  - dialog:
    - generic:
      - generic:
        - heading [level=3]: AI 助手
        - paragraph: 2026世界杯数据问答
      - generic:
        - button
        - button: 清空对话
        - button
    - generic: 你好！我可以查赛果、积分榜、射手榜、红黄牌，也能做统计对比。
    - generic:
      - button: 谁是本届金靴？
      - button: 本届总进球和场均进球
      - button: 哪支球队吃牌最多？
      - button: 西班牙的淘汰赛之路
    - generic:
      - button
      - textbox:
        - /placeholder: 问点什么，比如“金靴是谁？”
      - button: 发送
```

# Test source

```ts
  1  | import {test,expect,team,followButton} from './follow-fixtures.js';
  2  | test('corrupt and denied read records are reported without blocking browsing',async({page})=>{
  3  |  await page.addInitScript(()=>localStorage.setItem('wc2026-followed-teams','{bad'));
  4  |  await team(page,'ARG');await expect(page.locator('[role=status]')).toContainText('关注记录已损坏');await expect(page.locator('#app .match-card').first()).toBeVisible();
  5  | });
  6  | test('follow-key read denial allows a temporary follow; later save recovers',async({page})=>{
  7  |  await page.addInitScript(()=>{const get=Storage.prototype.getItem;Storage.prototype.getItem=function(k){if(k==='wc2026-followed-teams')throw Error('read denied');return get.call(this,k)}});
  8  |  await team(page,'ARG');await expect(page.locator('[role=status]')).toContainText('无法读取');await followButton(page).click();await expect(followButton(page)).toHaveAttribute('aria-pressed','true');await expect(page.locator('[role=status]')).toHaveCount(0);
  9  | });
  10 | test('write failure preserves state across routes; a later save persists the full set',async({page})=>{
  11 |  await page.addInitScript(()=>{const set=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='wc2026-followed-teams'&&!window.allowFollowSave)throw Error('quota');return set.call(this,k,v)}});
  12 |  await team(page,'ARG');await followButton(page).click();await expect(followButton(page)).toHaveAttribute('aria-pressed','true');await expect(page.locator('[role=status]')).toContainText('无法保存');
  13 |  await team(page,'BRA');await expect(page.locator('[role=status]')).toContainText('无法保存');await page.evaluate(()=>window.allowFollowSave=true);await followButton(page).click();await expect(page.locator('[role=status]')).toHaveCount(0);
  14 |  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('wc2026-followed-teams')).teamCodes)).toEqual(['ARG','BRA']);
  15 | });
  16 | test('all storage denied still starts and allows temporary follows',async({page})=>{
> 17 |  await page.addInitScript(()=>Object.defineProperty(window,'localStorage',{get(){throw Error('denied')}}));await team(page,'ARG');await followButton(page).click();await expect(followButton(page)).toHaveAttribute('aria-pressed','true');await expect(page.locator('[role=status]')).toContainText('无法保存');
     |                                                                                                                                                                                                                                                                                        ^ Error: expect(locator).toContainText(expected) failed
  18 | });
  19 | test('503 is an error and a user retry really fetches the data again',async({page})=>{
  20 |  let calls=0;await page.route('**/data/matches.json',route=>++calls===1?route.fulfill({status:503,body:''}):route.continue());
  21 |  await page.goto('/#/team/ARG');await expect(page.getByText('赛事数据加载失败')).toBeVisible();await page.getByRole('button',{name:'重试',exact:true}).click();await expect(followButton(page)).toBeVisible();expect(calls).toBe(2);
  22 | });
  23 | 
```