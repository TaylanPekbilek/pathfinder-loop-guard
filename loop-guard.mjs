import { createReadStream } from 'node:fs';
import { createInterface } from 'node:readline';

const label = /^[a-z][a-z0-9_-]{0,63}$/;
const maskedTarget = /^masked:[0-9a-f]{16,64}$/;
const matches = (pattern, value) => typeof value === 'string' && pattern.test(value);

function validEvent(event) {
  return event !== null && typeof event === 'object' &&
    matches(label, event.session) &&
    Number.isSafeInteger(event.seq) && event.seq > 0 &&
    matches(label, event.action) && matches(maskedTarget, event.target) &&
    matches(label, event.result) &&
    (!Object.hasOwn(event, 'verified_progress') || typeof event.verified_progress === 'boolean') &&
    (!Object.hasOwn(event, 'expected') || ['wait', 'poll'].includes(event.expected));
}

function observe(sessions, event, threshold) {
  const { session, seq, action, target, result, verified_progress, expected } = event;
  if (!sessions.has(session)) {
    sessions.set(session, { seen: new Set(), lastSeq: 0, closed: false, streak: null });
  }
  const state = sessions.get(session);
  if (state.seen.has(seq)) return {};
  if (state.closed) return { error: 'session_closed' };
  if (seq <= state.lastSeq) return { error: 'out_of_order' };
  state.seen.add(seq);
  state.lastSeq = seq;
  state.closed = result === 'closed';

  if (state.closed || result === 'success' || verified_progress || expected) {
    state.streak = null;
    return {};
  }
  const key = JSON.stringify([session, action, target, result]);
  if (state.streak?.key !== key) {
    state.streak = { key, firstSeq: seq, count: 0 };
  }
  const streak = state.streak;
  streak.count += 1;
  if (streak.count !== threshold) return {};
  return { warning: {
    session, action, target, result, count: streak.count,
    first_seq: streak.firstSeq, last_seq: seq,
    reason: 'consecutive_repetition_without_verified_progress',
  } };
}

async function main(args) {
  const [file, option] = args;
  const threshold = option === undefined ? 3 : Number(/^--threshold=([0-9]+)$/.exec(option)?.[1]);
  if (!file || file.startsWith('--') || args.length > 2 ||
      !Number.isSafeInteger(threshold) || threshold < 2) {
    console.error('Usage: node loop-guard.mjs FILE [--threshold=N], N >= 2');
    return 2;
  }

  const sessions = new Map();
  let lineNumber = 0;
  let hasWarning = false;
  let hasError = false;
  function report(error) {
    console.error(`line ${lineNumber}: ${error}`);
    hasError = true;
  }

  try {
    const input = createReadStream(file, { encoding: 'utf8' });
    const lines = createInterface({ input, crlfDelay: Infinity });
    for await (let line of lines) {
      lineNumber += 1;
      if (lineNumber === 1 && line.startsWith('\uFEFF')) line = line.slice(1);
      if (!line.trim()) continue;
      let event;
      try {
        event = JSON.parse(line);
      } catch {
        report('invalid_json');
        continue;
      }
      if (!validEvent(event)) {
        report('invalid_event');
        continue;
      }
      const { warning, error } = observe(sessions, event, threshold);
      if (error) report(error);
      if (warning) {
        console.log(JSON.stringify(warning));
        hasWarning = true;
      }
    }
  } catch {
    console.error('input_read_error');
    return 2;
  }
  if (hasError) return 2;
  return hasWarning ? 1 : 0;
}

process.exitCode = await main(process.argv.slice(2));
