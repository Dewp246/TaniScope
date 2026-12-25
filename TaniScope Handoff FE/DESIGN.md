# TaniScope · Panduan desain antarmuka

**Draf 1 · WebGIS pertanian presisi dan transparansi harga pangan**  
Acuan produk [PRD v2.0](./PRD.md) · Bahasa antarmuka Indonesia · Desktop, proyektor, dan ponsel

## 1. Layar pertama yang digambar

Mulai dari **Peta Lahan** di `/map`, ukuran 1440 × 900, dengan satu petak dipilih. Petani harus bisa mengenali petaknya, melihat risiko terdekat, lalu melaporkan masalah tanpa kehilangan lokasi di peta. Gunakan citra satelit sebagai visual utama. Bidang warna solid memisahkan informasi dari tekstur sawah.

Contoh berikut memakai **data simulasi**. Status petak dan peringatan cuaca sengaja berbeda agar keduanya bisa dibaca sendiri-sendiri.

~~~text
TaniScope     Peta Lahan    Ringkasan                           Demo Petani ▾
┌──────────────────────────────────────────────┬──────────────────────────────┐
│ [Padi ▾] [Semua status ▾] [Daftar lahan]     │ Sawah Cibodas           [×]  │
│                                              │ Padi · 1,24 ha · Sehat       │
│                                              │                              │
│              Citra satelit                   │ ⚠ Hujan lebat besok          │
│           Petak terpilih di tengah           │ Prakiraan 7 hari             │
│               Sawah Cibodas                  │ 25 Des    24–30 °C     8 mm  │
│                                              │ 26 Des    23–28 °C    42 mm  │
│                                              │ …                            │
│ [+]                                          │ Estimasi panen    6,20 ton   │
│ [−]                  [+ Gambar lahan baru]   │ Harga petani     Rp6.500/kg  │
│ [Legenda]                Atribusi peta       │ [     Tambah laporan      ]  │
└──────────────────────────────────────────────┴──────────────────────────────┘
~~~

Di layar pendek, pertahankan nama petak, peringatan aktif, dan akses ke **Tambah laporan**. Isi panel boleh digulir. Saat panel terbuka, pusatkan petak di ruang peta yang masih terlihat.

## 2. Identitas visual

### Warna solid

Empat warna utama mengikuti kode heksadesimal yang diberikan tim. Tiga warna pendukung berasal dari bagian 4 PRD. Gunakan nama token yang sama pada desain dan tema Tailwind.

| Token | Warna | Peran | Pasangan teks |
|---|---|---|---|
| `canvas` | `#F5EFE3` putih gading | Latar halaman, panel peta, formulir, tabel | `ink` atau `muted` |
| `primary` | `#5C6F2B` hijau zaitun | Simpan, navigasi aktif, lahan sehat | `canvas` |
| `accent` | `#DE802B` oranye | Gambar lahan, coba demo, waspada | `ink` |
| `sand` | `#D8C9A8` krem | Kepala tabel, area ringkasan, pemisah dekoratif | `ink` |
| `ink` | `#232B14` hijau gelap | Teks utama, angka, ikon, garis fokus | `canvas` jika menjadi latar |
| `muted` | `#5E6452` abu zaitun | Waktu pembaruan, keterangan, tepi input | Gunakan di atas `canvas` |
| `critical` | `#C94A38` terakota | Garis bahaya, ikon peringatan, lahan kritis, stok defisit | Label `ink` di atas `canvas` di samping ikon |

**Kontras teks normal** ditargetkan minimal 4,5∶1. Hasil perhitungan untuk pasangan solid berikut menjadi acuan saat menyusun komponen.

| Teks di atas latar | Rasio | Penggunaan |
|---|---:|---|
| Gelap di atas putih gading | 12,85∶1 | Judul, isi, nominal |
| Gelap di atas krem | 9,00∶1 | Kepala tabel |
| Abu zaitun di atas putih gading | 5,36∶1 | Keterangan dan satuan |
| Gelap di atas oranye | 5,07∶1 | Tombol aksen |
| Putih gading di atas hijau | 4,87∶1 | Tombol utama |

