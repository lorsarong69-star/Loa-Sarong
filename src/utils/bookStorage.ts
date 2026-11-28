import type { BookProject } from '../types/book';

const DB_NAME = 'samleng-kids-books-db';
const DB_VERSION = 1;
const STORE_NAME = 'book_projects';
const FALLBACK_KEY = 'samleng_kids_books_v1';

function openBooksDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open book storage'));
  });
}

export async function loadSavedBookProjects(): Promise<BookProject[]> {
  if (typeof window === 'undefined') return [];
  try {
    const db = await openBooksDb();
    return await new Promise<BookProject[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const rows = (req.result as BookProject[]) || [];
        rows.sort(
          (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
        );
        resolve(rows);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    try {
      const raw = localStorage.getItem(FALLBACK_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as BookProject[];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
}

export async function saveBookProjectToStorage(project: BookProject): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    const db = await openBooksDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(project);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    try {
      const existing = await loadSavedBookProjects();
      const updated = [project, ...existing.filter((p) => p.id !== project.id)].slice(0, 12);
      localStorage.setItem(FALLBACK_KEY, JSON.stringify(updated));
    } catch {
      // Ignore quota errors on fallback storage
    }
  }
}

export async function deleteBookProjectFromStorage(projectId: string): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    const db = await openBooksDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(projectId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    try {
      const existing = await loadSavedBookProjects();
      const remaining = existing.filter((p) => p.id !== projectId);
      localStorage.setItem(FALLBACK_KEY, JSON.stringify(remaining));
    } catch {
      // Ignore fallback cleanup error
    }
  }
}
