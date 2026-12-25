import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CalibrationSession, DOUBLE_WINDOW, SINGLE_WINDOW, PERFECT_WINDOW,
  DOUBLE_TAP_GAP, MOVE_NODES, halfWindow,
} from './calibration.js';
import { DIALOGUE_END } from './score.js';

// Larger than floating-point noise; still only ten microseconds outside an edge.
const OUTSIDE = .00001;
const [parry, thrust, cut] = MOVE_NODES;
const impact = (id, time) => ({ id, type: 'single', name: id, time });

function pass(session, node) {
  assert.deepEqual(session.tap(node.time - .2), []);
  const results = session.tap(node.time);
  assert.equal(results.length, 1);
  assert.equal(results[0].node.id, node.id);
  assert.equal(results[0].grade, 'double');
  assert.equal(results[0].delta, 3);
}

function beforeMove(index) {
  const session = new CalibrationSession();
  for (const node of MOVE_NODES.slice(0, index)) pass(session, node);
  return session;
}

function onlyResult(results, node, grade, points, delta, score) {
  assert.equal(results.length, 1);
  assert.deepEqual(results[0], { node, grade, points, delta, score });
}

test('the original three moves keep their music times, checkpoints, and window sizes', () => {
  assert.equal(DIALOGUE_END, 17);
  assert.deepEqual(MOVE_NODES.map(({ id, type, music, resumeMusic, time }) => (
    { id, type, music, resumeMusic, time }
  )), [
    { id: 'parry', type: 'double', music: 18.6, resumeMusic: 0, time: 17 + 18.6 },
    { id: 'thrust', type: 'double', music: 33.6, resumeMusic: 18.6, time: 17 + 33.6 },
    { id: 'cut', type: 'double', music: 60.2, resumeMusic: 33.6, time: 17 + 60.2 },
  ]);
  assert.equal(DOUBLE_WINDOW, 1);
  assert.equal(SINGLE_WINDOW, .5);
  assert.equal(PERFECT_WINDOW, .2);
  assert.equal(DOUBLE_TAP_GAP, .35);
  assert.equal(halfWindow(parry), .5);
  assert.equal(halfWindow(impact('hit', 20)), .25);
});

for (const [index, node] of MOVE_NODES.entries()) {
  for (const [label, first, second] of [
    ['opening edge and 350 ms gap', -.5, -.15],
    ['closing edge and 350 ms gap', .15, .5],
  ]) {
    test(`${node.id}: +3 at the inclusive ${label}, never twice`, () => {
      const session = beforeMove(index);
      assert.equal(session.active(node.time + first), node);
      assert.deepEqual(session.tap(node.time + first), []);
      onlyResult(session.tap(node.time + second), node, 'double', 3, 3, 3 * (index + 1));
      assert.equal(session.firstTap, null);
      assert.equal(session.passed.has(node.id), true);
      assert.equal(session.resolved.has(node.id), true);
      assert.deepEqual(session.tap(node.time + second), []);
      assert.deepEqual(session.tap(node.time + .5), []);
      assert.deepEqual(session.update(node.time + .5 + OUTSIDE), []);
      assert.equal(session.score, 3 * (index + 1));
    });
  }

  test(`${node.id}: the deadline is inclusive; failure is -3, floored at zero, once`, () => {
    const session = beforeMove(index);
    assert.deepEqual(session.update(node.time + .5), []);
    assert.equal(session.active(node.time + .5), node);
    const previous = 3 * index;
    const expected = Math.max(0, previous - 3);
    onlyResult(session.update(node.time + .5 + OUTSIDE), node, 'miss', -3, expected - previous, expected);
    assert.equal(session.failed, node);
    assert.equal(session.active(node.time), null);
    assert.deepEqual(session.update(1000), []);
    assert.deepEqual(session.tap(node.time), []);
    assert.equal(session.score, expected);
  });
}