Putih gading di atas oranye hanya mencapai 2,54∶1. Terakota di atas putih gading mencapai 4,06∶1. Gunakan terakota sebagai penanda grafis dan tulis pesan kesalahan dengan `ink`. Beri tombol oranye garis gelap tipis agar tepinya terbaca di latar terang.

Pertahankan isian solid pada navigasi, tombol, panel, dan latar. Khusus lapisan poligon, gunakan warna status dengan opasitas isi 20% agar batas sawah pada citra tetap terlihat. Garis batas dan legenda memakai warna penuh.

### Tipografi dan angka

Gunakan **Fira Sans** dengan cadangan **Segoe UI, sans-serif**. Bobot 400 untuk isi, 600 untuk label dan kontrol, 700 untuk judul dan nilai utama. Aktifkan angka tabular pada harga, luas, dan grafik. Rata kanan kolom numerik.

| Peran | Desktop, ukuran/tinggi baris (px) | Ponsel (px) |
|---|---:|---:|
| Judul beranda | 44/52 | 30/36 |
| Judul halaman atau nilai KPI | 32/40 | 26/32 |
| Judul panel | 22/28 | 20/26 |
| Isi, input, tombol | 16/24 | 16/24 |
| Label, tanggal, keterangan | 14/20 | 14/20 |

Tulis **Rp6.500/kg**, **1,24 ha**, **6,20 ton**, **42 mm**, **25 Des 2026**. Gunakan satuan pada kepala kolom jika semua baris sama. Beri tanggal dan zona waktu pada pembaruan data. Tampilkan **Belum tersedia** untuk nilai kosong. Angka nol berarti hasil pengukuran atau pencatatan bernilai nol.

### Ruang, bentuk, dan gerak

- Gunakan skala jarak 4, 8, 12, 16, 24, 32, dan 48 px. Jarak label ke input 8 px, antarinput 16 px, antarkelompok 24 px.
- Radius kontrol 8 px dan panel 16 px. Utamakan ruang kosong untuk memisahkan kelompok. Bayangan tipis membantu membedakan kontrol mengambang dari citra satelit.
- Gunakan satu keluarga ikon garis, ukuran 20–24 px. Setiap tombol ikon punya nama yang dapat dibaca pembaca layar. Ikon dekoratif di samping teks disembunyikan dari pembaca layar.
- Umpan balik tombol 150 ms. Panel masuk 220 ms dan keluar 160 ms. Saat pengguna memilih pengurangan gerak, tampilkan keadaan akhir langsung, termasuk perpindahan pusat peta.

## 3. Tata letak dan navigasi

| Lebar layar | Halaman biasa | Peta dan detail |
|---|---|---|
| ≥ 1024 px | 12 kolom, lebar isi maksimum 1280 px, margin minimum 32 px, sela 24 px | Navigasi 64 px. Peta mengisi sisa tinggi layar. Panel kanan 360 px, naik ke 400 px mulai 1280 px. |
| 768–1023 px | 8 kolom, margin 24 px, sela 16 px | Panel kanan 320 px. Ringkas filter dalam satu tombol bila ruang menyempit. |
| < 768 px | 4 kolom, margin 16 px, sela 12 px | Navigasi 56 px. Detail muncul dari bawah. Sisakan ruang untuk bilah sistem dan papan ketik. |

**Publik** melihat nama TaniScope, tautan **Peta pangan** dan **Harga** ke bagian beranda, lalu **Masuk** dan **Coba demo**. **Petani** mendapat **Peta Lahan** dan **Ringkasan**. **Admin/Penyuluh** juga mendapat **Kelola Harga**. Nama produk kembali ke beranda. Tandai halaman aktif dengan garis bawah dan `aria-current`. Di ponsel, masukkan tautan sekunder ke menu berlabel **Menu**.

Panel ponsel memiliki dua posisi. Ringkasan menampilkan nama, status, peringatan aktif, dan tombol **Lihat detail**. Posisi penuh memakai maksimal 85% tinggi layar dinamis. Sediakan **Ringkas** dan **Tutup** agar pengguna bisa mengoperasikannya dengan ketukan. Saat memilih titik, kecilkan panel agar lokasi tujuan terlihat.

