/**
 * 实现功能：从项目数据库发布版抽取「离线展馆资料」快照，生成 config/offlineKnowledge.js
 * 职责：AI 服务不可达 / 报错时，小程序与 H5 端用这份本地快照兜底回答（展馆资料），
 *       保证「离线资料」不随服务端失联而丢失。数据与 server/src/ai/knowledge.js 同源。
 * 运行：node tools/gen-offline-knowledge.mjs
 * 只读 SQL，不写数据库；输出为纯 JS 模块（无运行期依赖）。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const SQL = path.resolve(here, '../../../database/release/cloud_shadow_v2_full.sql');
const OUT = path.resolve(here, '../config/offlineKnowledge.js');
const text = fs.readFileSync(SQL, 'utf8');

function parseTuple(src) {
  const out = [];
  let i = 0;
  const skipWs = () => { while (i < src.length && /\s/.test(src[i])) i++; };
  skipWs();
  while (i < src.length) {
    skipWs();
    if (src[i] === "'") {
      i++;
      let s = '';
      while (i < src.length) {
        const c = src[i];
        if (c === '\\') {
          const n = src[i + 1];
          if (n === 'n') s += '\n';
          else if (n === 't') s += '\t';
          else if (n === 'r') s += '\r';
          else if (n === '0') s += '\0';
          else s += n;
          i += 2;
        } else if (c === "'") {
          if (src[i + 1] === "'") { s += "'"; i += 2; }
          else { i++; break; }
        } else { s += c; i++; }
      }
      out.push(s);
    } else if (src.slice(i, i + 4).toUpperCase() === 'NULL') {
      out.push(null); i += 4;
    } else {
      let j = i;
      while (j < src.length && src[j] !== ',') j++;
      out.push(Number(src.slice(i, j).trim()));
      i = j;
    }
    skipWs();
    if (src[i] === ',') { i++; continue; }
    break;
  }
  return out;
}

function rowsOf(table) {
  const re = new RegExp('INSERT INTO `' + table + '` VALUES \\(', 'g');
  const rows = [];
  let m;
  while ((m = re.exec(text))) {
    const start = m.index + m[0].length;
    let depth = 1, i = start, inStr = false;
    while (i < text.length && depth > 0) {
      const c = text[i];
      if (inStr) {
        if (c === '\\') i++;
        else if (c === "'") inStr = false;
      } else if (c === "'") inStr = true;
      else if (c === '(') depth++;
      else if (c === ')') depth--;
      i++;
    }
    rows.push(parseTuple(text.slice(start, i - 1)));
  }
  return rows;
}

const clip = (s, n) => {
  const v = String(s || '').replace(/\s+/g, ' ').trim();
  return v.length > n ? `${v.slice(0, n)}…` : v;
};

const craft = rowsOf('shadow_craft_process')
  .sort((a, b) => (a[1] || 0) - (b[1] || 0))
  .map((r) => ({
    step: r[1], title: r[2] || '', subtitle: r[3] || '',
    summary: clip(r[4], 120), details: clip(r[5], 160),
  }));
const history = rowsOf('shadow_history_timeline')
  .map((r) => ({
    era: r[1] || '', title: r[2] || '', range: r[6] || '', detail: clip(r[3], 160),
  }));
const regions = rowsOf('shadow_region_profiles')
  .filter((r) => r[13] === 'published')
  .map((r) => {
    const [school, region] = String(r[3] || '').split(' - ');
    return {
      region: region || '', school: school || '', title: r[3] || '',
      areas: clip(r[4], 90), styling: clip(r[5], 120), coloring: clip(r[6], 120),
      singing: clip(r[7], 120), plays: clip(r[8], 90), heritage: r[11] || '',
    };
  });

const header = `/**
 * 实现功能：离线展馆资料快照（只读，构建期生成）
 * 来源：database/release/cloud_shadow_v2_full.sql（与 server/src/ai/knowledge.js 同源）
 * 生成：node tools/gen-offline-knowledge.mjs —— 请勿手改，改数据请重跑生成器。
 * 用途：AI 服务不可达 / 报错时，utils/offlineGuide.js 用本快照兜底回答（badge「展馆资料」）。
 */
`;
const body = `${header}export const CRAFT = ${JSON.stringify(craft, null, 2)};

export const HISTORY = ${JSON.stringify(history, null, 2)};

export const REGIONS = ${JSON.stringify(regions, null, 2)};

export default { CRAFT, HISTORY, REGIONS };
`;
fs.writeFileSync(OUT, body);
console.log('written', OUT, fs.statSync(OUT).size, 'bytes');
console.log('craft', craft.length, 'history', history.length, 'regions', regions.length);