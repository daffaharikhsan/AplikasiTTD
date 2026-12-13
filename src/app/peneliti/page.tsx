import type { Metadata } from "next";
import { penelitiMasuk, ambilSemua } from "@/lib/peneliti";
import { ambilPengaturan } from "@/lib/pengaturan";
import { saatLokal } from "@/lib/waktu";
import { teksUndanganGuru } from "@/lib/pesan";
import { tampilNomor } from "@/lib/telepon";
import { Logo } from "@/components/ui";
import { TOPIK } from "@/lib/edukasi";
import { FormMasukPeneliti } from "./form-masuk";
import { keluarPeneliti, tandaiConsent } from "./actions";

export const metadata: Metadata = { title: "Peneliti", robots: { index: false, follow: false } };

type SiswiB = {
  id: string; nama: string; kelas: string; sekolah: string; mulai_tanggal: string | null; consent_kertas_diterima: boolean; created_at: string; usia: number | null;
};
type RekapB = { siswi_id: string; jumlah_jadwal: number; jumlah_diminum: number; persen_kepatuhan: number | null };
type PenerimaB = { id: string; peran: "ortu" | "guru"; nama: string | null; no_wa: string; token: string; berhenti: boolean };
type RelasiB = { siswi_id: string; penerima_id: string };
type PushB = { siswi_id: string | null; penerima_id: string | null };
type LogB = { status: string; target: string };
type KunjunganB = { siswi_id: string; topik: string; created_at: string };
type SkriningB = { siswi_id: string; g_lesu: number | null; teh_kopi_setelah_makan: number | null; created_at: string };

const EKSPOR = [
  ["kepatuhan-harian", "Kepatuhan harian (per siswi per jadwal)"],
  ["kepatuhan-siswi", "Rekap kepatuhan per siswi"],
  ["siswi", "Data siswi"],
  ["skrining", "Skrining (5L, pola makan)"],
  ["haid", "Periode haid"],
  ["notifikasi", "Log notifikasi"],
  ["edukasi-siswi", "Akses edukasi per siswi"],
  ["edukasi", "Log akses edukasi (per kunjungan)"],
  ["penerima", "Orang tua & guru"],
  ["siswi-penerima", "Relasi siswi ↔ ortu/guru"],
] as const;

const persen = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "–");

