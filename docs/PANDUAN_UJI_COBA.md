# Panduan Uji Coba — Pengingat TTD

Panduan ini untuk siapa pun yang membantu menguji aplikasi sebelum penelitian dimulai (teman, beberapa siswi, atau pembimbing).

**Alamat aplikasi:** https://darahsehat-gamma.vercel.app

---

## 1. Akun uji coba

Data login tidak ditulis di file ini karena repo bersifat publik. Semua kredensial ada di file **`.env.local`** (di folder proyek, tidak ikut ter-upload ke GitHub). Minta ke peneliti jika Anda tidak memegang file tersebut.

> **Catatan (13 Desember 2026):** seluruh data pengguna sudah direset. Akun uji bersama sudah dibuat ulang sebagai **UJI Ani**, dan nilai `UJI_...` di `.env.local` sudah diperbarui. Link ortu/guru lama tidak berlaku lagi.

### Siswi (sudah selesai semua langkah pendaftaran)
| | |
|---|---|
| Nomor WhatsApp | ada di `.env.local` → `UJI_SISWI_NO_WA` |
| PIN | ada di `.env.local` → `UJI_SISWI_PIN` |
| Nama | UJI Ani · XI IPA 1 · SMA Uji Coba |
| Usia | 16 tahun |
| Skrining | 5L dan kebiasaan makan sudah terisi |
| Jadwal | Sama untuk semua siswi: setiap **Rabu** jam **07.00** |

Akun ini dipakai bersama. Kalau Anda ingin menguji alur pendaftaran dari awal, **daftar akun baru** memakai nomor WhatsApp Anda sendiri (lihat Skenario A).

### Orang tua & guru (tanpa login, cukup buka link)
| Peran | Link |
|---|---|
| Orang tua (Ibu Sinta) dari UJI Ani | ada di `.env.local` → `UJI_LINK_ORTU` |
| Guru (Bu Devi) dari UJI Ani | ada di `.env.local` → `UJI_LINK_GURU` |

### Peneliti
| | |
|---|---|
| Halaman | https://darahsehat-gamma.vercel.app/peneliti (juga di `.env.local` → `UJI_LINK_PENELITI`) |
| Kata sandi | ada di `.env.local` → `PENELITI_PASSWORD` |

> Nomor ortu dan guru di akun uji coba adalah nomor fiktif. Tidak ada pesan WhatsApp yang dikirim ke siapa pun.

---

## 2. Gambaran alur aplikasi

```
SISWI
  Daftar (nama, kelas, sekolah, nomor WA, PIN, persetujuan)
    → Kontak orang tua & guru
    → Aktifkan pengingat + kirim link ke orang tua via WhatsApp
    → Skrining (5L, teh/kopi, kebiasaan makan) — sekali saja, tidak memengaruhi jadwal
    → Layar "Jawabanmu sudah tersimpan" (pesan sama untuk semua, hanya mengulang jawaban) → tombol "Mulai"
    → KALENDER: centang "Sudah minum TTD" di hari jadwal

JADWAL (sama untuk semua siswi): 1 tablet seminggu sekali, setiap Rabu

PENGINGAT pada hari minum (otomatis, dicek tiap 5 menit, maks. 3, berhenti setelah dicentang)
  07.00                    → siswi + orang tua + guru
  07.30 belum dicentang    → siswi + orang tua + guru
  13.30 (30 menit sebelum pulang) belum dicentang → siswi + guru
  Orang tua maksimal 2 pesan per hari; guru hanya di hari & jam sekolah (07.00–14.00), tiap siswi masuk ringkasan sekali per tahap

ORANG TUA  buka link dari siswi → "Aktifkan pengingat" → melihat status minum anak
GURU       buka link dari peneliti → "Aktifkan pengingat" → ringkasan siswi yang belum minum
PENELITI   /peneliti → statistik, link undangan guru, tanda consent, ekspor CSV
```

---

## 3. Persiapan HP

| HP | Langkah |
|---|---|
| **Android** | Buka alamat aplikasi di **Google Chrome**. Bila muncul tawaran "Tambahkan ke layar utama / Instal aplikasi", setujui. |
| **iPhone** | Buka di **Safari** → tombol **Bagikan** (kotak dengan panah ke atas) → **Tambahkan ke Layar Utama** → buka aplikasi **dari ikon di layar utama**. Tanpa langkah ini notifikasi tidak bisa aktif di iPhone. |

Untuk HP **Xiaomi, Oppo, Vivo, Realme**, notifikasi bisa tertahan oleh penghemat baterai. Jika notifikasi tidak muncul, buka **Pengaturan → Aplikasi → Chrome → Baterai** lalu pilih **Tanpa batasan**, dan pastikan notifikasi Chrome diizinkan.

---

## 4. Skenario uji

Kerjakan berurutan dan centang yang berhasil. Kolom "Hasil yang diharapkan" adalah patokannya.

