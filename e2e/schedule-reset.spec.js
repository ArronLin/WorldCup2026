import { test, expect } from '@playwright/test';
import { installDateData, combinationMatches } from './fixtures/schedule-date.js';
import zh from '../public/i18n/zh.json' with { type: 'json' };
import en from '../public/i18n/en.json' with { type: 'json' };

const matches = combinationMatches.map(m => m.id === 204 ? {...m, group:'B'} : m);
const groups = [{stage:'group', group:'A', ids:[201,202]}, {stage:'group', group:'B', ids:[204]}, {stage:'final', group:null, ids:[203]}];
const reset = p => p.locator('[data-schedule-reset]');
const field = (p, name) => p.locator('[data-date-field="'+name+'"]');
const apply = p => p.locator('[data-date-action="apply"]');
const clear = p => p.locator('[data-date-action="clear"]');
const follow = p => p.locator('[data-follow-action="filter"]');
const stage = (p,name) => p.locator('[data-filter="'+name+'"]');
const count = p => p.locator('[data-follow-count]');
const saved = p => p.evaluate(()=>localStorage.getItem('wc2026-followed-teams'));
async function snapshot(p) {
  return {groups:await p.locator('.match-section').evaluateAll(nodes=>nodes.map(n=>({stage:n.dataset.stage,group:n.dataset.group??null,ids:[...n.querySelectorAll('.match-card')].map(c=>Number(c.dataset.route.split('/').pop()))}))), count:await count(p).innerText()};
}
async function setup(p,lang='zh',data=matches,teams=['ARG','BRA'],fault=false) {
  await p.addInitScript(({lang,teams,fault})=>{
    localStorage.setItem('wc2026-lang',lang);
    localStorage.setItem('wc2026-theme','dark');
    localStorage.setItem('wc2026-followed-teams',JSON.stringify({version:1,teamCodes:teams}));
    if(fault)localStorage.setItem('wc2026-chat-config',JSON.stringify({provider:'deepseek',apiKey:'synthetic-test-only'}));
    else localStorage.removeItem('wc2026-chat-config');
    window.resetTestDocument = Math.random();
    window.resetClicks = 0;
    document.addEventListener('click',e=>{if(e.target.closest('[data-schedule-reset]'))window.resetClicks++;},true);
  },{lang,teams,fault});
  await installDateData(p,data);
  await p.goto('/#/schedule');
  await expect(reset(p)).toBeVisible();
}
const dictionary = lang => lang==='zh'?zh:en;
async function baseline(p,lang) {
  const expected={groups,count:dictionary(lang)['follow.count'].replace('{count}','4')};
  await expect.poll(()=>snapshot(p)).toEqual(expected);
  return expected;
}
async function combine(p) {
  await stage(p,'group').click();
  await follow(p).check();
  await field(p,'start').fill('2026-06-12');
  await field(p,'end').fill('2026-06-12');
  await apply(p).click();
  await expect(p.locator('.match-card')).toHaveCount(1);
  await field(p,'start').fill('bad');
  await apply(p).click();
  await expect(field(p,'start')).toHaveAttribute('aria-invalid','true');
}
async function activate(p,mode) {
  if(mode==='mouse')await reset(p).click();
  else if(mode==='touch')await reset(p).tap();
  else {
    await clear(p).focus();
    await p.keyboard.press('Tab');
    await expect(reset(p)).toBeFocused();
    expect(await reset(p).evaluate(e=>e.matches(':focus-visible'))).toBe(true);
    await p.keyboard.press(mode);
    await expect(stage(p,'all')).toBeFocused();
    expect(await stage(p,'all').evaluate(e=>e.matches(':focus-visible'))).toBe(true);
  }
}
async function restored(p,lang,expected) {
  await expect.poll(()=>snapshot(p)).toEqual(expected);
  await expect(stage(p,'all')).toHaveAttribute('aria-pressed','true');
  await expect(follow(p)).not.toBeChecked();
  for(const name of ['start','end']){
    await expect(field(p,name)).toHaveValue('');
    await expect(field(p,name)).toHaveAttribute('aria-invalid','false');
  }
  await expect(p.locator('[data-date-pending]')).toBeHidden();
  await expect(p.locator('[data-date-summary]')).toHaveText(dictionary(lang)['schedule.date.all']);
  await expect(reset(p)).toBeDisabled();
}
for(const lang of ['zh','en']) for(const mode of ['mouse','Enter','Space','touch']){
  const id=1+['zh','en'].indexOf(lang)*4+['mouse','Enter','Space','touch'].indexOf(mode);
  test.describe(lang+' '+mode,()=>{
    test.use({hasTouch:mode==='touch'});
    test('[V'+String(id).padStart(3,'0')+'] reset restores ordered groups',async({page},info)=>{
      await setup(page,lang);
      const expected=await baseline(page,lang), storage=await saved(page), url=page.url(), doc=await page.evaluate(()=>window.resetTestDocument);
      await expect(reset(page)).toHaveAccessibleName(dictionary(lang)['schedule.reset']);
      await combine(page);
      expect(await snapshot(page)).not.toEqual(expected);
      await activate(page,mode);
      await restored(page,lang,expected);
      expect(await saved(page)).toEqual(storage);
      expect(page.url()).toBe(url);
      expect(await page.evaluate(()=>window.resetTestDocument)).toBe(doc);
      await info.attach('ordered-results',{body:JSON.stringify({lang,mode,expected,actual:await snapshot(page)},null,2),contentType:'application/json'});
    });
  });
}
for(const mode of ['mouse','Enter','Space','touch']){
  const id=9+['mouse','Enter','Space','touch'].indexOf(mode);
  test.describe('disabled '+mode,()=>{
    test.use({hasTouch:mode==='touch'});
    test('[V'+String(id).padStart(3,'0')+'] disabled cannot activate',async({page})=>{
      await setup(page);
      const expected=await baseline(page,'zh'), storage=await saved(page);
      for(const after of [false,true]){
        if(after){await stage(page,'group').click();await reset(page).click();await restored(page,'zh',expected);}
        await expect(reset(page)).toBeDisabled();
        const clicks=await page.evaluate(()=>window.resetClicks);
        if(mode==='mouse'||mode==='touch'){
          await reset(page).scrollIntoViewIfNeeded();
          const b=await reset(page).boundingBox();
          if(mode==='mouse')await page.mouse.click(b.x+b.width/2,b.y+b.height/2);
          else await page.touchscreen.tap(b.x+b.width/2,b.y+b.height/2);
        }else{
          await clear(page).focus();await page.keyboard.press('Tab');
          await expect(reset(page)).not.toBeFocused();
          await clear(page).focus();await page.keyboard.press(mode);
        }
        expect(await page.evaluate(()=>window.resetClicks)).toBe(clicks);
        await restored(page,'zh',expected);
        expect(await saved(page)).toBe(storage);
      }
    });
  });
}
for(const fault of [false,true]){
  test(fault?'[V014] failed AI independent':'[V013] unconfigured AI independent',async({page},info)=>{
    const requests={proxy:0,direct:0};
    if(fault)await page.route('https://api.deepseek.com/**',r=>r.fulfill({status:503,body:'synthetic unavailable',headers:{'access-control-allow-origin':'*'}}));
    await setup(page,'en',matches,['ARG','BRA'],fault);
    if(fault)expect(await page.evaluate(async()=> (await fetch('https://api.deepseek.com/chat/completions')).status)).toBe(503);
    page.on('request',r=>{const u=new URL(r.url());if(u.pathname.includes('/.netlify/functions/chat'))requests.proxy++;if(u.pathname.includes('/chat/completions'))requests.direct++;});
    const expected=await baseline(page,'en');
    await combine(page);await reset(page).click();await restored(page,'en',expected);
    expect(requests).toEqual({proxy:0,direct:0});
    await info.attach('AI request counts',{body:JSON.stringify(requests),contentType:'application/json'});
  });
}
test('[V029] preferences and displayed facts preserved',async({page})=>{
  await setup(page);
  const expected=await baseline(page,'zh');
  const facts=()=>page.locator('.match-card').allTextContents();
  const before=await facts(), storage=await saved(page), source=await page.locator('.follow-demo').innerText();
  await combine(page);await reset(page).click();await restored(page,'zh',expected);
  expect(await facts()).toEqual(before);
  expect(await saved(page)).toBe(storage);
  await expect(page.locator('.follow-demo')).toHaveText(source);
  await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
  await expect(reset(page)).toHaveAccessibleName(zh['schedule.reset']);
});
