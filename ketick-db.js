/**
 * KETICK OS — Local Data Engine (localStorage)
 * --------------------------------------------------------------
 * Pengganti sementara Firebase. Tiada API key, tiada network.
 * API meniru Firestore modular v10, jadi modul sedia ada cukup
 * tukar baris import:
 *
 *   // LAMA
 *   import { initializeApp } from ".../firebase-app.js";
 *   import { getFirestore, collection, ... } from ".../firebase-firestore.js";
 *   import firebaseConfig from '../firebase-config.js';
 *
 *   // BARU
 *   import { initializeApp, getFirestore, collection, ... } from '../ketick-db.js';
 *   const app = initializeApp();  const db = getFirestore(app);
 *
 * Data disimpan per koleksi di key `ketick:<koleksi>`.
 * Semua iframe/tab pada origin sama berkongsi data & live sync
 * melalui event `storage`.
 */

const PREFIX = 'ketick:';
const FILES_KEY = PREFIX + '__files';

/* ---------------- Jenis data khas ---------------- */

export class Timestamp {
    constructor(ms) { this._ms = Number(ms) || 0; }
    static now() { return new Timestamp(Date.now()); }
    static fromDate(d) { return new Timestamp(new Date(d).getTime()); }
    static fromMillis(ms) { return new Timestamp(ms); }
    toDate() { return new Date(this._ms); }
    toMillis() { return this._ms; }
    get seconds() { return Math.floor(this._ms / 1000); }
    valueOf() { return this._ms; }
    toJSON() { return { __t: 'ts', ms: this._ms }; }
}

export class GeoPoint {
    constructor(latitude, longitude) { this.latitude = latitude; this.longitude = longitude; }
    toJSON() { return { __t: 'geo', lat: this.latitude, lng: this.longitude }; }
}

const SERVER_TS = Object.freeze({ __sentinel: 'serverTimestamp' });
export const serverTimestamp = () => SERVER_TS;
export const increment = (n) => ({ __sentinel: 'increment', n: Number(n) || 0 });
export const arrayUnion = (...v) => ({ __sentinel: 'arrayUnion', v });
export const arrayRemove = (...v) => ({ __sentinel: 'arrayRemove', v });
export const deleteField = () => ({ __sentinel: 'delete' });
// Serasi untuk modul yang import `FieldValue` (tiada dalam Firestore v10 modular)
export const FieldValue = { serverTimestamp, increment, arrayUnion, arrayRemove, delete: deleteField };

function reviver(_k, v) {
    if (v && typeof v === 'object') {
        if (v.__t === 'ts') return new Timestamp(v.ms);
        if (v.__t === 'geo') return new GeoPoint(v.lat, v.lng);
    }
    return v;
}

const clone = (obj) => JSON.parse(JSON.stringify(obj), reviver);

/* ---------------- Storan ---------------- */

const memCache = new Map(); // col -> { raw, map }

function load(col) {
    const raw = localStorage.getItem(PREFIX + col) || '{}';
    const hit = memCache.get(col);
    if (hit && hit.raw === raw) return hit.map;
    let map;
    try { map = JSON.parse(raw, reviver) || {}; } catch { map = {}; }
    memCache.set(col, { raw, map });
    return map;
}

function save(col, map) {
    const raw = JSON.stringify(map);
    try {
        localStorage.setItem(PREFIX + col, raw);
    } catch (e) {
        throw new Error('Storan penuh (localStorage). Padam data lama atau kecilkan gambar.');
    }
    memCache.set(col, { raw, map: JSON.parse(raw, reviver) });
    notify(col);
}

