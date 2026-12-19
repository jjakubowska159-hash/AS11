// Archiwum sesji: zapis w bazie IndexedDB tej przeglądarki.
// Dlaczego nie localStorage: localStorage mieści ok. 5 MB, a jedna analiza z dokumentem klienta ma ok. 100–200 KB.
// Po kilkudziesięciu sesjach zapis przestawał działać bez żadnego komunikatu. IndexedDB mieści setki MB.
// Stare wpisy z localStorage (klucz ana1_sessions) są przenoszone przy pierwszym uruchomieniu — nic nie ginie.

export type ArcEntry = {
  id: number;
  name?: string;
  date?: string;
  hdType?: string;
  profile?: string;
  lang?: 'PL' | 'DE';
  form?: Record<string, string>;
  result?: string;   // analiza do sesji (wewnętrzna)
  cliDoc?: string;   // dokument dla klienta (z niego powstaje PDF)
  docTs?: number;    // kiedy powstał dokument dla klienta
  ts: number;        // kiedy powstał wpis
};

const DB_NAME = 'as11_archiwum';
const STORE = 'sesje';
const OLD_KEY = 'ana1_sessions';
const MIGRATED_KEY = 'as11_archiwum_przeniesione';

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') { reject(new Error('Ta przeglądarka nie ma IndexedDB')); return; }
    const r = indexedDB.open(DB_NAME, 1);
    r.onupgradeneeded = () => {
      if (!r.result.objectStoreNames.contains(STORE)) r.result.createObjectStore(STORE, { keyPath: 'id' });
    };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
  dbPromise.catch(() => { dbPromise = null; });
  return dbPromise;
}

function done(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Zapis przerwany'));
  });
}

async function migrateOld(db: IDBDatabase) {
  let raw: string | null = null;
  try { if (localStorage.getItem(MIGRATED_KEY)) return; raw = localStorage.getItem(OLD_KEY); } catch { return; }
  let old: ArcEntry[] = [];
  try { old = JSON.parse(raw || '[]'); } catch { old = []; }
  if (old.length) {
    const tx = db.transaction(STORE, 'readwrite');
    const st = tx.objectStore(STORE);
    old.forEach(e => { if (e && e.id) st.put(e); });
    await done(tx);
  }
  // Stara kopia w localStorage zostaje nietknięta (na wszelki wypadek) — tylko zaznaczamy, że przeniesiona.
  try { localStorage.setItem(MIGRATED_KEY, String(Date.now())); } catch {}
}

export async function loadAll(): Promise<ArcEntry[]> {
  const db = await openDb();
  await migrateOld(db);
  const tx = db.transaction(STORE, 'readonly');
  const r = tx.objectStore(STORE).getAll();
  const all: ArcEntry[] = await new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result as ArcEntry[]);
    r.onerror = () => reject(r.error);
  });
  return all.sort((a, b) => (b.ts || 0) - (a.ts || 0));
}

export async function putEntry(e: ArcEntry): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORE, 'readwrite');
  tx.objectStore(STORE).put(e);
  await done(tx);
}

export async function removeEntry(id: number): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORE, 'readwrite');
  tx.objectStore(STORE).delete(id);
  await done(tx);
}

// Prosi przeglądarkę, żeby nie kasowała archiwum przy braku miejsca na dysku.
export function askPersistent() {
  try { (navigator as any).storage?.persist?.(); } catch {}
}
