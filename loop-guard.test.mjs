import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('./loop-guard.mjs', import.meta.url));
const event = (seq, extra = {}) => ({
  session: 's1', seq, action: 'build', target: 'masked:a1b2c3d4e5f60718',
  result: 'error', ...extra,
});

function run(events, ...options) {
  const directory = mkdtempSync(join(tmpdir(), 'loop-guard-'));
  try {
    const file = join(directory, 'events.jsonl');
    writeFileSync(file, events.map(item => typeof item === 'string' ? item : JSON.stringify(item)).join('\n'));
    const result = spawnSync(process.execPath, [cli, file, ...options], { encoding: 'utf8' });
    return { status: result.status, stderr: result.stderr, stdout: result.stdout,
      warnings: result.stdout.trim().split('\n').filter(Boolean).map(JSON.parse) };
  } finally {
    rmSync(directory, { recursive: true });
  }
}

test('warns once at the threshold and produces deterministic output', () => {
  const events = [1, 2, 3, 4].map(seq => event(seq));
  const result = run(events);
  assert.equal(result.status, 1);
  assert.deepEqual(result.warnings, [{
    ...(({ seq, ...rest }) => rest)(event(1)), count: 3, first_seq: 1, last_seq: 3,
    reason: 'consecutive_repetition_without_verified_progress',
  }]);
  assert.equal(run(events).stdout, result.stdout);
  assert.equal(run(events, '--threshold=5').status, 0);
});

test('success, verified progress, and changed outcomes reset the streak', () => {
  for (const reset of [{ result: 'success' }, { verified_progress: true }, { result: 'timeout' }]) {
    const events = [event(1), event(2), event(3, reset), event(4), event(5)];
    assert.equal(run(events).status, 0);
    assert.equal(run([...events, event(6)]).warnings[0].first_seq, 4);
  }
});

test('different targets and alternating keys do not combine', () => {
  const other = { target: 'masked:1122334455667788' };
  assert.equal(run([event(1), event(2, other), event(3, { target: 'masked:0000111122223333' })]).status, 0);
  assert.equal(run([event(1), event(2, other), event(3), event(4, other)]).status, 0);
});

test('duplicates are ignored, invalid and late events report line numbers, and processing continues', () => {
  const result = run([event(2), event(2), event(1), '{ private/path', event(3),
    event(4, { raw: 'private/path' })]);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /line 3: out_of_order/);
  assert.match(result.stderr, /line 4: invalid_json/);
  assert.doesNotMatch(result.stderr + result.stdout, /private\/path/);
  assert.equal(result.warnings[0].last_seq, 4);
});

test('interleaved sessions keep independent streaks', () => {
  const result = run([1, 2, 3].flatMap(seq => [event(seq), event(seq, { session: 's2' })]));
  assert.deepEqual(result.warnings.map(warning => warning.session), ['s1', 's2']);
});

test('expected controls break a streak, and a closed session rejects new events', () => {
  const events = [event(1), event(2), event(3, { expected: 'wait' }),
    event(4, { expected: 'poll' }), event(5, { expected: 'poll' }), event(6, { expected: 'poll' }),
    event(7), event(8), event(9), event(10, { result: 'closed' }), event(10, { result: 'closed' })];
  assert.equal(run(events).warnings[0].first_seq, 7);
  const closed = run([...events, event(11)]);
  assert.match(closed.stderr, /line 12: session_closed/);
  assert.equal(closed.status, 2);
});

test('rejects unmasked targets without echoing them', () => {
  const result = run([event(1, { target: 'C:/private/file' })]);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /line 1: invalid_event/);
  assert.doesNotMatch(result.stderr, /private/);
});
