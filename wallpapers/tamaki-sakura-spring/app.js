/*!
MIT License

Copyright (c) 2026 QuotaCorner contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
(() => {
  const byId = id => document.getElementById(id);
  const stage = byId('stage');
  const formatTokens = new Intl.NumberFormat('en', {notation: 'compact', maximumFractionDigits: 1});
  const formatTime = new Intl.DateTimeFormat('zh-CN', {hour: '2-digit', minute: '2-digit', hour12: false});
  const windows = [
    ['fiveHour', '五小时剩余额度', 'var(--five-hour-accent, #94e5cd)'],
    ['weekly', '每周剩余额度', 'var(--weekly-accent, #ccb3fa)'],
  ];

  let snapshot = null;
  let lastSuccess = 0;
  let paused = false;
  let page = 0;
  let nextPage = Date.now() + 15000;

  function resize() {
    const scale = Math.min(innerWidth / 1672, innerHeight / 941);
    stage.style.transform = `translate(-50%, -50%) scale(${scale})`;
  }

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  const tokens = value => value == null ? '—' : formatTokens.format(value);
  const percent = value => value == null ? '—' : `${Math.round(value)}%`;

  function progress(value) {
    const track = element('div', 'bar');
    const fill = element('div', 'fill');
    fill.style.width = `${Math.max(0, Math.min(100, value ?? 0))}%`;
    track.setAttribute('aria-hidden', 'true');
    track.append(fill);
    return track;
  }

  function countdown(at) {
    if (!at) return '未提供重置时间';
    const minutes = Math.ceil((at - Date.now()) / 60000);
    if (minutes <= 0) return '已到重置时间，等待新读数';
    const days = Math.floor(minutes / 1440);
    const hours = Math.floor(minutes % 1440 / 60);
    return `${days ? days + '天 ' : ''}${hours}小时 ${minutes % 60}分后重置`;
  }

  function quotaCard(key, label, color) {
    const reading = snapshot?.quota?.[key];
    const card = element('article', reading ? 'quota' : 'quota unknown');
    card.style.setProperty('--accent', color);
    const head = element('div', 'quota-head');
    const value = element('strong', '', reading ? Math.round(reading.remaining) : '—');
    if (reading) value.append(element('small', '', '%'));
    head.append(element('h2', '', label), value);
    let detail = '等待本地数据服务';
    if (snapshot) detail = reading ? countdown(reading.resetsAt)
      : snapshot.quotaSource === 'account' ? '账户未返回此窗口的有效额度' : '暂无此窗口的有效额度记录';
    card.append(head, progress(reading?.remaining), element('div', 'reset', detail));
    return card;
  }

  function sessionRow(session) {
    const row = element('article', 'row');
    const project = element('div', 'project');
    const name = element('div', 'name');
    name.append(element('span', 'project-name', session.workspace), element('small', '', session.id?.slice(-4)));
    const action = element('div', 'operation');
    action.append(element('i', `status ${session.status}`), element('span', '', session.operation));
    project.append(name, action);

    const total = element('div', 'tokens');
    total.append(element('div', 'value', tokens(session.totalTokens)));
    const context = element('div', 'context');
    context.append(
      element('div', 'value', percent(session.contextPercent)),
      element('div', 'sub', `${tokens(session.contextTokens)} / ${tokens(session.contextWindow)}`),
      progress(session.contextPercent),
    );
    const cache = element('div', 'cache');
    cache.append(element('div', 'value', percent(session.cachePercent)), progress(session.cachePercent));
    row.append(project, total, context, cache);
    return row;
  }

  function render() {
    byId('quotas').replaceChildren(...windows.map(args => quotaCard(...args)));
    const sessions = snapshot?.sessions ?? [];
    const pageCount = Math.max(1, Math.ceil(sessions.length / 3));
    page %= pageCount;
    if (Date.now() >= nextPage) {
      page = (page + 1) % pageCount;
      nextPage = Date.now() + 15000;
    }
    byId('count').textContent = snapshot
      ? `${sessions.filter(s => s.status === 'working').length} 活跃 / ${sessions.length} 近期` : '';
    byId('paging').textContent = pageCount > 1 ? `${page + 1} / ${pageCount} · 15秒轮换` : '';
    const rows = byId('rows');
    rows.replaceChildren(...sessions.slice(page * 3, page * 3 + 3).map(sessionRow));
    if (!sessions.length) {
      const message = snapshot ? '最近 24 小时暂无可读取的 Codex 会话' : '启动本机 CodexWallpapers 采集器后，这里将显示会话用量。';
      rows.append(element('div', 'empty', message));
    }
    if (snapshot) {
      const observed = snapshot.quota?.observedAt;
      const age = observed && Date.now() - observed > 300000 ? '（较早）' : '';
      const timing = observed ? `额度读于 ${formatTime.format(observed)}${age}` : '额度暂无读数';
      byId('source').textContent = `${snapshot.source} · ${timing}`;
    }
  }

  function updateClock() {
    byId('clock').textContent = formatTime.format(new Date());
  }

  function health() {
    const fresh = lastSuccess && Date.now() - lastSuccess < 20000
      && !snapshot?.collectorError && Date.now() - snapshot.generatedAt < 20000;
    byId('dot').classList.toggle('live', Boolean(fresh));
    byId('connection').textContent = fresh ? '本地数据 · 5秒刷新'
      : lastSuccess ? '更新中断 · 上次读数' : '数据服务未连接';
  }


  let showUsage = false;
  let timer;
  let pending;
  const panel = byId('console');

  async function refresh() {
    if (paused || !showUsage || pending) return;
    const request = new AbortController();
    pending = request;
    const timeout = setTimeout(() => request.abort(), 4000);
    try {
      const response = await fetch('http://127.0.0.1:47831/snapshot', {
        signal: request.signal, cache: 'no-store',
      });
      if (response.ok) {
        const result = await response.json();
        if (pending === request && result.version === 1
            && Array.isArray(result.sessions) && Number.isFinite(result.generatedAt)) {
          snapshot = result;
          lastSuccess = Date.now();
        }
      }
    } catch { /* Retain the previous sample during a temporary disconnect. */ }
    finally {
      clearTimeout(timeout);
      if (pending === request) {
        pending = null;
        render(); health(); updateClock();
      }
    }
  }

  function updatePolling() {
    clearInterval(timer);
    if (pending) { pending.abort(); pending = null; }
    panel.hidden = !showUsage;
    stage.classList.toggle('with-usage', showUsage);
    if (paused || !showUsage) return;
    updateClock(); render(); health();
    refresh();
    timer = setInterval(refresh, 5000);
  }

  window.wallpaperPropertyListener = {
    applyUserProperties(properties) {
      if (properties.showusage && showUsage !== properties.showusage.value) {
        showUsage = properties.showusage.value === true;
        updatePolling();
      }
    },
    setPaused(value) {
      if (paused !== value) { paused = value; updatePolling(); }
    },
  };
  addEventListener('resize', resize);
  resize();
})();
