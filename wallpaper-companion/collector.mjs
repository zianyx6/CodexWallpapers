import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const finite = n => typeof n === 'number' && Number.isFinite(n) && n >= 0 ? n : null;
const pct = n => finite(n) === null ? null : Math.min(100, n);
const DAY = 86400000;
const windowKey = minutes => minutes === 300 ? 'fiveHour' : minutes === 10080 ? 'weekly' : null;
const isQuotaWindow = w => w && windowKey(w.window_minutes) && finite(w.used_percent) !== null;
const leaf = p => String(p || '').replace(/\\/g, '/').split('/').filter(Boolean).pop() || '未命名项目';
export function parseRecords(lines, state = {}) {
  for (const line of lines) {
    // Never retain prompts, replies, tool arguments or tool output.
    if (!/"(?:session_meta|turn_context|event_msg|response_item)"/.test(line)) continue;
    let e; try { e = JSON.parse(line); } catch { continue; }
    const p = e.payload || {}, at = Date.parse(e.timestamp);
    if (Number.isFinite(at)) state.lastEventAt = Math.max(state.lastEventAt || 0, at);
    if (e.type === 'session_meta') {
      state.hasMetadata = true;
      if (!state.id) state.id = p.id || p.session_id;
      state.workspace = leaf(p.cwd);
      state.internal = Boolean(p.source && typeof p.source === 'object' && p.source.subagent);
      state.provider = p.model_provider;
    }
    if (e.type === 'turn_context') { if (p.model) state.model = p.model; if (p.cwd) state.workspace = leaf(p.cwd); }
    if (e.type === 'event_msg') {
      if (['task_started','turn_started'].includes(p.type)) { state.status = 'working'; state.operation = '正在处理'; state.activityAt = at; }
      if (['task_complete','task_completed','turn_complete','turn_aborted'].includes(p.type)) { state.status = 'idle'; state.operation = p.type === 'turn_aborted' ? '已中止' : '已完成'; state.activityAt = at; }
      if (p.type === 'token_count') {
        if (p.info) { state.usage = p.info; state.usageAt = at; }
        const q = p.rate_limits;
        if (q && (!q.limit_id || q.limit_id === 'codex') && [q.primary, q.secondary].some(isQuotaWindow)
            && Number.isFinite(at) && (!state.quotaAt || at >= state.quotaAt)) {
          state.quota = {primary:q.primary, secondary:q.secondary};
          state.quotaAt = at;
        }
      }
    }
    if (e.type === 'response_item' && ['function_call','custom_tool_call'].includes(p.type)) {
      const n = String(p.name || '');
      state.operation = /imagegen|image_gen/.test(n) ? '正在生成图像' : /apply_patch|write_file|edit_file/.test(n) ? '正在修改文件' : /exec_command|shell|write_stdin/.test(n) ? '正在运行命令' : /web|search|browse/.test(n) ? '正在查询资料' : '正在调用工具';
      state.status = 'working'; state.activityAt = at;
    }
    if (e.type === 'response_item' && p.type === 'message' && p.role === 'assistant' && p.phase !== 'final_answer' && state.status !== 'idle') { state.operation = '正在输出'; state.activityAt = at; }
  }
  return state;
}
export function quotaWindows(q, observedAt, now = Date.now()) {
  const out = {fiveHour:null, weekly:null, observedAt:observedAt || null};
  for (const w of [q?.primary, q?.secondary]) {
    if (!isQuotaWindow(w)) continue;
    const resetsAt = finite(w.resets_at) === null ? null : w.resets_at * 1000;
    const expires = resetsAt ?? (observedAt + w.window_minutes * 60000);
    if (expires > now) out[windowKey(w.window_minutes)] = {remaining:100 - pct(w.used_percent), resetsAt};
  }
  return out;
}
export function publicSession(s, now = Date.now()) {
  const last = s.usage?.last_token_usage, total = s.usage?.total_token_usage;
  const input = finite(last?.input_tokens), cached = finite(last?.cached_input_tokens), window = finite(s.usage?.model_context_window);
  const updatedAt = s.lastEventAt || s.modified;
  const stale = now - updatedAt > 120000;
  return {id:s.id, workspace:s.workspace || '未命名项目', model:s.model || '', updatedAt, usageAt:s.usageAt || null,
    status:stale ? 'quiet' : s.status || 'recent', operation:stale ? '近期无日志更新' : s.operation || '近期有活动',
    totalTokens:finite(total?.total_tokens), contextTokens:input, contextWindow:window,
    contextPercent:input !== null && window > 0 ? pct(input/window*100) : null,
    cachePercent:input > 0 && cached !== null ? pct(cached/input*100) : null};
}
function segment(file, start, length) {
  const fd = fs.openSync(file, 'r');
  try { const b = Buffer.alloc(length); const n = fs.readSync(fd,b,0,length,start); return b.subarray(0,n); } finally { fs.closeSync(fd); }
}
// Only advance past a complete JSONL record. The byte before a bounded tail
// distinguishes a line boundary from the middle of a (possibly UTF-8) value.
function readRecords(file, offset, size, limit, state) {
  const start = Math.max(offset, size - limit);
  const pos = start > offset ? start - 1 : start;
  const bytes = segment(file, pos, size - pos);
  const end = bytes.lastIndexOf(10);
  if (end < 0) return offset;
  const first = pos === start ? 0 : bytes.indexOf(10) + 1;
  if (first <= end) parseRecords(bytes.toString('utf8', first, end).split('\n'), state);
  return pos + end + 1;
}
function hydrate(file, size) {
  const id = path.basename(file).match(/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/ig)?.at(-1);
  const state = {id};
  // session_meta can contain long instructions. Grow the header only when
  // necessary; normal logs need a few KB to classify the provider/subagent.
  let length = Math.min(size, 32 * 1024);
  let head = segment(file, 0, length);
  while (!head.includes(10) && length < Math.min(size, 2 * 1024 * 1024)) {
    length = Math.min(size, length * 2);
    head = segment(file, 0, length);
  }
  const newline = head.lastIndexOf(10);
  if (newline >= 0) parseRecords(head.toString('utf8', 0, newline).split('\n'), state);
  const offset = newline + 1;
  if (state.provider && state.provider !== 'openai') return {state, offset:size};
  const smallTail = 128 * 1024;
  if (size - offset > smallTail) {
    const latest = {};
    const next = readRecords(file, offset, size, smallTail, latest);
    if (latest.quotaAt && (state.internal || (latest.usage && latest.activityAt))) {
      return {state:Object.assign(state, latest), offset:next};
    }
  }
  const tailLimit = 4 * 1024 * 1024;
  if (size - offset > tailLimit) {
    // A long tool result can occupy the entire tail. Keep early usage and
    // quota events if no newer evidence of those fields is available.
    const headEnd = Math.min(size - tailLimit, 2 * 1024 * 1024);
    if (offset < headEnd) readRecords(file, offset, headEnd, headEnd-offset, state);
  }
  return {state, offset:readRecords(file, offset, size, tailLimit, state)};
}
function list(dir, out=[]) {
  try { for (const e of fs.readdirSync(dir,{withFileTypes:true})) { const p=path.join(dir,e.name); if(e.isDirectory()) list(p,out); else if(e.name.endsWith('.jsonl')) { const st=fs.statSync(p); out.push({file:p,size:st.size,modified:st.mtimeMs}); } } } catch {}
  return out;
}
export class Collector {
  constructor(home = process.env.CODEX_HOME || path.join(os.homedir(),'.codex')) {
    this.home=home; this.cache=new Map(); this.sizes=new Map(); this.files=[]; this.scanAt=-Infinity;
  }
  collect(now=Date.now()) {
    if(now-this.scanAt>=30000) {
      const files = list(path.join(this.home,'sessions'));
      // On Windows a writer can append for hours without changing mtime.
      // Track file growth even for sessions first opened on a previous day.
      this.files = files.filter(f => now - f.modified < DAY
        || now - (this.cache.get(f.file)?.state.lastEventAt || 0) < DAY
        || (this.sizes.has(f.file) && this.sizes.get(f.file) !== f.size));
      this.sizes = new Map(files.map(f => [f.file, f.size]));
      const keys = new Set(this.files.map(f => f.file));
      for (const key of this.cache.keys()) if (!keys.has(key)) this.cache.delete(key);
      this.scanAt=now;
    }
    const sessions=[]; let newest=null, errors=0;
    for (const f of this.files) {
      try {
        const st=fs.statSync(f.file); let c=this.cache.get(f.file);
        if(!c || st.size<c.offset) {
          c=hydrate(f.file, st.size);
          this.cache.set(f.file,c);
        } else if (st.size !== c.offset) {
          if (c.state.provider && c.state.provider !== 'openai') c.offset=st.size;
          else c.offset=readRecords(f.file, c.offset, st.size, 4 * 1024 * 1024, c.state);
        }
        const s=c.state;
        if (!s.hasMetadata || (s.provider && s.provider !== 'openai')) continue;
        if (s.quotaAt && (!newest || s.quotaAt > newest.quotaAt)) newest=s;
        s.modified=st.mtimeMs;
        if (s.id && !s.internal && now - (s.lastEventAt || s.modified) < DAY) sessions.push(publicSession(s,now));
      } catch { errors++; }
    }
    const seen=new Set();
    const recent=sessions.sort((a,b)=>b.updatedAt-a.updatedAt).filter(s=>{if(seen.has(s.id))return false;seen.add(s.id);return true;}).slice(0,16);
    return {version:1, generatedAt:now, source:'本地 Codex 会话日志', scanErrors:errors, quota:quotaWindows(newest?.quota,newest?.quotaAt,now), sessions:recent};
  }
}
