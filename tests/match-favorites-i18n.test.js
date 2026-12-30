// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import zh from '../public/i18n/zh.json';
import en from '../public/i18n/en.json';
import { getLang, setLang, t } from '../src/i18n.js';

const labels = [
  ['nav.favorites', '我的收藏', 'My Favorites'],
  ['favorites.title', '我的收藏', 'My Favorites'],
  ['favorites.add', '收藏', 'Favorite'],
  ['favorites.favorited', '已收藏', 'Favorited'],
  ['favorites.remove', '取消收藏', 'Remove from favorites'],
  ['favorites.sort', '排序', 'Sort by'],
  ['favorites.sortByTime', '收藏时间', 'Time added'],
  ['favorites.sortByDate', '比赛日期', 'Match date'],
  ['favorites.newestFirst', '从新到旧', 'Newest first'],
  ['favorites.datePending', '日期待定', 'Date to be confirmed'],
  ['favorites.viewMatch', '查看比赛', 'View match'],
  ['favorites.snapshot', '赛事数据为演示快照，不代表实时或官方赛果。', 'Match data is a demo snapshot. Results are neither live nor official.'],
  ['favorites.localOnly', '收藏仅保存在当前浏览器的本站数据中。清除网站数据、更换浏览器或设备、开启新的隐私会话后，可能无法恢复收藏。', 'Favorites are saved only in this browser’s site data. You may lose them if you clear site data, switch browsers or devices, or start a new private session.'],
  ['favorites.empty', '还没有收藏的比赛', 'No favorite matches yet'],
  ['favorites.emptyHint', '选择比赛旁的星形按钮，方便日后回顾。', 'Select the star next to a match to find it here later.'],
  ['favorites.schedule', '赛程列表', 'Match schedule'],
  ['favorites.excitingMatches', '精彩比赛', 'Exciting Matches'],
  ['favorites.unavailable', '比赛数据已失效', 'Match data unavailable'],
  ['favorites.removeUnavailable', '移除失效收藏', 'Remove unavailable favorite'],
];

const feedback = [
  ['favorites.added', '已加入收藏', 'Added to favorites'],
  ['favorites.removed', '已取消收藏', 'Removed from favorites'],
  ['favorites.undo', '撤销', 'Undo'],
  ['favorites.undoHint', '移除后 5 秒内可撤销', 'You can undo within 5 seconds of removal.'],
  ['favorites.restored', '已恢复收藏', 'Favorite restored'],
  ['favorites.undoExpired', '撤销时间已过。', 'The undo period has expired.'],
  ['favorites.loading', '正在读取收藏…', 'Loading favorites…'],
  ['favorites.unknown', '收藏状态未知', 'Favorite status unknown'],
  ['favorites.readFailed', '暂时无法读取收藏', 'Unable to read favorites'],
  ['favorites.addFailed', '未能保存收藏，比赛未加入收藏。', 'Could not save this match to favorites.'],
  ['favorites.removeFailed', '未能取消收藏，已保留原收藏。', 'Could not remove this favorite. It is still saved.'],
  ['favorites.undoFailed', '未能撤销移除，收藏仍未恢复。', 'Could not undo the removal. The favorite is still removed.'],
  ['favorites.permissionDenied', '浏览器不允许本站访问本地存储。', 'This browser blocks access to local storage for this site.'],
  ['favorites.storageFull', '浏览器存储空间不足。', 'There is not enough browser storage space.'],
  ['favorites.invalidData', '无法识别已保存的收藏数据格式。', 'The saved favorites format is not recognized.'],
  ['favorites.unknownReason', '暂时无法确定原因。', 'The cause is unknown.'],
  ['favorites.paused', '收藏操作已暂停，仍可浏览赛事。请重试以继续操作。', 'Favorite actions are paused. You can still browse matches. Retry to continue.'],
  ['favorites.retry', '重试', 'Retry'],
  ['favorites.conflict', '收藏记录已变化，请重新选择操作。', 'Favorites have changed. Choose an action again.'],
];

describe.each(['zh', 'en'])('比赛收藏词典 %s', (lang) => {
  const column = lang === 'zh' ? 0 : 1;
  const dictionary = { zh, en }[lang];

  beforeEach(async () => {
    vi.stubGlobal('fetch', async url => ({
      ok: url === `i18n/${lang}.json`,
      json: async () => dictionary,
    }));
    await setLang(lang);
    expect(getLang()).toBe(lang);
  });

  afterEach(() => vi.unstubAllGlobals());

  function check(key, expected, vars) {
    const text = t(key, vars);
    expect(text, key).toBe(expected);
    expect(text.trim(), key).not.toBe('');
    expect(text, key).not.toBe(key);
    expect(text, key).not.toMatch(/\{[^}]+\}/);
  }

  it.each([...labels, ...feedback])('%s 显示约定文案', (key, chinese, english) => {
    check(key, [chinese, english][column]);
  });

  it.each([
    ['阿根廷对法国', 'Argentina vs France'],
    ['日本对巴西', 'Japan vs Brazil'],
  ])('收藏和取消的读屏名称包含目标比赛 %s', (chinese, english) => {
    const match = [chinese, english][column];
    check('favorites.addLabel', [`收藏比赛：${chinese}`, `Favorite ${english}`][column], { match });
    check('favorites.removeLabel', [`取消收藏：${chinese}`, `Remove ${english} from favorites`][column], { match });
  });

  it.each([0, 1, 12])('分别显示有效收藏和失效记录的数量 %i', count => {
    check('favorites.validCount', [`有效收藏 ${count} 场`, `Available favorites: ${count}`][column], { count });
    check('favorites.unavailableCount', [`失效记录 ${count} 条`, `Unavailable favorites: ${count}`][column], { count });
  });
});
