# KetickXGuard • pelan komersial

## 01 — Audit dan keputusan seni bina

Asas audit ialah main 2fe39b5 dan pilot 30aa852. Sasaran pertama ialah kedai retail dan pemasangan servis di Malaysia. Guardian menyimpan bukti bagi semakan pemilik. Mata risiko tidak boleh menentukan salah laku pekerja.

| Permukaan sedia ada | Dapatan | Keputusan migrasi |
|---|---|---|
| index.html, setting.html, setup.html, staff.html, core.js | PIN, sesi pelayar dan profil staf v6 hanya setempat | Kekalkan untuk eksport sahaja. Daftar identiti pelayan baharu. Jangan import PIN. |
| ketick-db.js, sw.js | Simpanan per koleksi dan cache PWA di origin lama | Origin komersial berasingan. Jangan cache sesi atau API. |
| pos, sales, stock | v6 tulis stok, jualan dan akaun berasingan | POS, gerakan stok, pembayaran dan audit perlu komit atomik dan kunci idempotensi. |
| my-invoice, contact | Dokumen dan pelanggan bergantung pada storan setempat | Padankan nombor dokumen, baki dan pelanggan sebelum mengambil alih. |
| bank, accounting, report | Rekod kutipan dan perbelanjaan belum menjamin lejar seimbang | Rekonsiliasi setiap akaun dan tempoh sebelum pemindahan. |
| HR, LHDNxZAKAT | Kehadiran, gaji, dokumen dan anggaran | Asingkan akses HR. Semak pengiraan dan integrasi rasmi sebelum pelancaran. |
| GUARDIAN | Jumlah mata berasaskan kategori | Gantikan dengan kes berasaskan transaksi, tempoh, sebab dan keputusan penyemak. |
| server.mjs, app/ | SQLite menyimpan seluruh syarikat dalam satu JSON. Staf menerima keseluruhan senarai jualan dan servis. | Rujukan ujian tingkah laku. Guna jadual berasingan, hadkan maklumat per peranan. |

### Sempadan sistem

Aplikasi baharu di commercial/ menggunakan modular monolith. Next.js dan TypeScript mengendalikan paparan. Permintaan same-origin /api pergi ke NestJS. Hanya API mengakses PostgreSQL melalui Prisma. Pekerja latar hanya diperlukan apabila wujud tugas panjang. Tiada penyegerakan dua hala ke v6 atau pilot.

- Identiti disahkan pelayan. Keahlian menentukan organisasi dan peranan. Akaun platform berasingan daripada data operasi. Jangan terima skop organisasi daripada payload transaksi.
- Setiap baris operasi mempunyai pemilik organisasi. Kekangan unik dan rujukan silang memasukkan tenantId. Nilai wang dalam sen. Tarikh transaksi UTC, laporan hari mengikut Asia/Kuala_Lumpur.
- Perubahan inventori mesti menyimpan gerakan bertanda, dokumen asal dan identiti pelaku. Pembatalan mencipta pembalikan. Jangan padam rekod kewangan.
- Perubahan langganan dan hak akses direkod dalam transaksi yang sama. Data sensitif tidak boleh masuk ke log atau repositori.
- Ujian untuk setiap perubahan merangkumi laluan dibenarkan, larangan peranan, pemisahan syarikat dan kegagalan separa. Skema baharu mesti boleh dipasang pada database kosong.

### Pertukaran sistem

1. Eksport v6 dan salin database pilot berasingan mengikut syarikat. Simpan terenkripsi di luar folder web. Tetapkan masa henti penulisan.
2. Pada staging, sahkan pemilik data dan padankan SKU, jumlah unit, jumlah resit bersih, baki pelanggan dan transaksi bank. Tolak duplikasi, rekod yatim dan kuantiti tidak konsisten. Jangan sambung jika tiada pengimport bagi data berkenaan.
3. Minta pemilik semak laporan perbezaan sifar dan uji pemulihan. Pindahkan trafik sekali sahaja.
4. Jika semakan gagal sebelum transaksi baharu, kembali ke sistem asal. Selepas sebarang penulisan, hentikan operasi, simpan transaksi baharu dan rekonsiliasi dahulu. Jangan timpa buku jualan lama.

## Urutan penerimaan

Setiap baris ialah hasil yang perlu dibuktikan. Kehadiran menu atau fungsi pilot sahaja tidak menutup fasa komersial.

| Fasa | Modul | Bukti penerimaan |
|---|---|---|
|01|Audit dan seni bina|Peta modul, keputusan storan, ujian asas serta pelan migrasi dan pemulihan|
|02|UI/UX|Tema neutral cerah dan gelap, BM/EN, navigasi, carian dan paparan telefon, tablet dan desktop|
|03|Database dan identiti|Migrasi bersih, log masuk/keluar, sesi luput, peranan dan pengasingan tenant|
|04|Super Admin dan lesen|Cipta syarikat, tempoh percubaan, had pengguna, aktif/gantung, semakan setiap permintaan|
|05|Keselamatan|MFA, pemulihan akaun, kawalan percubaan, sejarah sesi, log audit dan semakan kebenaran|
|06|POS|Shift, jualan, void, refund, cetak, bayaran pecahan dan rekonsiliasi|
|07|Stok dan pembelian|PO, terimaan, serial, pemindahan dan kiraan fizikal|
|08|Dokumen|Sebut harga, invois, deposit, bayaran separa, nombor unik dan pembalikan|
|09|CRM|Rekod pelanggan, sejarah, baki, kebenaran portal dan susulan|
|10|Servis|Jadual, juruteknik, penggunaan stok, bukti kerja, kos dan waranti|
|11|Guardian|Peraturan bertempoh, bukti, notifikasi, kes dan semakan manusia|
|12|Pemilik|KPI dipadankan dengan sumber, tindakan tertunggak dan kelulusan|
|13|Penyegerakan|Gangguan talian, pemulihan, konflik stok dan replay tanpa pendua|
|14|Perakaunan|Jurnal seimbang, lejar, rekonsiliasi, laporan dan tutup tempoh|
|15|HR|Kehadiran, cuti, payroll dan akses slip per staf|
|16|Malaysia|Pengesahan pengiraan dan ujian sandbox rasmi sebelum tuntutan pematuhan|
|17|Cawangan|Had lesen, pemisahan lokasi dan laporan gabungan|
|18|Automasi dan AI|Tugas pilihan, persetujuan, polisi data, kos dan log|
|19|Peranti|Uji Android, barcode, pencetak dan laci sebenar|
|20|Pelancaran|Pemulihan backup, beban, semakan keselamatan, UAT, HTTPS, pemantauan dan rollback|

## Selepas Fasa 20

| Fasa | Status | Bukti dan batasan |
| --- | --- | --- |
| 21 | Selesai | [CI dan ujian automatik](PHASE-21-CI.md) digabungkan ke main melalui PR #2. |
| 22 | Pelaksanaan dalam semakan · HOLD | [Imej, konfigurasi Railway, PostgreSQL dan pemulihan](PHASE-22-HOSTING.md). Pengesahan awan, DNS, HTTPS, sandaran operasi dan kelulusan pelepasan masih diperlukan. |
