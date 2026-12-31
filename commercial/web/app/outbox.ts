export type Offline = { scope: string; secret: string };
export type Pending = {
  key: string;
  cash: number;
  qr: number;
  card: number;
  items: { sku: string; qty: number }[];
  shiftId: string;
};
type RecordData = {
  id: string;
  scope: string;
  nonce: Uint8Array<ArrayBuffer>;
  cipher: ArrayBuffer;
  at: number;
};
function store<T>(work: (s: IDBObjectStore) => IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    const open = indexedDB.open("kx-sales", 1);
    open.onupgradeneeded = () =>
      open.result.createObjectStore("sales", { keyPath: "id" });
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result,
        tx = db.transaction("sales", "readwrite");
      const request = work(tx.objectStore("sales"));
      tx.oncomplete = () => {
        resolve(request.result);
        db.close();
      };
      tx.onabort = () => {
        reject(tx.error);
        db.close();
      };
    };
  });
}
async function key(o: Offline) {
  return crypto.subtle.importKey(
    "raw",
    Uint8Array.from(atob(o.secret), (c) => c.charCodeAt(0)),
    "AES-GCM",
    false,
    ["encrypt", "decrypt"],
  );
}
export async function enqueue(o: Offline, v: Pending) {
  const nonce = crypto.getRandomValues(new Uint8Array(12)),
    id = o.scope + v.key;
  const cipher = await crypto.subtle.encrypt(
    {
      name: "AES-GCM",
      iv: nonce,
      additionalData: new TextEncoder().encode(id),
    },
    await key(o),
    new TextEncoder().encode(JSON.stringify(v)),
  );
  await store((s) =>
    s.put({ id, scope: o.scope, nonce, cipher, at: Date.now() }),
  );
}
export async function pending(o: Offline): Promise<Pending[]> {
  const rows: RecordData[] = await store((s) => s.getAll());
  return Promise.all(
    rows
      .filter((r) => r.scope === o.scope)
      .sort((a, b) => a.at - b.at)
      .map(async (r) => {
        const clear = await crypto.subtle.decrypt(
          {
            name: "AES-GCM",
            iv: r.nonce,
            additionalData: new TextEncoder().encode(r.id),
          },
          await key(o),
          r.cipher,
        );
        return JSON.parse(new TextDecoder().decode(clear));
      }),
  );
}
export function remove(o: Offline, id: string) {
  return store((s) => s.delete(o.scope + id));
}
