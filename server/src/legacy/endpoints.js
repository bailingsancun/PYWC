/**
 * 实现功能：7 个 v1 只读端点的取数与字段映射（从 D:\PiYingGameWeb\server 迁入）
 * 职责：保持与原 shim 完全一致的契约（字段名/回落链/随机语义），供小程序页面数据使用：
 *       /assets/common、/daily-appreciations/random、/quiz/questions/random、/craft-process/steps、
 *       /history/timeline、/regions/by-name、/interactive-materials/random。
 *       camelCase 改名规则是最敏感的部分：/assets/common、/quiz/questions/random、/regions/by-name 只认 camel；
 *       /craft-process/steps 的 stepSort/detailsContent 必须是 camel；/history/timeline 保留 DB 原始 snake。
 * 接口/函数清单：
 *   - assetsCommon / dailyRandom / quizRandom / craftSteps / historyTimeline / regionByName / interactiveRandom
 *   - DEFAULT_QUIZ_LIMIT / DEFAULT_PUPPET_LIMIT / MAX_LIMIT / normalizeLimit
 */
import { select } from '../db.js';
import { rowToCamel } from '../envelope.js';

/** quiz 每轮 5 题、interactive 每局 6 个影偶（与原 shim 一致） */
export const DEFAULT_QUIZ_LIMIT = 5;
export const DEFAULT_PUPPET_LIMIT = 6;
export const MAX_LIMIT = 50;

/** 把外部 limit 参数归一化为 [1, MAX_LIMIT] 内的整数 */
export const normalizeLimit = (raw, fallback) => {
  const value = Number.parseInt(String(raw ?? ''), 10);
  if (!Number.isFinite(value) || value <= 0) return fallback;
  return Math.min(MAX_LIMIT, Math.max(1, value));
};

/** LIKE 前缀匹配前转义通配符，避免用户输入的 % / _ 被当作模式 */
const escapeLike = (value = '') => String(value).replace(/[\\%_]/g, (ch) => `\\${ch}`);

// 1) GET /assets/common —— 只认 imageKey / relativePath
export const assetsCommon = async (pool) => {
  const rows = await select(
    pool,
    'SELECT image_key, relative_path FROM app_common_image ORDER BY id',
  );
  return rows.map((row) => ({
    imageKey: row.image_key,
    relativePath: row.relative_path,
  }));
};

/*
 * 每日一赏的地区别名：地图/地区条用的是行政区名，而 daily_appreciation.region 里
 * 存的是历史称谓或下辖地名。如「辽宁」->「辽东」、「河北」->「唐山」。
 * 只映射确定的对应关系，不要为了"看起来有数据"乱加。
 */
const DAILY_REGION_ALIASES = {
  辽宁: ['辽宁', '辽东'],
  河北: ['河北', '唐山'],
};

/**
 * 2) GET /daily-appreciations/random?region=辽宁 —— 对象
 *
 * 行为：
 *   1. 传了 region 且该地区有藏品 -> 只在该地区内随机，regionMatched = true
 *   2. 传了 region 但该地区没有藏品 -> 回落全库，regionMatched = false
 *   3. 未传 region -> 全库随机，regionMatched = true
 */
export const dailyRandom = async (pool, region = '') => {
  const wanted = String(region || '').trim().slice(0, 20);
  const columns = 'id, title, description, image_url, region, tag, category';

  const shape = (row, matched) => {
    const camel = rowToCamel(row);
    // 页面回落链含 image_url，双写一次做保险
    return { ...camel, image_url: row.image_url ?? null, regionMatched: matched };
  };

  if (wanted) {
    // 用 hasOwn 守卫：wanted 来自查询串，直接查表会命中原型链（constructor/__proto__ 等）
    const names = Object.hasOwn(DAILY_REGION_ALIASES, wanted) ? DAILY_REGION_ALIASES[wanted] : [wanted];
    const placeholders = names.map(() => '?').join(', ');
    const hit = await select(
      pool,
      `SELECT ${columns}
         FROM daily_appreciation
        WHERE is_active = 1 AND region IN (${placeholders})
        ORDER BY RAND()
        LIMIT 1`,
      names,
    );
    if (hit.length) return shape(hit[0], true);
  }

  const any = await select(
    pool,
    `SELECT ${columns}
       FROM daily_appreciation
      WHERE is_active = 1
      ORDER BY RAND()
      LIMIT 1`,
  );
  if (!any.length) return {};
  return shape(any[0], !wanted);
};

// 3) GET /quiz/questions/random —— 数组，字段必须逐个 camel
export const quizRandom = async (pool, limit = DEFAULT_QUIZ_LIMIT) => {
  const rows = await select(
    pool,
    `SELECT id, question_text, option_a, option_b, option_c, option_d,
            correct_answer, explanation, category
       FROM quiz_questions
      WHERE is_active = 1
      ORDER BY RAND()
      LIMIT ?`,
    [limit],
  );
  return rows.map((row) => {
    const camel = rowToCamel(row);
    return {
      id: camel.id,
      type: camel.category ?? '',
      questionText: camel.questionText ?? '',
      optionA: camel.optionA ?? '',
      optionB: camel.optionB ?? '',
      optionC: camel.optionC ?? '',
      optionD: camel.optionD ?? '',
      correctAnswer: String(camel.correctAnswer ?? 'A').trim().charAt(0).toUpperCase() || 'A',
      explanation: camel.explanation ?? '',
    };
  });
};