## 4. Peta Lahan · `/map`

### Membaca peta · F-02

Letakkan filter komoditas dan status di kiri atas. Pilihan awal **Semua komoditas** dan **Semua status**. Sediakan **Daftar lahan** berisi nama, wilayah, status, dan luas sesuai filter. Memilih baris atau poligon membuka detail yang sama. Daftar ini juga menjadi jalur akses lewat keyboard dan cadangan saat citra gagal dimuat.

| Status lahan | Garis luar 3 px | Penanda pada daftar, label, dan legenda |
|---|---|---|
| Sehat | Hijau, utuh | Lingkaran dengan centang dan teks Sehat |
| Waspada | Oranye, putus panjang | Segitiga bertanda seru dan teks Waspada |
| Kritis | Terakota, putus pendek | Segi delapan bertanda seru dan teks Kritis |

Beri garis gelap di bawah garis warna agar batas terlihat di atas citra terang. Tambahkan garis luar putih gading dan label nama solid pada petak terpilih. Pertahankan warna status. Letakkan zoom di kiri bawah dan atribusi penyedia peta di kanan bawah. Beri ruang khusus di atas atribusi untuk aksi menggambar.

Saat filter menyembunyikan petak terpilih, tutup detail baca dan umumkan jumlah hasil. Selama menggambar atau menaruh pin, ganti filter dengan instruksi langkah aktif dan **Batal**. Kembalikan filter dan posisi peta setelah pengguna selesai.

### Detail dan cuaca · F-03

1. **Kepala panel** memuat nama lahan, wilayah, komoditas, luas, status, dan tombol tutup.
2. **Peringatan aktif** tampil tepat di bawah nama, disertai ikon, waktu kejadian, dan pesan dari `warning_message`. Status lahan tetap mengikuti `fields.status` sampai aturan bisnis disepakati.
3. **Cuaca 7 hari** menampilkan kondisi terkini jika tersedia, lalu tujuh baris tanggal, suhu minimum–maksimum, dan curah hujan. Tulis sumber dan waktu pengambilan dari `fetched_at`. Gunakan baris yang muat tanpa gulir horizontal.
4. **Tanam dan panen** merangkum tanggal tanam, perkiraan tanggal panen, estimasi tonase, serta harga petani per kg.
5. **Laporan lapangan** menampilkan jenis masalah, tingkat keparahan, tanggal, dan status penanganan. Pilih laporan untuk menyorot pin dan membaca catatan serta rekomendasi.
6. **Aksi** mengikuti peran. Petani dapat menambah laporan, mengedit, atau menghapus lahan miliknya. Admin dapat meninjau laporan dan memperbarui tindak lanjut. Tampilkan satu aksi utama di kaki panel dan letakkan aksi pengelolaan lain di menu berlabel **Kelola lahan**.

### Menggambar dan mengedit · F-01

| Tahap | Tindakan dan respons antarmuka |
|---|---|
| Mulai | Petani memilih **Gambar lahan baru**. Tampilkan instruksi “Ketuk setiap sudut lahan.” Sediakan **Urungkan titik** dan **Batal**. |
| Bentuk | Hubungkan titik sesuai urutan. Aktifkan **Selesai menggambar** setelah ada tiga titik berbeda yang membentuk area. Sorot sisi yang berpotongan dan minta pengguna memperbaikinya. |
| Tinjau | Tutup poligon, hitung luas dengan Turf.js, lalu tampilkan hasil dalam hektar. **Ubah batas** memungkinkan pengguna memilih sudut lalu mengetuk posisi baru. |
| Isi | Minta nama, wilayah, komoditas, tanggal tanam, estimasi tanggal panen, hasil dalam ton, dan harga per kg. Pilihan komoditas mengikuti PRD, yaitu Padi, Jagung, Cabai, dan Bawang Merah. |
| Simpan | Tolak tanggal panen sebelum tanam serta nilai negatif. Pertahankan bentuk dan isian saat penyimpanan gagal. Setelah berhasil, pilih petak tersimpan dan buka detailnya. |
| Edit atau hapus | Buka nilai lama saat mengedit. Hitung ulang luas dan titik tengah jika batas berubah. Saat menghapus, tampilkan nama petak dan konsekuensi yang terkonfirmasi dalam dialog dengan fokus awal pada **Batal**. |

