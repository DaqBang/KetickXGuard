# Fasa 22 — Railway dan PostgreSQL

**HOLD untuk pelancaran awam.** Ini panduan untuk operator selepas kelulusan. Tiada pembelian, pemasangan di Railway atau perubahan DNS dibuat oleh CI. Gunakan data rekaan di persekitaran berasingan dahulu. Jangan sambungkan projek percubaan kepada data pelanggan.

## 1. Fahami susunan perkhidmatan

Satu servis aplikasi menjalankan Next.js pada 0.0.0.0 dan PORT Railway. Pelayar menggunakan laluan /api pada domain yang sama. Next.js meneruskan permintaan kepada NestJS di 127.0.0.1:4010. Hanya API memerlukan kunci MFA dan akses ke servis PostgreSQL melalui rangkaian peribadi Railway. Jangan terbitkan port 4010 atau 5432. Kekalkan satu replika kerana had cubaan log masuk masih dalam memori proses.

Penyelia Node menghentikan kedua-dua proses jika satu gagal. SIGTERM memulakan penutupan dan Nest menutup Prisma. Selepas 10 saat penyelia memaksa proses yang tinggal berhenti. Berikan Railway sekurang-kurangnya 15 saat untuk berhenti (semak tetapan masa penamatan pelan). Setiap proses API menggunakan maksimum 8 sambungan, menunggu sehingga 5 saat untuk sambungan dan melepaskan sambungan terbiar selepas 30 saat. Sediakan ruang untuk pertindihan versi, migrasi dan sandaran.

## 2. Sediakan projek selepas kelulusan kos

1. Dalam Railway, pilih **New Project → Empty Project**. Pilih rantau berhampiran pengguna. Semak harga CPU, memori, storan, pemindahan dan sandaran. Tetapkan amaran penggunaan dan had belanja yang diluluskan dalam Billing/Usage. Had keras boleh menghentikan servis. Tetapkan penerima amaran dan semak setiap minggu.
2. Pilih **New → Database → PostgreSQL**. Pastikan volum kekal dipasang, catat versi PostgreSQL dan alamat peribadi. CI menggunakan PostgreSQL 17.12. Matikan proksi TCP awam jika ada. Simpan kelayakan pentadbir pangkalan data dalam peti rahsia operator.
3. Tambah servis kosong untuk aplikasi. Tetapkan **Root Directory** kepada `/commercial`, dan laluan **Config File** dari akar repositori kepada `/commercial/railway.toml`. Sambung GitHub kepada repositori `DaqBang/KetickXGuard` sahaja. Pilih main selepas PR diluluskan. Matikan auto-deploy dan tangguhkan perubahan sehingga migrasi serta semakan selesai. Jangan hubungkan servis kepada akar PWA atau ubah GitHub Pages.
4. Semak pratonton konfigurasi. Builder mesti DOCKERFILE, fail Dockerfile dalam akar servis, arahan mula `node hosting/supervise.mjs`, healthcheck `/api/ready` selama 120 saat, ON_FAILURE maksimum 3 percubaan semula. Jangan tambah arahan migrasi ke permulaan aplikasi. Semak tetapan ini pada setiap keluaran.

