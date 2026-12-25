import { loadJson, piyingUrl } from './resources.js';

export async function loadCharacters() {
  const catalog = await loadJson(piyingUrl('characters/index.json'));
  return Promise.all(catalog.characters.map(async item => {
    const baseUrl = piyingUrl(`characters/${item.path}`);
    return {
      id: item.name,
      title: item.title || item.name || '皮影将官',
      kind: 'builtin',
      baseUrl,
      portrait: item.name === 'general' ? 'assets/portrait.png' : 'source/puppet.png',
      manifest: await loadJson(`${baseUrl}manifest.json`),
    };
  }));
}

export function battleHero(record, general) {
  const manifest = JSON.parse(JSON.stringify(record.manifest));
  if (record.id !== 'general') {
    const isWeapon = value => /sword|guandao|weapon|spear|blade|halberd/i.test(value);
    const removed = new Set(manifest.nodes.filter(node => isWeapon(node.id) || isWeapon(node.part)).map(node => node.id));
    manifest.nodes = manifest.nodes.filter(node => !removed.has(node.id));
    for (const key of Object.keys(manifest.parts)) if (isWeapon(key)) delete manifest.parts[key];
    const hand = manifest.nodes.find(node => node.id === 'handN');
    const size = manifest.parts[hand.part].size;
    const sword = general.manifest.parts.sword;
    manifest.parts.sword = { ...sword, src: `${general.baseUrl}${sword.src}`, size: [...sword.size] };
    for (const node of manifest.nodes) if (removed.has(node.parent)) node.parent = hand.id;
    manifest.nodes.push({ id: 'sword', part: 'sword', parent: hand.id, pivot: [49, 60],
      attach: [Math.round(size[0] * 21 / 42), Math.round(size[1] * 45 / 79)], tip: [49, 540],
      angle: 0, z: Math.max(...manifest.nodes.map(node => node.z)) + 1 });
    for (const pose of Object.values(manifest.poses)) delete pose.angles.sword;
  }
  return { ...record, manifest };
}
