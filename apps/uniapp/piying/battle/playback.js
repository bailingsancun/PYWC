import { CalibrationSession, halfWindow } from './calibration.js';
import { DIALOGUE_END, DURATION, sample } from './score.js';

export class BattlePlayback {
  constructor({ renderer, audio, clock = () => Date.now(), requestFrame = callback => setTimeout(callback, 16), cancelFrame = clearTimeout, onTick = () => {}, onResult = () => {}, onFail = () => {}, onEnd = () => {}, onNotice = () => {} }) {
    Object.assign(this, { renderer, audio, clock, requestFrame, cancelFrame, onTick, onResult, onFail, onEnd, onNotice });
    this.session = new CalibrationSession(renderer.impactCues);
    this.time = 0;
    this.running = false;
    this.starting = false;
    this.closed = false;
    this.ended = false;
    this.silent = !audio;
    this.version = 0;
    this.frameId = null;
    this.epoch = clock();
    this.origin = 0;
    this.draw();
  }

  draw() {
    if (this.closed) return;
    const active = this.session.active(this.time);
    const half = active ? halfWindow(active) : 0;
    const cue = active ? {
      type: active.type, name: active.name, x: active.x, y: active.y,
      progress: (this.time - active.time + half) / (2 * half),
      firstTap: this.session.firstTap?.id === active.id,
    } : null;
    this.renderer.render(sample(this.time), cue);
    this.onTick({ time: this.time, score: this.session.score, passed: this.session.passed.size,
      active, upcoming: this.session.upcoming(this.time), firstTap: this.session.firstTap });
  }

  readTime() {
    if (!this.running) return this.time;
    if (this.time >= DIALOGUE_END && !this.silent) {
      if (this.audio.error) {
        this.useSilentClock(this.audio.error);
      } else {
        return Math.min(DURATION, DIALOGUE_END + this.audio.time());
      }
    }
    return Math.min(DURATION, this.origin + (this.clock() - this.epoch) / 1000);
  }

  useSilentClock(error) {
    this.silent = true;
    this.audio?.pause();
    this.origin = this.time;
    this.epoch = this.clock();
    this.onNotice(`配乐不可用，已静音继续：${error.message}`);
  }

  async play() {
    if (this.closed || this.running || this.starting || this.ended || this.session.failed) return;
    if (this.time >= DURATION) {
      if (this.consume(this.session.update(this.time))) {
        this.draw();
        this.ended = true;
        this.onEnd();
      }
      return;
    }
    const version = ++this.version;
    this.starting = true;
    if (this.time >= DIALOGUE_END && !this.silent) {
      try {
        const started = await this.audio.startAt(this.time - DIALOGUE_END);
        if (!started) return;
      } catch (error) {
        if (version !== this.version || this.closed || error.cancelled) return;
        this.useSilentClock(error);
      }
    }
    if (this.closed || version !== this.version) return;
    this.starting = false;
    this.origin = this.time;
    this.epoch = this.clock();
    this.running = true;
    this.schedule();
  }

  schedule() {
    this.frameId = this.requestFrame(() => this.frame());
  }

  consume(results) {
    for (const result of results) {
      this.onResult(result);
      if (result.grade === 'miss' && result.node.type === 'double') {
        // 失手回退检查点但演出不暂停：立即续播，页面只给非阻断提示。
        this.onFail(result.node);
        this.rollbackTo(result.node, true);
        return false;
      }
    }
    return true;
  }

  frame() {
    if (!this.running || this.closed) return;
    const previous = this.time;
    this.time = this.readTime();
    if (previous < DIALOGUE_END && this.time >= DIALOGUE_END && !this.silent) {
      this.time = DIALOGUE_END;
      this.running = false;
      this.draw();
      void this.play();
      return;
    }
    if (!this.consume(this.session.update(this.time))) return;
    this.draw();
    if (this.time >= DURATION) {
      this.pause(false);
      this.ended = true;
      this.onEnd();
      return;
    }
    this.schedule();
  }

  tap() {
    if (!this.running || this.closed || this.time < DIALOGUE_END) return;
    this.time = this.readTime();
    this.consume(this.session.tap(this.time, this.clock()));
    this.draw();
  }

  pause(capture = true) {
    if (capture && this.running) this.time = this.readTime();
    this.running = false;
    this.starting = false;
    this.session.firstTap = null;
    this.version += 1;
    if (this.frameId !== null) this.cancelFrame(this.frameId);
    this.frameId = null;
    this.audio?.pause();
  }

  rollbackTo(node, resume = false) {
    if (this.closed) return;
    this.pause(false);
    this.time = this.session.rollback(node);
    this.draw();
    if (resume) void this.play();
  }

  restart() {
    if (this.closed) return;
    this.pause(false);
    this.session = new CalibrationSession(this.renderer.impactCues);
    this.ended = false;
    this.time = 0;
    this.draw();
  }

  destroy() {
    this.pause(false);
    this.closed = true;
    this.audio?.destroy();
    this.renderer.destroy();
  }
}
