[![CI](https://github.com/DaqBang/KetickXGuard/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/DaqBang/KetickXGuard/actions/workflows/ci.yml)

## Fasa 21 · Ujian automatik

Gunakan Node.js 24 dan jalankan `npm test` di root untuk v6 dan SQLite. Dalam `commercial/`, jalankan `npm ci`, `npm run generate`, `npm run check` dan `npm run build`. Gunakan PostgreSQL sementara yang kosong untuk setiap suite. Tetapkan `DATABASE_URL` ujian, `KX_FACTOR_KEY` rawak 32 bait dalam heksadesimal, `KX_TEST=isolated`, `ORIGIN=http://127.0.0.1:3000` dan `NEXT_TELEMETRY_DISABLED=1`.

Ikut [panduan migrasi, ujian API, Playwright dan penyelesaian masalah](docs/TESTING.md) untuk menjalankan kedua-dua suite. Jika API gagal, semak port 4010 dan respons `/api/ready`. Cadangan perlindungan main ialah **Final CI Status**. Lihat [skop dan had CI](docs/PHASE-21-CI.md). Keputusan CI sahaja tidak mengesahkan kesediaan produksi atau pematuhan.

> [Pemasangan aplikasi komersial Next.js, NestJS dan PostgreSQL](commercial/README.md)

> **Pelan komersial** · [Audit dan roadmap 20 fasa](docs/ROADMAP.md). Panduan di bawah khusus untuk pilot SQLite.

# KetickXGuard | Retail dan servis

**Versi pilot pelayan.** Gunakan data ujian dahulu. Node.js 24, satu proses, tanpa npm install.
Jalankan dari folder projek. Pelayan hanya menyediakan fail dalam senarai dibenarkan dan API operasi.
Jangan hidangkan seluruh folder projek di internet. Asingkan origin daripada PWA lama.

## Windows

Buka PowerShell dalam folder projek dan jalankan `./Mula.ps1`. Daftar pemilik dahulu dan buka
http://127.0.0.1:8080. Pada sesi seterusnya tekan Enter untuk menggunakan akaun sedia ada.
Kata laluan minimum 12 aksara. Fail SQLite lalai di folder pengguna bernama KetickXGuard.sqlite.
Skrip PowerShell ialah kemudahan pilihan. Jika skrip disekat gunakan CLI di bawah.

## CLI

Tetapkan pemboleh ubah persekitaran KX_PASSWORD secara sementara melalui input terlindung.
Contoh Bash bagi pemilik pertama dan staf untuk organisasi bernombor 1 (semak ID pada output).

```bash
read -rs -p "Kata laluan pemilik " KX_PASSWORD
export KX_PASSWORD
node server.mjs add "Kedai Contoh" pemilik
read -rs -p "Kata laluan staf " KX_PASSWORD
node server.mjs add "#1" jurujual staff
unset KX_PASSWORD
node server.mjs
```

Nama pengguna unik merentas organisasi. Hanya pentadbir mesin boleh mencipta akaun.
Pemilik boleh mengurus produk, menambah stok, membatalkan transaksi, menyemak Guardian dan lejar.
Staf boleh melihat semua jualan dan kerja syarikat, merekod jualan, tugas serta bayaran.
Sesi lapan jam. Staf perlu muat semula untuk melihat perubahan peranti lain.
Jika sambungan terputus, semak rekod terkini dahulu. Tiada percubaan semula automatik.

## Laluan ujian dan demo

Jalankan `npm test` untuk ujian lokal dan integrasi SQLite. `node demo.mjs` menghasilkan
KetickXGuard-Demo.html untuk dibuka terus tanpa pelayan. Data demo hanya dalam memori.
Cuba POS, tambah item, rekod bayaran dan cetak resit. Batal jualan dengan sebab,
semak Guardian, kemudian periksa baki stok. Dalam Servis, buat sebut harga,
rekod deposit dan periksa baki. Bayaran hanya direkod secara manual, tiada kutipan melalui bank.

## Backup dan migrasi

- Simpan salinan berasingan di lokasi peribadi menggunakan `node server.mjs backup /laluan/peribadi/salinan.sqlite`.
  Gunakan nama baharu. Salinan mengandungi semua syarikat, hash kata laluan dan sesi.
  Lindungi fail dan uji pemulihan dengan menghentikan proses, menetapkan DB ke salinan ujian dan memulakan semula.
- Dari setup.html asal, eksport JSON dahulu. Pada inventori pelayan kosong sahaja,
  jalankan `node server.mjs import-stock "#1" /laluan/peribadi/backup.json`. Semak SKU, nama,
  harga jual, kuantiti dan paras amaran. SKU kosong atau N/A mendapat kod OLD-. Harga mesti positif.
  Kos, gambar, kategori, sejarah, pengguna dan semua modul lain tidak diimport. Jangan buang salinan lama.
- Mod tempatan v6 di root dan versi pelayan tidak berkongsi database atau sesi.

## Had pilot

Snapshot JSON setiap syarikat dalam SQLite sesuai untuk penilaian kecil sahaja. Uji skala dan pecahkan
jadual sebelum operasi besar. Semakan Guardian meliputi pembatalan dan bilangan dalam 30 minit.
Log belum kalis ubah oleh pentadbir pangkalan data. Bayaran ialah rekod penerimaan, bukan akaun penuh.
Belum ada MFA, pemulihan akaun, langganan automatik, integrasi MyInvois, penyelarasan offline,
atau migrasi HR, bank dan cukai ke pelayan. Sebelum akses awam, perlukan semakan keselamatan,
HTTPS, kawalan trafik, ujian pemulihan, ujian pengguna dan pemantauan. Tiada hosting disertakan.

---

## Dokumentasi versi lokal lama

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

