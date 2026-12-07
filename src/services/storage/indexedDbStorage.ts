import type { Project } from '../../types/project';

const DB_NAME = 'p5studio_db';
const DB_VERSION = 1;
const STORE_PROJECTS = 'projects';
const STORE_PREFERENCES = 'preferences';

const memoryProjects = new Map<string, Project>();
const memoryPreferences = new Map<string, unknown>();

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openDatabase(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  if (dbPromise) {
    return dbPromise;
  }

  dbPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
          const store = db.createObjectStore(STORE_PROJECTS, { keyPath: 'id' });
          store.createIndex('updatedAt', 'updatedAt', { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_PREFERENCES)) {
          db.createObjectStore(STORE_PREFERENCES, { keyPath: 'key' });
        }
      };

      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => {
          db.close();
          dbPromise = null;
        };
        resolve(db);
      };

      request.onerror = () => {
        dbPromise = null;
        resolve(null);
      };
    } catch {
      dbPromise = null;
      resolve(null);
    }
  });

  return dbPromise;
}

async function runTransaction<T>(
  storeName: string,
  mode: IDBTransactionMode,
  executor: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await openDatabase();
  if (!db) {
    throw new Error('IndexedDB unavailable');
  }

  return new Promise<T>((resolve, reject) => {
    try {
      const tx = db.transaction(storeName, mode);
      const store = tx.objectStore(storeName);
      const req = executor(store);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error ?? new Error('IndexedDB request failed'));
    } catch (err) {
      reject(err);
    }
  });
}

export async function getAllProjects(): Promise<Project[]> {
  try {
    const projects = await runTransaction<Project[]>(
      STORE_PROJECTS,
      'readonly',
      (store) => store.getAll() as IDBRequest<Project[]>,
    );
    return [...projects].sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return Array.from(memoryProjects.values()).sort((a, b) => b.updatedAt - a.updatedAt);
  }
}

export async function getProject(id: string): Promise<Project | null> {
  try {
    const result = await runTransaction<Project | undefined>(
      STORE_PROJECTS,
      'readonly',
      (store) => store.get(id) as IDBRequest<Project | undefined>,
    );
    return result ?? null;
  } catch {
    return memoryProjects.get(id) ?? null;
  }
}

export async function saveProjectToDb(project: Project): Promise<void> {
  memoryProjects.set(project.id, project);
  const db = await openDatabase();
  if (!db) return;

  await runTransaction(STORE_PROJECTS, 'readwrite', (store) => store.put(project));
}

export async function deleteProjectFromDb(id: string): Promise<void> {
  memoryProjects.delete(id);
  const db = await openDatabase();
  if (!db) return;

  await runTransaction(STORE_PROJECTS, 'readwrite', (store) => store.delete(id));
}

export async function getPreference<T>(key: string): Promise<T | null> {
  try {
    const record = await runTransaction<{ key: string; value: T } | undefined>(
      STORE_PREFERENCES,
      'readonly',
      (store) => store.get(key) as IDBRequest<{ key: string; value: T } | undefined>,
    );
    return record ? record.value : null;
  } catch {
    return (memoryPreferences.get(key) as T | undefined) ?? null;
  }
}

export async function setPreference<T>(key: string, value: T): Promise<void> {
  memoryPreferences.set(key, value);
  const db = await openDatabase();
  if (!db) return;

  await runTransaction(STORE_PREFERENCES, 'readwrite', (store) =>
    store.put({ key, value }),
  );
}

export function resetStorageForTests(): void {
  dbPromise = null;
  memoryProjects.clear();
  memoryPreferences.clear();
}