Untuk keyboard, sediakan bidik tengah peta dengan tombol arah, **Enter** untuk menempatkan titik dan tombol **Selesai menggambar**. Gunakan pola yang sama saat menaruh pin. Tampilkan instruksi saat mode ini aktif.

### Melaporkan masalah · F-04

Pilih **Tambah laporan** dari petak aktif. Tampilkan nama petak selama penempatan pin. Pengguna mengetuk lokasi, memeriksa pin sementara, lalu memilih **Gunakan titik ini** atau **Pindahkan**. Bila lokasi ditolak, pertahankan petak dan minta pengguna memilih titik lain.

Formulir memuat **Jenis masalah** (hama, genangan, kekeringan, penyakit), **Keparahan** (rendah, sedang, tinggi), dan **Catatan**. Setelah **Kirim laporan** berhasil, tampilkan pin tersimpan, status **Terbuka**, serta rekomendasi dari server. Gunakan ikon pin yang berbeda dari simbol kesehatan petak.

Admin membuka laporan dari peta atau tabel, membaca konteksnya, lalu memilih **Tindak lanjuti** atau **Tandai selesai** sesuai tahap. Urutan label **Terbuka → Ditindaklanjuti → Selesai** mengikuti `open`, `ditindaklanjuti`, dan `selesai`. Perbarui pin dan tabel setelah server mengonfirmasi perubahan.

## 5. Halaman lain

### Beranda · `/` · F-08

Gunakan judul **“Cek stok dan harga pangan di wilayahmu”**. Letakkan pemilih wilayah dan komoditas tepat di atas peta dan perbandingan harga. Pada desktop, peta mengambil tujuh kolom dan ringkasan komoditas lima kolom. Di ponsel, tampilkan ringkasan pilihan, peta setinggi sekitar 300 px, lalu rincian harga.

- **Peta publik** menampilkan status stok **Surplus**, **Aman**, atau **Defisit** per wilayah dengan label teks. Pilih wilayah untuk menyamakan konteks peta, harga, dan grafik. Legenda berjudul **Ketersediaan pangan**. Mode publik hanya untuk membaca.
- **Ringkasan** menampilkan nama komoditas, wilayah, status stok, harga petani, harga pasar, serta Harga Eceran Tertinggi (HET) bila tersedia. Cantumkan waktu pencatatan. Tandai angka simulasi sebagai **Data contoh**.
- **Perbandingan** memuat tabel empat komoditas dan grafik batang berpasangan untuk petani dan pasar. Tampilkan HET sebagai garis acuan pendek berlabel pada komoditas yang memiliki nilai. Di layar kecil, ubah setiap baris tabel menjadi kelompok label dan nilai yang tetap menyebut satuannya.

### Masuk dan daftar · `/login` dan `/register`

Gunakan satu kolom selebar maksimum 440 px. Pada halaman masuk, tampilkan **Coba akun demo** dengan dua tombol setara yang diberi label **Demo Petani** dan **Demo Admin/Penyuluh**. Susun vertikal di ponsel. Di bawahnya, sediakan email, kata sandi dengan kontrol tampilkan/sembunyikan, **Masuk**, dan tautan **Daftar**.

Demo Petani menuju `/map` dan Demo Admin/Penyuluh menuju `/dashboard`. Selama sesi demo, tampilkan identitas peran dan akses **Keluar** untuk kembali ke pilihan demo. Pendaftaran publik diusulkan untuk petani dengan nama, wilayah, email, dan kata sandi. Izinkan tempel dan pengisian otomatis.

### Ringkasan · `/dashboard` · F-05, F-06, F-07

