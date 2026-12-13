import "server-only";
import { supabaseAdmin } from "@/lib/supabase/server";
import { ambilPengaturan } from "@/lib/pengaturan";
import { saatLokal, jamKeMenit, tambahHari, type SaatLokal } from "@/lib/waktu";
import { terjadwal } from "@/lib/jadwal";
import { pesanSiswi, pesanOrtu, pesanGuru, namaDepan, type Tahap } from "@/lib/pesan";
import { kirimKe, type HasilKirim } from "@/lib/notifikasi";
import { zonaSiswi } from "@/lib/zona";
import { tahapJatuhTempo, waktuPengingat } from "@/lib/tahap";
import { semuaBaris, semuaBarisPerId } from "@/lib/supabase/semua";

/** Berhenti memproses siswi baru setelah sekian detik (cron maxDuration 60 dtk); sisanya diambil cron berikutnya. */
const ANGGARAN_WAKTU_MS = 40_000;
/** Log disimpan bertahap agar tidak hilang bila fungsi terhenti di tengah jalan. */
const UKURAN_SIMPAN_LOG = 25;

type SiswiBaris = {
  id: string;
  nama: string;
  kelas: string;
  no_wa: string;
  mulai_tanggal: string;
  zona_waktu: string | null;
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
  const mulaiProses = Date.now();
  const habisWaktu = () => Date.now() - mulaiProses > ANGGARAN_WAKTU_MS;
  const cfg = await ambilPengaturan();
  const sekolah = saatLokal(cfg.zonaWaktu, waktu);
  const ringkasan = {
    tanggal: sekolah.tanggal,
    jam: sekolah.menit,
    diproses: 0,
    terkirim: 0,
    dilewati: 0,
    gagal: 0,
    terpotong: false,
  };

  const { mulai, selesai } = cfg.periodePenelitian;
  if ((mulai && sekolah.tanggal < mulai) || (selesai && sekolah.tanggal > selesai)) {
    return { ...ringkasan, catatan: "Di luar periode penelitian" };
  }

  // Tanggal lokal siswi bisa berbeda ±1 hari dari tanggal sekolah (zona lain)
  const kemarin = tambahHari(sekolah.tanggal, -1);
  const besok = tambahHari(sekolah.tanggal, 1);

  const db = supabaseAdmin();
  const daftarSiswi = await semuaBaris<SiswiBaris>((dari, sampai) =>
    db
      .from("siswi")
      .select("id, nama, kelas, no_wa, mulai_tanggal, zona_waktu")
      .not("mulai_tanggal", "is", null)
      .lte("mulai_tanggal", besok)
      .order("id")
      .range(dari, sampai),
  );

  const kiniPer = new Map<string, SaatLokal>();
  const terjadwalHariIni = daftarSiswi.filter((s) => {
    const kini = saatLokal(zonaSiswi(s, cfg.zonaWaktu), waktu);
    kiniPer.set(s.id, kini);
    return terjadwal({ mulai_tanggal: s.mulai_tanggal, hari_minum: cfg.hariMinum }, kini.tanggal);
  });
  if (terjadwalHariIni.length === 0) return ringkasan;
  const ids = terjadwalHariIni.map((s) => s.id);

  // Semua query dibaca per halaman: PostgREST memotong hasil di 1000 baris tanpa error
  type Konsumsi = { siswi_id: string; tanggal: string };
  type Klaim = Konsumsi & { tahap: number };
  type Relasi = { siswi_id: string; penerima: unknown };
  type LogPesan = { penerima_id: string; tanggal: string };
  type LogGuru = {
    penerima_id: string;
    tahap: number;
    status: string;
    siswi_ids: string[] | null;
    created_at: string;
  };
  const [konsumsi, klaim, relasi, logPesan, logGuru] = await Promise.all([
    semuaBarisPerId<Konsumsi>(ids, (p, dari, sampai) =>
      db
        .from("konsumsi")
        .select("siswi_id, tanggal")
        .gte("tanggal", kemarin)
        .lte("tanggal", besok)
        .in("siswi_id", p)
        .order("id")
        .range(dari, sampai),
    ),
    semuaBarisPerId<Klaim>(ids, (p, dari, sampai) =>
      db
        .from("klaim_pengingat")
        .select("siswi_id, tanggal, tahap")
        .gte("tanggal", kemarin)
        .lte("tanggal", besok)
        .in("siswi_id", p)
        .order("siswi_id")
        .order("tanggal")
        .order("tahap")
        .range(dari, sampai),
    ),
    semuaBarisPerId<Relasi>(ids, (p, dari, sampai) =>
      db
        .from("siswi_penerima")
        .select("siswi_id, penerima:penerima_id (id, peran, nama, no_wa, token, berhenti)")
        .in("siswi_id", p)
        .order("siswi_id")
        .order("penerima_id")
        .range(dari, sampai),
    ),
    semuaBaris<LogPesan>((dari, sampai) =>
      db
        .from("log_notifikasi")
        .select("penerima_id, tanggal")
        .gte("tanggal", kemarin)
        .lte("tanggal", besok)
        .eq("status", "terkirim")
        .not("penerima_id", "is", null)
        .order("id")
        .range(dari, sampai),
    ),
    semuaBaris<LogGuru>((dari, sampai) =>
      db
        .from("log_notifikasi")
        .select("penerima_id, tahap, status, siswi_ids, created_at")
        .eq("target", "guru")
        .eq("tanggal", sekolah.tanggal)
        .not("penerima_id", "is", null)
        .order("id")
        .range(dari, sampai),
    ),
  ]);

  const sudahMinum = new Set(konsumsi.map((r) => `${r.siswi_id}:${r.tanggal}`));
  const sudahKlaim = new Set(klaim.map((r) => `${r.siswi_id}:${r.tanggal}:${r.tahap}`));
  const penerimaPer = new Map<string, PenerimaBaris[]>();
  for (const r of relasi) {
    const p = r.penerima as unknown as PenerimaBaris | null;
    if (!p) continue;
    const arr = penerimaPer.get(r.siswi_id) ?? [];
    arr.push(p);
    penerimaPer.set(r.siswi_id, arr);
  }
  // Batas pesan harian per penerima per tanggal
  const jumlahPesan = new Map<string, number>();
  const kunciPesan = (penerimaId: string, tanggal: string) => `${penerimaId}:${tanggal}`;
  for (const r of logPesan) {
    const k = kunciPesan(r.penerima_id, r.tanggal);
    jumlahPesan.set(k, (jumlahPesan.get(k) ?? 0) + 1);
  }
  const tambahPesan = (k: string) => jumlahPesan.set(k, (jumlahPesan.get(k) ?? 0) + 1);

  let logBaris: Record<string, unknown>[] = [];
  const simpanLog = async () => {
    if (!logBaris.length) return;
    const baris = logBaris;
    logBaris = [];
    const { error } = await db.from("log_notifikasi").insert(baris);
    if (error) console.error("[pengingat] gagal menyimpan log:", error.message);
  };
  const catat = (
    tanggal: string,
    target: "siswi" | "ortu" | "guru",
    tahap: Tahap,
    hasil: HasilKirim,
    extra: { siswi_id?: string; siswi_ids?: string[]; penerima_id?: string },
  ) => {
    logBaris.push({
      tanggal,
      tahap,
      target,
      kanal: hasil.kanal,
      status: hasil.status,
      detail: hasil.detail,
      ...extra,
    });
    ringkasan[hasil.status === "terkirim" ? "terkirim" : hasil.status === "gagal" ? "gagal" : "dilewati"]++;
  };

  const { t1, t2, t3 } = waktuPengingat(cfg);

  try {
    for (const s of terjadwalHariIni) {
      // Waktu hampir habis → berhenti sebelum mengklaim siswi baru; yang belum diklaim diproses cron berikutnya
      if (habisWaktu()) {
        ringkasan.terpotong = true;
        break;
      }
      if (logBaris.length >= UKURAN_SIMPAN_LOG) await simpanLog();
      const kini = kiniPer.get(s.id)!;
      const hariIni = kini.tanggal;
      if (sudahMinum.has(`${s.id}:${hariIni}`)) continue;

      const tahap = tahapJatuhTempo(t1, cfg.jedaPengingat2Menit, t3, kini.menit);
      if (!tahap) continue;
      if (sudahKlaim.has(`${s.id}:${hariIni}:${tahap}`)) continue;

      // Klaim dulu agar tidak terkirim dua kali jika cron berjalan bersamaan
      const { data: klaimBaru } = await db
        .from("klaim_pengingat")
        .upsert(
          { siswi_id: s.id, tanggal: hariIni, tahap },
          { onConflict: "siswi_id,tanggal,tahap", ignoreDuplicates: true },
        )
        .select();
      if (!klaimBaru || klaimBaru.length === 0) continue;
      ringkasan.diproses++;

      const hasilSiswi = await kirimKe(
        { siswiId: s.id },
        {
          ...pesanSiswi(tahap),
          url: `${urlApp()}/kalender`,
          tag: `ttd-${hariIni}`,
        },
      );
      catat(hariIni, "siswi", tahap, hasilSiswi, { siswi_id: s.id });

      if (tahap === 3) continue; // tahap 3 (sebelum pulang) ke siswi & guru, tidak ke ortu

      for (const p of penerimaPer.get(s.id) ?? []) {
        if (p.berhenti || p.peran !== "ortu") continue; // guru diproses terpisah di bawah
        const k = kunciPesan(p.id, hariIni);
        if ((jumlahPesan.get(k) ?? 0) >= cfg.maksPesanPerHari) {
          catat(
            hariIni,
            "ortu",
            tahap,
            {
              kanal: "tidak_ada",
              status: "dilewati",
              detail: "Batas pesan harian",
            },
            { siswi_id: s.id, penerima_id: p.id },
          );
          continue;
        }
        const hasil = await kirimKe(
          { penerimaId: p.id },
          {
            ...pesanOrtu(namaDepan(s.nama), tahap),
            url: `${urlApp()}/o/${p.token}`,
            tag: `ttd-${s.id}-${hariIni}`,
          },
        );
        if (hasil.status === "terkirim") tambahPesan(k);
        catat(hariIni, "ortu", tahap, hasil, {
          siswi_id: s.id,
          penerima_id: p.id,
        });
      }
    }

    /*
     * Guru: satu ringkasan per guru per tahap (1, 2, dan 3 sebelum pulang), hanya pada hari &
     * jam sekolah (zona sekolah). Tidak bergantung pada klaim tahap siswi: tiap siswi masuk
     * sekali per tahap per hari (dicek dari log), jadi tidak ada siswi yang hilang karena
     * batas pesan harian.
     */
    const hariSekolah = cfg.hariSekolah.includes(sekolah.hari);
    const jamSekolah =
      sekolah.menit >= jamKeMenit(cfg.jamSekolah.mulai) && sekolah.menit <= jamKeMenit(cfg.jamSekolah.selesai);
    if (hariSekolah && jamSekolah) {
      // Riwayat kiriman per (guru, tahap, siswi)
      const riwayat = new Map<string, { status: string; pada: number }[]>();
      for (const r of logGuru) {
        for (const id of (r.siswi_ids as string[] | null) ?? []) {
          const k = `${r.penerima_id}:${r.tahap}:${id}`;
          const arr = riwayat.get(k) ?? [];
          arr.push({ status: r.status, pada: Date.parse(r.created_at) });
          riwayat.set(k, arr);
        }
      }
      // Tercakup = sudah terkirim/dilewati, atau gagal 3 kali
      const tercakup = (guruId: string, tahap: Tahap, s: SiswiBaris) => {
        const r = riwayat.get(`${guruId}:${tahap}:${s.id}`) ?? [];
        return r.some((x) => x.status !== "gagal") || r.length >= 3;
      };

      const perGuru = new Map<string, { guru: PenerimaBaris; per: Record<Tahap, SiswiBaris[]> }>();
      for (const s of terjadwalHariIni) {
        const kini = kiniPer.get(s.id)!;
        if (sudahMinum.has(`${s.id}:${kini.tanggal}`)) continue;
        if (kini.menit < t1) continue; // belum waktunya
        const tahap: Tahap = t3 > t2 && kini.menit >= t3 ? 3 : kini.menit >= t2 ? 2 : 1;
        for (const p of penerimaPer.get(s.id) ?? []) {
          if (p.berhenti || p.peran !== "guru") continue;
          if (tercakup(p.id, tahap, s)) continue;
          // Sudah diberi tahu tahap yang lebih akhir → tahap sebelumnya tidak perlu lagi
          if (([2, 3] as const).some((t) => t > tahap && tercakup(p.id, t, s))) continue;
          const g = perGuru.get(p.id) ?? {
            guru: p,
            per: { 1: [], 2: [], 3: [] },
          };
          g.per[tahap].push(s);
          perGuru.set(p.id, g);
        }
      }

      for (const { guru, per } of perGuru.values()) {
        // Guru yang belum dikirimi tetap belum "tercakup" di log → dikirim di cron berikutnya
        if (habisWaktu()) {
          ringkasan.terpotong = true;
          break;
        }
        for (const tahap of [1, 2, 3] as const) {
          const siswi = per[tahap];
          if (siswi.length === 0) continue;
          const idSiswi = siswi.map((s) => s.id);
          const nama = siswi.map((s) => `${namaDepan(s.nama)} (${s.kelas})`);
          const hasil = await kirimKe(
            { penerimaId: guru.id },
            {
              ...pesanGuru(nama, tahap),
              url: `${urlApp()}/o/${guru.token}`,
              // tag unik per kiriman agar ringkasan baru tidak menimpa ringkasan sebelumnya
              tag: `ttd-guru-${sekolah.tanggal}-${tahap}-${sekolah.menit}`,
            },
          );
          catat(sekolah.tanggal, "guru", tahap, hasil, {
            siswi_id: idSiswi[0],
            siswi_ids: idSiswi,
            penerima_id: guru.id,
          });
        }
      }
    }
  } finally {
    await simpanLog();
  }
  return ringkasan;
}