test('a tap before the double window is not saved as the first half of a double tap', () => {
  const session = new CalibrationSession();
  assert.equal(session.active(parry.time - .5 - OUTSIDE), null);
  assert.deepEqual(session.tap(parry.time - .5 - OUTSIDE), []);
  assert.equal(session.firstTap, null);
  assert.deepEqual(session.tap(parry.time - .25), []);
  assert.equal(session.score, 0);
  onlyResult(session.tap(parry.time), parry, 'double', 3, 3, 3);
});

test('a second tap after the double window fails even when the gap is below 350 ms', () => {
  const session = new CalibrationSession();
  assert.deepEqual(session.tap(parry.time + .4), []);
  onlyResult(session.tap(parry.time + .5 + OUTSIDE), parry, 'miss', -3, 0, 0);
  assert.equal(session.passed.size, 0);
  assert.equal(session.firstTap, null);
});

test('350 ms plus ten microseconds does not complete a double; a fresh pair can succeed', () => {
  const session = new CalibrationSession();
  session.tap(parry.time - .4);
  const replacement = parry.time - .4 + .35 + OUTSIDE;
  assert.deepEqual(session.tap(replacement), []);
  assert.equal(session.score, 0);
  assert.deepEqual(session.firstTap, { id: parry.id, at: replacement * 1000 });
  onlyResult(session.tap(replacement + .2), parry, 'double', 3, 3, 3);
});

test('being inside the one-second window is not enough when the two taps are a second apart', () => {
  const session = new CalibrationSession();
  session.tap(parry.time - .5);
  assert.deepEqual(session.tap(parry.time + .5), []);
  assert.equal(session.score, 0);
  onlyResult(session.update(parry.time + .5 + OUTSIDE), parry, 'miss', -3, 0, 0);
});

test('a duplicate timestamp is not a second physical tap and a resolved move cannot score again', () => {
  const session = new CalibrationSession();
  const time = parry.time - .1;
  assert.deepEqual(session.tap(time), []);
  assert.deepEqual(session.tap(time), []);
  assert.equal(session.score, 0);
  assert.equal(session.passed.size, 0);
  onlyResult(session.tap(time + .1), parry, 'double', 3, 3, 3);
  assert.deepEqual(session.tap(time + .1), []);
  assert.deepEqual(session.tap(time + .2), []);
  assert.equal(session.score, 3);
});

test('no-cue taps and early previews never award points or retain taps', () => {
  const session = new CalibrationSession();
  for (const time of [0, 17, parry.time - 1.5, parry.time - .5 - OUTSIDE]) {
    assert.deepEqual(session.tap(time), []);
    assert.equal(session.active(time), null);
    assert.equal(session.firstTap, null);
  }
  assert.equal(session.upcoming(parry.time - 1.5), parry);
  assert.equal(session.upcoming(parry.time - .5), null);
  pass(session, parry);
  assert.deepEqual(session.tap(parry.time + 1), []);
  assert.equal(session.score, 3);
});

for (const [offset, grade, points] of [
  [-.25, 'normal', 1], [-.1 - OUTSIDE, 'normal', 1],
  [-.1, 'perfect', 2], [0, 'perfect', 2], [.1, 'perfect', 2],
  [.1 + OUTSIDE, 'normal', 1], [.25, 'normal', 1],
]) {
  test(`single impact at offset ${offset}: ${grade} +${points}, inclusive edges, no duplicate score`, () => {
    const cue = impact('impact', 20);
    const session = new CalibrationSession([cue]);
    assert.equal(session.active(cue.time + offset), cue);
    onlyResult(session.tap(cue.time + offset), cue, grade, points, points, points);
    assert.deepEqual(session.tap(cue.time + offset), []);
    assert.deepEqual(session.tap(cue.time + .25), []);
    assert.deepEqual(session.update(cue.time + .25 + OUTSIDE), []);
    assert.equal(session.passed.size, 0);
    assert.equal(session.failed, null);
    assert.equal(session.score, points);
  });
}

test('single taps just outside ±250 ms cannot score; a missed single is zero with no rollback', () => {
  const cue = impact('impact', 20);
  const session = new CalibrationSession([cue]);
  assert.deepEqual(session.tap(cue.time - .25 - OUTSIDE), []);
  assert.equal(session.firstTap, null);
  assert.deepEqual(session.update(cue.time + .25), []);
  onlyResult(session.tap(cue.time + .25 + OUTSIDE), cue, 'miss', 0, 0, 0);
  assert.equal(session.failed, null);
  assert.deepEqual(session.update(21), []);
  assert.deepEqual(session.tap(21), []);
  pass(session, parry);
  assert.equal(session.score, 3);
});

