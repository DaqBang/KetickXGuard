# KETICK OS × Guardian (BizPro v6)

PWA ERP untuk SME. **Mod sementara: semua data disimpan dalam `localStorage` peranti.**
Tiada Firebase, tiada API key, tiada `firebase-config.js`.

## Mula guna

1. Buka `setup.html` → isi nama + PIN OWNER → **Mula Suntikan Data**.
2. Buka `index.html` → login guna PIN.
3. Guna **Backup** di `setup.html` untuk simpan data ke fail JSON (data hanya wujud dalam browser itu).

## Struktur

```
index.html            Dashboard + PIN lock + loader modul (iframe)
setup.html            OWNER pertama, stok contoh, Backup / Restore / Reset
setting.html          Personnel: PIN, peranan, akses modul   (setting/index.html = redirect)
staff.html            Portal staf: login IC, Punch IN/OUT geofence, payslip PDF
pos/                  Terminal POS: bakul, harga minimum, void, bayaran, resit
sales/                Rekod jualan, carta, CSV, void (owner/admin)
stock/                Inventori, restock -> perbelanjaan, amaran stok rendah
my-invoice/           Invoice / Quotation / Receipt, PDF, tukar QUO -> INV, tanda dibayar
contact/              CRM pelanggan & pembekal, WhatsApp quick text
accounting/           Ledger forensik pendapatan / perbelanjaan
bank/                 Akaun bank / e-wallet / tunai, pindahan + bukti, anomali
report/               Analitik: 7 hari, produk terlaris, margin, kaedah bayaran
HR/                   Staf, kehadiran, payroll + PDF, cuti
LHDNxZAKAT/           Shoebox dokumen, ringkasan tahunan, anggaran zakat
GUARDIAN/             Audit log, skor risiko staf, amaran kritikal live

ketick-db.js          Enjin data localStorage (API gaya Firestore)
core.js               Helper dikongsi: sesi, akses modul, audit, format RM, toast
core.css              Gaya dikongsi
manifest.json, sw.js  PWA (install + offline)
```

## Akses modul

ID modul (disimpan dalam `system_users.modules`):
`pos, sales, stock, my-invoice, contact, accounting, bank, report, HR, LHDNxZAKAT, GUARDIAN, setting`.
OWNER boleh akses semua. Modul yang dibuka tanpa login akan disekat (`requireAccess` dalam `core.js`).

## Koleksi data

`system_users, inventory, sales, accounting, audit_logs, hr_employees, hr_attendance, hr_leave,
contacts, invoices, bank_accounts, bank_tx, shoebox_vault, system_settings, counters`

## Ujian

```
node tests/shim.test.mjs
```

## Nota keselamatan

- localStorage **bukan** storan selamat: PIN & data boleh dibaca sesiapa yang pegang peranti/DevTools. Sesuai untuk ujian sahaja.
- Kadar KWSP (11%) & PERKESO dalam HR/staff adalah anggaran — sahkan dengan kadar rasmi semasa.
- Nisab zakat berubah ikut negeri & harga emas — sahkan dengan pusat zakat negeri.
- Bila backend siap, ganti `ketick-db.js` dengan client API sebenar; modul tidak perlu ditulis semula.
