# Fasa 20 • Semakan pelepasan KetickXGuard

**Keputusan semasa — tahan pelancaran awam.** Sasaran semakan ialah aplikasi di commercial/. Root masih menyediakan versi lama. Gunakan kod dan migrasi daripada commit yang sama.

## Prosedur ujian

1. Jalankan ujian regresi di root dengan `npm test`. Dalam commercial/, gunakan `npm ci`, `npm audit`, `npm run generate`, `npm run check` dan `npm run build`.
2. Ikut [panduan pelayan](../commercial/README.md) untuk menguji dengan PostgreSQL kosong yang boleh dibuang. Tetapkan KX_TEST=isolated hanya pada proses ujian. Jalankan `npm test`. Ujian ini mencipta pengguna, lesen, slip gaji dan transaksi ujian.
3. Sahkan empat transaksi serentak yang cuba membeli unit terakhir hanya menghasilkan satu jualan, satu catatan jurnal dan sifar baki. Ujian ini khusus untuk konflik stok. Uji kapasiti menggunakan volum pelanggan yang disasarkan sebelum pelancaran.
4. Uji /api/ready melalui origin HTTPS. Jangka HTTP 200 dan ready=true apabila aplikasi boleh membaca database. Hentikan API ujian dan sahkan pemeriksaan gagal. Pantau juga kadar ralat 5xx, masa tindak balas, umur backup dan transaksi tertangguh.
5. Untuk latihan pemulihan salinan fizikal, hentikan penulisan dan PostgreSQL sepenuhnya. Salin seluruh kluster ujian. Jalankan salinan dalam direktori terasing dengan versi PostgreSQL yang sama. Bandingkan bilangan dan kandungan baris setiap jadual tanpa memaparkan data pelanggan. Jangan salin direktori database yang sedang berjalan.

## Pelancaran dan rollback

- Sebelum trafik sebenar, sahkan sijil domain, pemantauan dan amaran, backup terenkripsi di lokasi berasingan, pemulihan kunci MFA serta ujian beban. Rekod commit stabil, migrasi dan masa backup.
- UAT perlu meliputi juruwang, pemilik dan juruteknik. Uji Android, kamera, pencetak 58/80 mm dan laci tunai. Validasi potongan gaji dan MyInvois masih berasingan. Ujian simulasi tidak mengesahkan integrasi langsung.
- Jika rekonsiliasi, pengasingan tenant atau pengesahan akses gagal, hentikan penulisan dan simpan salinan kejadian. Alih semula trafik kepada versi stabil hanya selepas mengesahkan keserasian skema.
- Jika skema tidak serasi, pulihkan backup dalam kluster berasingan. Padankan jualan, stok, bayaran dan jurnal selepas masa backup sebelum pertukaran. Jangan timpa database aktif atau membuang jualan offline yang masih belum disahkan.

## Bukti ujian tempatan • 31 Disember 2026

- Node.js 24.24.0, PostgreSQL sementara dan pemasangan bersih daripada package-lock.json. Semua 12 migrasi terpakai pada kluster kosong.
- `npm audit` melaporkan sifar kerentanan diketahui selepas pengemaskinian effect dan mysql2. Pemacu pg masih mengeluarkan amaran penggunaan pertanyaan serentak oleh penyesuai Prisma. Semak semula sebelum menaik taraf ke pg 9.
- Satu HTTP 201 dan tiga HTTP 409 untuk empat pembelian unit terakhir. Hanya satu jualan dan satu catatan jurnal disimpan.
- Selepas pemulihan salinan fizikal, kesemua 21 jadual termasuk sejarah migrasi sepadan dari segi bilangan dan kandungan baris.
- Semakan TypeScript, build Next.js dan regresi v6 serta SQLite lulus. Proksi HTTPS tempatan menggunakan sijil ujian. Log masuk pentadbir, atribut kuki Secure, HttpOnly dan SameSite=Strict, serta /api/ready lulus. Pemeriksaan gagal seperti dijangka selepas API dihentikan. Tiada trafik produksi digunakan.
