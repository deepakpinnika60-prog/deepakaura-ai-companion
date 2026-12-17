import { previewDocument, detectArtifacts } from "./chatArtifacts";
import { appKitTags, usesAppKit } from "./appKit";

export type AppState = Record<string, string>;
export const APP_STATE_LIMIT = 1024 * 1024;
// Allow submit events; CSP form-action 'none' still blocks every real submission.
// Never add allow-same-origin, popups or top-navigation.
export const APP_SANDBOX = "allow-scripts allow-forms";
export function isRunnableApp(content: string): boolean {
  return /<(?:html|body|svg)\b/i.test(content) && !/^```/.test(content.trim());
}
export function appStateKey(userId: string, appId: string): string {
  return `aura:app:${userId}:${appId}`;
}
export function validAppState(value: unknown): value is AppState {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const entries = Object.entries(value);
  return (
    entries.length <= 1000 &&
    entries.every(([key, v]) => key.length <= 500 && typeof v === "string") &&
    JSON.stringify(value).length <= APP_STATE_LIMIT
  );
}
export function appFromAnswer(answer: string) {
  const artifact = detectArtifacts(answer).find(
    (a) => a.language === "html" && isRunnableApp(a.content),
  );
  if (!artifact)
    throw new Error("No runnable app was returned. Your existing app has not changed.");
  return artifact;
}
const scriptJSON = (value: unknown) =>
  JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
/** Opaque iframe: code gets only its own snapshot, never AURA storage or tokens. */
export function appDocument(content: string, state: AppState, channel: string, cloudData = false): string {
  const bridge = `<script>(()=>{
const channel=${scriptJSON(channel)};let data=JSON.parse(${scriptJSON(JSON.stringify(state))});
const send=(type,extra={})=>parent.postMessage({auraApp:channel,type,...extra},'*');
const sync=()=>send('state',{state:data});
const storage={
getItem(k){return Object.prototype.hasOwnProperty.call(data,String(k))?data[String(k)]:null},
setItem(k,v){const next={...data,[String(k)]:String(v)};if(JSON.stringify(next).length>${APP_STATE_LIMIT})throw new DOMException('App storage is full','QuotaExceededError');data=next;sync()},
removeItem(k){delete data[String(k)];sync()},clear(){data={};sync()},key(i){return Object.keys(data)[i]??null},get length(){return Object.keys(data).length}};
Object.defineProperty(window,'localStorage',{value:storage});Object.defineProperty(window,'sessionStorage',{value:storage});window.auraStorage=storage;
if(!window.lucide)window.lucide={createIcons(){},icons:{}};
let seq=0;const waits=new Map();
window.addEventListener('message',e=>{const d=e.data;if(e.source!==parent||!d||d.auraApp!==channel)return;const w=waits.get(d.id);if(!w||d.type!==w.type)return;waits.delete(d.id);clearTimeout(w.timer);d.error?w.reject(new Error(String(d.error))):w.resolve(d.result)});
const call=(type,args)=>new Promise((resolve,reject)=>{if(waits.size>=8){reject(new Error('Too many app requests. Try again shortly.'));return}const id=++seq;const timer=setTimeout(()=>{if(waits.delete(id))reject(new Error('AURA took too long. Try again.'))},60000);waits.set(id,{resolve,reject,timer,type:type==='ai'?'aiResult':'dataResult'});send(type,{id,...args})});
window.aura=Object.freeze({ask:p=>call('ai',{kind:'ask',input:String(p??'').slice(0,4000)}),search:q=>call('ai',{kind:'search',input:String(q??'').slice(0,4000)}),images:q=>call('ai',{kind:'images',input:String(q??'').slice(0,4000)}),${cloudData ? "data:Object.freeze({get:key=>call('data',{action:'get',key}),set:(key,value)=>call('data',{action:'set',key,value}),delete:key=>call('data',{action:'delete',key}),list:after=>call('data',{action:'list',...(after?{after}:{})})})," : ""}});
window.addEventListener('error',e=>send('error',{message:String(e.message).slice(0,300)}));
window.addEventListener('unhandledrejection',e=>send('error',{message:e.reason instanceof Error?String(e.reason.message).slice(0,300):'The app could not complete an action.'}));
window.addEventListener('DOMContentLoaded',()=>send('ready'));
})();</script>`;
  // The kit comes after the bridge (it uses the app's storage) and before the app's own styles and scripts.
  const head = bridge + (usesAppKit(content) ? appKitTags(typeof location === "undefined" ? "" : location.origin) : "");
  const withBridge = /<head[\s>]/i.test(content)
    ? content.replace(/(<head[^>]*>)/i, (tag) => tag + head)
    : `<html><head>${head}</head><body>${content}</body></html>`;
  return previewDocument(withBridge);
}
