import { previewDocument, detectArtifacts } from "./chatArtifacts";

export type AppState = Record<string, string>;
export const APP_STATE_LIMIT = 1024 * 1024;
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
export function appDocument(content: string, state: AppState, channel: string): string {
  const bridge = `<script>(()=>{const channel=${scriptJSON(channel)};let data=${scriptJSON(state)};const send=(type,extra={})=>parent.postMessage({auraApp:channel,type,...extra},'*');const sync=()=>send('state',{state:data});const storage={getItem(k){return Object.prototype.hasOwnProperty.call(data,String(k))?data[String(k)]:null},setItem(k,v){const next={...data,[String(k)]:String(v)};if(JSON.stringify(next).length>${APP_STATE_LIMIT})throw new DOMException('App storage is full','QuotaExceededError');data=next;sync()},removeItem(k){delete data[String(k)];sync()},clear(){data={};sync()},key(i){return Object.keys(data)[i]??null},get length(){return Object.keys(data).length}};Object.defineProperty(window,'localStorage',{value:storage});Object.defineProperty(window,'sessionStorage',{value:storage});window.auraStorage=storage;if(!window.lucide)window.lucide={createIcons(){},icons:{}};let seq=0;const waits=new Map();window.addEventListener('message',e=>{const d=e.data;if(e.source!==parent||!d||d.auraApp!==channel||d.type!=='aiResult')return;const w=waits.get(d.id);if(!w)return;waits.delete(d.id);d.error?w.reject(new Error(String(d.error))):w.resolve(d.result)});const call=(kind,input)=>new Promise((resolve,reject)=>{const id=++seq;waits.set(id,{resolve,reject});send('ai',{id,kind,input:String(input??'').slice(0,4000)});setTimeout(()=>{if(waits.delete(id))reject(new Error('AURA took too long. Try again.'))},60000)});window.aura=Object.freeze({ask:p=>call('ask',p),search:q=>call('search',q),images:q=>call('images',q)});window.addEventListener('error',e=>send('error',{message:String(e.message).slice(0,300)}));window.addEventListener('unhandledrejection',()=>send('error',{message:'The app could not complete an action.'}));window.addEventListener('DOMContentLoaded',()=>send('ready'));})();</script>`;
  const withBridge = /<head[\s>]/i.test(content)
    ? content.replace(/(<head[^>]*>)/i, `$1${bridge}`)
    : `<html><head>${bridge}</head><body>${content}</body></html>`;
  return previewDocument(withBridge);
}
