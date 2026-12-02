import assert from 'node:assert/strict';
import { once } from 'node:events';
import { request } from 'node:http';
import test from 'node:test';
import { createCompanionServer, demandReader } from './server.mjs';

test('no log reads at startup or between wallpaper requests; multiple displays share a snapshot', () => {
  let at = 0, reads = 0, instances = 0;
  const state = demandReader(() => {
    instances++;
    return { collect() { return { count: ++reads }; } };
  }, () => at, { read: () => null, idle() {} });
  assert.equal(instances, 0);
  assert.equal(state.read().count, 1);
  at = 2500;
  assert.equal(state.read().count, 1);
  at = 5000;
  assert.equal(state.read().count, 2);
  at = 900000;
  state.idle();
  assert.equal(reads, 2);
  assert.equal(state.read().count, 3);
  assert.equal(instances, 2);
});

test('account reads work without a new log entry, expire at reset, and fall back to a newer log after a missed refresh', () => {
  let at = 100000;
  let account = null;
  const logs = { observedAt: 95000, fiveHour: { remaining: 80, resetsAt: 999999 }, weekly: { remaining: 55, resetsAt: 999999 } };
  let idle = false;
  const reader = demandReader(() => ({collect: () => ({quota: logs, sessions: []})}), () => at,
    {read: () => account, idle: () => { idle = true; }});
  assert.equal(reader.read().quotaSource, 'log');
  account = { observedAt: at + 100, fiveHour: null, weekly: { remaining: 0, resetsAt: 110000 } };
  at += 200;
  assert.equal(reader.read().quotaSource, 'account');
  assert.deepEqual(reader.read().quota, account);
  at = 110000;
  assert.equal(reader.read().quota.weekly, null);
  logs.observedAt = 155000;
  at = 170000;
  assert.equal(reader.read().quotaSource, 'log');
  assert.equal(reader.read().quota.weekly.remaining, 55);
  account = { observedAt: at, fiveHour: null, weekly: null };
  assert.deepEqual(reader.read().quota, account);
  reader.idle();
  assert.equal(idle, true);
});

test('launcher health probes never hydrate the collector', async () => {
  let reads = 0;
  const server = createCompanionServer({ read() { return { test: ++reads }; }, idle() {} });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const get = pathname => new Promise((resolve, reject) => {
    request({ hostname:'127.0.0.1', port:server.address().port, path:pathname, headers:{ Host:'127.0.0.1:47831' } }, res => {
      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => resolve(JSON.parse(body)));
    }).on('error', reject).end();
  });
  try {
    assert.equal((await get('/health')).protocol, 2);
    assert.equal(reads, 0);
    assert.equal((await get('/snapshot')).test, 1);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
});
