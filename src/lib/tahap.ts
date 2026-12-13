/** Pemilihan tahap pengingat (murni, tanpa database) — dipakai mesin pengingat & diuji fuzz. */
import type { Tahap } from "@/lib/pesan";
import { jamKeMenit } from "@/lib/waktu";

export const TOLERANSI_MENIT = 120; // tahap 1/2 masih dikirim sampai 2 jam setelah waktunya
export const AKHIR_HARI = 24 * 60;

/**
 * Menit (sejak tengah malam) ketiga pengingat pada hari minum:
 * 1 = jam minum (pagi), 2 = +jeda bila belum minum, 3 = sebelum pulang sekolah.
 */
export function waktuPengingat(cfg: {
  jamMinum: string;
  jedaPengingat2Menit: number;
  menitPengingat3SebelumPulang: number;
  jamSekolah: { selesai: string };
}) {
  const t1 = jamKeMenit(cfg.jamMinum);
  const t2 = t1 + cfg.jedaPengingat2Menit;
  const t3 = jamKeMenit(cfg.jamSekolah.selesai) - cfg.menitPengingat3SebelumPulang;
  return { t1, t2, t3 };
}

/**
 * Tahap yang jatuh tempo pada `menit` (menit sejak tengah malam, waktu lokal siswi), atau null.
 * Jika beberapa tahap sedang dalam jendela waktunya, yang paling akhir yang dipilih.
 */
export function tahapJatuhTempo(jamMinumMenit: number, jedaTahap2Menit: number, jamTahap3Menit: number, menit: number): Tahap | null {
  const t1 = jamMinumMenit;
  const t2 = t1 + jedaTahap2Menit;
  const kandidat: { tahap: Tahap; dari: number; sampai: number }[] = [
    { tahap: 1, dari: t1, sampai: t1 + TOLERANSI_MENIT },
    { tahap: 2, dari: t2, sampai: t2 + TOLERANSI_MENIT },
  ];
  if (jamTahap3Menit > t2) kandidat.push({ tahap: 3, dari: jamTahap3Menit, sampai: AKHIR_HARI });
  return kandidat.filter((k) => menit >= k.dari && menit < k.sampai).pop()?.tahap ?? null;
}
