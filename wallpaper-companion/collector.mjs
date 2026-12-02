import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const finite = n => typeof n === 'number' && Number.isFinite(n) && n >= 0 ? n : null;
const pct = n => finite(n) === null ? null : Math.min(100, n);
const leaf = p => String(p || '').replace(/\\/g, '/').split('/').filter(Boolean).pop() || '未命名项目';
export function parseRecords(lines, state = {}) {
  for (const line of lines) {
    // Never retain prompts, replies, tool arguments or tool output.
    if (!/"(?:session_meta|turn_context|event_msg|response_item)"/.test(line)) continue;
    let e; try { e = JSON.parse(line); } catch { continue; }
    const p = e.payload || {}, at = Date.parse(e.timestamp);
    if (e.type === 'session_meta') {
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
        if (p.rate_limits && (!p.rate_limits.limit_id || p.rate_limits.limit_id === 'codex') && (!state.quotaAt || at >= state.quotaAt)) { state.quota = p.rate_limits; state.quotaAt = at; }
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
export function quotaWindows(q, observedAt) {
  const out = {fiveHour:null, weekly:null, observedAt:observedAt || null};
  for (const w of [q?.primary, q?.secondary]) {
    if (!w || finite(w.used_percent) === null) continue;
    const key = w.window_minutes === 300 ? 'fiveHour' : w.window_minutes === 10080 ? 'weekly' : null;
    if (key) out[key] = {remaining:100 - pct(w.used_percent), resetsAt:finite(w.resets_at) === null ? null : w.resets_at * 1000};
  }
  return out;
}
export function publicSession(s, now = Date.now()) {
  const last = s.usage?.last_token_usage, total = s.usage?.total_token_usage;
  const input = finite(last?.input_tokens), cached = finite(last?.cached_input_tokens), window = finite(s.usage?.model_context_window);
  const stale = now - s.modified > 120000;
  return {id:s.id, workspace:s.workspace || '未命名项目', model:s.model || '', updatedAt:s.modified, usageAt:s.usageAt || null,
    status:stale ? 'quiet' : s.status || 'recent', operation:stale ? '近期无日志更新' : s.operation || '近期有活动',
    totalTokens:finite(total?.total_tokens), contextTokens:input, contextWindow:window,
    contextPercent:input !== null && window > 0 ? pct(input/window*100) : null,
    cachePercent:input > 0 && cached !== null ? pct(cached/input*100) : null};
}
function segment(file, start, length) {
  const fd = fs.openSync(file, 'r');
  try { const b = Buffer.alloc(length); const n = fs.readSync(fd,b,0,length,start); return b.subarray(0,n).toString('utf8'); } finally { fs.closeSync(fd); }
}
function list(dir, out=[]) {
  try { for (const e of fs.readdirSync(dir,{withFileTypes:true})) { const p=path.join(dir,e.name); if(e.isDirectory()) list(p,out); else if(e.name.endsWith('.jsonl')) { const st=fs.statSync(p); out.push({file:p,size:st.size,modified:st.mtimeMs}); } } } catch {}
  return out;
}
export class Collector {
  constructor(home = process.env.CODEX_HOME || path.join(os.homedir(),'.codex')) { this.home=home; this.cache=new Map(); this.files=[]; this.scanAt=0; }
  collect(now=Date.now()) {
    if(now-this.scanAt>30000) { this.files=list(path.join(this.home,'sessions')).filter(f=>now-f.modified<86400000).sort((a,b)=>b.modified-a.modified).slice(0,16); this.scanAt=now; }
    const states=[]; let errors=0;
    for (const f of this.files) {
      try {
        const st=fs.statSync(f.file); let c=this.cache.get(f.file);
        if(!c || st.size<c.offset) {
          const ids=path.basename(f.file).match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/g);
          c={state:{id:ids?.at(-1)},offset:0};
          parseRecords(segment(f.file,0,Math.min(st.size,2*1024*1024)).split('\n'),c.state);
        }
        if(st.size!==c.offset) {
          const start=Math.max(c.offset,st.size-4*1024*1024);
          const text=segment(f.file,start,st.size-start);
          const end=text.lastIndexOf('\n');
          if(end>=0) {
            const lines=text.slice(0,end).split('\n'); if(start>c.offset) lines.shift();
            parseRecords(lines,c.state);
            // Complete records end at the final LF. Use the raw trailing byte
            // length so a UTF-8 character cut at the start cannot shift offset.
            c.offset=st.size-Buffer.byteLength(text.slice(end+1));
          }
        }
        c.state.modified=st.mtimeMs; this.cache.set(f.file,c);
        if(c.state.id && !c.state.internal && (!c.state.provider || c.state.provider==='openai')) states.push(c.state);
      } catch { errors++; }
    }
    const newest=states.filter(s=>s.quotaAt).sort((a,b)=>b.quotaAt-a.quotaAt)[0];
    const seen=new Set();
    const sessions=states.sort((a,b)=>b.modified-a.modified).filter(s=>{if(seen.has(s.id))return false;seen.add(s.id);return true;}).map(s=>publicSession(s,now));
    const keys=new Set(this.files.map(f=>f.file)); for(const key of this.cache.keys()) if(!keys.has(key)) this.cache.delete(key);
    return {version:1, generatedAt:now, source:'本地 Codex 会话日志', scanErrors:errors, quota:quotaWindows(newest?.quota,newest?.quotaAt), sessions};
  }
}
