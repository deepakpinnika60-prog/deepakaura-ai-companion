/**
 * Device-local library of files the user uploaded in chat (images, PDFs, docs).
 * Stored in IndexedDB on this device only — nothing is sent to a server.
 */
export type UploadItem = {
  id: string;
  name: string;
  type: string;
  size: number;
  ts: number;
  blob: Blob;
};

const DB = "aura-uploads";
const STORE = "files";

function open(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: "id" });
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}

export async function addUpload(file: File): Promise<void> {
  const db = await open();
  const item: UploadItem = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    name: file.name || "upload",
    type: file.type || "application/octet-stream",
    size: file.size,
    ts: Date.now(),
    blob: file,
  };
  await new Promise<void>((res, rej) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(item);
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
  });
}

export async function listUploads(): Promise<UploadItem[]> {
  const db = await open();
  return new Promise((res) => {
    const r = db.transaction(STORE).objectStore(STORE).getAll();
    r.onsuccess = () => res(((r.result as UploadItem[]) ?? []).sort((a, b) => b.ts - a.ts));
    r.onerror = () => res([]);
  });
}

export async function deleteUpload(id: string): Promise<void> {
  const db = await open();
  await new Promise<void>((res) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).delete(id);
    tx.oncomplete = () => res();
    tx.onerror = () => res();
  });
}