function genId() {
    if (crypto && crypto.randomUUID) return crypto.randomUUID().replace(/-/g, '').slice(0, 20);
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

function applyWrite(prev, data) {
    const out = { ...(prev || {}) };
    for (const [k, v] of Object.entries(data)) {
        if (v === SERVER_TS) out[k] = Timestamp.now();
        else if (v && v.__sentinel === 'increment') out[k] = (Number(out[k]) || 0) + v.n;
        else if (v && v.__sentinel === 'arrayUnion') {
            const arr = Array.isArray(out[k]) ? [...out[k]] : [];
            v.v.forEach(x => { if (!arr.some(y => JSON.stringify(y) === JSON.stringify(x))) arr.push(x); });
            out[k] = arr;
        } else if (v && v.__sentinel === 'arrayRemove') {
            const rm = v.v.map(x => JSON.stringify(x));
            out[k] = (Array.isArray(out[k]) ? out[k] : []).filter(y => !rm.includes(JSON.stringify(y)));
        } else if (v && v.__sentinel === 'delete') delete out[k];
        else out[k] = v;
    }
    return out;
}

/* ---------------- Live listeners ---------------- */

const listeners = new Map(); // col -> Set<fn>

function notify(col) {
    const set = listeners.get(col);
    if (!set) return;
    set.forEach(fn => { try { fn(); } catch (e) { console.error('[ketick-db] listener', e); } });
}

window.addEventListener('storage', (e) => {
    if (!e.key || !e.key.startsWith(PREFIX)) return;
    if (e.key === FILES_KEY) return;
    const col = e.key.slice(PREFIX.length);
    memCache.delete(col);
    notify(col);
});

/* ---------------- Rujukan ---------------- */

const DB = { type: 'ketick-local' };
export const initializeApp = () => ({ name: 'ketick-local' });
export const getFirestore = () => DB;

export function collection(_db, path) {
    return { type: 'collection', path, id: path };
}

export function doc(a, b, c) {
    // doc(db, col, id) | doc(collectionRef) | doc(collectionRef, id)
    if (a && a.type === 'collection') return { type: 'doc', path: a.path, id: b || genId() };
    return { type: 'doc', path: b, id: c || genId() };
}

export function where(field, op, value) { return { kind: 'where', field, op, value }; }
export function orderBy(field, dir = 'asc') { return { kind: 'orderBy', field, dir }; }
export function limit(n) { return { kind: 'limit', n }; }

export function query(ref, ...constraints) {
    return { type: 'query', path: ref.path, constraints: [...(ref.constraints || []), ...constraints] };
}

/* ---------------- Snapshots ---------------- */

const getField = (obj, path) => path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
const cmpVal = (v) => (v instanceof Timestamp ? v.toMillis() : v);

function makeDocSnap(path, id, data) {
    return {
        id,
        ref: { type: 'doc', path, id },
        exists: () => data !== undefined,
        data: () => (data === undefined ? undefined : clone(data)),
        get: (f) => (data === undefined ? undefined : clone(getField(data, f) ?? null))
    };
}

function matches(data, w) {
    const a = cmpVal(getField(data, w.field));
    const b = cmpVal(w.value);
    switch (w.op) {
        case '==': return a === b;
        case '!=': return a !== b;
        case '<': return a < b;
        case '<=': return a <= b;
        case '>': return a > b;
        case '>=': return a >= b;
        case 'in': return Array.isArray(b) && b.includes(a);
        case 'not-in': return Array.isArray(b) && !b.includes(a);
        case 'array-contains': return Array.isArray(a) && a.includes(b);
        case 'array-contains-any': return Array.isArray(a) && Array.isArray(b) && a.some(x => b.includes(x));
        default: throw new Error('Operator where tidak disokong: ' + w.op);
    }
}

function runQuery(q) {
    const map = load(q.path);
    let rows = Object.entries(map);
    const cons = q.constraints || [];
    cons.filter(c => c.kind === 'where').forEach(w => { rows = rows.filter(([, d]) => matches(d, w)); });
    const orders = cons.filter(c => c.kind === 'orderBy');
    if (orders.length) {
        rows.sort(([, x], [, y]) => {
            for (const o of orders) {
                const a = cmpVal(getField(x, o.field));
                const b = cmpVal(getField(y, o.field));
                if (a === b) continue;
                // Field kosong (null/undefined) sentiasa di belakang
                if (a == null) return 1;
                if (b == null) return -1;
                const r = a < b ? -1 : 1;
                return o.dir === 'desc' ? -r : r;
            }
            return 0;
        });
    }
    const lim = cons.find(c => c.kind === 'limit');
    if (lim) rows = rows.slice(0, lim.n);
    const docs = rows.map(([id, d]) => makeDocSnap(q.path, id, d));
    return { docs, size: docs.length, empty: docs.length === 0, forEach: (fn) => docs.forEach(fn) };
}

/* ---------------- CRUD ---------------- */

export async function addDoc(colRef, data) {
    const map = { ...load(colRef.path) };
    const id = genId();
    map[id] = applyWrite(null, data);
    save(colRef.path, map);
    return { id, path: colRef.path, type: 'doc' };
}

export async function setDoc(docRef, data, opts = {}) {
    const map = { ...load(docRef.path) };
    map[docRef.id] = applyWrite(opts.merge ? map[docRef.id] : null, data);
    save(docRef.path, map);
}

export async function updateDoc(docRef, data) {
    const map = { ...load(docRef.path) };
    if (!map[docRef.id]) throw new Error('Dokumen tidak wujud: ' + docRef.path + '/' + docRef.id);
    map[docRef.id] = applyWrite(map[docRef.id], data);
    save(docRef.path, map);
}

export async function deleteDoc(docRef) {
    const map = { ...load(docRef.path) };
    delete map[docRef.id];
    save(docRef.path, map);
}

export async function getDoc(docRef) {
    return makeDocSnap(docRef.path, docRef.id, load(docRef.path)[docRef.id]);
}

export async function getDocs(ref) {
    return runQuery(ref.type === 'query' ? ref : query(ref));
}

export function onSnapshot(ref, onNext, onError) {
    const emit = () => {
        try {
            if (ref.type === 'doc') onNext(makeDocSnap(ref.path, ref.id, load(ref.path)[ref.id]));
            else onNext(runQuery(ref.type === 'query' ? ref : query(ref)));
        } catch (e) {
            if (onError) onError(e); else console.error('[ketick-db]', e);
        }
    };
    if (!listeners.has(ref.path)) listeners.set(ref.path, new Set());
    listeners.get(ref.path).add(emit);
    queueMicrotask(emit);
    return () => listeners.get(ref.path)?.delete(emit);
}

export function writeBatch() {
    const ops = [];
    return {
        set: (r, d, o) => ops.push(() => setDoc(r, d, o)),
        update: (r, d) => ops.push(() => updateDoc(r, d)),
        delete: (r) => ops.push(() => deleteDoc(r)),
        commit: async () => { for (const op of ops) await op(); }
    };
}

/* ---------------- Storage (ganti Firebase Storage) ---------------- */

export const getStorage = () => ({ type: 'ketick-files' });
export const ref = (_s, path) => ({ path });

export async function uploadBytes(fileRef, blob) {
    const dataUrl = await new Promise((res, rej) => {
        const r = new FileReader();
        r.onload = () => res(r.result);
        r.onerror = () => rej(r.error);
        r.readAsDataURL(blob);
    });
    const files = JSON.parse(localStorage.getItem(FILES_KEY) || '{}');
    files[fileRef.path] = dataUrl;
    try { localStorage.setItem(FILES_KEY, JSON.stringify(files)); }
    catch { throw new Error('Storan penuh. Fail terlalu besar untuk localStorage.'); }
    return { ref: fileRef };
}

export async function getDownloadURL(fileRef) {
    const files = JSON.parse(localStorage.getItem(FILES_KEY) || '{}');
    if (!files[fileRef.path]) throw new Error('Fail tidak dijumpai: ' + fileRef.path);
    return files[fileRef.path];
}

/* ---------------- Utiliti ---------------- */

/** Escape teks sebelum masuk innerHTML (cegah XSS / HTML pecah). */
export function esc(v) {
    return String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/** Backup semua data KETICK ke JSON string. */
export function exportAll() {
    const out = {};
    for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k.startsWith(PREFIX)) out[k] = localStorage.getItem(k);
    }
    return JSON.stringify({ app: 'KETICK_OS', version: 1, exportedAt: new Date().toISOString(), data: out });
}

/** Pulihkan dari JSON exportAll(). */
export function importAll(json) {
    const parsed = JSON.parse(json);
    if (parsed.app !== 'KETICK_OS') throw new Error('Fail backup tidak sah.');
    Object.entries(parsed.data).forEach(([k, v]) => { if (k.startsWith(PREFIX)) localStorage.setItem(k, v); });
    memCache.clear();
    listeners.forEach((_s, col) => notify(col));
}

/** Padam semua data KETICK dari peranti ini. */
export function resetAll() {
    const keys = [];
    for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k.startsWith(PREFIX)) keys.push(k);
    }
    keys.forEach(k => localStorage.removeItem(k));
    memCache.clear();
    listeners.forEach((_s, col) => notify(col));
}

export default DB;
