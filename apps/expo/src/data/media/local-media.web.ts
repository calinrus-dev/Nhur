import { MEDIA_LIMIT } from "@nhur/domain";
function database(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("nhur-local-media", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("assets");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(new Error("No se pudo abrir el almacenamiento de adjuntos."));
  });
}
const key = (owner: string, id: string) => JSON.stringify([owner, id]);
export async function saveLocalMedia(owner: string, id: string, uri: string) {
  if (!uri.startsWith("blob:") && !uri.startsWith("data:"))
    throw new Error("Selecciona un archivo local.");
  const response = await fetch(uri),
    blob = await response.blob();
  if (blob.size > MEDIA_LIMIT)
    throw new Error("El archivo puede ocupar hasta 10 MB.");
  const db = await database();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction("assets", "readwrite");
      tx.objectStore("assets").put(blob, key(owner, id));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(new Error("No se ha guardado el adjunto."));
      tx.onabort = () => reject(new Error("No se ha guardado el adjunto."));
    });
  } finally {
    db.close();
  }
  return blob.size;
}
export async function loadLocalMedia(owner: string, id: string) {
  const db = await database();
  try {
    return await new Promise<string | null>((resolve, reject) => {
      const request = db
        .transaction("assets")
        .objectStore("assets")
        .get(key(owner, id));
      request.onsuccess = () =>
        resolve(
          request.result instanceof Blob
            ? URL.createObjectURL(request.result)
            : null,
        );
      request.onerror = () => reject(new Error("No se pudo leer el adjunto."));
    });
  } finally {
    db.close();
  }
}
export function releaseLocalMedia(uri: string) {
  URL.revokeObjectURL(uri);
}

export async function clearLocalMedia(owner: string) {
  if (!/^[a-f0-9-]{36}$/i.test(owner)) throw new Error("Cuenta no válida.");
  const db = await database();
  try {
    const prefix = JSON.stringify([owner]).slice(0, -1) + ",";
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction("assets", "readwrite");
      const store = tx.objectStore("assets");
      const range = IDBKeyRange.bound(prefix, prefix + "\uffff");
      store.delete(range);
      tx.oncomplete = () => resolve();
      tx.onabort = tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}