Judul **Lahan saya** untuk petani dan **Ringkasan wilayah** untuk admin. Filter komoditas dan status berlaku pada angka, grafik, dan laporan dalam cakupan pengguna. Tampilkan wilayah dan cakupan hasil di dekat judul. Beri keterangan wilayah pada harga acuan yang berlaku untuk seluruh wilayah.

| Urutan | Desktop | Ponsel |
|---|---|---|
| Indikator | Satu baris berisi total luas, lahan kritis, estimasi panen, dan rata-rata harga petani | Dua kolom, turun ke satu kolom jika nominal terpotong |
| Cuaca dan kondisi | Grafik curah hujan harian tujuh hari dalam mm dan batang horizontal jumlah lahan per status | Susun vertikal, label nilai langsung pada grafik |
| Harga dan hasil | Batang harga petani dan pasar per komoditas, estimasi tonase per komoditas pada grafik tersendiri | Tampilkan satu grafik per baris dengan akses **Lihat tabel** |
| Laporan | Tanggal, petak, masalah, tingkat keparahan, status, aksi sesuai peran | Nama petak, masalah, status, dan akses detail |

Gunakan label **Prakiraan** untuk data cuaca mendatang. Tandai hari tanpa data dengan celah. Mulai sumbu batang dari nol. Bedakan seri harga dengan label langsung dan pola isian. Nilai yang muncul saat kursor diarahkan juga tersedia lewat fokus dan ketukan.

Admin dapat memilih **Muat data sampel** dan **Ekspor**. Sebelum memuat, tampilkan cakupan 10–15 petak contoh beserta laporan, cuaca, dan harga. Jelaskan dampak pemuatan ulang sesuai aturan demo yang telah disepakati. Saat mengekspor, tawarkan CSV atau PDF dengan ringkasan lahan dan laporan sesuai filter. Tandai data simulasi pada hasil ekspor.

### Kelola Harga · `/prices` · F-08

Khusus admin. Tampilkan wilayah dan komoditas sebagai filter, tombol **Tambah harga**, lalu tabel harga dengan waktu pembaruan dan aksi **Edit** atau **Hapus**. Buka formulir di panel kanan pada desktop dan halaman penuh pada ponsel.

Formulir memuat komoditas, wilayah, rata-rata harga petani, harga pasar, HET, dan status stok. Beri satuan **Rp/kg** di setiap input harga. Gunakan nilai rupiah bulat nonnegatif. Saat simpan berhasil, perbarui baris dan sediakan **Lihat di beranda** untuk memeriksa komoditas serta wilayah yang sama. Konfirmasi penghapusan dengan menyebut keduanya.

## 6. Perilaku komponen dan kondisi data

| Kondisi | Tampilan dan tindakan |
|---|---|
| Memuat | Pertahankan ukuran peta, tabel, atau grafik. Tampilkan “Memuat data lahan…” di area terkait. Bagian lain tetap dapat dipakai. |
| Belum ada lahan | Petani melihat “Belum ada lahan tersimpan” dan **Gambar lahan baru**. Admin melihat opsi data sampel bila tersedia. |
| Filter kosong | “Tidak ada lahan yang cocok.” Sediakan **Atur ulang filter**. |
| Citra peta gagal | Tampilkan **Coba lagi** dan **Daftar lahan**. Tunda penggambaran yang memerlukan batas visual sampai citra tersedia. |
| Cuaca dari cache | Tampilkan “Prakiraan tersimpan” beserta waktu pengambilan. Tampilkan hanya tanggal yang masih relevan. |
| Cuaca simulasi atau kosong | Beri label **Cuaca contoh** untuk sampel. Bila data kosong, tampilkan “Prakiraan belum tersedia” dan **Coba lagi**. Hindari menyimpulkan kondisi aman. |
| Harga acuan kosong | Tulis “HET belum tersedia” dan hilangkan penanda HET untuk baris itu. |
| Menyimpan | Ubah label menjadi **Menyimpan…**, cegah pengiriman berulang, dan umumkan hasilnya kepada pembaca layar. |
| Gagal menyimpan | Pertahankan draf. Jelaskan masalah di dekat input terkait, arahkan fokus ke kesalahan pertama, dan sediakan **Coba lagi** jika koneksi bermasalah. |
| Berpindah saat ada draf | Tawarkan **Lanjut mengedit** atau **Buang perubahan**. Kembalikan fokus ke pemicu saat dialog ditutup. |

