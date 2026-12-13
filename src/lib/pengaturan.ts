import "server-only";
import { supabaseAdmin } from "@/lib/supabase/server";

export type Pengaturan = {
  zonaWaktu: string;
  dosisPencegahan: string;
  /** Hari minum TTD, sama untuk semua siswi (0 = Minggu … 6 = Sabtu). */
  hariMinum: number;
  /** Jam pengingat pertama (pagi), sama untuk semua siswi, menurut zona waktu HP siswi. */
  jamMinum: string;
  /** Pengingat kedua: sekian menit setelah pengingat pertama, bila belum tercatat minum. */
  jedaPengingat2Menit: number;
  /** Pengingat ketiga: sekian menit sebelum jam pulang sekolah (jamSekolah.selesai). */
  menitPengingat3SebelumPulang: number;
  hariSekolah: number[];
  jamSekolah: { mulai: string; selesai: string };
  maksPesanPerHari: number;
  periodePenelitian: { mulai: string | null; selesai: string | null };
};

export const PENGATURAN_BAWAAN: Pengaturan = {
  zonaWaktu: "Asia/Jakarta",
  dosisPencegahan: "1 tablet TTD",
  hariMinum: 3,
  jamMinum: "07:00",
  jedaPengingat2Menit: 30,
  menitPengingat3SebelumPulang: 30,
  hariSekolah: [1, 2, 3, 4, 5],
  jamSekolah: { mulai: "07:00", selesai: "14:00" },
  maksPesanPerHari: 2,
  periodePenelitian: { mulai: null, selesai: null },
};

const PETA: Record<string, keyof Pengaturan> = {
  zona_waktu: "zonaWaktu",
  dosis_pencegahan: "dosisPencegahan",
  hari_minum: "hariMinum",
  jam_minum: "jamMinum",
  jeda_pengingat2_menit: "jedaPengingat2Menit",
  menit_pengingat3_sebelum_pulang: "menitPengingat3SebelumPulang",
  hari_sekolah: "hariSekolah",
  jam_sekolah: "jamSekolah",
  maks_pesan_per_hari: "maksPesanPerHari",
  periode_penelitian: "periodePenelitian",
};

let simpanan: { nilai: Pengaturan; sampai: number } | null = null;
const UMUR_SIMPANAN_MS = 60_000;

/**
 * Membaca tabel pengaturan. Disimpan di memori server selama 60 detik agar
 * tidak membaca database di setiap halaman; perubahan berlaku dalam <= 1 menit.
 */
export async function ambilPengaturan(): Promise<Pengaturan> {
  if (simpanan && simpanan.sampai > Date.now()) return simpanan.nilai;
  const { data, error } = await supabaseAdmin().from("pengaturan").select("kunci, nilai");
  if (error) throw new Error("Gagal membaca pengaturan: " + error.message);
  const hasil: Pengaturan = structuredClone(PENGATURAN_BAWAAN);
  for (const baris of data ?? []) {
    const kunci = PETA[baris.kunci as string];
    if (kunci && baris.nilai !== null) {
      (hasil as Record<string, unknown>)[kunci] = baris.nilai;
    }
  }
  simpanan = { nilai: hasil, sampai: Date.now() + UMUR_SIMPANAN_MS };
  return hasil;
}
