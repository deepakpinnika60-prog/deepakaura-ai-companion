/**
 * Large chat images (base64) live in IndexedDB; history in localStorage only
 * keeps a tiny "idb:<key>" pointer so it never hits the 5MB quota.
 */
const DB = "aura-images";
const STORE = "img";

function open(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}

export async function putImage(key: string, dataUrl: string): Promise<void> {
  const db = await open();
  await new Promise<void>((res, rej) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(dataUrl, key);
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
  });
}

export async function getImage(key: string): Promise<string | undefined> {
  const db = await open();
  return new Promise((res) => {
    const r = db.transaction(STORE).objectStore(STORE).get(key);
    r.onsuccess = () => res(r.result as string | undefined);
    r.onerror = () => res(undefined);
  });
}

/** Returns what to store in history for an image URL (pointer for data URLs). */
export function imageRef(key: string, url?: string): string | undefined {
  if (!url) return undefined;
  if (!url.startsWith("data:")) return url;
  void putImage(key, url).catch(() => {});
  return `idb:${key}`;
}