test('a -3 failure from a two-point score reports the actual -2 delta and never a negative score', () => {
  const cue = impact('impact', 20);
  const session = new CalibrationSession([cue]);
  session.tap(cue.time);
  onlyResult(session.update(parry.time + .5 + OUTSIDE), parry, 'miss', -3, -2, 0);
  session.rollback(parry);
  onlyResult(session.update(cue.time + .25 + OUTSIDE), cue, 'miss', 0, 0, 0);
  onlyResult(session.update(parry.time + .5 + OUTSIDE), parry, 'miss', -3, 0, 0);
});

test('a large time jump resolves earlier singles but stops at the earliest failed major', () => {
  const early = impact('early', 20);
  const later = impact('later', 40);
  const session = new CalibrationSession([later, early]);
  const results = session.update(1000);
  assert.deepEqual(results.map(result => [result.node.id, result.points]), [['early', 0], ['parry', -3]]);
  assert.equal(session.failed, parry);
  for (const node of [later, thrust, cut]) assert.equal(session.resolved.has(node.id), false);
  assert.deepEqual(session.update(1001), []);
});

test('rollback retains passed majors and score, but reopens hit and missed singles on replay', () => {
  const beforeCheckpoint = impact('before', 20);
  const hit = impact('hit', 40);
  const missed = impact('missed', 41);
  const session = new CalibrationSession([missed, beforeCheckpoint, hit]);
  session.tap(beforeCheckpoint.time);
  pass(session, parry);
  session.tap(hit.time);
  onlyResult(session.update(missed.time + .25 + OUTSIDE), missed, 'miss', 0, 0, 7);
  onlyResult(session.update(thrust.time + .5 + OUTSIDE), thrust, 'miss', -3, -3, 4);

  assert.equal(session.rollback(thrust), 17 + 18.6);
  assert.equal(session.failed, null);
  assert.equal(session.firstTap, null);
  assert.equal(session.score, 4);
  assert.deepEqual([...session.passed], ['parry']);
  assert.equal(session.resolved.has(parry.id), true);
  assert.equal(session.resolved.has(beforeCheckpoint.id), true);
  for (const node of [hit, missed, thrust]) assert.equal(session.resolved.has(node.id), false);
  assert.deepEqual(session.tap(parry.time), []);
  assert.deepEqual(session.tap(parry.time + .1), []);
  onlyResult(session.tap(hit.time), hit, 'perfect', 2, 2, 6);
  onlyResult(session.tap(missed.time), missed, 'perfect', 2, 2, 8);
  pass(session, thrust);
  assert.equal(session.score, 11);
});

test('rollback explicitly clears a pending first tap rather than pairing it with the new encounter', () => {
  const session = new CalibrationSession();
  session.tap(parry.time - .2);
  assert.notEqual(session.firstTap, null);
  assert.equal(session.rollback(parry), 17);
  assert.equal(session.firstTap, null);
  assert.deepEqual(session.tap(parry.time - .1), []);
  assert.equal(session.score, 0);
  onlyResult(session.tap(parry.time), parry, 'double', 3, 3, 3);
});

for (const [index, node] of MOVE_NODES.entries()) {
  test(`${node.id}: rollback returns absolute 17 + checkpoint and preserves every earlier passed move`, () => {
    const session = beforeMove(index);
    session.update(node.time + .5 + OUTSIDE);
    const score = session.score;
    assert.equal(session.rollback(node), 17 + [0, 18.6, 33.6][index]);
    assert.deepEqual([...session.passed], MOVE_NODES.slice(0, index).map(move => move.id));
    assert.equal(session.score, score);
    assert.equal(session.resolved.has(node.id), false);
    assert.equal(session.failed, null);
    pass(session, node);
    assert.equal(session.score, score + 3);
  });
}
