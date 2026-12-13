import type { Metadata } from "next";
import { siswiSiap } from "@/lib/siswi";
import { ambilPengaturan } from "@/lib/pengaturan";
import { menitKeJam, NAMA_HARI } from "@/lib/waktu";
import { namaDepan, pesanSiswi, pesanOrtu } from "@/lib/pesan";
import { waktuPengingat } from "@/lib/tahap";
import { HalamanApp } from "@/components/nav-bawah";
import { AktifkanNotifikasi } from "@/components/aktifkan-notifikasi";
import { PengingatBerikutnya } from "@/components/pengingat-berikutnya";
import { TombolUji } from "./tombol-uji";
import { labelZona, zonaSiswi } from "@/lib/zona";

export const metadata: Metadata = { title: "Pengingat" };

export default async function Pengingat() {
  const s = await siswiSiap();
  const cfg = await ambilPengaturan();

  const { t1, t2, t3 } = waktuPengingat(cfg);
  const p1 = pesanSiswi(1);
  const p2 = pesanSiswi(2);
  const nama = namaDepan(s.nama);
  const zona = zonaSiswi(s, cfg.zonaWaktu);
  const hari = NAMA_HARI[cfg.hariMinum];

  const langkah = [
    { jam: menitKeJam(t1), judul: "Pengingat pertama", isi: `“${p1.judul}.” + ke ortu & guru`, warna: "bg-berry" },
    { jam: menitKeJam(t2), judul: "Pengingat kedua", isi: `“${p2.judul}.” + ke ortu & guru`, warna: "bg-rose" },
    ...(t3 > t2
      ? [{ jam: menitKeJam(t3), judul: "Sebelum pulang sekolah", isi: "Pengingat terakhir, ke kamu & guru", warna: "bg-petal border-[1.5px] border-garis-3" }]
      : []),
  ];

  return (
    <HalamanApp aktif="pengingat" zona={s.zona_waktu}>
      <h1 className="font-judul text-[28px] font-normal">Pengingat</h1>

      <AktifkanNotifikasi ringkas />

      <section className="kartu flex flex-col gap-1 rounded-[24px]">
        <span className="text-[13px] font-bold tracking-[0.08em] text-muted uppercase">Jadwal minum TTD</span>
        <b className="font-judul text-xl font-medium">
          Setiap {hari}, pukul {menitKeJam(t1)}
        </b>
        <span className="text-sm text-ink-2">{cfg.dosisPencegahan} seminggu sekali, sama untuk semua siswi.</span>
      </section>

      <PengingatBerikutnya hari={cfg.hariMinum} jam={cfg.jamMinum} />

      <p className="-mt-1.5 px-1 text-[13px] text-muted">
        Jam mengikuti waktu di HP-mu: <b className="text-ink-2">{labelZona(zona)}</b> ({zona}).
      </p>

      <section className="flex flex-col gap-3 rounded-[24px] bg-white p-4">
        <b className="text-base">Kalau belum dicentang</b>
        <ol className="flex flex-col">
          {langkah.map((l, i) => (
            <li key={l.judul} className="flex gap-3">
              <div className="flex w-3.5 flex-col items-center pt-1" aria-hidden="true">
                <span className={`size-3 shrink-0 rounded-full ${l.warna}`} />
                {i < langkah.length - 1 && <span className="w-0.5 flex-1 bg-garis" />}
              </div>
              <div className="flex flex-col gap-0.5 pb-3">
                <b className="text-[15px]">{l.jam} · {l.judul}</b>
                <span className="text-sm text-ink-2">{l.isi}</span>
              </div>
            </li>
          ))}
        </ol>
        <span className="text-[13px] text-muted">Pengingat berhenti begitu kamu centang sudah minum.</span>
      </section>

      <section className="flex flex-col gap-2.5 rounded-[24px] bg-white p-4">
        <b className="text-base">Contoh pesan untuk ortu</b>
        {[{ p: pesanOrtu(nama, 1), j: menitKeJam(t1) }, { p: pesanOrtu(nama, 2), j: menitKeJam(t2) }].map(({ p, j }) => (
          <div key={j} className="max-w-[85%] self-start rounded-[18px_18px_18px_6px] bg-mint px-3.5 py-2.5 text-[15px] leading-snug">
            {p.isi}
            <span className="mt-0.5 block text-right text-xs text-ink-2">{j}</span>
          </div>
        ))}
        <span className="text-[13px] text-muted">Maks. 2 pesan/hari. Berhenti otomatis setelah kamu centang.</span>
      </section>

      <TombolUji />
    </HalamanApp>
  );
}
