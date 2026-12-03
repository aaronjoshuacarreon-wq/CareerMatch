const DB_NAME = "careermatch_pending_docs";
const STORE_NAME = "files";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE_NAME)) {
        req.result.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function savePendingVerificationFile(
  userId: string,
  file: File,
): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put(file, userId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Non-fatal: user can still upload on the WaitingVerificationPage
  }
}

export async function takePendingVerificationFile(
  userId: string,
): Promise<File | null> {
  try {
    const db = await openDb();
    const file = await new Promise<File | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      const getReq = store.get(userId);
      getReq.onsuccess = () => {
        const result = getReq.result instanceof File ? getReq.result : null;
        if (result) store.delete(userId);
        resolve(result);
      };
      getReq.onerror = () => reject(getReq.error);
    });
    db.close();
    return file;
  } catch {
    return null;
  }
}
