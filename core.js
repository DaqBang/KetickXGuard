/**
 * KETICK OS — Core helpers (dikongsi semua modul)
 * Import: import { db, fs, fmtRM, ... } from '../core.js';
 */
import * as K from './ketick-db.js';

export * from './ketick-db.js';
export const db = K.getFirestore();

/** Bundle fungsi data — guna fs.addDoc(fs.collection(db, 'x'), {...}) dsb. */
export const fs = K;

const SESSION_KEY = 'ketick_session';

/* ---------------- Format ---------------- */

export const fmtRM = (n) => 'RM ' + (Number(n) || 0).toLocaleString('ms-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const toSen = (n) => Math.round((parseFloat(n) || 0) * 100);
export const fromSen = (s) => Math.round(s) / 100;
export const tsDate = (t) => (t && typeof t.toDate === 'function') ? t.toDate() : (t ? new Date(t) : null);
export const dayKey = (d = new Date()) => d.toLocaleDateString('en-CA'); // YYYY-MM-DD
export const esc = K.esc;

/* ---------------- Sesi ---------------- */

export function setSession(user) {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify({
        id: user.id, name: user.name, role: user.role, modules: user.modules || [], at: Date.now()
    }));
}
export function clearSession() { sessionStorage.removeItem(SESSION_KEY); }

export function getSession() {
    try { return JSON.parse(sessionStorage.getItem(SESSION_KEY) || 'null'); } catch { return null; }
}

/** User semasa. Fallback SYSTEM bila tiada sesi (cth setup.html). */
export function getSysUser() {
    const s = getSession();
    return s ? { name: s.name, role: s.role, id: s.id, modules: s.modules } : { name: 'SYSTEM', role: 'system', modules: [] };
}

export function canAccess(moduleId, user = getSession()) {
    if (!user) return false;
    if (user.role === 'owner') return true;
    return (user.modules || []).includes(moduleId);
}

/**
 * Halang modul dibuka tanpa login / tanpa kebenaran.
 * Panggil paling awal dalam skrip modul.
 */
export function requireAccess(moduleId) {
    const user = getSession();
    if (canAccess(moduleId, user)) return user;
    const root = new URL('./', import.meta.url).href; // folder core.js = root app
    document.documentElement.innerHTML = `
        <body style="background:#020617;color:#fff;font-family:sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;text-align:center">
            <div><p style="font-size:11px;letter-spacing:.3em;font-weight:800;color:#ef4444">AKSES DISEKAT</p>
            <p style="font-size:12px;color:#64748b;margin:12px 0 24px">${user ? 'Anda tiada kebenaran untuk modul ini.' : 'Sila login melalui dashboard.'}</p>
            <a href="${root}index.html" target="_top" style="background:#3b82f6;color:#fff;padding:12px 24px;border-radius:14px;text-decoration:none;font-size:11px;font-weight:800">KE DASHBOARD</a></div>
        </body>`;
    throw new Error('ACCESS_DENIED:' + moduleId);
}

/* ---------------- Audit (Guardian) ---------------- */

/**
 * Tulis log ke audit_logs. Tidak pernah throw — log gagal tak boleh halang operasi.
 * aktiviti cth: PINDAHAN_WANG, PANCUNG_HARGA, VOID_ITEM, LOGIN_SUSPICIOUS, DELETE_RECORD
 * tahap: INFO | AMARAN | KRITIKAL
 */
export async function audit(aktiviti, detail, tahap = 'INFO', sumber = '') {
    const u = getSysUser();
    try {
        await K.addDoc(K.collection(db, 'audit_logs'), {
            staf: u.name, peranan: u.role, aktiviti, detail, tahap, sumber,
            timestamp: K.serverTimestamp()
        });
    } catch (e) { console.error('[audit]', e); }
}

/* ---------------- UI ---------------- */

export function toast(msg, type = 'ok') {
    let host = document.getElementById('k-toast-host');
    if (!host) {
        host = document.createElement('div');
        host.id = 'k-toast-host';
        host.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:9999;display:flex;flex-direction:column;gap:8px;align-items:center;pointer-events:none';
        document.body.appendChild(host);
    }
    const el = document.createElement('div');
    const color = type === 'err' ? '#ef4444' : type === 'warn' ? '#f59e0b' : '#10b981';
    el.style.cssText = `background:rgba(2,6,23,.95);border:1px solid ${color}55;color:#fff;padding:12px 18px;border-radius:16px;font:800 10px 'Plus Jakarta Sans',sans-serif;letter-spacing:.1em;text-transform:uppercase;box-shadow:0 10px 30px rgba(0,0,0,.5);transition:.3s;opacity:0`;
    el.textContent = msg;
    host.appendChild(el);
    requestAnimationFrame(() => el.style.opacity = '1');
    setTimeout(() => { el.style.opacity = '0'; setTimeout(() => el.remove(), 300); }, 2500);
}

/** Kecilkan gambar ke data URL JPEG (jimat localStorage). */
export function compressImage(file, maxSize = 400, quality = 0.75) {
    return new Promise((resolve, reject) => {
        if (!file || !file.type.startsWith('image/')) return reject(new Error('Fail mesti gambar.'));
        const r = new FileReader();
        r.onerror = () => reject(r.error);
        r.onload = () => {
            const img = new Image();
            img.onerror = () => reject(new Error('Gambar tidak boleh dibaca.'));
            img.onload = () => {
                const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
                const c = document.createElement('canvas');
                c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
                c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
                resolve(c.toDataURL('image/jpeg', quality));
            };
            img.src = r.result;
        };
        r.readAsDataURL(file);
    });
}

/** Placeholder gambar tanpa servis luar. */
export const placeholderImg = (label = '?') =>
    'data:image/svg+xml;utf8,' + encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" width="150" height="150"><rect width="100%" height="100%" fill="#0f172a"/><text x="50%" y="54%" font-family="sans-serif" font-size="48" font-weight="800" fill="#334155" text-anchor="middle" dominant-baseline="middle">${String(label).charAt(0).toUpperCase()}</text></svg>`);

/** Dedahkan fungsi ke window untuk onclick dalam HTML. */
export function expose(obj) { Object.assign(window, obj); }

/** Nombor dokumen berturutan per prefix, cth INV-2026-0001. */
export async function nextDocNo(prefix) {
    const year = new Date().getFullYear();
    const ref = K.doc(db, 'counters', `${prefix}-${year}`);
    const snap = await K.getDoc(ref);
    const n = (snap.exists() ? snap.data().n : 0) + 1;
    await K.setDoc(ref, { n });
    return `${prefix}-${year}-${String(n).padStart(4, '0')}`;
}
