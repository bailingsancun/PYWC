/**
 * 实现功能：离线兜底讲解（展馆资料）
 * 职责：AI 服务不可达 / 报错 / 空回答时，用本地 config/offlineKnowledge.js 快照
 *       按问题关键词匹配「地域流派 / 制作工序 / 历史溯源 / 导览路线 / 概览」，
 *       拼出一段可读的展馆资料回答，并给出可点击跳转的来源卡片。
 * 接口：answerOffline(question, region) → { text, sources }
 * 说明：纯本地、无网络、无副作用；返回内容始终标记为 fallback（badge「展馆资料」）。
 */
import { CRAFT, HISTORY, REGIONS } from '@/config/offlineKnowledge.js';

const norm = (s) => String(s || '').toLowerCase();
const has = (q, re) => re.test(q);
const lines = (arr) => arr.filter(Boolean).join('\n');
// 地域名归一：去掉「省 / 市 / 自治区 / 特别行政区」等后缀，便于「陕西」匹配「陕西省」
const regionKey = (s) => norm(s).replace(/(壮族自治区|回族自治区|维吾尔自治区|自治区|特别行政区|省|市)$/, '');

const REGION_RE = /特色|流派|风格|唱腔|造型|色彩|颜色|剧目|代表|非遗|流行|分布/;
const CRAFT_RE = /怎么做|制作|工艺|工序|流程|选皮|制皮|画稿|过稿|镂刻|雕刻|敷彩|上色|熨平|缀结|组装|刻制|皮子|材料/;
const HISTORY_RE = /起源|历史|由来|溯源|渊源|汉代|汉朝|唐代|唐朝|宋代|宋朝|明代|清代|明清|发展|朝代|什么时候|最早/;
const ROUTE_RE = /路线|导览|规划|怎么逛|参观|顺序|行程/;

const findRegion = (q, region) => {
  const byName = REGIONS.find((r) => {
    const key = regionKey(r.region);
    return (key.length >= 2 && q.includes(key)) || (r.region && q.includes(norm(r.region)));
  });
  if (byName) return byName;
  const bySchool = REGIONS.find((r) => r.school && q.includes(norm(r.school)));
  if (bySchool) return bySchool;
  if (region) {
    const rk = regionKey(region);
    const cur = REGIONS.find((r) => regionKey(r.region) === rk || norm(r.region) === norm(region));
    if (cur && (has(q, REGION_RE) || !q.trim())) return cur;
  }
  return null;
};

const regionText = (r) => lines([
  `${r.title || r.region}（${r.school || '地方流派'}）`,
  r.areas && `流行区域：${r.areas}`,
  r.styling && `造型特征：${r.styling}`,
  r.coloring && `色彩敷彩：${r.coloring}`,
  r.singing && `唱腔音乐：${r.singing}`,
  r.plays && `代表剧目：${r.plays}`,
  r.heritage && `非遗级别：${r.heritage}`,
]);

const craftStepText = (c) => lines([
  `${c.title}${c.subtitle ? ` · ${c.subtitle}` : ''}`,
  c.summary,
  c.details,
]);

const craftOverview = () => lines([
  '皮影制作讲究「选皮、制皮、画稿、过稿、镂刻、敷彩、熨平、缀结」八道工序：',
  ...CRAFT.map((c, i) => `${i + 1}. ${c.title}${c.subtitle ? `（${c.subtitle}）` : ''}：${c.summary}`),
]);

const historyOverview = () => lines([
  '皮影戏始于西汉、兴于唐、盛于宋，明清遍及各地，是一门「以光显影、以影叙事」的古老艺术：',
  ...HISTORY.map((h) => `· ${h.era}${h.range ? `（${h.range}）` : ''}：${h.title}`),
]);

const eraText = (h) => lines([
  `${h.era} · ${h.title}${h.range ? `（${h.range}）` : ''}`,
  h.detail,
]);

const routeText = () => lines([
  '推荐一条离线导览路线，按序参观即可看全皮影的「形、艺、史、韵」：',
  '1. 地图寻影：先看各地流派分布，选一个感兴趣的省份。',
  '2. 皮影展示：近距离欣赏影人造型与敷彩细节。',
  '3. 工艺流程：了解从选皮到缀结的八道制作工序。',
  '4. 光影互动：亲手操纵影人，体会「以光显影」的表演乐趣。',
  '5. 地域流派：对照不同流派的唱腔与代表剧目。',
  '6. 光影溯源：沿历史时间线看皮影千年演变。',
  '7. 知识挑战：用几道题检验刚才的收获。',
]);

const overviewText = () => lines([
  '皮影戏是中国古老的傀儡戏曲艺术：艺人在白色幕布后操纵影人，借灯光投影、配唱腔与乐器叙事，被誉为「电影的鼻祖」。',
  `制作需经八道工序（${CRAFT.map((c) => c.title).join('、')}）；历史可溯至西汉，唐宋成熟、明清繁盛；各地形成 ${REGIONS.length} 个地域流派，造型、敷彩与唱腔各有特色。`,
  '可以问我「皮影怎么做」「皮影的起源」「陕西皮影特色」或「规划导览路线」，我用展馆资料为你讲解。',
]);

/**
 * @param {string} question 用户问题（可空）
 * @param {string} region 当前选中地域（可空）
 * @returns {{text:string, sources:Array<{title:string, route?:object}>}}
 */
export const answerOffline = (question = '', region = '') => {
  const q = norm(question);

  const hitRegion = findRegion(q, region);
  if (hitRegion) {
    return {
      text: regionText(hitRegion),
      sources: [{ title: `展馆资料 · ${hitRegion.title || hitRegion.region}`, route: { path: '/school', query: { region: hitRegion.region } } }],
    };
  }

  const hitStep = CRAFT.find((c) => (c.title && q.includes(norm(c.title))) || (c.subtitle && q.includes(norm(c.subtitle))));
  if (hitStep) {
    return { text: craftStepText(hitStep), sources: [{ title: `展馆资料 · ${hitStep.title}`, route: { path: '/process' } }] };
  }
  if (has(q, CRAFT_RE)) {
    return { text: craftOverview(), sources: [{ title: '展馆资料 · 制作工序', route: { path: '/process' } }] };
  }

  const hitEra = HISTORY.find((h) => (h.era && q.includes(norm(h.era))) || (h.title && q.includes(norm(h.title))));
  if (hitEra) {
    return { text: eraText(hitEra), sources: [{ title: `展馆资料 · ${hitEra.era}`, route: { path: '/history' } }] };
  }
  if (has(q, HISTORY_RE)) {
    return { text: historyOverview(), sources: [{ title: '展馆资料 · 历史溯源', route: { path: '/history' } }] };
  }

  if (has(q, ROUTE_RE)) {
    return { text: routeText(), sources: [{ title: '展馆资料 · 导览路线', route: { path: '/select' } }] };
  }

  return { text: overviewText(), sources: [{ title: '展馆资料 · 皮影概览', route: { path: '/display' } }] };
};

export default { answerOffline };