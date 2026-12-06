import "server-only";
import { supabaseAdmin } from "@/lib/supabase/server";
import { ambilPengaturan } from "@/lib/pengaturan";
import { saatLokal, jamKeMenit, tambahHari, type SaatLokal } from "@/lib/waktu";
import { terjadwal, type StatusJadwal } from "@/lib/jadwal";
import { pesanSiswi, pesanOrtu, pesanGuru, namaDepan, type Tahap } from "@/lib/pesan";
import { kirimKe, type HasilKirim } from "@/lib/notifikasi";
import { zonaSiswi } from "@/lib/zona";
import { tahapJatuhTempo } from "@/lib/tahap";

type SiswiBaris = {
  id: string;
  nama: string;
  kelas: string;
  no_wa: string;
  status: StatusJadwal;
  jam_minum: string;
  hari_minum: number | null;
  mulai_tanggal: string;
  zona_waktu: string | null;
  updated_at: string;
};

type PenerimaBaris = {
  id: string;
  peran: "ortu" | "guru";
  nama: string | null;
  no_wa: string;
  token: string;
  berhenti: boolean;
};

const urlApp = () => (process.env.NEXT_PUBLIC_APP_URL || "").replace(/\/$/, "");

/**
 * Dipanggil setiap 5 menit oleh pg_cron. Aman dipanggil berulang:
 * setiap (siswi, tanggal, tahap) hanya diproses sekali lewat tabel klaim_pengingat.
 *
 * Waktu dihitung per siswi menurut zona waktu HP-nya (WIB/WITA/WIT/luar negeri),
 * kecuali "jam sekolah" untuk guru yang mengikuti zona waktu sekolah.
 */
