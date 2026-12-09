// Developer-only: single-pass vs deliberation on problems with known answers (real providers).
import {writeFile} from "node:fs/promises";
import {ensureVaultKeys} from "../src/lib/vault.server";
import {fleetStream} from "../src/lib/auraFleet.server";
import {deliberate} from "../src/lib/auraDeliberation.server";
import {finalAnswerKey} from "../src/lib/auraDeliberation";
await ensureVaultKeys();
const cases=[
 {q:"A bat and a ball cost $1.10 in total. The bat costs $1.00 more than the ball. How many cents does the ball cost?",a:"5"},
 {q:"If 5 machines take 5 minutes to make 5 widgets, how many minutes would 100 machines take to make 100 widgets?",a:"5"},
 {q:"A lily pad patch doubles every day and covers the lake on day 48. On which day did it cover half the lake?",a:"47"},
 {q:"ఒక దుకాణంలో 120 మామిడి పండ్లు ఉన్నాయి. 35% అమ్మారు, తర్వాత 18 వచ్చాయి, 10 ఇచ్చేశారు. ఎన్ని మిగిలాయి? సంఖ్య మాత్రమే చివర చెప్పండి.",a:"86"},
 {q:"I have 3 brothers. Each of my brothers has 2 sisters. I am a boy. How many sisters do my parents have as children in total?",a:"2"},
 {q:"A price rises 20% then falls 20%. Starting at 250, what is the final price?",a:"240"},
 {q:"How many times does the digit 1 appear when writing all integers from 1 to 100?",a:"21"},
];
const tier=process.argv.includes("--ultra")?"ultra":"lite";
const rows=[];
for(const c of cases){
  const msgs=[{role:"user",content:c.q}];
  let t=Date.now(),single="";
  try{for await(const x of fleetStream({messages:[{role:"system",content:"End with the final answer in bold."},...msgs],maxTokens:1500,signal:AbortSignal.timeout(60000),task:"reasoning",tier,thinking:true}))single+=x;}catch{}
  const singleMs=Date.now()-t; t=Date.now();
  let d:any={answer:"",outcome:"error"};
  try{d=await deliberate({question:c.q,messages:msgs,task:"reasoning",tier,maxTokens:1500,signal:AbortSignal.timeout(150000)});}catch(e){d.outcome=String(e)}
  const row={q:c.q.slice(0,50),expected:c.a,single:finalAnswerKey(single),singleOk:finalAnswerKey(single)===c.a,singleMs,deliberate:finalAnswerKey(d.answer),deliberateOk:finalAnswerKey(d.answer)===c.a,outcome:d.outcome,candidates:d.candidates,agreement:d.vote?.agreement,deliberateMs:Date.now()-t};
  rows.push(row);console.log(JSON.stringify(row));
}
const s=rows.filter(r=>r.singleOk).length,dd=rows.filter(r=>r.deliberateOk).length;
console.log(`SUMMARY tier=${tier} single=${s}/${rows.length} deliberation=${dd}/${rows.length}`);
await writeFile(`/tmp/aura-deliberation-${tier}.json`,JSON.stringify({date:new Date().toISOString(),tier,single:s,deliberation:dd,rows},null,2));