// 4) GET /craft-process/steps —— 数组，stepSort/detailsContent 必须 camel
export const craftSteps = async (pool) => {
  const rows = await select(
    pool,
    `SELECT id, step_sort, title, subtitle, summary, details_content, image_url
       FROM shadow_craft_process
      WHERE is_active = 1
      ORDER BY step_sort ASC`,
  );
  return rows.map((row) => {
    const camel = rowToCamel(row);
    return {
      id: camel.id,
      stepSort: Number(camel.stepSort ?? 0) || 0,
      title: camel.title ?? '',
      subtitle: camel.subtitle ?? '',
      summary: camel.summary ?? '',
      detailsContent: camel.detailsContent ?? '',
      imageUrl: camel.imageUrl ?? null,
    };
  });
};

// 5) GET /history/timeline —— 数组，保留 snake 原样
export const historyTimeline = async (pool) => {
  const rows = await select(
    pool,
    `SELECT id, era_name, era_title, detail_content, time_range, sort_order
       FROM shadow_history_timeline
      WHERE is_active = 1
      ORDER BY sort_order ASC`,
  );
  return rows.map((row) => ({
    id: row.id,
    era_name: row.era_name,
    era_title: row.era_title,
    detail_content: row.detail_content,
    time_range: row.time_range,
    sort_order: row.sort_order,
  }));
};

// 6) GET /regions/by-name?name= —— 对象，两级匹配（同时兼容 legacy 与 V2 两套库）
export const regionByName = async (pool, rawName) => {
  const name = String(rawName ?? '').trim().slice(0, 50);
  if (!name) return { provinceName: '' };

  /*
   * 两套库的表不同：
   *   legacy(deepseek)：shadow_region_info（province_name / feature_* / image_url）
   *   V2(cloud_shadow_v2)：shadow_region_profiles JOIN regions（short_name）
   * 先按 legacy 查，表不存在（1146）再回落 V2，避免为一个库把 SQL 写死。
   */
  try {
    const columns = `id, province_name, popular_areas, feature_styling, feature_coloring,
                     feature_singing, representative_plays, image_url`;

    // 第 1 级：精确匹配（入参已带行政后缀时直接命中）
    let rows = await select(
      pool,
      `SELECT ${columns} FROM shadow_region_info WHERE province_name = ? LIMIT 1`,
      [name],
    );

    // 第 2 级：前缀匹配，兼容 '陕西' → '陕西省'、'内蒙古' → '内蒙古自治区'
    if (!rows.length) {
      rows = await select(
        pool,
        `SELECT ${columns} FROM shadow_region_info
          WHERE province_name LIKE CONCAT(?, '%') ESCAPE '\\\\'
          ORDER BY province_name
          LIMIT 1`,
        [escapeLike(name)],
      );
    }

    if (rows.length) {
      const camel = rowToCamel(rows[0]);
      return { ...camel, provinceName: camel.provinceName ?? name };
    }
  } catch (error) {
    // legacy 表不存在（V2 库）→ 继续走 V2 结构
  }

  const v2Rows = await select(
    pool,
    `SELECT r.short_name AS region_name, p.popular_areas, p.feature_styling, p.feature_coloring,
            p.feature_singing, p.representative_plays
       FROM shadow_region_profiles p
       JOIN regions r ON r.id = p.region_id
      WHERE p.status = 'published'
        AND (r.short_name = ? OR r.name = ? OR r.name LIKE CONCAT(?, '%'))
      ORDER BY p.sort_order
      LIMIT 1`,
    [name, name, escapeLike(name)],
  );

  if (!v2Rows.length) {
    // 必须返回合理的空态对象，不能是 null / 404
    return { provinceName: name };
  }

  const row = v2Rows[0];
  return {
    provinceName: row.region_name || name,
    popularAreas: row.popular_areas || '',
    featureStyling: row.feature_styling || '',
    featureColoring: row.feature_coloring || '',
    featureSinging: row.feature_singing || '',
    representativePlays: row.representative_plays || '',
  };
};

// 7) GET /interactive-materials/random —— 数组
export const interactiveRandom = async (pool, limit = DEFAULT_PUPPET_LIMIT) => {
  const rows = await select(
    pool,
    `SELECT id, name, image_url, category, description
       FROM interactive_characters
      WHERE is_active = 1
      ORDER BY RAND()
      LIMIT ?`,
    [limit],
  );
  return rows.map((row) => {
    const camel = rowToCamel(row);
    return {
      id: camel.id,
      name: camel.name ?? '',
      imageUrl: camel.imageUrl ?? null,
      image_url: camel.imageUrl ?? null,
      category: camel.category ?? '',
      description: camel.description ?? '',
    };
  });
};
