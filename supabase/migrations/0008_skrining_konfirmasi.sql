-- 0008: skrining sesuai Tabel 1 (spesifikasi formulir skrining & layar konfirmasi).
-- 1) 5L disimpan per butir saja: kolom skor total (skor_5l) dihapus.
-- 2) Pertanyaan teh/kopi berubah menjadi "Apakah kamu sering minum teh atau kopi setelah makan?"
--    dengan skala yang sama seperti 5L: 0 = Tidak pernah, 1 = Kadang, 2 = Sering.
--    Jawaban lama (ya/tidak, "bersamaan dengan makan utama") tidak bisa dipetakan ke skala baru,
--    jadi kolom lama dihapus.
-- Aman dijalankan ulang.

alter table public.skrining drop column if exists skor_5l;

alter table public.skrining drop column if exists teh_kopi_saat_makan;

alter table public.skrining
  add column if not exists teh_kopi_setelah_makan smallint
    check (teh_kopi_setelah_makan between 0 and 2);

comment on column public.skrining.teh_kopi_setelah_makan is
  'Apakah kamu sering minum teh atau kopi setelah makan? 0 = Tidak pernah, 1 = Kadang, 2 = Sering';
