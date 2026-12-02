import { sanitizeTemplate, type TemplateSettings } from "@/lib/types";

const LS_KEY = "taoban-tai-template-v1";
const DB_NAME = "taoban-tai";
const STORE = "assets";

export function saveTemplate(template: TemplateSettings): void {
  localStorage.setItem(LS_KEY, JSON.stringify(template));
}

export function loadTemplate(): TemplateSettings | null {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return null;
    return sanitizeTemplate(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function clearTemplate(): void {
  localStorage.removeItem(LS_KEY);
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("无法打开本地数据库"));
  });
}

export interface StoredAsset {
  blob: Blob;
  fileName: string;
}

export async function idbSet(key: string, value: StoredAsset): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("保存素材失败"));
  });
  db.close();
}

export async function idbGet(key: string): Promise<StoredAsset | null> {
  const db = await openDb();
  const value = await new Promise<StoredAsset | undefined>((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const request = tx.objectStore(STORE).get(key);
    request.onsuccess = () => resolve(request.result as StoredAsset | undefined);
    request.onerror = () => reject(request.error ?? new Error("读取素材失败"));
  });
  db.close();
  return value ?? null;
}

export async function idbDelete(key: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("删除素材失败"));
  });
  db.close();
}

export async function idbClear(): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("清除素材失败"));
  });
  db.close();
}
