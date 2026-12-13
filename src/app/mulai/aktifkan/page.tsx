import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { siswiLogin } from "@/lib/siswi";
import { kontakSiswi } from "@/lib/kontak";
import { AktifkanNotifikasi } from "@/components/aktifkan-notifikasi";
import { BagikanOrtu } from "@/components/bagikan-ortu";
import { Catatan, HalamanLangkah, KepalaLangkah } from "@/components/ui";
import { IkonGuru } from "@/components/ikon";

export const metadata: Metadata = { title: "Aktifkan pengingat" };

/** Langkah 3: nyalakan notifikasi & kirim link ke orang tua, lalu lanjut ke skrining (langkah 4). */
export default async function Aktifkan() {
  const s = await siswiLogin();
  if (!s.jumlah_kontak) redirect("/mulai/kontak");
  const selesai = Boolean(s.mulai_tanggal);
  const kontak = await kontakSiswi(s.id);
  const ortu = kontak.filter((k) => k.peran === "ortu");
  const guru = kontak.find((k) => k.peran === "guru");

  return (
    <HalamanLangkah
      aksi={
        selesai ? (
          <Link href="/kalender" className="btn-utama">Lihat kalenderku</Link>
        ) : (
          <Link href="/mulai/skrining" className="btn-utama">Lanjut</Link>
        )
      }
    >
      <KepalaLangkah langkah={3} kembali={selesai ? undefined : "/mulai/kontak"} />
      <div className="flex flex-col gap-1.5">
        <h1 className="judul-halaman">Nyalakan pengingat</h1>
        <p className="text-[15px] leading-normal text-muted">
          Nyalakan pengingat di HP-mu, lalu kirim link ke orang tua supaya mereka ikut mengingatkan.
        </p>
      </div>

      <AktifkanNotifikasi />

      {ortu.map((o) => (
        <BagikanOrtu key={o.id} ortu={o} namaSiswi={s.nama} />
      ))}

      {guru && (
        <Catatan ikon={<IkonGuru />} warna="bg-lavender">
          Link untuk {guru.nama || "guru"} dikirim oleh peneliti, jadi kamu tidak perlu mengirimnya.
        </Catatan>
      )}
    </HalamanLangkah>
  );
}
