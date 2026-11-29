// Lưu trữ trên chính điện thoại bằng IndexedDB (không cần máy chủ)
const DB_NAME = 'phoido';
const VERSION = 2;
let dbp;

function open() {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('items')) db.createObjectStore('items', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
      if (!db.objectStoreNames.contains('looks')) db.createObjectStore('looks', { keyPath: 'key' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbp;
}

function tx(store, mode, fn) {
  return open().then(db => new Promise((resolve, reject) => {
    const t = db.transaction(store, mode);
    const s = t.objectStore(store);
    const r = fn(s);
    t.oncomplete = () => resolve(r && 'result' in r ? r.result : undefined);
    t.onerror = () => reject(t.error);
  }));
}

export const db = {
  allItems: () => tx('items', 'readonly', s => s.getAll()),
  putItem: item => tx('items', 'readwrite', s => s.put(item)),
  deleteItem: id => tx('items', 'readwrite', s => s.delete(id)),
  clearItems: () => tx('items', 'readwrite', s => s.clear()),
  allLooks: () => tx('looks', 'readonly', s => s.getAll()),
  putLook: l => tx('looks', 'readwrite', s => s.put(l)),
  deleteLook: k => tx('looks', 'readwrite', s => s.delete(k)),
  get: key => tx('kv', 'readonly', s => s.get(key)),
  set: (key, val) => tx('kv', 'readwrite', s => s.put(val, key)),
};

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
