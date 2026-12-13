import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { siswiLogin } from "@/lib/siswi";
import { supabaseAdmin } from "@/lib/supabase/server";
import { GEJALA_5L, TEH_KOPI, gejalaDiulang, tehKopiDiulang } from "@/lib/skrining";
import { IkonCentang, IkonGelas } from "@/components/ikon";

export const metadata: Metadata = { title: "Jawabanmu sudah tersimpan" };

/**
 * Layar konfirmasi setelah skrining (Tabel 1). Kalimatnya identik untuk semua siswi; yang berbeda
 * hanya pengulangan butir yang dijawab. Tanpa skor, kategori, label anemia, atau anjuran berbeda.
 * Satu-satunya tombol: "Mulai" → beranda.
 */
export default async function Tersimpan() {
  const s = await siswiLogin();
  if (!s.mulai_tanggal) redirect("/mulai");

  const kolom = [...GEJALA_5L.map((g) => g.kolom), TEH_KOPI.kolom].join(", ");
  const { data } = await supabaseAdmin()
    .from("skrining")
    .select(kolom)
    .eq("siswi_id", s.id)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const jawaban = (data ?? {}) as unknown as Record<string, number | null>;
  const gejala = gejalaDiulang(jawaban);
  const tehKopi = tehKopiDiulang(jawaban[TEH_KOPI.kolom]);

  return (
    <main className="flex min-h-dvh flex-1 flex-col">
      <div className="flex flex-1 flex-col gap-[18px] px-6 pt-[52px] pb-4">
        <span className="flex size-14 items-center justify-center rounded-full bg-mint text-ink">
          <IkonCentang size={28} />
        </span>
        <h1 className="judul-halaman">Jawabanmu sudah tersimpan</h1>

        <p className="kartu text-[15px] leading-relaxed">
          Gejala seperti <b>{gejala}</b> bisa menjadi tanda anemia, tetapi anemia sering tidak terasa. Karena itu, apa pun
          jawabanmu, minum TTD 1 tablet seminggu tetap penting untuk mencegah anemia. Bila gejala ini sering kamu rasakan,
          periksakan ke UKS atau puskesmas.
        </p>

        {tehKopi && (
          <p className="kartu text-[15px] leading-relaxed">
            Kamu menjawab <b>{tehKopi}</b> minum teh atau kopi setelah makan.
          </p>
        )}

        <div className="flex gap-3 rounded-[18px] bg-petal p-4 text-[15px] leading-relaxed">
          <span className="mt-0.5 shrink-0">
            <IkonGelas />
          </span>
          <span>
            <b className="block">Cara minum TTD</b>
            Minum setelah makan atau malam sebelum tidur dengan air putih. Beri jeda dua jam dari teh, kopi, susu, tablet
            kalsium, atau obat maag.
          </span>
        </div>
      </div>
      <div className="sticky bottom-0 bg-blush/95 px-6 pt-3 pb-7 backdrop-blur">
        <Link href="/kalender" className="btn-utama">
          Mulai
        </Link>
      </div>
    </main>
  );
}
