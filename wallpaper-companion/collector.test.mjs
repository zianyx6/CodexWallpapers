import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {Collector,parseRecords,quotaWindows,publicSession} from './collector.mjs';
test('Pro weekly primary does not become a five-hour quota',()=>{
 const q=quotaWindows({primary:{window_minutes:10080,used_percent:4,resets_at:123},secondary:null},1000,1000);
 assert.equal(q.fiveHour,null);assert.equal(q.weekly.remaining,96);assert.equal(q.weekly.resetsAt,123000);
});

const logEvent = (at, type, payload) => JSON.stringify({timestamp:new Date(at).toISOString(), type, payload})+'\n';
const mainQuota = (at, used, minutes=10080) => ({
 limit_id:'codex', primary:{window_minutes:minutes, used_percent:used, resets_at:Math.ceil((at+86400000)/1000)},
});
const sample = (at, rate_limits) => logEvent(at,'event_msg',{type:'token_count',rate_limits});
function fixture(t) {
 const home=fs.mkdtempSync(path.join(os.tmpdir(),'wallpaper-logs-'));
 const sessions=path.join(home,'sessions');
 fs.mkdirSync(sessions);
 t.after(()=>fs.rmSync(home,{recursive:true,force:true}));
 return {collector:new Collector(home),sessions};
}
test('busy child sessions share only account limits; recent main sessions survive stale Windows mtimes', t=>{
 const {collector,sessions}=fixture(t);
 const now=Date.now();
 function file(name,id,contents,mtime,{provider='openai',child=false}={}) {
  const location=path.join(sessions,name+'.jsonl');
  fs.writeFileSync(location,logEvent(now-3600000,'session_meta',{
   id,cwd:'/work/'+id,model_provider:provider,source:child?{subagent:'worker'}:'cli',
  })+contents);
  fs.utimesSync(location,new Date(mtime),new Date(mtime));
 }
 for(let i=0;i<20;i++) {
  file('child-'+i,'child-'+i,sample(now-4000,mainQuota(now,38)),now-100,{child:true});
  file('main-'+i,'main-'+i,sample(now-45000-i,mainQuota(now,37)),now-15000-i);
 }
 file('active','active',sample(now-2500,mainQuota(now,42))+logEvent(now-200,'event_msg',{type:'task_started'}),now-7200000);
 file('active-copy','active',sample(now-45000,mainQuota(now,36)),now-500);
 file('latest-child','child',sample(now-1200,mainQuota(now,53))+sample(now-800,{limit_id:'codex',primary:null,secondary:null}),now-100,{child:true});
 file('special','special',sample(now-400,{...mainQuota(now,99),limit_id:'codex-spark'}),now-100,{child:true});
 file('other','other',sample(now-50,mainQuota(now,98)),now-20,{provider:'other'});
 const result=collector.collect(now);
 assert.equal(result.quota.weekly.remaining,47);
 assert.equal(result.quota.observedAt,now-1200);
 assert.equal(result.quota.fiveHour,null);
 assert.equal(result.sessions.length,16);
 assert.equal(result.sessions[0].id,'active');
 assert.equal(result.sessions[0].status,'working');
 assert.equal(result.sessions[0].updatedAt,now-200);
 assert.equal(result.sessions.filter(s=>s.id==='active').length,1);
 assert(result.sessions.every(s=>!['other','special','child'].some(name=>s.id.startsWith(name))));
});
test('a growing old open file is rediscovered and incomplete records wait for LF', t=>{
 const {collector,sessions}=fixture(t);
 const now=Date.now(), old=now-3*86400000;
 const file=path.join(sessions,'long.jsonl');
 fs.writeFileSync(file,logEvent(old,'session_meta',{id:'long',cwd:'/work/long',model_provider:'openai'}));
 fs.utimesSync(file,new Date(old),new Date(old));
 assert.equal(collector.collect(now).sessions.length,0);
 const bytes=sample(now+1000,mainQuota(now+1000,51));
 fs.appendFileSync(file,bytes.slice(0,-1));
 fs.utimesSync(file,new Date(old),new Date(old));
 assert.equal(collector.collect(now+30000).quota.weekly,null);
 fs.appendFileSync(file,'\n');
 fs.utimesSync(file,new Date(old),new Date(old));
 const result=collector.collect(now+35000);
 assert.equal(result.sessions[0].updatedAt,now+1000);
 assert.equal(result.quota.weekly.remaining,49);
});
test('weekly-only replaces old five-hour data; expired readings retain only the observation time',()=>{
 const at=Date.UTC(2026,11,2);
 const state=parseRecords([
  sample(at,mainQuota(at,10,300)),
  sample(at+2000,mainQuota(at+2000,100)),
  sample(at+1000,mainQuota(at,88,300)),
  sample(at+3000,{}),
 ]);
 assert.deepEqual(quotaWindows(state.quota,state.quotaAt,at+4000),{
  fiveHour:null,weekly:{remaining:0,resetsAt:at+2000+86400000},observedAt:at+2000,
 });
 assert.deepEqual(quotaWindows(state.quota,state.quotaAt,at+2000+86400000),{fiveHour:null,weekly:null,observedAt:at+2000});
 const unclocked={primary:{window_minutes:300,used_percent:12}};
 assert.equal(quotaWindows(unclocked,at,at+300*60000).fiveHour,null);
});
test('missing usage is unknown, cache uses input and excludes reasoning',()=>{
 assert.equal(publicSession({modified:Date.now()}).cachePercent,null);
 const s=publicSession({modified:Date.now(),usage:{model_context_window:1000,last_token_usage:{input_tokens:500,cached_input_tokens:400,output_tokens:100,reasoning_output_tokens:50},total_token_usage:{total_tokens:2000}}});
 assert.equal(s.cachePercent,80);assert.equal(s.contextPercent,50);assert.equal(s.totalTokens,2000);
});
test('partial records ignored, tool arguments and content never enter public snapshot',()=>{
 const events=[{type:'session_meta',payload:{id:'a',cwd:'C:\\Work\\Demo',model_provider:'openai'}},{type:'response_item',payload:{type:'function_call',name:'exec_command',arguments:'PRIVATE SECRET'}},{type:'event_msg',payload:{type:'task_complete',last_agent_message:'PRIVATE SECRET'}}];
 const state=parseRecords([...events.map(e=>JSON.stringify({...e,timestamp:new Date().toISOString()})),'{"partial']);
 assert.equal(state.workspace,'Demo');assert.equal(state.status,'idle');assert.ok(!JSON.stringify(publicSession(state)).includes('PRIVATE'));
});
