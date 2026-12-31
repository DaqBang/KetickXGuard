# KetickXGuard • Commercial

Rujuk [semakan pelepasan dan rollback](../docs/RELEASE.md) sebelum pemasangan awam.
Pelaksanaan berperingkat [roadmap](../docs/ROADMAP.md). Projek ini menggunakan pangkalan data baharu. Jangan import pengguna atau PIN daripada localStorage.

## Mula secara tempatan

Gunakan Node.js 24 dan database PostgreSQL kosong. Dalam direktori commercial, tetapkan DATABASE_URL dalam persekitaran terminal. Akaun migrasi perlu kebenaran DDL. Gunakan akaun runtime berasingan dengan akses operasi minimum bagi pemasangan sebenar.

1. Jalankan `npm ci`, `npm run generate`, `npm run migrate`, `npm run check` dan `npm run build`.
2. Jana KX_FACTOR_KEY sekali dengan `node -p "require('node:crypto').randomBytes(32).toString('hex')"`. Tetapkan dalam persekitaran proses API. Lindungi dan sandarkan secara berasingan daripada database. Jangan jana semula ketika restart. Kehilangan kunci menjejaskan akses MFA.
3. Tetapkan KX_PASSWORD sementara menggunakan input tersembunyi, sekurang-kurangnya 12 aksara. Jalankan `npm run bootstrap -- pentadbir` sekali. Kosongkan KX_PASSWORD serta-merta. Akaun pertama hanya mentadbir lesen.
4. Mulakan `npm run api`. Buka terminal kedua dan jalankan `npm start`. Buka http://127.0.0.1:3000. NestJS hanya mendengar pada loopback port 4010. Next.js meneruskan /api ke NestJS. Gunakan origin berasingan daripada PWA lama.
5. Buka Keselamatan, aktifkan 2FA, masukkan kunci ke aplikasi TOTP, sahkan kod dan simpan kod pemulihan di lokasi selamat. Kod pemulihan digunakan bersama kata laluan, menamatkan sesi lama dan menyahaktifkan faktor supaya pengguna boleh mendaftar semula. Jika pengguna terlupa kata laluan, operator pelayan mengesahkan identiti dan nombor tiket terlebih dahulu. Tetapkan KX_PASSWORD sementara, jalankan `npm run recover -- LOGIN TENANT_UUID TIKET` dan kosongkan pemboleh ubah. Untuk pentadbir platform gunakan PLATFORM sebagai skop. Proses ini mengekalkan MFA dan menamatkan semua sesi pengguna.
6. Di Syarikat, daftar syarikat dan pemilik. Had pengguna merangkumi pemilik. Perubahan lesen menetapkan tempoh baharu dari sekarang. Penggantungan menamatkan sesi syarikat. Pemilik boleh menambah dan menyahaktifkan staf. Gunakan data rekaan untuk ujian.

## Ujian

Gunakan database sementara yang berasingan. Selepas migrasi, jalankan API dengan database ujian dan KX_FACTOR_KEY sementara. Dalam terminal lain gunakan DATABASE_URL yang sama, tetapkan KX_TEST=isolated dan jalankan `npm test`. Ujian memasukkan akaun serta log dan memerlukan API tempatan pada port 4010, ORIGIN lalai dan database boleh dibuang selepas proses tamat. Jangan gunakan database pelanggan.

## Batasan

Aplikasi ini belum dilancarkan. Had percubaan dalam memori satu proses, lesen manual, tiada kutipan automatik. MFA pilihan. Jangan dedahkan kepada umum sehingga pengujian keselamatan, pemulihan, pemantauan dan konfigurasi HTTPS lengkap. Tetapkan ORIGIN kepada origin HTTPS tepat apabila menggunakan reverse proxy. Tiada sesi atau data dikongsi dengan SQLite. Rujuk bukti fasa dalam PR.

## Fasa 16 • MyInvois

Penyambung ini khusus untuk operator ujian dengan fail UBL JSON atau XML yang telah disediakan dan disemak berasingan. Tiada penjanaan UBL, tandatangan, pengesahan akhir, potongan wajib atau pengiraan cukai automatik. Tiada pautan ke akaun produksi.

Gunakan `npm run sandbox -- fail-ujian.json INV001` untuk semakan format awal tanpa rangkaian. Ujian kontrak simulasi ialah `node --import tsx tests/sandbox.ts`. Jika operator dibenarkan membuat ujian sebenar, tetapkan MYINVOIS_SANDBOX_ID dan MYINVOIS_SANDBOX_SECRET dalam persekitaran proses yang dilindungi. Pilihan eksplisit `--submit-sandbox` di hujung arahan akan menghantar dokumen ujian ke sistem luar. Status PENDING memerlukan semakan lanjut. Semak status sebelum percubaan semula.

Rujukan [persekitaran](https://sdk.myinvois.hasil.gov.my/faq/), [log masuk ERP](https://sdk.myinvois.hasil.gov.my/api/07-login-as-taxpayer-system/) dan [penghantaran](https://sdk.myinvois.hasil.gov.my/einvoicingapi/02-submit-documents/).
