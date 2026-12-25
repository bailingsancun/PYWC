import { DIALOGUE_END } from './score.js';

export const DOUBLE_WINDOW = 1;
export const SINGLE_WINDOW = .5;
export const PERFECT_WINDOW = .2;
export const DOUBLE_TAP_GAP = .35;
export const MOVE_NODES = [
  { id: 'parry', type: 'double', name: '招架弹反', music: 18.6, resumeMusic: 0, resumeLabel: '双将交锋' },
  { id: 'thrust', type: 'double', name: '蓄力刺击', music: 33.6, resumeMusic: 18.6, resumeLabel: '招架弹反之后' },
  { id: 'cut', type: 'double', name: '斩断流矢', music: 60.2, resumeMusic: 33.6, resumeLabel: '蓄力刺击之后' },
].map(node => ({ ...node, time: DIALOGUE_END + node.music }));

const EPSILON = 1e-7;
export const halfWindow = node => (node.type === 'double' ? DOUBLE_WINDOW : SINGLE_WINDOW) / 2;

export class CalibrationSession {
  constructor(impactCues = []) {
    this.nodes = [...MOVE_NODES, ...impactCues].sort((a, b) => a.time - b.time);
    this.score = 0;
    this.passed = new Set();
    this.resolved = new Set();
    this.firstTap = null;
    this.failed = null;
  }

  active(time) {
    if (this.failed) return null;
    return this.nodes.find(node => !this.resolved.has(node.id)
      && Math.abs(time - node.time) <= halfWindow(node) + EPSILON) || null;
  }

  upcoming(time, lead = 1.5) {
    return this.nodes.find(node => !this.resolved.has(node.id)
      && time < node.time - halfWindow(node) && node.time - time <= lead) || null;
  }

  result(node, grade, points) {
    this.resolved.add(node.id);
    const previous = this.score;
    this.score = Math.max(0, previous + points);
    return { node, grade, points, delta: this.score - previous, score: this.score };
  }

  update(time) {
    if (this.failed) return [];
    const results = [];
    for (const node of this.nodes) {
      if (this.resolved.has(node.id) || time <= node.time + halfWindow(node) + EPSILON) continue;
      results.push(this.result(node, 'miss', node.type === 'double' ? -3 : 0));
      if (node.type === 'double') {
        this.failed = node;
        this.firstTap = null;
        break;
      }
    }
    return results;
  }

  tap(time, inputTime = time * 1000) {
    const results = this.update(time);
    const node = this.active(time);
    if (!node) return results;
    if (node.type === 'double') {
      const first = this.firstTap;
      if (!first || first.id !== node.id || inputTime - first.at > DOUBLE_TAP_GAP * 1000 + EPSILON || inputTime <= first.at) {
        this.firstTap = { id: node.id, at: inputTime };
        return results;
      }
      this.firstTap = null;
      this.passed.add(node.id);
      results.push(this.result(node, 'double', 3));
    } else {
      const perfect = Math.abs(time - node.time) <= PERFECT_WINDOW / 2 + EPSILON;
      results.push(this.result(node, perfect ? 'perfect' : 'normal', perfect ? 2 : 1));
    }
    return results;
  }

  rollback(node) {
    const time = DIALOGUE_END + node.resumeMusic;
    this.failed = null;
    this.firstTap = null;
    for (const cue of this.nodes) {
      if (cue.time + halfWindow(cue) >= time && !this.passed.has(cue.id)) this.resolved.delete(cue.id);
    }
    return time;
  }
}
