import { DB_NAME, DB_VERSION } from "./constants.js";

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onerror = () => reject(req.error);
    req.onsuccess = () => resolve(req.result);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains("applications")) {
        const apps = db.createObjectStore("applications", { keyPath: "id" });
        apps.createIndex("appliedAt", "appliedAt", { unique: false });
        apps.createIndex("followUpAt", "followUpAt", { unique: false });
      }
      if (!db.objectStoreNames.contains("resumes")) {
        db.createObjectStore("resumes", { keyPath: "id" });
      }
    };
  });
}

async function tx(storeName, mode, fn) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(storeName, mode);
    const store = transaction.objectStore(storeName);
    let outcome;
    try {
      outcome = fn(store);
    } catch (err) {
      reject(err);
      return;
    }
    transaction.oncomplete = () => {
      Promise.resolve(outcome).then(resolve).catch(reject);
    };
    transaction.onerror = () => reject(transaction.error);
  });
}

function promisifyRequest(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function getAllApplications() {
  const db = await openDb();
  const tx = db.transaction("applications", "readonly");
  const items = await promisifyRequest(tx.objectStore("applications").getAll());
  return items.sort((a, b) => new Date(b.appliedAt) - new Date(a.appliedAt));
}

export async function getApplication(id) {
  return tx("applications", "readonly", (s) => promisifyRequest(s.get(id)));
}

export async function saveApplication(app) {
  return tx("applications", "readwrite", (s) => promisifyRequest(s.put(app)));
}

export async function deleteApplication(id) {
  return tx("applications", "readwrite", (s) => promisifyRequest(s.delete(id)));
}

export async function getAllResumes() {
  const db = await openDb();
  const tx = db.transaction("resumes", "readonly");
  const items = await promisifyRequest(tx.objectStore("resumes").getAll());
  return items.sort((a, b) => new Date(b.uploadedAt) - new Date(a.uploadedAt));
}

export async function getResume(id) {
  return tx("resumes", "readonly", (s) => promisifyRequest(s.get(id)));
}

export async function saveResume(resume) {
  return tx("resumes", "readwrite", (s) => promisifyRequest(s.put(resume)));
}

export async function deleteResume(id) {
  return tx("resumes", "readwrite", (s) => promisifyRequest(s.delete(id)));
}

export function uuid() {
  return crypto.randomUUID();
}
