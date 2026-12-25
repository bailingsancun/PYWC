import test from 'node:test';
import assert from 'node:assert/strict';
import { BattlePlayback } from './playback.js';
import { MOVE_NODES } from './calibration.js';
import { DURATION } from './score.js';

const [parry, thrust] = MOVE_NODES;
const flush = () => new Promise(resolve => setImmediate(resolve));
const impact = (id, time) => ({ id, type: 'single', name: id, time });
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} != ${expected}`);

function deferred() {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

function fakeAudio() {
  return {
    starts: [], pauses: 0, destroyed: 0, position: 0, error: null, startBehavior: null,
    startAt(position) {
      this.starts.push(position);
      if (this.startBehavior) return this.startBehavior(position);
      this.position = position;
      return Promise.resolve(true);
    },
    time() { return this.position; },
    pause() { this.pauses += 1; },
    destroy() { this.destroyed += 1; },
  };
}

function harness(t, { audio = fakeAudio(), impactCues = [] } = {}) {
  let now = 0, sequence = 0;
  const queued = new Map();
  const cancelled = [], renders = [], ticks = [], results = [], failures = [], notices = [], ends = [];
  const renderer = {
    impactCues, destroyed: 0,
    render(value) { renders.push(value); },
    destroy() { this.destroyed += 1; },
  };
  const playback = new BattlePlayback({
    renderer, audio, clock: () => now,
    requestFrame(callback) { const id = ++sequence; queued.set(id, callback); return id; },
    cancelFrame(id) { cancelled.push(id); queued.delete(id); },
    onTick: value => ticks.push(value),
    onResult: value => results.push(value),
    onFail: value => failures.push(value),
    onNotice: value => notices.push(value),
    onEnd: () => ends.push(true),
  });
  t.after(() => { if (!playback.closed) playback.destroy(); });
  const h = {
    playback, audio, renderer, queued, cancelled, renders, ticks, results, failures, notices, ends,
    advance(seconds) { now += seconds * 1000; },
    setTime(time) {
      if (playback.time >= 17 && !playback.silent) {
        now += Math.max(0, time - 17 - audio.position) * 1000;
        audio.position = time - 17;
      } else now = playback.epoch + (time - playback.origin) * 1000;
    },
    frame() {
      assert.equal(queued.size, 1, 'exactly one animation frame should be queued');
      const [id, callback] = queued.entries().next().value;
      queued.delete(id);
      callback();
    },
    frameAt(time) { h.setTime(time); h.frame(); },
    tapAt(time) { h.setTime(time); playback.tap(); },
    async beginMusic() {
      await playback.play();
      h.frameAt(17);
      await flush();
      assert.equal(playback.running, true);
      assert.equal(playback.time, 17);
    },
    pass(node) {
      const before = results.length;
      h.tapAt(node.time - .2);
      h.tapAt(node.time);
      assert.equal(results.length, before + 1);
      assert.equal(results.at(-1).node.id, node.id);
      assert.equal(results.at(-1).grade, 'double');
    },
  };
  return h;
}

test('dialogue uses the injected clock; the music boundary waits for audio and ignores input while starting', async t => {
  const start = deferred();
  const h = harness(t);
  h.audio.startBehavior = () => start.promise;
  assert.equal(h.renders[0].time, 0);
  assert.equal(h.queued.size, 0);
  await h.playback.play();
  await h.playback.play();
  assert.equal(h.queued.size, 1);
  assert.deepEqual(h.audio.starts, []);
  h.frameAt(10);
  assert.equal(h.playback.time, 10);
  h.playback.tap();
  assert.deepEqual(h.results, []);

  // Even a large frame jump must not start music at the late wall-clock time.
  h.frameAt(70);
  assert.equal(h.playback.time, 17);
  assert.deepEqual(h.audio.starts, [0]);
  assert.equal(h.playback.starting, true);
  assert.equal(h.playback.running, false);
  assert.equal(h.queued.size, 0);
  h.audio.position = parry.music;
  h.playback.tap();
  h.playback.tap();
  assert.deepEqual(h.results, []);
  assert.equal(h.playback.session.firstTap, null);
  await h.playback.play();
  assert.deepEqual(h.audio.starts, [0]);

  h.advance(5);
  h.audio.position = 0;
  start.resolve(true);
  await flush();
  assert.equal(h.playback.starting, false);
  assert.equal(h.playback.running, true);
  h.frameAt(17.125);
  assert.equal(h.playback.time, 17.125);
  assert.equal(h.renders.at(-1).music, .125);
});

test('a silent frame jump chooses the earliest failed major, rolls back and keeps playing', async t => {
  const h = harness(t, { audio: null, impactCues: [impact('early', 20), impact('later', 40)] });
  await h.beginMusic();
  h.frameAt(1000);
  assert.deepEqual(h.results.map(result => [result.node.id, result.points]), [['early', 0], ['parry', -3]]);
  assert.deepEqual(h.failures, [parry]);
  assert.equal(h.playback.time, 17 + parry.resumeMusic);
  assert.equal(h.renders.at(-1).time, 17 + parry.resumeMusic);
  assert.equal(h.playback.running, true, 'silent rollback resumes synchronously');
  assert.equal(h.queued.size, 1);
  for (const id of ['early', 'later', 'thrust', 'cut']) assert.equal(h.playback.session.resolved.has(id), false);
  const before = h.results.length;
  h.tapAt(parry.time - .2);
  h.tapAt(parry.time);
  assert.equal(h.results.length, before + 2, 're-offered early cue expires again, then parry scores');
  assert.equal(h.results.at(-1).grade, 'double');
  assert.equal(h.playback.session.score, 3);
  assert.equal(h.failures.length, 1);
});

for (const [index, node] of MOVE_NODES.entries()) {
  test(`${node.id}: animation and resumed BGM both roll back to checkpoint ${[0, 18.6, 33.6][index]}`, async t => {
    const h = harness(t);
    await h.beginMusic();
    for (const earlier of MOVE_NODES.slice(0, index)) h.pass(earlier);
    // Jump beyond every remaining major: failure must still select this one.
    h.frameAt(DURATION);
    assert.deepEqual(h.failures, [node]);
    assert.equal(h.results.at(-1).points, -3);
    const score = Math.max(0, 3 * index - 3);
    assert.equal(h.playback.session.score, score);
    assert.equal(h.playback.running, false);
    assert.equal(h.queued.size, 0);
    assert.ok(h.audio.pauses > 0);

    const startsBefore = h.audio.starts.length;
    h.playback.rollbackTo(node);
    const checkpoint = [0, 18.6, 33.6][index];
    assert.equal(h.playback.time, 17 + checkpoint);
    assert.equal(h.renders.at(-1).time, 17 + checkpoint);
    near(h.renders.at(-1).music, checkpoint);
    assert.equal(h.playback.session.failed, null);
    assert.equal(h.playback.session.firstTap, null);
    assert.equal(h.playback.session.score, score);
    assert.deepEqual([...h.playback.session.passed], MOVE_NODES.slice(0, index).map(move => move.id));
    assert.equal(h.audio.starts.length, startsBefore, 'rollback must stay paused until explicitly resumed');
    assert.equal(h.queued.size, 0);
    await h.playback.play();
    near(h.audio.starts.at(-1), checkpoint);
    h.tapAt(17 + checkpoint + .1);
    h.tapAt(17 + checkpoint + .2);
    assert.equal(h.playback.session.score, score, 'the already-passed checkpoint move cannot score again');
    h.pass(node);
    assert.equal(h.playback.session.score, score + 3);
    assert.equal(h.playback.session.passed.size, index + 1);
    assert.equal(h.failures.length, 1);
  });
}

test('single hits and misses reopen per replay, not per duplicate tap, with no single-cue rollback', async t => {
  const hit = impact('hit', 20), missed = impact('missed', 21);
  const h = harness(t, { impactCues: [hit, missed] });
  await h.beginMusic();
  h.tapAt(hit.time);
  h.tapAt(hit.time);
  h.frameAt(missed.time + .25001);
  assert.deepEqual(h.results.map(result => [result.node.id, result.grade, result.delta]), [
    ['hit', 'perfect', 2], ['missed', 'miss', 0],
  ]);
  assert.equal(h.playback.running, true);
  assert.deepEqual(h.failures, []);
  h.frameAt(parry.time + .50001);
  assert.equal(h.playback.session.score, 0);
  h.playback.rollbackTo(parry);
  await h.playback.play();
  h.tapAt(hit.time);
  h.tapAt(hit.time);
  h.tapAt(missed.time);
  assert.deepEqual(h.results.slice(-2).map(result => [result.node.id, result.grade, result.delta]), [
    ['hit', 'perfect', 2], ['missed', 'perfect', 2],
  ]);
  assert.equal(h.playback.session.score, 4);
  assert.equal(h.failures.length, 1);
});

test('pause freezes animation, cancels its frame, and ignores input until audio resumes at that same music time', async t => {
  const h = harness(t);
  await h.beginMusic();
  h.frameAt(parry.time - .2);
  h.tapAt(parry.time - .2);
  assert.notEqual(h.playback.session.firstTap, null);
  h.setTime(parry.time - .1);
  const queuedId = h.queued.keys().next().value;
  const staleFrame = h.queued.get(queuedId);
  h.playback.pause();
  near(h.playback.time, parry.time - .1);
  assert.equal(h.queued.size, 0);
  assert.ok(h.cancelled.includes(queuedId));
  h.advance(100);
  h.audio.position = parry.music;
  h.playback.tap();
  h.playback.tap();
  staleFrame();
  assert.equal(h.playback.session.score, 0);
  assert.equal(h.playback.session.firstTap, null);
  near(h.playback.time, parry.time - .1);
  await h.playback.play();
  near(h.audio.starts.at(-1), parry.music - .1);
  h.tapAt(parry.time - .05);
  assert.equal(h.playback.session.score, 0);
  h.tapAt(parry.time);
  assert.equal(h.playback.session.score, 3);
  assert.equal(h.results.length, 1);
});

test('buffering cannot turn slow taps into a double, but a real quick pair can share one audio timestamp', async t => {
  const h = harness(t);
  await h.beginMusic();
  h.tapAt(parry.time - .2);
  h.advance(2);
  h.audio.position += .05;
  h.playback.tap();
  assert.equal(h.playback.session.score, 0);
  h.advance(.1);
  h.playback.tap();
  assert.equal(h.playback.session.score, 3);
  assert.equal(h.results.length, 1);
});

test('pausing at the captured endpoint settles once on resume without seeking past the audio', async t => {
  const h = harness(t);
  await h.beginMusic();
  for (const node of MOVE_NODES) h.pass(node);
  h.frameAt(DURATION - .01);
  h.setTime(DURATION + .01);
  h.playback.pause();
  assert.equal(h.playback.time, DURATION);
  assert.equal(h.ends.length, 0);
  const starts = h.audio.starts.length;
  await h.playback.play();
  await h.playback.play();
  assert.equal(h.ends.length, 1);
  assert.equal(h.audio.starts.length, starts);
  assert.equal(h.queued.size, 0);
  h.playback.restart();
  await h.beginMusic();
  assert.equal(h.playback.ended, false);
});

test('resuming a captured endpoint still resolves an unpassed major before any ending', async t => {
  const h = harness(t);
  await h.beginMusic();
  h.setTime(DURATION + 1);
  h.playback.pause();
  await h.playback.play();
  await flush();
  assert.deepEqual(h.failures, [parry]);
  assert.equal(h.ends.length, 0);
  assert.equal(h.playback.time, 17 + parry.resumeMusic);
  assert.equal(h.playback.running, true, 'failure rolls back and resumes instead of ending');
});

test('restart clears score, resolved and passed moves, pending taps, and failed state', async t => {
  const h = harness(t, { impactCues: [impact('impact', 20)] });
  await h.beginMusic();
  h.tapAt(20);
  h.pass(parry);
  h.tapAt(thrust.time - .2);
  assert.notEqual(h.playback.session.firstTap, null);
  assert.equal(h.playback.session.score, 5);
  h.playback.restart();
  assert.equal(h.playback.time, 0);
  assert.equal(h.renders.at(-1).time, 0);
  assert.equal(h.playback.running, false);
  assert.equal(h.playback.starting, false);
  assert.equal(h.queued.size, 0);
  assert.equal(h.playback.session.score, 0);
  assert.equal(h.playback.session.firstTap, null);
  assert.equal(h.playback.session.passed.size, 0);
  assert.equal(h.playback.session.resolved.size, 0);
  assert.equal(h.playback.session.failed, null);
  await h.beginMusic();
  h.frameAt(20.25001);
  h.pass(parry);
  assert.equal(h.playback.session.score, 3);
  h.frameAt(thrust.time + .50001);
  await flush();
  assert.equal(h.playback.session.failed, null, 'failure auto-rolls back and resumes');
  assert.equal(h.playback.time, 17 + thrust.resumeMusic);
  assert.equal(h.playback.session.score, 0);
  assert.equal(h.playback.running, true);
  h.playback.restart();
  assert.equal(h.playback.session.failed, null);
  assert.equal(h.playback.session.score, 0);
  assert.equal(h.ticks.at(-1).score, 0);
  assert.equal(h.ticks.at(-1).passed, 0);
});

for (const operation of ['pause', 'restart', 'destroy']) {
  test(`${operation} cancels a queued audio start; its late completion cannot resume or draw`, async t => {
    const pending = deferred();
    const h = harness(t);
    h.playback.rollbackTo(parry);
    h.audio.startBehavior = () => pending.promise;
    const start = h.playback.play();
    assert.equal(h.playback.starting, true);
    assert.equal(h.queued.size, 0);
    h.playback[operation]();
    const draws = h.renders.length;
    const time = h.playback.time;
    pending.resolve(true);
    await start;
    assert.equal(h.playback.running, false);
    assert.equal(h.playback.starting, false);
    assert.equal(h.playback.time, time);
    assert.equal(h.queued.size, 0);
    assert.equal(h.renders.length, draws);
    assert.deepEqual(h.notices, []);
    if (operation === 'destroy') {
      assert.equal(h.audio.destroyed, 1);
      assert.equal(h.renderer.destroyed, 1);
      await h.playback.play();
      h.playback.tap();
      h.playback.rollbackTo(parry);
      h.playback.restart();
      assert.equal(h.renders.length, draws);
    }
  });
}

test('destroy cancels an already-queued animation frame and stale callbacks are harmless', async t => {
  const h = harness(t);
  await h.beginMusic();
  const [id, callback] = h.queued.entries().next().value;
  const draws = h.renders.length;
  h.playback.destroy();
  assert.ok(h.cancelled.includes(id));
  assert.equal(h.queued.size, 0);
  callback();
  assert.equal(h.renders.length, draws);
  assert.equal(h.playback.running, false);
  assert.equal(h.audio.destroyed, 1);
  assert.equal(h.renderer.destroyed, 1);
});

test('a rejected stale start does not interrupt a newer resumed start or show a false audio notice', async t => {
  const pending = deferred();
  const h = harness(t);
  h.playback.rollbackTo(parry);
  h.audio.startBehavior = () => pending.promise;
  const staleStart = h.playback.play();
  h.playback.pause();
  h.audio.startBehavior = null;
  await h.playback.play();
  pending.reject(Object.assign(new Error('cancelled seek'), { cancelled: true }));
  await staleStart;
  assert.equal(h.playback.running, true);
  assert.equal(h.playback.starting, false);
  assert.equal(h.playback.silent, false);
  assert.equal(h.queued.size, 1);
  assert.deepEqual(h.notices, []);
});

for (const checkpoint of [0, 18.6, 33.6]) {
  test(`audio start failure falls back with notice at music ${checkpoint}, not the stale audio/wall-clock position`, async t => {
    const h = harness(t);
    const index = MOVE_NODES.findIndex(move => move.resumeMusic === checkpoint);
    const node = MOVE_NODES[index];
    await h.beginMusic();
    for (const earlier of MOVE_NODES.slice(0, index)) h.pass(earlier);
    h.frameAt(node.time + .50001);
    assert.deepEqual(h.failures, [node]);
    h.playback.rollbackTo(node);
    h.audio.position = 60;
    h.audio.startBehavior = async () => { throw new Error('seek failed'); };
    h.advance(100);
    await h.playback.play();
    near(h.audio.starts.at(-1), checkpoint);
    assert.equal(h.playback.silent, true);
    assert.equal(h.playback.running, true);
    assert.equal(h.playback.starting, false);
    assert.equal(h.notices.length, 1);
    assert.match(h.notices[0], /seek failed/);
    assert.ok(h.audio.pauses > 0);
    h.advance(.125);
    h.frame();
    near(h.playback.time, 17 + checkpoint + .125);
    near(h.renders.at(-1).music, checkpoint + .125);
    assert.equal(h.notices.length, 1);
  });
}

test('runtime audio failure switches to a silent clock anchored to the last displayed frame', async t => {
  const h = harness(t);
  await h.beginMusic();
  h.frameAt(20);
  h.audio.error = new Error('device audio lost');
  h.audio.position = 60;
  h.advance(100);
  h.frame();
  assert.equal(h.playback.time, 20);
  assert.equal(h.playback.silent, true);
  assert.equal(h.notices.length, 1);
  assert.match(h.notices[0], /device audio lost/);
  h.advance(.2);
  h.frame();
  near(h.playback.time, 20.2);
  assert.equal(h.notices.length, 1);
  assert.deepEqual(h.failures, []);
});

test('after all three successes a late frame clamps to the end, stops, and ends only once', async t => {
  const h = harness(t);
  await h.beginMusic();
  for (const node of MOVE_NODES) h.pass(node);
  const staleFrame = h.queued.values().next().value;
  h.frameAt(DURATION + 10);
  assert.equal(h.playback.time, DURATION);
  assert.equal(h.playback.session.score, 9);
  assert.equal(h.playback.running, false);
  assert.equal(h.queued.size, 0);
  assert.equal(h.ends.length, 1);
  assert.deepEqual(h.failures, []);
  staleFrame();
  await h.playback.play();
  assert.equal(h.ends.length, 1);
  assert.equal(h.queued.size, 0);
});
