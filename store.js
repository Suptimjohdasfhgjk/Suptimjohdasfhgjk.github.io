// Speicher auf dem Gerät (IndexedDB). Bilder liegen als Blobs direkt im Rezept.

const dbPromise = new Promise((resolve, reject) => {
  const req = indexedDB.open('rezepte', 1);
  req.onupgradeneeded = () => req.result.createObjectStore('recipes', { keyPath: 'id' });
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error);
});

async function run(mode, fn) {
  const db = await dbPromise;
  return new Promise((resolve, reject) => {
    const tx = db.transaction('recipes', mode);
    const req = fn(tx.objectStore('recipes'));
    tx.oncomplete = () => resolve(req?.result);
    tx.onerror = () => reject(tx.error);
  });
}

export const getAll = () => run('readonly', s => s.getAll());
export const put = r => run('readwrite', s => s.put(r));
export const remove = id => run('readwrite', s => s.delete(id));
