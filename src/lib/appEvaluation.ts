import { z } from "zod";

const selector = z.string().min(1).max(200);
const text = z.string().max(1000);
export const AppTestStep = z.discriminatedUnion("action", [
  z.object({ action: z.literal("click"), selector }),
  z.object({ action: z.literal("fill"), selector, value: text }),
  z.object({ action: z.literal("key"), selector, value: z.string().min(1).max(30) }),
  z.object({
    action: z.literal("pointer"),
    selector,
    x: z.number().min(0).max(1440),
    y: z.number().min(0).max(1000),
  }),
  z.object({ action: z.literal("text"), selector, value: text }),
  z.object({ action: z.literal("value"), selector, value: text }),
  z.object({ action: z.literal("count"), selector, value: z.number().int().min(0).max(1000) }),
  z.object({ action: z.literal("stored"), key: selector, value: text }),
  z.object({
    action: z.literal("cloud"),
    key: selector,
    value: z.unknown().refine((v) => v !== undefined, "An expected JSON value is required"),
  }),
]);
const assertion = AppTestStep.refine(
  (s) => ["text", "value", "count", "stored", "cloud"].includes(s.action),
  "Reload checks must be assertions",
);
export const AppScenario = z.object({
  name: z.string().min(1).max(120),
  steps: z
    .array(AppTestStep)
    .min(1)
    .max(20)
    .refine(
      (steps) =>
        steps.some((s) => ["text", "value", "count", "stored", "cloud"].includes(s.action)),
      "Every test needs an observable expected result",
    ),
  reload: z.array(assertion).max(8).default([]),
  offline: z.boolean().default(false),
});
export const AppTestSuite = z.array(AppScenario).max(4);
export type AppScenarioType = z.infer<typeof AppScenario>;
export type AppTestSuiteType = z.infer<typeof AppTestSuite>;
export function parseAppTests(value: unknown): AppTestSuiteType | null {
  const parsed = AppTestSuite.safeParse(value);
  return parsed.success ? parsed.data : null;
}

/** Empty-text assertions must check actual emptiness, never String.includes("") which always passes. */
export function appTextMatches(actual:string|null,expected:string):boolean {
  if(actual===null)return false;
  return expected===""?actual.trim()==="":actual.includes(expected);
}

/** Trusted harness, declarative selectors only: generated tests never run in AURA's origin. */
export function appTestInspector(channel: string, steps: AppScenarioType["steps"]): string {
  const json = (value: unknown) => JSON.stringify(value).replace(/</g, "\\u003c");
  return `<script>(async()=>{
const channel=${json(channel)},steps=${json(steps)},textMatches=${appTextMatches.toString()};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const visible=e=>e&&e.getBoundingClientRect().width>0&&e.getBoundingClientRect().height>0;
const inspect=()=>{const all=Array.from(document.body?.querySelectorAll('*')??[]).filter(e=>!['SCRIPT','STYLE','LINK'].includes(e.tagName));const failures=[];if(!all.some(visible))failures.push('The app rendered no visible content.');if(document.documentElement.scrollWidth>innerWidth+2)failures.push('Horizontal overflow at '+innerWidth+'px.');return failures};
try{
await sleep(900);
for(const step of steps){
 const elements=()=>Array.from(document.querySelectorAll(step.selector));
 const element=()=>elements().find(visible);
 const read=()=>{if(step.action==='stored')return localStorage.getItem(step.key)===step.value;if(step.action==='cloud')return aura.data.get(step.key).then(v=>JSON.stringify(v)===JSON.stringify(step.value));if(step.action==='count')return elements().filter(visible).length===step.value;const e=element();return step.action==='text'?!!e&&textMatches(e.textContent,step.value):!!e&&e.value===step.value};
 if(['text','value','count','stored','cloud'].includes(step.action)){let passed=false;for(let n=0;n<15;n++){if(await read()){passed=true;break}await sleep(100)}if(!passed)throw Error('Expected '+JSON.stringify(step));continue}
 const e=element();if(!e)throw Error('Missing visible control: '+step.selector);
 if(step.action==='fill'){if(!('value' in e))throw Error('Not an input: '+step.selector);e.focus();e.value=step.value;e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))}
 if(step.action==='click'){if(e.disabled)throw Error('Disabled control: '+step.selector);e.click()}
 if(step.action==='key'){e.focus();e.dispatchEvent(new KeyboardEvent('keydown',{key:step.value,bubbles:true}));e.dispatchEvent(new KeyboardEvent('keyup',{key:step.value,bubbles:true}))}
 if(step.action==='pointer'){const r=e.getBoundingClientRect();if(step.x>r.width||step.y>r.height)throw Error('Pointer outside control');for(const type of ['pointerdown','pointerup'])e.dispatchEvent(new PointerEvent(type,{clientX:r.left+step.x,clientY:r.top+step.y,pointerId:1,pointerType:'touch',isPrimary:true,bubbles:true}))}
 await sleep(120);
}
parent.postMessage({auraApp:channel,type:'smoke',failures:inspect(),visible:true,width:innerWidth,contentWidth:document.documentElement.scrollWidth},'*');
}catch(e){parent.postMessage({auraApp:channel,type:'smoke',failures:[e.message],visible:true,width:innerWidth,contentWidth:document.documentElement.scrollWidth},'*')}
})();</script>`;
}
