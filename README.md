# KETICK OS × Guardian (BizPro v6)

PWA ERP untuk SME. **Mod sementara: semua data disimpan dalam `localStorage` peranti.** Tiada Firebase, tiada API key.

## Struktur semasa

```
ketick-db.js          # Local Data Engine — API serasi Firestore v10, atas localStorage
setup.html            # Setup awal: cipta OWNER pertama + stok contoh, Backup/Restore/Reset
setting.html          # Personnel Registry (PIN, peranan, akses modul)
staff.html            # Staff Portal: login IC, Punch IN/OUT geofence, payslip PDF
accounting/index.html # Forensic Finance ledger
```

## Mula guna

1. Buka `setup.html` → isi nama + PIN OWNER → **Mula Suntikan Data**.
2. Login di dashboard (`index.html`) guna PIN tadi.

Data hanya wujud dalam browser/peranti itu. Guna **Backup** di `setup.html` untuk simpan fail JSON.

## Migrasi modul lain (pos, stock, HR, GUARDIAN, sales, contact, bank, …)

Tukar blok import Firebase:

```js
// BUANG
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import { getFirestore, collection, ... } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";
import firebaseConfig from '../firebase-config.js';
const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

// GANTI
import { getFirestore, collection, ... } from '../ketick-db.js';   // './ketick-db.js' untuk fail di root
const db = getFirestore();
```

Fungsi yang disokong: `collection, doc, addDoc, setDoc, updateDoc, deleteDoc, getDoc, getDocs, onSnapshot, query, where, orderBy, limit, serverTimestamp, increment, arrayUnion, arrayRemove, deleteField, writeBatch, Timestamp, GeoPoint, FieldValue`.
Storage (modul bank): `getStorage, ref, uploadBytes, getDownloadURL` (fail disimpan sebagai data URL).
Utiliti: `esc` (escape HTML), `exportAll`, `importAll`, `resetAll`.

Padam juga `firebase-config.js` dan langkah GitHub Action yang menjana fail itu.

## Nota keselamatan

- localStorage **bukan** storan selamat: PIN & data boleh dibaca sesiapa yang pegang peranti/DevTools. Sesuai untuk ujian sahaja.
- Bila backend siap, ganti `ketick-db.js` dengan client API sebenar — modul tidak perlu ditulis semula.