### A. Pendaftaran akun baru (pakai nomor sendiri)
| # | Langkah | Hasil yang diharapkan | ✓ |
|---|---|---|---|
| A1 | Buka aplikasi → **Daftar sekarang** | Muncul form "Halo! Yuk kenalan dulu", Langkah 1 dari 4 | ☐ |
| A2 | Isi semua kolom, PIN 6 angka, **jangan** centang persetujuan | Tombol "Daftar & lanjut" tidak bisa ditekan | ☐ |
| A3 | Centang persetujuan → **Daftar & lanjut** | Pindah ke halaman kontak (Langkah 2) | ☐ |
| A4 | Isi nomor orang tua **sama** dengan nomor sendiri | Muncul peringatan, tidak bisa lanjut | ☐ |
| A5 | Isi nomor orang tua yang benar (guru boleh dikosongkan) → **Simpan & lanjut** | Halaman "Nyalakan pengingat" (Langkah 3) dengan tombol aktifkan & kirim link ke orang tua | ☐ |
| A6 | **Lanjut** | Halaman skrining (Langkah 4): 5L, teh/kopi setelah makan (Tidak pernah/Kadang/Sering), zat besi, diet, vitamin C; **tidak ada** isian Hb, diagnosis anemia, sarapan, skor, atau kategori | ☐ |
| A7 | Jawab semua → **Simpan jawaban** | Layar "Jawabanmu sudah tersimpan": mengulang butir 5L yang dijawab Kadang/Sering (bila tidak ada, seluruh daftar 5L), kalimat teh/kopi hanya bila Kadang/Sering, cara minum TTD, dan **hanya** tombol "Mulai"; tanpa skor, kategori, kata "jelek/bagus", atau label anemia | ☐ |
| A8 | **Mulai** | Kalender (beranda) dengan jadwal setiap Rabu | ☐ |
| A9 | Buka lagi `/mulai/skrining` | Langsung kembali ke kalender (skrining hanya sekali) | ☐ |
| A10 | Menu **Profil** | Tidak ada bagian Hb, label anemia, atau tombol "Perbarui Hb" | ☐ |
| A11 | Menu **Profil** → **Keluar**, lalu **Masuk** lagi dengan nomor + PIN | Kembali ke kalender | ☐ |
| A12 | Coba masuk dengan PIN salah | Muncul "Nomor atau PIN salah" | ☐ |

### B. (dihapus — skrining Hb dan kategori anemia tidak dipakai lagi)

### C. Kalender & centang minum
| # | Langkah | Hasil yang diharapkan | ✓ |
|---|---|---|---|
| C1 | Di hari jadwal, tekan **Sudah minum TTD** | Tombol berubah menjadi "Sudah diminum", tanggal hari ini jadi kotak berry | ☐ |
| C2 | Tekan lagi tombol "Sudah diminum" | Centang dibatalkan (hanya bisa untuk hari ini) | ☐ |
| C3 | Lihat angka **Kepatuhan** | Persentase sesuai jumlah jadwal yang dicentang | ☐ |
| C4 | Geser bulan dengan panah ‹ › | Kalender bulan sebelum/berikutnya tampil | ☐ |
| C5 | Di hari **tanpa** jadwal (mingguan) | Tertulis "Jadwal berikutnya: …" dan tidak ada tombol centang | ☐ |
| C6 | Jika ada jadwal kemarin yang terlewat | Muncul kotak "TTD … belum dicentang. Sudah diminum tapi lupa centang?" | ☐ |

### D. (dihapus — fitur catat haid tidak dipakai lagi)

### E. Notifikasi
| # | Langkah | Hasil yang diharapkan | ✓ |
|---|---|---|---|
| E1 | Menu **Pengingat** → **Aktifkan pengingat** → izinkan | Kotak hijau "Pengingat aktif di HP ini" | ☐ |
| E2 | **Kirim notifikasi uji** | Notifikasi "Tes pengingat TTD" muncul di HP | ☐ |
| E3 | Ketuk notifikasi | Aplikasi terbuka di kalender | ☐ |
| E4 | Rabu pukul 07.00, **jangan centang** | Dalam ≤ 5 menit muncul "Waktunya minum TTD" | ☐ |
| E5 | Tetap jangan centang | Pukul 07.30 muncul "Kamu belum minum TTD hari ini" | ☐ |
| E6 | Tetap jangan centang | Pukul 13.30 muncul "Pengingat terakhir hari ini" | ☐ |
| E7 | Centang setelah notifikasi pertama | Notifikasi berikutnya **tidak** datang | ☐ |

Pengingat dicek tiap 5 menit, jadi jeda sampai 5 menit itu normal. Untuk menguji di hari/jam lain, peneliti mengubah sementara `hari_minum` dan `jam_minum` di tabel `pengaturan` (berlaku ≤ 1 menit), lalu mengembalikannya.