export default async function Peneliti({ searchParams }: PageProps<"/peneliti">) {
  if (!(await penelitiMasuk())) {
    return (
      <main data-lebar className="mx-auto flex w-full max-w-[420px] flex-1 flex-col justify-center gap-4 px-6 py-12">
        <div className="flex items-center gap-2.5"><Logo /><b>Pengingat TTD · Peneliti</b></div>
        <FormMasukPeneliti />
      </main>
    );
  }

  const cfg = await ambilPengaturan();
  const hariIni = saatLokal(cfg.zonaWaktu).tanggal;
  const filterEdukasi = (await searchParams).edukasi;
  const [siswi, rekap, penerima, relasi, push, log, kunjungan, skriningData] = await Promise.all([
    ambilSemua<SiswiB>("siswi", "id, nama, usia, kelas, sekolah, mulai_tanggal, consent_kertas_diterima, created_at", [{ kolom: "nama" }]),
    ambilSemua<RekapB>("rekap_kepatuhan_siswi", "siswi_id, jumlah_jadwal, jumlah_diminum, persen_kepatuhan"),
    ambilSemua<PenerimaB>("penerima", "id, peran, nama, no_wa, token, berhenti"),
    ambilSemua<RelasiB>("siswi_penerima", "siswi_id, penerima_id"),
    ambilSemua<PushB>("push_langganan", "siswi_id, penerima_id"),
    ambilSemua<LogB>("log_notifikasi", "status, target"),
    ambilSemua<KunjunganB>("kunjungan_edukasi", "siswi_id, topik, created_at", [{ kolom: "created_at" }]),
    ambilSemua<SkriningB>("skrining", "siswi_id, g_lesu, teh_kopi_setelah_makan, created_at", [{ kolom: "created_at" }]),
  ]);

  // ---- Akses edukasi per siswi (PRD Draf 3, bagian 5) ----
  const judulTopik = new Map(TOPIK.map((t) => [t.slug, t.judul]));
  const eduPer = new Map<string, Map<string, { kali: number; terakhir: string }>>();
  for (const k of kunjungan) {
    const m = eduPer.get(k.siswi_id) ?? new Map<string, { kali: number; terakhir: string }>();
    const lama = m.get(k.topik);
    m.set(k.topik, { kali: (lama?.kali ?? 0) + 1, terakhir: k.created_at });
    eduPer.set(k.siswi_id, m);
  }
  const terakhirEdu = (id: string) => {
    const m = eduPer.get(id);
    return m ? ([...m.values()].map((v) => v.terakhir).sort().pop() ?? null) : null;
  };
  const fmtWaktu = (iso: string) =>
    new Intl.DateTimeFormat("id-ID", { timeZone: cfg.zonaWaktu, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
  const sudahEdu = siswi.filter((s) => eduPer.has(s.id));
  const daftarEdu =
    filterEdukasi === "sudah" ? sudahEdu : filterEdukasi === "belum" ? siswi.filter((s) => !eduPer.has(s.id)) : siswi;

  // ---- Skrining (5L & teh/kopi) lengkap, dari skrining terakhir tiap siswi ----
  const skriningTerakhir = new Map<string, SkriningB>();
  for (const k of skriningData) skriningTerakhir.set(k.siswi_id, k);
  const skrining5LLengkap = [...skriningTerakhir.values()].filter((k) => k.g_lesu !== null && k.teh_kopi_setelah_makan !== null).length;

  const rekapPer = new Map(rekap.map((r) => [r.siswi_id, r]));
  const pushSiswi = new Set(push.map((p) => p.siswi_id).filter(Boolean));
  const pushPenerima = new Set(push.map((p) => p.penerima_id).filter(Boolean));
  const penerimaPer = new Map(penerima.map((p) => [p.id, p]));
  const jumlahSiswiPerPenerima = new Map<string, number>();
  const ortuAktifPerSiswi = new Map<string, boolean>();
  // Kelas siswi per guru: satu guru seharusnya satu kelas; lebih dari satu = kemungkinan siswi salah isi nomor wali kelas.
  const siswiPer = new Map(siswi.map((s) => [s.id, s]));
  const banyakSekolah = new Set(siswi.map((s) => s.sekolah.trim().toUpperCase())).size > 1;
  const kelasPerGuru = new Map<string, Map<string, { label: string; n: number }>>();
  for (const r of relasi) {
    jumlahSiswiPerPenerima.set(r.penerima_id, (jumlahSiswiPerPenerima.get(r.penerima_id) ?? 0) + 1);
    const sw = siswiPer.get(r.siswi_id);
    if (sw && penerimaPer.get(r.penerima_id)?.peran === "guru") {
      const label = banyakSekolah ? `${sw.kelas.trim()} · ${sw.sekolah.trim()}` : sw.kelas.trim();
      const kunci = label.toUpperCase().replace(/\s+/g, " ");
      const m = kelasPerGuru.get(r.penerima_id) ?? new Map<string, { label: string; n: number }>();
      const lama = m.get(kunci);
      m.set(kunci, { label: lama?.label ?? label, n: (lama?.n ?? 0) + 1 });
      kelasPerGuru.set(r.penerima_id, m);
    }
    const p = penerimaPer.get(r.penerima_id);
    if (p?.peran === "ortu" && pushPenerima.has(p.id)) ortuAktifPerSiswi.set(r.siswi_id, true);
  }

  const siap = siswi.filter((s) => s.mulai_tanggal).length;
  const totalJadwal = rekap.reduce((a, r) => a + Number(r.jumlah_jadwal), 0);
  const totalMinum = rekap.reduce((a, r) => a + Number(r.jumlah_diminum), 0);
  const patuh80 = rekap.filter((r) => (r.persen_kepatuhan ?? 0) >= 80).length;
  const logOrtuGuru = log.filter((l) => l.target !== "siswi" && l.status !== "dilewati");
  const terkirimOrtuGuru = logOrtuGuru.filter((l) => l.status === "terkirim").length;
  const guru = penerima.filter((p) => p.peran === "guru");
  const guruCampur = guru.filter((g) => (kelasPerGuru.get(g.id)?.size ?? 0) > 1).length;
  const ortu = penerima.filter((p) => p.peran === "ortu");
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "").replace(/\/$/, "");

  const statistik = [
    { label: "Siswi terdaftar", nilai: String(siswi.length) },
    { label: "Skrining selesai (jadwal aktif)", nilai: `${siap}`, ket: `${persen(siap, siswi.length)} · target ≥ 90%` },
    { label: "Kepatuhan total", nilai: persen(totalMinum, totalJadwal), ket: `${totalMinum}/${totalJadwal} jadwal` },
    { label: "Siswi patuh ≥ 80%", nilai: `${patuh80}`, ket: persen(patuh80, rekap.length) },
    { label: "Pesan ortu/guru terkirim", nilai: persen(terkirimOrtuGuru, logOrtuGuru.length), ket: `${terkirimOrtuGuru}/${logOrtuGuru.length} · target ≥ 95%` },
    { label: "Skrining 5L & pola makan lengkap", nilai: `${skrining5LLengkap}`, ket: `${persen(skrining5LLengkap, siswi.length)} · target ≥ 90%` },
    { label: "Buka edukasi ≥ 1 topik", nilai: `${sudahEdu.length}`, ket: `${persen(sudahEdu.length, siswi.length)} · target semua siswi` },
    { label: "Push aktif", nilai: `${pushSiswi.size} siswi`, ket: `${ortu.filter((o) => pushPenerima.has(o.id)).length}/${ortu.length} ortu · ${guru.filter((g) => pushPenerima.has(g.id)).length}/${guru.length} guru` },
  ];

  return (
    <main data-lebar className="flex flex-1 flex-col gap-5 px-5 py-10 md:px-8">
      <div className="flex flex-wrap items-center gap-3">
        <Logo />
        <div className="flex flex-col">
          <h1 className="font-judul text-2xl font-normal">Dasbor peneliti</h1>
          <span className="text-sm text-muted">Data per {hariIni} ({cfg.zonaWaktu})</span>
        </div>
        <form action={keluarPeneliti} className="ml-auto">
          <button type="submit" className="min-h-11 rounded-full border-[1.5px] border-garis-3 px-4 text-sm font-bold">Keluar</button>
        </form>
      </div>

      <section className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5">
        {statistik.map((s) => (
          <div key={s.label} className="flex flex-col gap-1 rounded-[20px] bg-white p-4">
            <span className="text-[13px] text-muted">{s.label}</span>
            <b className="font-judul text-2xl font-medium">{s.nilai}</b>
            {s.ket && <span className="text-xs text-muted">{s.ket}</span>}
          </div>
        ))}
      </section>

      <section className="flex flex-col gap-4 rounded-[24px] bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-col">
            <h2 className="font-judul text-lg font-medium">Ekspor data</h2>
            <span className="text-[13px] text-muted">Excel (.xlsx) untuk dibuka langsung; CSV untuk SPSS/R.</span>
          </div>
          <a href="/api/ekspor/semua" download className="flex min-h-11 items-center gap-2 rounded-full bg-berry px-5 text-sm font-bold text-white no-underline">
            Unduh semua data (1 file Excel)
          </a>
        </div>
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {EKSPOR.map(([k, l]) => (
            <li key={k} className="flex items-center justify-between gap-2 rounded-2xl bg-blush py-2 pr-2 pl-4">
              <span className="text-sm font-semibold">{l}</span>
              <span className="flex shrink-0 gap-1.5">
                <a href={`/api/ekspor/${k}?format=xlsx`} className="flex min-h-10 items-center rounded-full bg-petal px-3.5 text-[13px] font-bold text-ink no-underline">
                  Excel
                </a>
                <a href={`/api/ekspor/${k}`} className="flex min-h-10 items-center rounded-full border-[1.5px] border-garis-3 px-3.5 text-[13px] font-bold text-ink no-underline">
                  CSV
                </a>
              </span>
            </li>
          ))}
        </ul>
        <p className="text-[13px] text-muted">
          File Excel: angka dan tanggal tersimpan sebagai angka/tanggal asli, jam memakai zona waktu sekolah, nilai
          ya/tidak ditulis 1/0. CSV memakai pemisah titik koma; untuk SPSS/R tambahkan <code>?pemisah=koma</code> di akhir
          alamat unduhan.
        </p>
      </section>

      <section className="flex flex-col gap-3 rounded-[24px] bg-white p-5" id="edukasi">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-col">
            <h2 className="font-judul text-lg font-medium">Akses halaman edukasi</h2>
            <span className="text-[13px] text-muted">
              Siapa saja yang sudah/belum membuka setiap topik. Klik angka topik untuk rinciannya.
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {[
              { k: "semua", l: `Semua (${siswi.length})` },
              { k: "sudah", l: `Sudah ≥ 1 topik (${sudahEdu.length})` },
              { k: "belum", l: `Belum sama sekali (${siswi.length - sudahEdu.length})` },
            ].map((f) => {
              const aktif = (filterEdukasi ?? "semua") === f.k;
              return (
                <a
                  key={f.k}
                  href={`?edukasi=${f.k}#edukasi`}
                  aria-current={aktif ? "true" : undefined}
                  className={`flex min-h-10 items-center rounded-full px-3.5 text-[13px] font-bold no-underline ${aktif ? "bg-berry text-white" : "border-[1.5px] border-garis-3 text-ink"}`}
                >
                  {f.l}
                </a>
              );
            })}
            <a
              href="/api/ekspor/edukasi-siswi?format=xlsx"
              download
              className="flex min-h-10 items-center rounded-full bg-petal px-3.5 text-[13px] font-bold text-ink no-underline"
            >
              Ekspor Excel
            </a>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-left text-sm">
            <thead className="text-muted">
              <tr>
                <th className="py-2 pr-3">Nama</th>
                <th className="pr-3">Kelas</th>
                <th className="pr-3">Sekolah</th>
                <th className="pr-3">Kepatuhan TTD</th>
                <th className="pr-3">Topik dibuka</th>
                <th>Akses terakhir</th>
              </tr>
            </thead>
            <tbody>
              {daftarEdu.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-3 text-muted">Tidak ada siswi pada filter ini.</td>
                </tr>
              )}
              {daftarEdu.map((s) => {
                const m = eduPer.get(s.id);
                const r = rekapPer.get(s.id);
                const akhir = terakhirEdu(s.id);
                return (
                  <tr key={s.id} className="border-t border-garis-2 align-top">
                    <td className="py-2 pr-3 font-semibold">{s.nama}</td>
                    <td className="py-2 pr-3">{s.kelas}</td>
                    <td className="py-2 pr-3">{s.sekolah}</td>
                    <td className="py-2 pr-3">{r ? `${r.persen_kepatuhan ?? 0}%` : "—"}</td>
                    <td className="py-2 pr-3">
                      {m ? (
                        <details>
                          <summary className="cursor-pointer font-bold text-berry">
                            {m.size}/{TOPIK.length}
                          </summary>
                          <ul className="mt-1.5 flex flex-col gap-1 text-[13px]">
                            {TOPIK.map((t) => {
                              const v = m.get(t.slug);
                              return (
                                <li key={t.slug} className={v ? "" : "text-muted"}>
                                  {v ? "✓" : "–"} {judulTopik.get(t.slug)}
                                  {v && <span className="text-muted"> · {v.kali}× · terakhir {fmtWaktu(v.terakhir)}</span>}
                                </li>
                              );
                            })}
                          </ul>
                        </details>
                      ) : (
                        <span className="text-muted">0/{TOPIK.length}</span>
                      )}
                    </td>
                    <td className="py-2">{akhir ? fmtWaktu(akhir) : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="flex flex-col gap-3 rounded-[24px] bg-white p-5">
        <h2 className="font-judul text-lg font-medium">Guru ({guru.length})</h2>
        <p className="text-[13px] text-muted">
          Kirim link ke setiap guru. Guru membuka link lalu menekan &ldquo;Aktifkan pengingat&rdquo;. Satu guru seharusnya satu
          kelas: tanda &ldquo;Lebih dari 1 kelas&rdquo; berarti ada siswi yang mungkin salah mengisi nomor wali kelas.
        </p>
        {guruCampur > 0 && (
          <p className="rounded-2xl bg-peach p-3 text-sm font-semibold">
            {guruCampur} guru punya siswi dari lebih dari satu kelas. Cek siswinya, lalu minta yang salah memperbaiki nomor guru lewat Profil → Ubah.
          </p>
        )}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-left text-sm">
            <thead className="text-muted">
              <tr><th className="py-2 pr-3">Nama</th><th className="pr-3">Nomor</th><th className="pr-3">Siswi</th><th className="pr-3">Kelas</th><th className="pr-3">Status</th><th /></tr>
            </thead>
            <tbody>
              {guru.map((g) => {
                const n = jumlahSiswiPerPenerima.get(g.id) ?? 0;
                const kelas = [...(kelasPerGuru.get(g.id)?.values() ?? [])].sort((a, b) => b.n - a.n);
                const link = `${appUrl}/o/${g.token}`;
                const wa = `https://wa.me/${g.no_wa}?text=${encodeURIComponent(teksUndanganGuru(g.nama, n, link))}`;
                return (
                  <tr key={g.id} className="border-t border-garis-2">
                    <td className="py-2 pr-3 font-semibold">{g.nama || "—"}</td>
                    <td className="pr-3">{tampilNomor(g.no_wa)}</td>
                    <td className="pr-3">{n}</td>
                    <td className="pr-3">
                      {kelas.length === 0 ? "—" : kelas.map((k) => `${k.label} (${k.n})`).join(", ")}
                      {kelas.length > 1 && <span className="chip ml-1.5 bg-peach font-bold text-berry">Lebih dari 1 kelas</span>}
                    </td>
                    <td className="pr-3">{g.berhenti ? "Berhenti" : pushPenerima.has(g.id) ? "Push aktif" : "Belum aktif"}</td>
                    <td className="py-1.5 text-right whitespace-nowrap">
                      <a href={wa} target="_blank" rel="noopener noreferrer" className="mr-3 font-bold">Kirim via WA</a>
                      <a href={link} target="_blank" rel="noopener noreferrer">Buka link</a>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="flex flex-col gap-3 rounded-[24px] bg-white p-5">
        <h2 className="font-judul text-lg font-medium">Siswi ({siswi.length})</h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-left text-sm">
            <thead className="text-muted">
              <tr>
                <th className="py-2 pr-3">Nama</th><th className="pr-3">Usia</th><th className="pr-3">Kelas</th><th className="pr-3">Sekolah</th><th className="pr-3">Mulai jadwal</th>
                <th className="pr-3">Kepatuhan</th><th className="pr-3">Push siswi</th><th className="pr-3">Push ortu</th><th>Consent kertas</th>
              </tr>
            </thead>
            <tbody>
              {siswi.map((s) => {
                const r = rekapPer.get(s.id);
                return (
                  <tr key={s.id} className="border-t border-garis-2">
                    <td className="py-2 pr-3 font-semibold">{s.nama}</td>
                    <td className="pr-3">{s.usia ?? "—"}</td>
                    <td className="pr-3">{s.kelas}</td>
                    <td className="pr-3">{s.sekolah}</td>
                    <td className="pr-3">{s.mulai_tanggal ?? <span className="text-muted">Belum skrining</span>}</td>
                    <td className="pr-3">{r ? `${r.persen_kepatuhan ?? 0}% (${r.jumlah_diminum}/${r.jumlah_jadwal})` : "—"}</td>
                    <td className="pr-3">{pushSiswi.has(s.id) ? "Ya" : "—"}</td>
                    <td className="pr-3">{ortuAktifPerSiswi.get(s.id) ? "Ya" : "—"}</td>
                    <td className="py-1">
                      <form action={tandaiConsent}>
                        <input type="hidden" name="id" value={s.id} />
                        <input type="hidden" name="nilai" value={s.consent_kertas_diterima ? "0" : "1"} />
                        <button type="submit" className={`min-h-9 rounded-full px-3 text-xs font-bold ${s.consent_kertas_diterima ? "bg-mint" : "border-[1.5px] border-garis-3"}`}>
                          {s.consent_kertas_diterima ? "✓ Diterima" : "Tandai diterima"}
                        </button>
                      </form>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
