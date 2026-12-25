/**
 * 实现功能：小程序端横版动作游戏素材装载（全部为小程序包内本地素材，不跨目录引用）
 * 职责：
 *   - 图片：用 canvas.createImage() 加载包内 /pages-game/static/game/piying/... 素材；
 *   - 索引与角色 manifest：作为 JSON 直接打包进代码（scenery.json / manifest-*.json）；
 *   - 返回结构与 Web 端 loadGameAssets 一致：{ catalog, scenery, groundTile, items, characters }。
 */
import sceneryData from './data/scenery.json';
import generalManifest from './data/manifest-general.json';
import soldierManifest from './data/manifest-soldier.json';
import warriorManifest from './data/manifest-warrior.json';
import { loadCanvasImage } from './loader.js';

const BASE = '/pages-game/static/game/piying/';

export const piyingAsset = (path = '') => `${BASE}${String(path).replace(/^\.?\//, '')}`;

export async function loadGameAssets(canvas, heroSkin = null) {
  const scenery = {};
  await Promise.all(sceneryData.pieces.map(async (piece) => {
    const w = piece.size?.[0] || 0;
    const h = piece.size?.[1] || 0;
    scenery[piece.name] = await loadCanvasImage(canvas, piyingAsset(`scenery/${piece.file}`), w, h);
  }));

  const [groundTile, potion, molotov] = await Promise.all([
    loadCanvasImage(canvas, piyingAsset('game/terrain/ground.png'), 1120, 400),
    loadCanvasImage(canvas, piyingAsset('items/potion.png'), 176, 304),
    loadCanvasImage(canvas, piyingAsset('items/molotov.png'), 184, 352),
  ]);

  const hero = {
    id: 'general',
    title: '皮影将官',
    manifest: JSON.parse(JSON.stringify(generalManifest)),
    baseUrl: piyingAsset('characters/general/'),
  };

  return {
    catalog: sceneryData,
    scenery,
    groundTile,
    items: { potion, molotov },
    characters: {
      hero,
      soldier: { id: 'soldier', title: '小兵', manifest: soldierManifest, baseUrl: piyingAsset('characters/soldier/') },
      boss: { id: 'warrior', title: '徐鸿儒', manifest: warriorManifest, baseUrl: piyingAsset('characters/warrior/') },
    },
  };
}
