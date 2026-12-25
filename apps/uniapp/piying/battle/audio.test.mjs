import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { BattleAudio } from './audio.js';

const EVENTS = ['Canplay', 'Error', 'Waiting', 'TimeUpdate', 'Seeked', 'Play'];
const flush = () => new Promise(resolve => setImmediate(resolve));
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} != ${expected}`);

class FakeInnerAudio extends EventEmitter {
  constructor(position = 0) {
    super();
    this.currentTime = position;
    this.calls = [];
    for (const name of EVENTS) {
      this[`on${name}`] = callback => this.on(name, callback);
      this[`off${name}`] = callback => this.off(name, callback);
    }
  }

  pause() { this.calls.push(['pause']); }
  seek(position) { this.calls.push(['seek', position]); }
  play() { this.calls.push(['play']); }
  destroy() { this.calls.push(['destroy']); }
  seeked(position) { this.currentTime = position; this.emit('Seeked'); }
  count(method) { return this.calls.filter(([name]) => name === method).length; }
}

// Attach both handlers immediately, including when an assertion triggers cleanup cancellation.
function observe(promise) {
  const state = { status: 'pending', value: undefined, error: undefined };
  state.done = promise.then(
    value => { state.status = 'fulfilled'; state.value = value; },
    error => { state.status = 'rejected'; state.error = error; },
  );
  return state;
}

function harness(t, position = 0) {
  let now = 0;
  const context = new FakeInnerAudio(position);
  const audio = new BattleAudio(context, '/battle.mp3', () => now);
  t.after(() => { if (!audio.closed) audio.destroy(); });
  return { context, audio, advance(seconds) { now += seconds * 1000; } };
}

async function confirmedStart(h, position) {
  h.context.emit('Canplay');
  const start = observe(h.audio.startAt(position));
  if (h.context.listenerCount('Seeked')) {
    h.context.seeked(position);
    await flush();
  }
  assert.equal(h.context.listenerCount('Play'), 1, 'start must wait for a native Play event');
  h.context.emit('Play');
  await start.done;
  assert.equal(start.status, 'fulfilled');
  assert.equal(start.value, true);
}

test('start waits for Canplay, then Seeked, then Play instead of running at the old audio position', async t => {
  const h = harness(t);
  assert.equal(h.context.src, '/battle.mp3');
  assert.equal(h.context.autoplay, false);
  assert.equal(h.context.loop, false);
  const start = observe(h.audio.startAt(18.6));
  assert.deepEqual(h.context.calls, []);
  assert.equal(start.status, 'pending');
  h.context.emit('Canplay');
  await flush();
  assert.deepEqual(h.context.calls, [['pause'], ['seek', 18.6]]);
  assert.equal(start.status, 'pending');
  // Advancing currentTime alone is not a Seeked acknowledgement.
  h.context.currentTime = 18.6;
  h.advance(.5);
  await flush();
  assert.equal(h.context.count('play'), 0);
  h.context.emit('Seeked');
  await flush();
  assert.equal(h.context.count('play'), 1);
  assert.equal(start.status, 'pending');
  h.advance(.5);
  h.context.emit('Play');
  await start.done;
  assert.equal(start.status, 'fulfilled');
  assert.equal(start.value, true);
  near(h.audio.time(), 18.6);
  h.advance(.125);
  near(h.audio.time(), 18.725);
  assert.equal(h.audio.pending.size, 0);
  assert.equal(h.context.listenerCount('Seeked'), 0);
  assert.equal(h.context.listenerCount('Play'), 0);
  assert.equal(h.context.listenerCount('Error'), 1);
});

test('starting at an already-exact position avoids seeking but still waits for Play', async t => {
  const h = harness(t);
  h.context.emit('Canplay');
  const start = observe(h.audio.startAt(0));
  assert.equal(h.context.count('seek'), 0);
  assert.equal(h.context.count('play'), 1);
  assert.equal(start.status, 'pending');
  h.advance(.2);
  h.context.emit('Play');
  await start.done;
  assert.equal(start.value, true);
  near(h.audio.time(), 0);
  h.advance(.075);
  near(h.audio.time(), .075);
});

for (const operation of ['pause', 'destroy']) {
  for (const phase of ['Canplay', 'Seeked', 'Play']) {
    test(`${operation} cancels a pending ${phase} wait and late native events cannot start playback`, async t => {
      const h = harness(t);
      if (phase !== 'Canplay') h.context.emit('Canplay');
      const start = observe(h.audio.startAt(18.6));
      if (phase === 'Play') {
        h.context.seeked(18.6);
        await flush();
      }
      assert.equal(start.status, 'pending');
      const plays = h.context.count('play');
      h.audio[operation]();
      await start.done;
      assert.equal(start.status, 'rejected');
      assert.equal(start.error.cancelled, true);
      assert.equal(h.audio.pending.size, 0);
      assert.equal(h.context.listenerCount('Seeked'), 0);
      assert.equal(h.context.listenerCount('Play'), 0);
      h.context.emit('Canplay');
      h.context.seeked(18.6);
      h.context.emit('Play');
      await flush();
      assert.equal(h.context.count('play'), plays);
      if (operation === 'destroy') {
        assert.equal(h.context.count('destroy'), 1);
        for (const name of EVENTS) assert.equal(h.context.listenerCount(name), 0);
      } else {
        await confirmedStart(h, 33.6);
        assert.equal(h.context.count('play'), plays + 1);
        near(h.audio.time(), 33.6);
      }
    });
  }
}

for (const phase of ['Canplay', 'Seeked', 'Play']) {
  test(`native errors while waiting for ${phase} reject and never retry at the wrong position`, async t => {
    const h = harness(t);
    if (phase !== 'Canplay') h.context.emit('Canplay');
    const start = observe(h.audio.startAt(33.6));
    if (phase === 'Play') {
      h.context.seeked(33.6);
      await flush();
    }
    h.context.emit('Error', { errMsg: 'native seek/play failed' });
    await start.done;
    assert.equal(start.status, 'rejected');
    assert.match(start.error.message, /native seek\/play failed/);
    assert.match(h.audio.error.message, /native seek\/play failed/);
    assert.equal(h.audio.pending.size, 0);
    assert.equal(h.context.count('play'), phase === 'Play' ? 1 : 0);
    const calls = h.context.calls.length;
    h.context.emit('Canplay');
    h.context.seeked(33.6);
    h.context.emit('Play');
    await assert.rejects(h.audio.startAt(18.6), /native seek\/play failed/);
    assert.equal(h.context.calls.length, calls);
  });
}

test('Seeked timeout rejects instead of playing unseeked music; a late event does not resurrect the start', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const h = harness(t);
  h.context.emit('Canplay');
  const start = observe(h.audio.startAt(18.6));
  assert.equal(h.context.count('seek'), 1);
  t.mock.timers.tick(2499);
  await flush();
  assert.equal(start.status, 'pending');
  assert.equal(h.context.count('play'), 0);
  t.mock.timers.tick(1);
  await start.done;
  assert.equal(start.status, 'rejected');
  assert.match(start.error.message, /超时/);
  assert.equal(h.audio.pending.size, 0);
  h.context.seeked(18.6);
  await flush();
  assert.equal(h.context.count('play'), 0);
});

test('a synchronous seek exception is propagated without attempting Play', async t => {
  const h = harness(t);
  h.context.emit('Canplay');
  h.context.seek = () => { throw new Error('seek unavailable'); };
  await assert.rejects(h.audio.startAt(18.6), /seek unavailable/);
  assert.equal(h.context.count('play'), 0);
  assert.equal(h.context.listenerCount('Seeked'), 0);
  assert.equal(h.audio.pending.size, 0);
});

test('audio time interpolates between native samples, never goes backwards, and freezes while buffering', async t => {
  const h = harness(t);
  await confirmedStart(h, 18.6);
  h.advance(.1);
  near(h.audio.time(), 18.7);
  h.advance(.1);
  near(h.audio.time(), 18.8);
  h.context.currentTime = 18.8;
  h.context.emit('TimeUpdate');
  h.advance(.075);
  near(h.audio.time(), 18.875);
  h.context.currentTime = 18.79;
  h.context.emit('TimeUpdate');
  near(h.audio.time(), 18.875);
  h.context.currentTime = 19;
  h.context.emit('TimeUpdate');
  h.advance(.05);
  near(h.audio.time(), 19.05);
  h.context.emit('Waiting');
  h.advance(1);
  near(h.audio.time(), 19.05);
  h.context.currentTime = 19.15;
  h.context.emit('TimeUpdate');
  near(h.audio.time(), 19.15);
  h.advance(.05);
  near(h.audio.time(), 19.2);
});

test('a confirmed backward seek resets the monotonic clock to the rollback checkpoint', async t => {
  const h = harness(t);
  await confirmedStart(h, 33.6);
  h.advance(.1);
  near(h.audio.time(), 33.7);
  h.audio.pause();
  await confirmedStart(h, 18.6);
  near(h.audio.time(), 18.6);
  h.advance(.05);
  near(h.audio.time(), 18.65);
});

test('pause freezes the audio clock until another confirmed start', async t => {
  const h = harness(t);
  await confirmedStart(h, 18.6);
  h.advance(.05);
  const pausedTime = h.audio.time();
  near(pausedTime, 18.65);
  h.audio.pause();
  h.advance(.1);
  near(h.audio.time(), pausedTime);
  h.advance(1);
  near(h.audio.time(), pausedTime);
  await confirmedStart(h, 0);
  near(h.audio.time(), 0);
});

for (const stalePosition of [18.56, 18.64]) {
  test(`resuming music 18.6 from native ${stalePosition} still anchors precise checkpoint time`, async t => {
    const h = harness(t, stalePosition);
    await confirmedStart(h, 18.6);
    near(h.audio.time(), 18.6);
    h.advance(.025);
    near(h.audio.time(), 18.625);
    h.advance(.025);
    near(h.audio.time(), 18.65);
  });
}