export async function jalankanPengingat(waktu: Date = new Date()) {
  const cfg = await ambilPengaturan();
  const sekolah = saatLokal(cfg.zonaWaktu, waktu);
  const ringkasan = { tanggal: sekolah.tanggal, jam: sekolah.menit, diproses: 0, terkirim: 0, dilewati: 0, gagal: 0 };

  const { mulai, selesai } = cfg.periodePenelitian;
  if ((mulai && sekolah.tanggal < mulai) || (selesai && sekolah.tanggal > selesai)) {
    return { ...ringkasan, catatan: "Di luar periode penelitian" };
  }

  // Tanggal lokal siswi bisa berbeda ±1 hari dari tanggal sekolah (zona lain)
  const kemarin = tambahHari(sekolah.tanggal, -1);
  const besok = tambahHari(sekolah.tanggal, 1);

  const db = supabaseAdmin();
  const { data: daftarSiswi, error } = await db
    .from("siswi")
    .select("id, nama, kelas, no_wa, status, jam_minum, hari_minum, mulai_tanggal, zona_waktu, updated_at")
    .not("status", "is", null)
    .not("jam_minum", "is", null)
    .lte("mulai_tanggal", besok);
  if (error) throw new Error(error.message);

  const kiniPer = new Map<string, SaatLokal>();
  const terjadwalHariIni = ((daftarSiswi ?? []) as SiswiBaris[]).filter((s) => {
    const kini = saatLokal(zonaSiswi(s, cfg.zonaWaktu), waktu);
    kiniPer.set(s.id, kini);
    return terjadwal(s, kini.tanggal);
  });
  if (terjadwalHariIni.length === 0) return ringkasan;
  const ids = terjadwalHariIni.map((s) => s.id);

  const [konsumsiQ, klaimQ, relasiQ, logQ, logGuruQ] = await Promise.all([
    db.from("konsumsi").select("siswi_id, tanggal").gte("tanggal", kemarin).lte("tanggal", besok).in("siswi_id", ids),
    db.from("klaim_pengingat").select("siswi_id, tanggal, tahap").gte("tanggal", kemarin).lte("tanggal", besok).in("siswi_id", ids),
    db
      .from("siswi_penerima")
      .select("siswi_id, penerima:penerima_id (id, peran, nama, no_wa, token, berhenti)")
      .in("siswi_id", ids),
    db
      .from("log_notifikasi")
      .select("penerima_id, tanggal")
      .gte("tanggal", kemarin)
      .lte("tanggal", besok)
      .eq("status", "terkirim")
      .not("penerima_id", "is", null),
    db
      .from("log_notifikasi")
      .select("penerima_id, tahap, status, siswi_ids, created_at")
      .eq("target", "guru")
      .eq("tanggal", sekolah.tanggal)
      .not("penerima_id", "is", null),
  ]);

  const sudahMinum = new Set((konsumsiQ.data ?? []).map((r) => `${r.siswi_id}:${r.tanggal}`));
  const sudahKlaim = new Set((klaimQ.data ?? []).map((r) => `${r.siswi_id}:${r.tanggal}:${r.tahap}`));
  const penerimaPer = new Map<string, PenerimaBaris[]>();
  for (const r of relasiQ.data ?? []) {
    const p = r.penerima as unknown as PenerimaBaris | null;
    if (!p) continue;
    const arr = penerimaPer.get(r.siswi_id) ?? [];
    arr.push(p);
    penerimaPer.set(r.siswi_id, arr);
  }
  // Batas pesan harian per penerima per tanggal
  const jumlahPesan = new Map<string, number>();
  const kunciPesan = (penerimaId: string, tanggal: string) => `${penerimaId}:${tanggal}`;
  for (const r of logQ.data ?? []) {
    const k = kunciPesan(r.penerima_id, r.tanggal);
    jumlahPesan.set(k, (jumlahPesan.get(k) ?? 0) + 1);
  }
  const tambahPesan = (k: string) => jumlahPesan.set(k, (jumlahPesan.get(k) ?? 0) + 1);

  const logBaris: Record<string, unknown>[] = [];
  const catat = (
    tanggal: string,
    target: "siswi" | "ortu" | "guru",
    tahap: Tahap,
    hasil: HasilKirim,
    extra: { siswi_id?: string; siswi_ids?: string[]; penerima_id?: string },
  ) => {
    logBaris.push({ tanggal, tahap, target, kanal: hasil.kanal, status: hasil.status, detail: hasil.detail, ...extra });
    ringkasan[hasil.status === "terkirim" ? "terkirim" : hasil.status === "gagal" ? "gagal" : "dilewati"]++;
  };

  const jamTahap3 = jamKeMenit(cfg.jamTahap3);

  for (const s of terjadwalHariIni) {
    const kini = kiniPer.get(s.id)!;
    const hariIni = kini.tanggal;
    if (sudahMinum.has(`${s.id}:${hariIni}`)) continue;

    const tahap = tahapJatuhTempo(jamKeMenit(s.jam_minum), cfg.jedaTahap2Menit[s.status] ?? 60, jamTahap3, kini.menit);
    if (!tahap) continue;
    if (sudahKlaim.has(`${s.id}:${hariIni}:${tahap}`)) continue;

    // Klaim dulu agar tidak terkirim dua kali jika cron berjalan bersamaan
    const { data: klaim } = await db
      .from("klaim_pengingat")
      .upsert({ siswi_id: s.id, tanggal: hariIni, tahap }, { onConflict: "siswi_id,tanggal,tahap", ignoreDuplicates: true })
      .select();
    if (!klaim || klaim.length === 0) continue;
    ringkasan.diproses++;

    const hasilSiswi = await kirimKe({ siswiId: s.id }, {
      ...pesanSiswi(s.status, tahap),
      url: `${urlApp()}/kalender`,
      tag: `ttd-${hariIni}`,
    });
    catat(hariIni, "siswi", tahap, hasilSiswi, { siswi_id: s.id });

    if (tahap === 3) continue; // tahap 3 hanya untuk siswi

    for (const p of penerimaPer.get(s.id) ?? []) {
      if (p.berhenti || p.peran !== "ortu") continue; // guru diproses terpisah di bawah
      const k = kunciPesan(p.id, hariIni);
      if ((jumlahPesan.get(k) ?? 0) >= cfg.maksPesanPerHari) {
        catat(hariIni, "ortu", tahap, { kanal: "tidak_ada", status: "dilewati", detail: "Batas pesan harian" }, { siswi_id: s.id, penerima_id: p.id });
        continue;
      }
      const hasil = await kirimKe({ penerimaId: p.id }, {
        ...pesanOrtu(namaDepan(s.nama), tahap),
        url: `${urlApp()}/o/${p.token}`,
        tag: `ttd-${s.id}-${hariIni}`,
      });
      if (hasil.status === "terkirim") tambahPesan(k);
      catat(hariIni, "ortu", tahap, hasil, { siswi_id: s.id, penerima_id: p.id });
    }
  }

  /*
   * Guru: satu ringkasan per guru, hanya pada hari & jam sekolah (zona sekolah).
   * Tidak bergantung pada klaim tahap siswi: siswi yang jadwalnya sebelum jam sekolah
   * ikut di ringkasan pertama, dan tiap siswi masuk sekali per tahap per hari
   * (dicek dari log), jadi tidak ada siswi yang hilang karena batas pesan harian.
   * Log sebelum siswi mengubah jadwal/status (siswi.updated_at) diabaikan → guru dikirimi ulang.
   */
  const hariSekolah = cfg.hariSekolah.includes(sekolah.hari);
  const jamSekolah =
    sekolah.menit >= jamKeMenit(cfg.jamSekolah.mulai) && sekolah.menit <= jamKeMenit(cfg.jamSekolah.selesai);
  if (hariSekolah && jamSekolah) {
    // Riwayat kiriman per (guru, tahap, siswi)
    const riwayat = new Map<string, { status: string; pada: number }[]>();
    for (const r of logGuruQ.data ?? []) {
      for (const id of (r.siswi_ids as string[] | null) ?? []) {
        const k = `${r.penerima_id}:${r.tahap}:${id}`;
        const arr = riwayat.get(k) ?? [];
        arr.push({ status: r.status, pada: Date.parse(r.created_at) });
        riwayat.set(k, arr);
      }
    }
    // Tercakup = sejak jadwal terakhir diubah sudah terkirim/dilewati, atau gagal 3 kali
    const tercakup = (guruId: string, tahap: Tahap, s: SiswiBaris) => {
      const sejak = Date.parse(s.updated_at);
      const r = (riwayat.get(`${guruId}:${tahap}:${s.id}`) ?? []).filter((x) => x.pada >= sejak);
      return r.some((x) => x.status !== "gagal") || r.length >= 3;
    };

    const perGuru = new Map<string, { guru: PenerimaBaris; tahap1: SiswiBaris[]; tahap2: SiswiBaris[] }>();
    for (const s of terjadwalHariIni) {
      const kini = kiniPer.get(s.id)!;
      if (sudahMinum.has(`${s.id}:${kini.tanggal}`)) continue;
      const t1 = jamKeMenit(s.jam_minum);
      if (kini.menit < t1) continue; // belum waktunya
      const tahap: Tahap = kini.menit >= t1 + (cfg.jedaTahap2Menit[s.status] ?? 60) ? 2 : 1;
      for (const p of penerimaPer.get(s.id) ?? []) {
        if (p.berhenti || p.peran !== "guru") continue;
        if (tercakup(p.id, tahap, s)) continue;
        // Sudah diberi tahu "belum minum" → tidak perlu lagi "sudah waktunya"
        if (tahap === 1 && tercakup(p.id, 2, s)) continue;
        const g = perGuru.get(p.id) ?? { guru: p, tahap1: [], tahap2: [] };
        (tahap === 1 ? g.tahap1 : g.tahap2).push(s);
        perGuru.set(p.id, g);
      }
    }

    for (const { guru, tahap1, tahap2 } of perGuru.values()) {
      for (const [tahap, siswi] of [[1, tahap1], [2, tahap2]] as const) {
        if (siswi.length === 0) continue;
        const idSiswi = siswi.map((s) => s.id);
        const nama = siswi.map((s) => `${namaDepan(s.nama)} (${s.kelas})`);
        const hasil = await kirimKe({ penerimaId: guru.id }, {
          ...pesanGuru(nama, tahap),
          url: `${urlApp()}/o/${guru.token}`,
          // tag unik per kiriman agar ringkasan baru tidak menimpa ringkasan sebelumnya
          tag: `ttd-guru-${sekolah.tanggal}-${tahap}-${sekolah.menit}`,
        });
        catat(sekolah.tanggal, "guru", tahap, hasil, { siswi_id: idSiswi[0], siswi_ids: idSiswi, penerima_id: guru.id });
      }
    }
  }

  if (logBaris.length) await db.from("log_notifikasi").insert(logBaris);
  return ringkasan;
}
