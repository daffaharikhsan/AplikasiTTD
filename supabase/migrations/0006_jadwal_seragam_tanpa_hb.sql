-- =====================================================================
-- PRD Perubahan Skrining dan Pengingat TTD (13 Des 2026)
-- - Hb, diagnosis anemia, kategori/status anemia, dan sarapan DIHAPUS (termasuk datanya).
-- - Jadwal seragam untuk semua siswi: 1x seminggu (bawaan Rabu), pengingat 07.00,
--   +30 menit, dan 30 menit sebelum pulang sekolah. Hari & jam ada di tabel pengaturan.
-- Jalankan SEBELUM men-deploy kode terbaru. Aman dijalankan berulang.
-- PERHATIAN: kolom yang di-drop beserta isinya tidak bisa dikembalikan. Backup dulu bila perlu.
-- =====================================================================

-- ---------- Pengaturan ----------
delete from public.pengaturan
where kunci in ('batas_hb_anemia', 'dosis_anemia', 'jeda_tahap2_menit', 'jam_tahap3');

insert into public.pengaturan (kunci, nilai, keterangan) values
  ('hari_minum',                      '3',       'Hari minum TTD untuk SEMUA siswi (0=Minggu ... 3=Rabu ... 6=Sabtu)'),
  ('jam_minum',                       '"07:00"', 'Jam pengingat pertama untuk semua siswi (menurut zona waktu HP siswi)'),
  ('jeda_pengingat2_menit',           '30',      'Pengingat kedua: sekian menit setelah pengingat pertama, bila belum tercatat minum'),
  ('menit_pengingat3_sebelum_pulang', '30',      'Pengingat ketiga: sekian menit sebelum jam_sekolah.selesai (ke siswi & guru)')
on conflict (kunci) do nothing;

update public.pengaturan set keterangan = 'Teks dosis TTD (sama untuk semua siswi)' where kunci = 'dosis_pencegahan';

-- ---------- Siswi yang sudah skrining tapi belum memilih jadwal → jadwal aktif mulai hari ini ----------
do $$
begin
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'siswi' and column_name = 'status') then
    update public.siswi set mulai_tanggal = public.hari_ini()
    where status is not null and mulai_tanggal is null;
  end if;
end $$;

-- Opsional (keputusan peneliti): hitung kepatuhan semua siswi lama mulai hari ini,
-- agar Rabu-Rabu sebelum perubahan tidak dihitung "terlewat". Hapus tanda -- untuk menjalankan.
-- update public.siswi set mulai_tanggal = public.hari_ini() where mulai_tanggal < public.hari_ini();

-- ---------- View ekspor: tanpa kategori anemia, jadwal dari pengaturan ----------
drop view if exists public.rekap_kepatuhan_siswi;
drop view if exists public.rekap_kepatuhan_harian;
drop view if exists public.rekap_edukasi_siswi;

create view public.rekap_kepatuhan_harian with (security_invoker = true) as
with batas as (
  select
    nullif((select nilai ->> 'selesai' from public.pengaturan where kunci = 'periode_penelitian'), '')::date as selesai_periode,
    coalesce((select (nilai #>> '{}')::int from public.pengaturan where kunci = 'lama_haid_otomatis'), 7) as lama_haid,
    coalesce((select nilai #>> '{}' from public.pengaturan where kunci = 'zona_waktu'), 'Asia/Jakarta') as tz_sekolah,
    coalesce((select (nilai #>> '{}')::int from public.pengaturan where kunci = 'hari_minum'), 3) as hari_minum,
    coalesce((select (nilai #>> '{}')::time from public.pengaturan where kunci = 'jam_minum'), '07:00'::time) as jam_minum
),
siswi_tz as (
  -- Kolom disebut satu per satu: "s.*" membuat view ikut bergantung pada kolom yang akan di-drop
  select s.id, s.nama, s.kelas, s.sekolah, s.mulai_tanggal, coalesce(s.zona_waktu, b.tz_sekolah) as tz
  from public.siswi s cross join batas b
),
tanggal as (
  select s.id as siswi_id, s.nama, s.kelas, s.sekolah, s.tz, d::date as tanggal
  from siswi_tz s
  cross join batas b
  cross join lateral generate_series(
    s.mulai_tanggal::timestamp,
    least((now() at time zone s.tz)::date, coalesce(b.selesai_periode, (now() at time zone s.tz)::date))::timestamp,
    interval '1 day'
  ) d
  where s.mulai_tanggal is not null
)
select
  t.siswi_id, t.nama, t.kelas, t.sekolah,
  t.tanggal,
  b.jam_minum,
  (k.id is not null) as diminum,
  (k.diminum_at at time zone t.tz) as diminum_pada,
  exists (
    select 1 from public.periode_haid h
    where h.siswi_id = t.siswi_id
      and t.tanggal between h.mulai and coalesce(h.selesai, h.mulai + (b.lama_haid - 1))
  ) as sedang_haid,
  t.tz as zona_waktu
from tanggal t
cross join batas b
left join public.konsumsi k on k.siswi_id = t.siswi_id and k.tanggal = t.tanggal
where extract(dow from t.tanggal) = b.hari_minum;

create view public.rekap_kepatuhan_siswi with (security_invoker = true) as
select
  siswi_id, nama, kelas, sekolah,
  count(*) as jumlah_jadwal,
  count(*) filter (where diminum) as jumlah_diminum,
  round(100.0 * count(*) filter (where diminum) / nullif(count(*), 0), 1) as persen_kepatuhan
from public.rekap_kepatuhan_harian
group by siswi_id, nama, kelas, sekolah;

create view public.rekap_edukasi_siswi with (security_invoker = true) as
select
  s.id as siswi_id,
  s.nama,
  s.kelas,
  s.sekolah,
  count(distinct k.topik) as jumlah_topik_dibuka,
  count(k.id) as jumlah_kunjungan,
  (max(k.created_at) at time zone coalesce(
     (select nilai #>> '{}' from public.pengaturan where kunci = 'zona_waktu'), 'Asia/Jakarta')) as akses_terakhir
from public.siswi s
left join public.kunjungan_edukasi k on k.siswi_id = s.id
group by s.id, s.nama, s.kelas, s.sekolah;

revoke all on public.rekap_kepatuhan_harian from anon, authenticated;
revoke all on public.rekap_kepatuhan_siswi from anon, authenticated;
revoke all on public.rekap_edukasi_siswi from anon, authenticated;

-- ---------- Hapus kolom Hb / diagnosis / kategori / sarapan beserta datanya ----------
alter table public.siswi
  drop column if exists status,
  drop column if exists jam_minum,
  drop column if exists hari_minum;

alter table public.skrining
  drop column if exists pernah_periksa_hb,
  drop column if exists kadar_hb,
  drop column if exists diagnosis_anemia,
  drop column if exists status_hasil,
  drop column if exists lewat_sarapan;

drop type if exists public.status_jadwal;

comment on column public.siswi.mulai_tanggal is 'Tanggal skrining selesai; jadwal mingguan seragam dihitung sejak tanggal ini';
