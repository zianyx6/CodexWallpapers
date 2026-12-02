import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { PassThrough, Writable } from 'node:stream';
import { setImmediate as tick } from 'node:timers/promises';
import test from 'node:test';
import { accountQuota, createLiveQuota, readAccountQuota } from './live-quota.mjs';

const weekly = {windowDurationMins: 10080, usedPercent: 52, resetsAt: 1796791926};
const hourly = {windowDurationMins: 300, usedPercent: 0, resetsAt: null};
const account = {rateLimitsByLimitId: {codex: {primary: weekly, secondary: null}}};

test('weekly-only Codex bucket is authoritative even with model-only or legacy five-hour buckets', () => {
  const result = accountQuota({
    rateLimits: {primary: hourly},
    rateLimitsByLimitId: {codex: {primary: weekly}, model: {primary: hourly}},
    accountId: 'PRIVATE',
  }, 101);
  assert.deepEqual(result, {observedAt: 101, fiveHour: null, weekly: {remaining: 48, resetsAt: 1796791926000}});
  assert.equal(accountQuota({rateLimits: {limitId: 'model', primary: hourly}}, 100), null);
  assert.equal(accountQuota({rateLimitsByLimitId: {codex: {}}}, 100), null);
  assert.equal(accountQuota({rateLimits: {primary: hourly}, rateLimitsByLimitId: {model: {primary: hourly}}}, 100), null);
  assert.equal(accountQuota({rateLimits: {primary: hourly, secondary: weekly}}, 100).fiveHour.remaining, 100);
  assert.deepEqual(accountQuota({rateLimitsByLimitId: {codex: {primary: null, secondary: null}}}, 100), {observedAt: 100, fiveHour: null, weekly: null});
});

function fakeProcess(answer) {
  const child = new EventEmitter();
  const sent = [];
  child.stdout = new PassThrough();
  child.stdin = new Writable({
    write(chunk, encoding, callback) {
      const message = JSON.parse(chunk);
      sent.push(message.method);
      const response = answer(message);
      if (response) queueMicrotask(() => child.stdout.write(JSON.stringify(response) + '\n'));
      callback();
    },
  });
  child.kill = () => { child.killed = true; child.stdout.end(); child.emit('close'); };
  child.stdin.on('finish', () => { child.stdout.end(); child.emit('close'); });
  return {child, sent, options: {resolveCli: async () => '/test/codex', launch: () => child, timeoutMs: 1000}};
}

test('stdio initializes, requests only account limits, discards other fields and closes stdin', async () => {
  const proc = fakeProcess(message => {
    if (message.id === 1) return {id: 1, result: {}};
    if (message.id === 2) {
      assert.deepEqual(message.params, {excludeResetCreditDetails: true});
      return {id: 2, result: {...account, accountId: 'private'}};
    }
  });
  const quota = await readAccountQuota(new AbortController().signal, proc.options);
  assert.equal(quota.weekly.remaining, 48);
  assert.deepEqual(proc.sent, ['initialize', 'initialized', 'account/rateLimits/read']);
  assert.equal(proc.child.stdin.writableEnded, true);
  assert.ok(!JSON.stringify(quota).includes('private'));
});

test('auth errors, timeouts, and idle aborts terminate an unfinished read', async () => {
  for (const scenario of ['auth', 'timeout', 'abort']) {
    const proc = fakeProcess(message => {
      if (scenario === 'auth' && message.id === 1) return {id: 1, result: {}};
      if (scenario === 'auth' && message.id === 2) return {id: 2, error: {code: -32600}};
    });
    const controller = new AbortController();
    if (scenario === 'abort') setImmediate(() => controller.abort());
    assert.equal(await readAccountQuota(controller.signal, {...proc.options, timeoutMs: 30}), null);
    assert.equal(proc.child.killed, true);
  }
});

test('reads are demand-driven, throttled across displays, and late results after idle are ignored', async () => {
  let now = 0;
  const calls = [];
  const live = createLiveQuota({now: () => now, query: signal => new Promise(resolve => calls.push({signal, resolve}))});
  assert.equal(calls.length, 0);
  assert.equal(live.read(), null);
  assert.equal(live.read(), null);
  await tick();
  const first = accountQuota(account, 100);
  calls[0].resolve(first);
  await tick();
  assert.deepEqual(live.read(), first);
  now = 59999;
  live.read();
  await tick();
  assert.equal(calls.length, 1);
  now++;
  assert.deepEqual(live.read(), first);
  await tick();
  calls[1].resolve(null);
  await tick();
  assert.equal(live.read().observedAt, 100);
  now += 60000;
  live.read();
  await tick();
  live.idle();
  assert.equal(calls[2].signal.aborted, true);
  calls[2].resolve(first);
  await tick();
  assert.equal(live.read(), null);
  live.idle();
});
