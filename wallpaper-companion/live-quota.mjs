import { spawn } from 'node:child_process';
import { access, readdir } from 'node:fs/promises';
import { constants } from 'node:fs';
import path from 'node:path';
import { createInterface } from 'node:readline';

async function executable(filename) {
  try {
    await access(filename, constants.X_OK);
    return filename;
  } catch {
    return null;
  }
}

async function findCodex() {
  const windows = process.platform === 'win32';
  const basename = windows ? 'codex.exe' : 'codex';
  const override = process.env.CODEX_WALLPAPERS_CLI;
  if (override && path.isAbsolute(override) && path.basename(override).toLowerCase() === basename) {
    const installed = await executable(override);
    if (installed) return installed;
  }

  // Start an explicitly resolved executable, never a shell, a relative PATH entry or the cwd.
  const cwd = path.resolve('.');
  for (const entry of (process.env.PATH || '').split(path.delimiter)) {
    const dir = entry.replace(/^"(.*)"$/, '$1');
    if (!path.isAbsolute(dir) || path.relative(cwd, dir) === '') continue;
    const installed = await executable(path.join(dir, basename));
    if (installed) return installed;
  }
  const programFiles = process.env.ProgramW6432 || process.env.ProgramFiles;
  if (windows && programFiles && path.isAbsolute(programFiles)) {
    const apps = path.join(programFiles, 'WindowsApps');
    const packages = await readdir(apps).catch(() => []);
    const desktop = packages.filter(name => /^OpenAI\.Codex_\d+\./i.test(name))
      .sort((a, b) => b.localeCompare(a, 'en', {numeric: true}));
    for (const name of desktop) {
      const installed = await executable(path.join(apps, name, 'app', 'resources', basename));
      if (installed) return installed;
    }
  }
  return null;
}

export function accountQuota(result, observedAt) {
  const buckets = result?.rateLimitsByLimitId;
  const legacy = result?.rateLimits;
  // The backward-compatible bucket can itself be a named, model-specific pool.
  const snapshot = buckets?.codex ?? (legacy?.limitId === 'codex' || (!legacy?.limitId && !Object.keys(buckets || {}).length) ? legacy : null);
  if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) return null;
  if (!Object.hasOwn(snapshot, 'primary') && !Object.hasOwn(snapshot, 'secondary')) return null;
  const quota = { fiveHour: null, weekly: null, observedAt };
  for (const window of [snapshot.primary, snapshot.secondary]) {
    if (!window || !Number.isFinite(window.usedPercent) || window.usedPercent < 0) continue;
    const key = window.windowDurationMins === 300 ? 'fiveHour' : window.windowDurationMins === 10080 ? 'weekly' : null;
    if (key) {
      quota[key] = {
        remaining: Math.max(0, 100 - window.usedPercent),
        resetsAt: Number.isSafeInteger(window.resetsAt) && window.resetsAt > 0 ? window.resetsAt * 1000 : null,
      };
    }
  }
  return quota;
}

// One stdio client for one read. It never opens a thread, reads auth files or handles credentials.
export async function readAccountQuota(signal, { resolveCli = findCodex, launch = spawn, timeoutMs = 12000 } = {}) {
  const cli = await resolveCli();
  if (!cli || signal.aborted) return null;
  return new Promise(resolve => {
    const child = launch(cli, ['app-server'], {stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true});
    const lines = createInterface({input: child.stdout});
    let done = false;
    let initialized = false;
    let forceExit;
    const abort = () => finish(null);
    const timeout = setTimeout(abort, timeoutMs);
    const send = message => child.stdin.write(JSON.stringify(message) + '\n');

    function finish(quota, closed = false) {
      if (done) return;
      done = true;
      clearTimeout(timeout);
      signal.removeEventListener('abort', abort);
      lines.close();
      if (!closed) {
        child.stdin.end();
        if (quota) {
          // EOF lets the server shut down normally. Bound cleanup if the child ignores EOF.
          forceExit = setTimeout(() => child.kill(), 1000);
          forceExit.unref();
        } else {
          child.kill();
        }
      }
      resolve(quota);
    }

    signal.addEventListener('abort', abort, {once: true});
    child.once('error', abort);
    child.stdin.on('error', abort);
    child.once('close', () => { clearTimeout(forceExit); finish(null, true); });
    lines.on('line', line => {
      if (done) return;
      let message;
      try { message = JSON.parse(line); } catch { return; }
      if (message?.id === 1 && !initialized) {
        if (!message.result || message.error) return abort();
        initialized = true;
        send({method: 'initialized'});
        send({id: 2, method: 'account/rateLimits/read', params: {excludeResetCreditDetails: true}});
      } else if (message?.id === 2 && initialized) {
        finish(message.error ? null : accountQuota(message.result, Date.now()));
      }
    });
    send({id: 1, method: 'initialize', params: {clientInfo: {name: 'codex_wallpapers', title: 'CodexWallpapers', version: '1.0'}, capabilities: {}}});
  });
}

export function createLiveQuota({ query = readAccountQuota, now = Date.now } = {}) {
  let cached = null;
  let pending = null;
  let nextRead = 0;
  return {
    read() {
      if (!pending && now() >= nextRead) {
        const request = new AbortController();
        pending = request;
        nextRead = now() + 60000;
        Promise.resolve().then(() => query(request.signal)).then(result => {
          if (pending === request && result) cached = result;
        }).catch(() => { /* The collector can still serve the session log or the last known quota. */ })
          .finally(() => { if (pending === request) pending = null; });
      }
      return cached;
    },
    idle() {
      pending?.abort();
      pending = null;
      cached = null;
      nextRead = 0;
    },
  };
}
