"use client";

import { useActionState, useState } from "react";
import { simpanSkrining } from "../actions";
import { HalamanLangkah, KepalaLangkah, PesanGalat } from "@/components/ui";
import { GEJALA_5L, POLA_MAKAN, SKALA_5L, TEH_KOPI } from "@/lib/skrining";

function Pilihan<T extends string>({
  nama,
  opsi,
  nilai,
  ubah,
}: {
  nama: string;
  opsi: { nilai: T; label: string }[];
  nilai: T | null;
  ubah: (v: T) => void;
}) {
  return (
    <div className="flex gap-2" role="radiogroup">
      {opsi.map((o) => {
        const aktif = nilai === o.nilai;
        return (
          <label
            key={o.nilai}
            className={`flex min-h-[46px] flex-1 cursor-pointer items-center justify-center rounded-full px-2 py-1.5 text-center text-[14px] leading-tight font-bold has-focus-visible:outline-2 has-focus-visible:outline-berry ${
              aktif ? "bg-berry text-white" : "border-[1.5px] border-garis bg-blush text-ink"
            }`}
          >
            <input type="radio" name={nama} value={o.nilai} checked={aktif} onChange={() => ubah(o.nilai)} className="sr-only" />
            {o.label}
          </label>
        );
      })}
    </div>
  );
}

export function FormSkrining() {
  const [state, aksi, memproses] = useActionState(simpanSkrining, undefined);
  const [gejala, setGejala] = useState<Record<string, string>>({});
  const [makan, setMakan] = useState<Record<string, string>>({});

  const siap =
    GEJALA_5L.every((g) => gejala[g.kolom] !== undefined) &&
    makan[TEH_KOPI.kolom] !== undefined &&
    POLA_MAKAN.every((q) => makan[q.kolom] !== undefined);
  const skala = SKALA_5L.map((o) => ({ nilai: String(o.nilai), label: o.label }));

  return (
    <form action={aksi} className="contents">
      <HalamanLangkah
        aksi={
          <button type="submit" disabled={!siap || memproses} className={siap ? "btn-utama" : "btn btn-nonaktif"}>
            {memproses ? "Menyimpan…" : siap ? "Simpan jawaban" : "Jawab semua pertanyaan dulu"}
          </button>
        }
      >
        <KepalaLangkah langkah={4} kembali="/mulai/aktifkan" />

        <div className="flex flex-col gap-1.5">
          <h1 className="judul-halaman">Cek kondisimu sebentar</h1>
          <p className="text-[15px] leading-normal text-muted">
            Jawab sejujurnya ya, tidak ada jawaban salah. Jawabanmu rahasia, tidak dilihat teman atau guru, dan bukan
            untuk menilaimu.
          </p>
        </div>

        <PesanGalat pesan={state?.galat} />

        <div className="flex flex-col gap-1 pt-2">
          <h2 className="text-lg font-semibold">Yang kamu rasakan</h2>
        </div>
        {GEJALA_5L.map((g) => (
          <fieldset key={g.kolom} className="kartu flex flex-col gap-3">
            <legend className="contents">
              <span className="flex flex-col gap-0.5">
                <span className="text-xs font-bold tracking-[0.08em] text-muted uppercase">{g.nama}</span>
                <span className="text-[15px] leading-snug font-semibold">{g.tanya}</span>
              </span>
            </legend>
            <Pilihan
              nama={g.kolom}
              nilai={gejala[g.kolom] ?? null}
              ubah={(v) => setGejala((x) => ({ ...x, [g.kolom]: v }))}
              opsi={skala}
            />
          </fieldset>
        ))}

        <div className="flex flex-col gap-1 pt-2">
          <h2 className="text-lg font-semibold">Kebiasaan makanmu</h2>
        </div>
        <fieldset className="kartu flex flex-col gap-3">
          <legend className="contents text-[15px] leading-snug font-semibold">{TEH_KOPI.tanya}</legend>
          <Pilihan
            nama={TEH_KOPI.kolom}
            nilai={makan[TEH_KOPI.kolom] ?? null}
            ubah={(v) => setMakan((x) => ({ ...x, [TEH_KOPI.kolom]: v }))}
            opsi={skala}
          />
        </fieldset>
        {POLA_MAKAN.map((q) => (
          <fieldset key={q.kolom} className="kartu flex flex-col gap-3">
            <legend className="contents text-[15px] leading-snug font-semibold">{q.tanya}</legend>
            <Pilihan
              nama={q.kolom}
              nilai={makan[q.kolom] ?? null}
              ubah={(v) => setMakan((x) => ({ ...x, [q.kolom]: v }))}
              opsi={q.opsi.map((o) => ({ nilai: o.nilai as string, label: o.label }))}
            />
          </fieldset>
        ))}
      </HalamanLangkah>
    </form>
  );
}