**Interaksi bersama.** Target sentuh minimum 44 × 44 px dengan sela 8 px. Label formulir selalu terlihat. Gunakan garis fokus gelap 2 px dengan jarak 2 px dan lapisan terang di atas citra. Saat dialog modal terbuka, batasi fokus di dalamnya. Panel detail biasa tetap mengizinkan akses ke peta. **Esc** menutup lapisan teratas dengan perlindungan draf. Beri tombol tutup nama yang spesifik, misalnya “Tutup detail Sawah Cibodas”.

## 7. Keputusan produk yang masih terbuka

Gunakan asumsi berikut untuk menggambar prototipe. Tim perlu menyepakati aturan ini sebelum menghubungkan data. PRD v2.0 tetap menjadi acuan prioritas.

| Perlu disepakati | Asumsi untuk desain | Dampak pada kontrak atau layar |
|---|---|---|
| Pemicu status lahan dan ambang cuaca | Tampilkan peringatan cuaca secara terpisah dari status petak. | Tentukan sumber `fields.status` dan masa berlaku peringatan. |
| Detail data publik | Tampilkan stok agregat per wilayah dan komoditas. | Siapkan bentuk data publik dan geometri wilayah. `FieldItem` lengkap memuat identitas pemilik dan batas lahan privat. |
| Sumber rata-rata harga dan HET | Ikuti input admin untuk harga publik, beri label sumber. Izinkan HET kosong di rancangan. | Sepakati metode rata-rata dashboard, satuan dan jenis produk yang sebanding, serta representasi HET kosong. Kontrak awal memakai `number`. |
| Akses admin dan pendaftaran | Admin meninjau lahan dan mengatur tindak lanjut. Pendaftaran umum menghasilkan akun petani. | Konfirmasi hak edit lahan admin dan alur pemberian peran. |
| Pin di sekitar lahan | Mulai dari titik di dalam petak terpilih. | Sepakati toleransi jarak dan pesan validasi untuk titik di luar batas. |
| Muat ulang sampel dan sesi demo | Pisahkan data contoh dari data operasional dan tandai sesi demo. | Tentukan apakah perubahan dibagi antarpengunjung, kapan data dipulihkan, dan dampak klik berulang. |
| Grafik hujan wilayah | Tampilkan cakupan dan tanggal prakiraan. | Tentukan cara menggabungkan nilai beberapa lahan dan penanganan prakiraan yang hilang. |

## 8. Pemeriksaan prototipe

- [ ] Pada 1440 × 900 dan 1366 × 768, petak aktif, peringatan, tombol laporan, dan atribusi peta terlihat bersamaan.
- [ ] Pada lebar 375, 768, dan 1024 px, filter, angka harga, dan tombol simpan dapat dibaca tanpa menggulir halaman ke samping. Uji juga saat papan ketik ponsel terbuka.
- [ ] Pengguna dapat memilih petak, menggambar, mengoreksi titik, menaruh pin, dan keluar dari dialog dengan keyboard. Uji tanpa kemampuan membedakan warna.
- [ ] Tunjukkan satu petak sehat dengan peringatan hujan, satu lahan kritis, hasil filter kosong, cuaca tersimpan, dan harga tanpa HET.
- [ ] Simulasikan kegagalan menyimpan laporan. Catatan dan titik yang dipilih harus tetap tersedia untuk pengiriman ulang.
- [ ] Jalankan alur demo 3–5 menit dari harga publik, Demo Petani, gambar petak, laporkan masalah, Demo Admin/Penyuluh, perbarui status laporan dan harga, lalu cek beranda dan ekspor.
- [ ] Saat aplikasi tersedia, ukur target PRD untuk peta satelit dan 50 poligon dalam waktu kurang dari 3 detik pada perangkat demo.
