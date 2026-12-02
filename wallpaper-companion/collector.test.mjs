import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseRecords,quotaWindows,publicSession} from './collector.mjs';
test('Pro weekly primary does not become a five-hour quota',()=>{
 const q=quotaWindows({primary:{window_minutes:10080,used_percent:4,resets_at:123},secondary:null},1000);
 assert.equal(q.fiveHour,null);assert.equal(q.weekly.remaining,96);assert.equal(q.weekly.resetsAt,123000);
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
