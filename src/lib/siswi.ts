import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { idPenggunaLogin, supabaseAdmin } from "@/lib/supabase/server";

export type Siswi = {
  id: string;
  nama: string;
  kelas: string;
  sekolah: string;
  no_wa: string;
  /** Diisi saat skrining selesai; sejak tanggal ini jadwal mingguan dihitung. */
  mulai_tanggal: string | null;
  zona_waktu: string | null;
  jumlah_kontak: number;
};

/** Urutan onboarding: kontak → aktifkan pengingat (+ kirim link ortu) → skrining → konfirmasi → beranda. */
export type Langkah = "kontak" | "aktifkan" | "selesai";

/** Siswi yang login (satu kali per permintaan). Jika belum login → /masuk. */
export const siswiLogin = cache(async (): Promise<Siswi> => {
  const id = await idPenggunaLogin();
  if (!id) redirect("/masuk");
  const db = supabaseAdmin();
  // Dua query dijalankan bersamaan agar hanya satu kali bolak-balik ke database
  const [{ data }, { count }] = await Promise.all([
    db
      .from("siswi")
      .select("id, nama, kelas, sekolah, no_wa, mulai_tanggal, zona_waktu")
      .eq("id", id)
      .maybeSingle(),
    db.from("siswi_penerima").select("penerima_id", { count: "exact", head: true }).eq("siswi_id", id),
  ]);
  if (!data) redirect("/daftar?lanjut=1");
  return { ...(data as Omit<Siswi, "jumlah_kontak">), jumlah_kontak: count ?? 0 };
});

export function langkahBerikutnya(s: Siswi): Langkah {
  if (!s.jumlah_kontak) return "kontak";
  if (!s.mulai_tanggal) return "aktifkan"; // halaman aktifkan berlanjut ke skrining
  return "selesai";
}

export const URL_LANGKAH: Record<Langkah, string> = {
  kontak: "/mulai/kontak",
  aktifkan: "/mulai/aktifkan",
  selesai: "/kalender",
};

export type SiswiSiap = Siswi & { mulai_tanggal: string };

/** Untuk halaman utama aplikasi: pastikan onboarding selesai. */
export async function siswiSiap(): Promise<SiswiSiap> {
  const s = await siswiLogin();
  const l = langkahBerikutnya(s);
  if (l !== "selesai") redirect(URL_LANGKAH[l]);
  return s as SiswiSiap;
}
