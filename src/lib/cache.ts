"use client";

import type { WrappedResult } from "./types";

const DB_NAME = "solana-wrapped";
const STORE = "wallet-results";
const CACHE_TTL = 12 * 60 * 60 * 1000;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") return reject(new Error("Browser storage is unavailable."));
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE, { keyPath: "key" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("Could not open local cache."));
  });
}

export async function getCachedResult(address: string): Promise<{ result: WrappedResult; cachedAt: number } | null> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const request = db.transaction(STORE, "readonly").objectStore(STORE).get(address);
      request.onsuccess = () => {
        const item = request.result as { result: WrappedResult; cachedAt: number } | undefined;
        if (!item) return resolve(null);
        resolve({ result: item.result, cachedAt: item.cachedAt });
      };
      request.onerror = () => reject(request.error);
    });
  } catch { return null; }
}

export async function saveCachedResult(address: string, result: WrappedResult) {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).put({ key: address, result, cachedAt: Date.now() });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch { /* Cache failure must never block a successful analysis. */ }
}

export async function clearCachedResult(address: string) {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).delete(address);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch { /* Best effort. */ }
}

export const CACHE_TTL_MS = CACHE_TTL;
