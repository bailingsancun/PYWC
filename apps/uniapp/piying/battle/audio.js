export class BattleAudio {
  constructor(context, src, clock = () => Date.now()) {
    this.context = context;
    this.clock = clock;
    this.ready = false;
    this.closed = false;
    this.generation = 0;
    this.pending = new Set();
    this.listeners = [];
    this.anchor = clock();
    this.position = 0;
    this.lastTime = 0;
    this.waiting = false;
    this.playing = false;
    this.error = null;
    this.listen('Canplay', () => { this.ready = true; });
    this.listen('Error', error => { this.error = new Error(error?.errMsg || '配乐加载失败'); });
    this.listen('Waiting', () => { this.waiting = true; });
    this.listen('TimeUpdate', () => this.sync());
    context.autoplay = false;
    context.loop = false;
    context.obeyMuteSwitch = false;
    context.src = src;
  }

  listen(name, callback) {
    this.context[`on${name}`](callback);
    this.listeners.push([name, callback]);
  }

  wait(name, action, timeout = 5000) {
    if (this.closed) return Promise.reject(new Error('播放已关闭'));
    return new Promise((resolve, reject) => {
      let timer;
      const finish = error => {
        clearTimeout(timer);
        this.context[`off${name}`](done);
        this.context.offError(fail);
        this.pending.delete(cancel);
        error ? reject(error) : resolve();
      };
      const done = () => finish();
      const fail = error => finish(new Error(error?.errMsg || '配乐播放失败'));
      const cancel = () => finish(Object.assign(new Error('播放已取消'), { cancelled: true }));
      this.pending.add(cancel);
      this.context[`on${name}`](done);
      this.context.onError(fail);
      timer = setTimeout(() => finish(new Error('配乐响应超时')), timeout);
      try { action?.(); } catch (error) { finish(error); }
    });
  }

  async startAt(position) {
    if (this.closed) return false;
    this.playing = false;
    const generation = ++this.generation;
    if (this.error) throw this.error;
    if (!this.ready) await this.wait('Canplay');
    if (generation !== this.generation || this.closed) return false;
    this.context.pause();
    if ((this.context.currentTime || 0) !== position) {
      await this.wait('Seeked', () => this.context.seek(position), 2500);
    }
    if (generation !== this.generation || this.closed) return false;
    this.position = position;
    this.lastTime = position;
    this.anchor = this.clock();
    this.waiting = false;
    await this.wait('Play', () => this.context.play());
    if (generation !== this.generation || this.closed) return false;
    this.anchor = this.clock();
    this.playing = true;
    return true;
  }

  sync() {
    if (!this.playing) return;
    const position = this.context.currentTime || 0;
    if (position === this.position) return;
    this.position = position;
    this.anchor = this.clock();
    this.waiting = false;
  }

  time() {
    if (!this.playing) return this.lastTime;
    this.sync();
    if (!this.waiting) {
      this.lastTime = Math.max(this.lastTime, this.position + Math.min(.3, (this.clock() - this.anchor) / 1000));
    }
    return this.lastTime;
  }

  pause() {
    if (this.closed) return;
    this.lastTime = this.time();
    this.playing = false;
    this.generation += 1;
    for (const cancel of [...this.pending]) cancel();
    this.context.pause();
  }

  destroy() {
    if (this.closed) return;
    this.pause();
    this.closed = true;
    for (const [name, callback] of this.listeners) this.context[`off${name}`](callback);
    this.context.destroy();
  }
}