Rujukan rasmi Railway untuk [builder dan akar servis](https://github.com/railwayapp/railway-skills/blob/main/plugins/railway/skills/use-railway/references/deploy.md), [konfigurasi, DNS dan rangkaian](https://github.com/railwayapp/railway-skills/blob/main/plugins/railway/skills/use-railway/references/configure.md) dan [skema](https://railway.com/railway.schema.json). Sahkan semula laluan serta tetapan yang dipaparkan dalam Railway sebelum meneruskan.

## 3. Asingkan akaun dan jalankan migrasi

Gunakan sesi operator sementara dalam rangkaian peribadi yang sama, dengan psql, Node 24 dan kod keluaran yang diluluskan. Nama .railway.internal hanya boleh dicapai dari rangkaian itu. Jangan guna URL awam atau pemboleh ubah bersama untuk rahsia migrasi. Pastikan sasaran betul dengan `SELECT current_database(), current_user;`.

Untuk pemasangan **baharu sahaja**, masuk sebagai pentadbir PostgreSQL melalui psql. Gunakan kata laluan rawak berbeza daripada pengurus kata laluan (contohnya 32 bait heksadesimal setiap satu). Arahan berikut mencipta pangkalan data khusus bernama kx.

```sql
CREATE ROLE kx_migrate LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE;
CREATE ROLE kx_runtime LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE;
\password kx_migrate
\password kx_runtime
CREATE DATABASE kx OWNER kx_migrate;
REVOKE ALL ON DATABASE kx FROM PUBLIC;
GRANT CONNECT ON DATABASE kx TO kx_runtime;
```

Dalam terminal operator Bash, masuk ke commercial/. Sebelum menaik taraf, ambil sandaran dan uji pemulihan. Beri URL kx_migrate untuk pangkalan data kx melalui input tersembunyi. Gunakan fail .pgpass sementara berizin 0600 atau arahan -W untuk psql. Gantikan PGHOST dengan hos sebenar. Jangan rekod URL dalam sejarah arahan.

```bash
(
  set -e
  npm ci --no-audit --engine-strict
  read -rsp 'URL migrasi: ' DATABASE_URL
  export DATABASE_URL
  npm run generate
  npx --no-install prisma validate
  npm run migrate
  npx --no-install prisma migrate status
  psql -X -v ON_ERROR_STOP=1 -h "$PGHOST" -U kx_migrate -d kx -W -f hosting/grants.sql
)
```

`npm run migrate` menggunakan `prisma migrate deploy`. Jalankan sekali bagi setiap keluaran. Hentikan jika ada migrasi gagal atau tertunggak. Semak keizinan jadual baharu secara manual. Jangan guna db push, reset, ubah sejarah atau padam data. Tamatkan sesi operator dan keluarkan rahsia migrasi. Akaun runtime tiada hak pemilik, perubahan skema atau pemadaman selain sesi.

## 4. Pemboleh ubah dan pentadbir pertama

Di **Variables** servis aplikasi sahaja, masukkan nilai berikut. Templat di commercial/.env.production.example mengandungi contoh kosong. Jangan muat naik fail .env atau letakkan rahsia dalam ARG, log atau NEXT_PUBLIC_*.

| Nama | Nilai |
| --- | --- |
| DATABASE_URL | `postgresql://kx_runtime:<PASSWORD>@<SERVICE>.railway.internal:5432/kx` menggunakan hos sebenar, kata laluan rawak sekurang-kurangnya 24 aksara, tanpa parameter tambahan |
| KX_FACTOR_KEY | Jana sekali dengan `openssl rand -hex 32` di terminal peribadi. Simpan 64 digit heksadesimal dalam peti rahsia dan salinan pemulihan berasingan. Kekalkan merentas keluaran. |
| ORIGIN | `https://xguard.ketick.my` tanpa garis miring akhir |
| NODE_ENV | `production` ditetapkan oleh imej |
| PORT | Biarkan Railway membekalkan nombor 1024–65535 selain 4010. Jangan tetapkan port sasaran lain. |

Selepas kelulusan, mulakan servis tanpa domain awam. Dalam sesi shell sementara servis, jalankan dari /app sekali sahaja. Gunakan kata laluan unik yang panjang. Jangan simpan KX_PASSWORD atau KX_TEST dalam Variables.

```bash
( read -rsp 'Kata laluan sementara: ' KX_PASSWORD
  export KX_PASSWORD
  node --import tsx api/bootstrap.ts pentadbir )
```

Sahkan akaun PLATFORM. Tukar kata laluan pada log masuk pertama, aktifkan MFA dan simpan kod pemulihan berasingan. Jangan ulang bootstrap untuk menetapkan semula kata laluan. Ikut [prosedur pengesahan operator](../commercial/README.md).

## 5. DNS Exabytes dan HTTPS

Hanya selepas kebenaran penerbitan, pilih **Settings → Networking → Custom Domain** pada servis aplikasi dan masukkan xguard.ketick.my. Salin kedua-dua rekod yang Railway berikan. Di Exabytes buka pengurusan DNS zon ketick.my, pilih tambah rekod. Pastikan Exabytes ialah penyedia pelayan nama berkuasa.

| Jenis | Nama relatif | Nilai | TTL |
| --- | --- | --- | --- |
| CNAME | xguard | <sasaran CNAME Railway tanpa https atau laluan> | 300 atau lalai |
| TXT | <nama pengesahan tepat Railway tanpa akhiran .ketick.my jika ditambah automatik> | <token pengesahan Railway> | 300 atau lalai |

Jika panel meminta nama penuh, gunakan nama penuh yang dipaparkan Railway. Jangan gandakan akhiran. Jika ada rekod bercanggah, berhenti dan minta pemilik DNS menyemak. Jangan ubah @, ketick.my, bijakverse.ketick.my, wildcard atau nameserver.

Semak `dig +short CNAME xguard.ketick.my` dan `dig +short TXT <nama-penuh-pengesahan>`. Tunggu sehingga Railway mengesahkan pemilikan dan sijil aktif. Penyebaran DNS boleh mengambil masa sehingga 72 jam. Jalankan `curl -fsS https://xguard.ketick.my/api/ready` dan pastikan HTTP 200 serta ready=true. Semak sijil tanpa mematikan pengesahan TLS, pengalihan HTTP ke HTTPS, log masuk, kuki Secure, HttpOnly dan SameSite=Strict, MFA dan penolakan origin asing. Jangan kongsi kandungan kuki.

## 6. Sandaran, pemulihan dan kunci MFA

Tetapkan pemilik sandaran dan sasaran masa pemulihan. Cadangan awal ialah sandaran setiap malam dan sebelum migrasi, 14 salinan harian, 8 mingguan dan 12 bulanan. Laraskan mengikut kontrak, undang-undang dan kos. Aktifkan sandaran volum Railway jika tersedia. Simpan salinan terenkripsi di lokasi berasingan dengan kawalan akses, versi dan perlindungan pemadaman. Uji pemulihan setiap bulan dan sebelum perubahan berisiko. Rekod tempoh sebenar dan masa transaksi terakhir yang dipulihkan.

Gunakan mesin operator dipercayai, klien PostgreSQL sepadan dan GnuPG. Sediakan fail kata laluan PostgreSQL berizin 0600 untuk akaun sandaran yang boleh membaca semua jadual termasuk sejarah Prisma. Tetapkan PGHOST kepada hos peribadi dan PGUSER kepada akaun tersebut. Guna frasa laluan GPG unik daripada peti rahsia, berasingan daripada KX_FACTOR_KEY. Jalankan dalam Bash tanpa penjejakan arahan.

```bash
set -euo pipefail
umask 077
archive="kx-$(date -u +%Y%m%dT%H%M%SZ).dump.gpg"
pg_dump -Fc -d kx | gpg --symmetric --cipher-algo AES256 --output "$archive"
sha256sum "$archive" > "$archive.sha256"
```

Simpan kedua-dua fail dengan selamat dan rekod checksum di lokasi dipercayai. Jangan simpan dump mentah, sesi atau kata laluan dalam Git. Untuk pemulihan, gunakan **kluster ujian terasing yang baharu** tanpa laluan ke produksi atau integrasi luar. Sediakan semula dua peranan dengan kata laluan baharu. Tetapkan PGHOST dan PGUSER untuk kluster ujian sahaja, kemudian semak identiti hos. Jalankan dari commercial/. Gunakan nama baharu dan hentikan jika pangkalan data sudah wujud.

```bash
set -euo pipefail
sha256sum -c "$archive.sha256"
createdb -O kx_migrate kx_restore
gpg --decrypt "$archive" | pg_restore --single-transaction --no-owner --no-acl \
  --role=kx_migrate -d kx_restore
psql -X -v ON_ERROR_STOP=1 -d kx_restore -c 'REVOKE ALL ON DATABASE kx_restore FROM PUBLIC; GRANT CONNECT ON DATABASE kx_restore TO kx_runtime;'
psql -X -v ON_ERROR_STOP=1 -d kx_restore -f hosting/grants.sql
psql -X -d kx_restore -c 'SELECT count(*) FROM "_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL;'
```

Bandingkan sejarah migrasi, bilangan baris, jumlah lejar, baki stok dan transaksi terakhir dengan laporan sumber pada waktu sandaran. Pulihkan versi KX_FACTOR_KEY yang sepadan daripada peti berasingan dengan kelulusan kedua. Jangan jana kunci ganti untuk membaca data lama. Uji /api/ready, log masuk akaun ujian dengan MFA, pengasingan syarikat dan semakan Guardian. Jika kunci hilang, hentikan pemulihan dan eskalasi kepada pemilik keselamatan. Jangan matikan MFA. Asingkan sesi lama dan tamatkan sesi sebelum pertukaran sebenar yang diluluskan.

CI menguji pg_dump, GPG, pg_restore ke pangkalan data kedua, perbandingan data, dan TOTP dengan kunci asal. Kluster sebenar, penyimpanan luar tapak, hak akses peti rahsia dan masa pemulihan operasi masih perlu diuji secara berasingan.

## 7. Rollback, pemantauan dan masalah lazim

- Hentikan penulisan, rekod commit, masa dan status migrasi. Simpan salinan keadaan terkini. Uji imej terdahulu dengan salinan skema terkini. Jika serasi, pilih deployment terdahulu di Railway dan pulihkan versi aplikasi bersama tetapan asal. Sahkan readiness, log masuk, MFA dan transaksi ujian sebelum membuka trafik.
- Jika tidak serasi, jangan undur SQL secara automatik. Kekalkan HOLD. Pilih pembetulan ke hadapan atau pulihkan sandaran ke kluster baharu. Rekonsiliasi transaksi selepas sandaran dan jualan offline sebelum pertukaran yang diluluskan. Jangan timpa pangkalan data asal.
- Healthcheck semasa deployment bukan pemantauan berterusan. Pasang pemantau HTTPS luaran setiap minit. Beri amaran untuk kegagalan berturut-turut, ralat 5xx, latensi, restart, sambungan hampir penuh, ruang cakera, sandaran lewat dan belanja luar jangka. Elakkan merekod badan permintaan, kuki dan URL pangkalan data.
- Jika konfigurasi ditolak, semak nama hos peribadi, peranan, port, ORIGIN dan format kunci tanpa mencetak nilai rahsia. Jika 503, semak servis PostgreSQL, migrasi dan grants. Jika 502, semak PORT serta proses API dan Next.js. Jika 403, semak domain HTTPS yang tepat dan lesen. Jika 404 atau sijil belum aktif, semak CNAME dan TXT. Jangan longgarkan pengesahan untuk melepasi semakan.

## 8. Senarai penerimaan sebelum pelepasan

- [ ] Semua semakan CI termasuk **Production container and recovery** dan **Final CI Status** lulus untuk commit dipilih.
- [ ] Pemilik meluluskan kos, akses, rantau, kapasiti, pemantauan dan jadual sandaran.
- [ ] Migrasi selesai dengan peranan berasingan, port peribadi disahkan dan rahsia operator dikeluarkan.
- [ ] Domain, sijil, cookies, MFA, tenant, ujian beban dan UAT disahkan di persekitaran sebenar.
- [ ] Pemulihan kluster, pemulihan kunci dan rollback diuji serta direkodkan.
- [ ] Semua keperluan [RELEASE.md](RELEASE.md) termasuk peranti dan semakan keselamatan disahkan bebas. Pemilik memberi kelulusan bertulis.

Sehingga semua semakan selesai, kekalkan **HOLD**.