### F. Orang tua
Pakai HP lain kalau bisa, atau link ortu akun uji coba.
| # | Langkah | Hasil yang diharapkan | ✓ |
|---|---|---|---|
| F1 | Di akun siswi: **Profil** → **Kirim link via WhatsApp** | WhatsApp terbuka dengan pesan berisi link ke nomor orang tua | ☐ |
| F2 | Buka link di HP orang tua | Halaman "Halo, Ibu/Ayah…" dengan status minum anak | ☐ |
| F3 | **Aktifkan pengingat** | Kotak hijau "Pengingat aktif"; di Profil siswi status ortu menjadi "Pengingat aktif" | ☐ |
| F4 | Siswi mencentang minum, lalu halaman ortu dimuat ulang | Status menjadi "Sudah minum" | ☐ |
| F5 | Saat jam minum (Skenario E4) | HP orang tua menerima "Sudah waktunya … minum TTD, mohon diingatkan ya" | ☐ |
| F6 | **Berhenti menerima pengingat** | Muncul tombol "Terima pengingat lagi" | ☐ |
| F7 | Halaman ortu **tidak** menampilkan kadar Hb atau kategori anemia | Hanya jadwal & status minum | ☐ |

### G. Guru
| # | Langkah | Hasil yang diharapkan | ✓ |
|---|---|---|---|
| G1 | Buka link guru | Daftar siswi (nama depan + kelas) dan status hari ini | ☐ |
| G2 | **Aktifkan pengingat** | Kotak hijau "Pengingat aktif" | ☐ |
| G3 | Rabu 07.00 | Guru menerima **satu** ringkasan berisi nama siswi yang belum minum | ☐ |
| G4 | Rabu 07.30, siswi belum centang | Guru menerima ringkasan "Belum minum TTD" | ☐ |
| G5 | Rabu 13.30, siswi masih belum centang | Guru menerima ringkasan "Sebelum pulang: siswi belum minum TTD" | ☐ |
| G6 | Siswi yang sudah centang | Tidak masuk ringkasan berikutnya | ☐ |
| G7 | Dua siswi dari kelas berbeda mengisi nomor guru yang berbeda | Setiap guru hanya melihat siswi yang mengisi nomornya, bukan siswi kelas lain | ☐ |

### H. Edukasi
| # | Langkah | Hasil yang diharapkan | ✓ |
|---|---|---|---|
| H1 | Menu **Edukasi** | 5 topik: cara minum, anemia, dosis, pencegahan, makanan | ☐ |
| H2 | Buka setiap topik | Teks terbaca jelas, tombol kembali berfungsi | ☐ |

### I. Peneliti (khusus peneliti)
| # | Langkah | Hasil yang diharapkan | ✓ |
|---|---|---|---|
| I1 | Buka `/peneliti`, masukkan kata sandi | Dasbor dengan angka statistik | ☐ |
| I2 | Unduh **Kepatuhan harian** | File CSV terbuka rapi di Excel (kolom terpisah) | ☐ |
| I3 | Tabel guru → **Kirim via WA** | WhatsApp terbuka dengan pesan undangan + link guru | ☐ |
| I3b | Tabel guru → kolom **Kelas** | Tampil kelas siswi beserta jumlahnya, mis. `XI IPA 1 (2)` | ☐ |
| I3c | Siswi kelas lain sengaja mengisi nomor guru yang sama | Baris guru diberi tanda **"Lebih dari 1 kelas"** dan muncul peringatan di atas tabel | ☐ |
| I4 | **Tandai diterima** pada kolom consent kertas | Berubah menjadi "✓ Diterima" | ☐ |

### J. Kenyamanan
| # | Yang dinilai | Catatan |
|---|---|---|
| J1 | Kecepatan pindah menu | |
| J2 | Teks mudah dipahami, tidak menggurui | |
| J3 | Tombol mudah diketuk | |
| J4 | Tampilan rapi di HP Anda (tidak terpotong) | |

---

## 5. Cara melaporkan masalah

Untuk setiap masalah, kirim ke peneliti:
1. **Nomor skenario** (mis. "E4")
2. **Merek & tipe HP** dan **browser** (Chrome / Safari / dari ikon layar utama)
3. **Apa yang terjadi** vs **apa yang diharapkan**
4. **Screenshot** atau rekaman layar
5. **Jam kejadian** (penting untuk masalah notifikasi)

---

## 6. Setelah uji coba selesai (untuk peneliti)

Tata cara lengkap membuat akun uji dan menghapus data uji (termasuk perintah SQL) ada di [AKUN_DAN_DATA_UJI.md](AKUN_DAN_DATA_UJI.md). Ringkasnya:

Sebelum penelitian dimulai, hapus semua data uji agar tidak ikut dianalisis:
1. Supabase → **Authentication → Users** → hapus akun uji (email berawalan nomor `UJI_SISWI_NO_WA` dengan format `62…@siswi.pengingat-ttd.app`, serta akun teman yang ikut mencoba). Data siswinya ikut terhapus otomatis.
2. Supabase → **Table Editor → penerima** → hapus baris "Ibu Sinta", "Bu Devi", dan kontak uji lainnya.
3. Opsional: kosongkan tabel `log_notifikasi`, `klaim_pengingat`, dan `kunjungan_edukasi`.
4. Isi `periode_penelitian` di tabel **pengaturan** dengan tanggal mulai & selesai penelitian.
5. Hapus baris `UJI_...` dari `.env.local`.
