import {
  LOCAL_MATCH_SCHEMA_VERSION,
  type LocalMatchSnapshot,
} from "./types";

const DB_NAME = "capitalist-local";
const DB_VERSION = 1;
const STORE_NAME = "match";
const MATCH_KEY = "current";

/** Newest snapshot waiting to be written. Older queued saves are skipped. */
let pendingSave: LocalMatchSnapshot | null = null;
let writeChain: Promise<unknown> = Promise.resolve();

function enqueueWrite(task: () => Promise<void>): Promise<void> {
  const run = writeChain.then(task, task);
  writeChain = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onerror = () => {
      reject(request.error ?? new Error("Failed to open IndexedDB"));
    };

    request.onsuccess = () => {
      resolve(request.result);
    };

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
  });
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error("IndexedDB request failed"));
  });
}

function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () =>
      reject(tx.error ?? new Error("IndexedDB transaction aborted"));
    tx.onerror = () =>
      reject(tx.error ?? new Error("IndexedDB transaction failed"));
  });
}

async function withStore<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => Promise<T>,
): Promise<T> {
  const db = await openDb();
  const tx = db.transaction(STORE_NAME, mode);
  const done = transactionDone(tx);
  try {
    const result = await run(tx.objectStore(STORE_NAME));
    await done;
    return result;
  } catch (error) {
    await done.catch(() => undefined);
    throw error;
  } finally {
    db.close();
  }
}

async function readLocalMatch(): Promise<LocalMatchSnapshot | null> {
  if (typeof indexedDB === "undefined") {
    return null;
  }

  return withStore("readonly", async (store) => {
    const raw = await requestResult(store.get(MATCH_KEY));
    if (!raw || typeof raw !== "object") {
      return null;
    }

    const snapshot = raw as LocalMatchSnapshot;
    if (snapshot.version !== LOCAL_MATCH_SCHEMA_VERSION) {
      return null;
    }

    return snapshot;
  });
}

async function writeSnapshot(snapshot: LocalMatchSnapshot): Promise<void> {
  if (typeof indexedDB === "undefined") {
    return;
  }

  await withStore("readwrite", async (store) => {
    await requestResult(
      store.put(
        {
          ...snapshot,
          version: LOCAL_MATCH_SCHEMA_VERSION,
          updatedAt: Date.now(),
        } satisfies LocalMatchSnapshot,
        MATCH_KEY,
      ),
    );
  });
}

async function deleteSnapshot(): Promise<void> {
  if (typeof indexedDB === "undefined") {
    return;
  }

  await withStore("readwrite", async (store) => {
    await requestResult(store.delete(MATCH_KEY));
  });
}

export function loadLocalMatch(): Promise<LocalMatchSnapshot | null> {
  return writeChain.then(() => readLocalMatch());
}

export function saveLocalMatch(snapshot: LocalMatchSnapshot): Promise<void> {
  pendingSave = snapshot;
  return enqueueWrite(async () => {
    if (pendingSave !== snapshot) {
      return;
    }
    pendingSave = null;
    await writeSnapshot(snapshot);
  });
}

export function clearLocalMatch(): Promise<void> {
  pendingSave = null;
  return enqueueWrite(() => deleteSnapshot());
}
