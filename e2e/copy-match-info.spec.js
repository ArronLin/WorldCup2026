import { test, expect } from '@playwright/test';

test.beforeEach(async ({page}) => { await page.addInitScript(() => localStorage.setItem("wc2026-lang", "zh")); });
const root = p => p.locator('.match-detail-page');
const button = p => root(p).locator('button[data-copy-match]');
const status = p => root(p).locator('[data-copy-match-status]');
const fallback = p => root(p).locator('[data-copy-match-fallback]');
const labels = {
  zh: ['复制对阵信息', '已复制对阵信息', '请手动复制', '演示赛程快照，时间可能调整。'],
  en: ['Copy match info', 'Match info copied', 'Please copy manually', 'Demo schedule snapshot. Times may change.'],
};
async function enter(page, index = 0) {
  await page.goto('/#/schedule');
  await page.locator('#app .match-card').nth(index).click();
  await expect(root(page)).toBeVisible();
  await expect(button(page)).toBeVisible();
}
async function language(page, lang) {
  await page.locator('#langToggle').click();
  await expect(root(page)).toHaveAttribute('data-copy-match-lang', lang);
}
async function expected(page) {
  const fields = [];
  for (const key of ['home','away','date','time','stadium']) {
    const node = root(page).locator('[data-copy-match-field='+key+']');
    fields.push(await node.isVisible() ? (await node.innerText()).trim().split(/\s+/).join(' ') : '');
  }
  return [fields[0]+' vs '+fields[1], [fields[2],fields[3]].filter(Boolean).join(' '), fields[4]].filter(Boolean).join('｜');
}
async function stub(page) {
  await page.addInitScript(() => {
    window.writes = [];
    window.mode = 'success';
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
      writeText(text) {
        const entry = { text };
        window.writes.push(entry);
        if (window.mode === 'sync') throw Error('synthetic write error');
        if (window.mode === 'reject') return Promise.reject(new DOMException('Denied','NotAllowedError'));
        if (window.mode === 'delay') return new Promise((resolve,reject) => Object.assign(entry,{resolve,reject}));
        return Promise.resolve();
      }
    }});
  });
}
async function mode(page, value) { await page.evaluate(v => window.mode=v,value); }
async function verifyFallback(page,text,lang) {
  await expect(status(page)).toHaveText(labels[lang][2]);
  await expect(fallback(page)).toBeVisible();
  await expect(fallback(page)).toHaveValue(text);
  expect(await fallback(page).evaluate(el => {
    el.focus(); el.select();
    return el.value.substring(el.selectionStart,el.selectionEnd);
  })).toBe(text);
}
test('真实剪贴板：鼠标写入并系统粘贴到纯文本框', async ({page,context,browser},info) => {
  await context.grantPermissions(['clipboard-read','clipboard-write']);
  await enter(page);
  const text = await expected(page);
  await button(page).click();
  await expect(status(page)).toHaveText(labels.zh[1]);
  await page.evaluate(() => {
    const el = document.createElement('textarea'); el.id='paste-target'; document.querySelector('.match-detail-page').append(el); el.focus();
  });
  await page.keyboard.press('Control+V');
  await expect(page.locator('#paste-target')).toHaveValue(text);
  await info.attach('真实粘贴',{body:JSON.stringify({browser:browser.version(),expected:text,actual:await page.locator('#paste-target').inputValue()}),contentType:'application/json'});
});
test.describe('触控仿真', () => {
  test.use({hasTouch:true,viewport:{width:390,height:844}});
  test('触控激活生产按钮（剪贴板替身）', async ({page}) => {
    await stub(page); await enter(page);
    await button(page).tap();
    await expect(status(page)).toHaveText(labels.zh[1]);
    expect(await page.evaluate(()=>window.writes.map(x=>x.text))).toEqual([await expected(page)]);
  });
  test('英文触控激活生产按钮（剪贴板替身）', async ({page}) => {
    await stub(page); await enter(page);
    await language(page, 'en');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(button(page)).toHaveText('Copy match info');
    const text = await expected(page);
    expect(await page.evaluate(()=>window.writes)).toEqual([]);
    await button(page).tap();
    await expect(status(page)).toHaveText('Match info copied');
    expect(await page.evaluate(()=>window.writes.map(x=>x.text))).toEqual([text]);
  });
});
for (const lang of ['zh','en']) {
  test(lang+' 六类合成展示字段、键盘、回退、快照', async ({page}) => {
    await stub(page); await enter(page);
    if(lang==='en') await language(page,lang);
    await expect(button(page)).toHaveText(labels[lang][0]);
    await expect(root(page).locator('[data-match-snapshot]')).toHaveText(labels[lang][3]);
    const home=lang==='zh'?'甲队':'Alpha', away=lang==='zh'?'乙队':'Beta';
    const date=lang==='zh'?'2026年6月12日':'June 12, 2026', venue='Fallback Venue';
    const prefix=home+' vs '+away;
    const cases=[
      [[date,'20:00',venue],prefix+'｜'+date+' 20:00｜'+venue],
      [[date,'20:00',''],prefix+'｜'+date+' 20:00'],
      [['','',venue],prefix+'｜'+venue],
      [['','',''],prefix],
      [[date,'',''],prefix+'｜'+date],
      [['','20:00',''],prefix+'｜20:00'],
    ];
    for(const [values,want] of cases) {
      await root(page).evaluate((el,{home,away,values})=>{
        for(const [key,value] of Object.entries({home,away,date:values[0],time:values[1],stadium:values[2]})){
          let node=el.querySelector('[data-copy-match-field='+key+']');
          if(!node){node=document.createElement('span');node.dataset.copyMatchField=key;el.querySelector('.match-detail-meta').append(node);}
          node.textContent=value;node.hidden=!value;
        }
      },{home,away,values});
      await button(page).click();
      await expect(status(page)).toHaveText(labels[lang][1]);
      expect(await page.evaluate(()=>window.writes.at(-1).text)).toBe(want);
    }
    await root(page).locator('.back-link').focus();
    for(let i=0;i<20 && !(await button(page).evaluate(el=>document.activeElement===el));i++) await page.keyboard.press('Tab');
    await expect(button(page)).toBeFocused();
    for(const key of ['Enter','Space']){
      const n=await page.evaluate(()=>window.writes.length);
      await page.keyboard.press(key);
      await expect.poll(()=>page.evaluate(()=>window.writes.length)).toBe(n+1);
    }
    for(const failure of ['reject','sync','missing']){
      await mode(page,failure);
      if(failure==='missing') await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:undefined}));
      await button(page).click();
      await verifyFallback(page, prefix+'｜20:00',lang);
    }
    await root(page).locator('.back-link').click();
    await expect(page.locator('#app .match-card').first()).toBeVisible();
  });
}
for(const change of ['match','language']){
  for(const old of ['resolve','reject']){
    for(const next of ['none','success','reject']){
      test('异步隔离 '+change+' '+old+' '+next, async ({page})=>{
        await stub(page); await enter(page);
        await mode(page,'reject'); await button(page).click();
        await verifyFallback(page,await expected(page),'zh');
        await mode(page,'delay'); await button(page).click();
        await expect(status(page)).toHaveText('');
        let lang='zh';
        if(change==='language'){lang='en';await language(page,lang);}
        else {
          const prior=await root(page).getAttribute('data-copy-match-route');
          await root(page).locator('.back-link').click();
          await page.locator('#app .match-card').nth(1).click();
          await expect(root(page)).not.toHaveAttribute('data-copy-match-route',prior);
        }
        await expect(status(page)).toHaveText('');
        await expect(fallback(page)).toHaveValue('');
        const text=await expected(page);
        if(next!=='none'){await mode(page,next);await button(page).click();}
        await page.evaluate(async method=>{window.writes[1][method]();await new Promise(r=>setTimeout(r,0));},old);
        if(next==='reject') await verifyFallback(page,text,lang);
        else {
          await expect(status(page)).toHaveText(next==='success'?labels[lang][1]:'');
          await expect(fallback(page)).toHaveValue('');
          await expect(fallback(page)).toBeHidden();
        }
      });
    }
  }
}
for(const fault of [false,true]){
  test('AI '+(fault?'合成端点故障':'未配置')+' 与复制独立',async ({page},info)=>{
    await stub(page);
    const counts={direct:0,proxy:0};
    await page.route('**/*',async route=>{
      const url=new URL(route.request().url());
      if(url.pathname.includes('/chat/completions')){counts.direct++;return route.fulfill({status:503,contentType:'application/json',body:'{"error":"synthetic outage"}'});}
      if(url.pathname.includes('/.netlify/functions/chat')){counts.proxy++;return route.fulfill({status:503,body:'synthetic outage'});}
      return route.continue();
    });
    if(fault) await page.addInitScript(()=>localStorage.setItem('wc2026-chat-config',JSON.stringify({provider:'deepseek',apiKey:'synthetic-test-only',model:'deepseek-v4-flash'})));
    await page.goto('/#/schedule');
    if(fault){
      await page.locator('#chatToggle').click();
      await page.locator('#chatInput').fill('Synthetic test question');
      const response=page.waitForResponse(r=>r.url().includes('/chat/completions'));
      await page.locator('#chatSend').click();
      expect((await response).status()).toBe(503);
      await expect(page.locator('#chatMessages .is-error')).toBeVisible();
      await page.locator('#chatClose').click();
    } else expect(await page.evaluate(()=>localStorage.getItem('wc2026-chat-config'))).toBeNull();
    const preparation={...counts};
    await page.locator('#app .match-card').first().click();
    await expect(root(page)).toBeVisible();
    await button(page).click();await expect(status(page)).toHaveText(labels.zh[1]);
    await mode(page,'reject');await button(page).click();await verifyFallback(page,await expected(page),'zh');
    expect(counts).toEqual(preparation);
    await info.attach('去敏请求计数',{body:JSON.stringify({preparation,copy:{direct:counts.direct-preparation.direct,proxy:counts.proxy-preparation.proxy},faultStatus:fault?503:null}),contentType:'application/json'});
  });
}

