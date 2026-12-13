/**
 * Logika jadwal minum TTD (murni, tanpa database) — dipakai di halaman kalender,
 * mesin pengingat, dan halaman ortu/guru.
 *
 * Jadwal seragam untuk semua siswi: 1 kali seminggu pada hari minum dari pengaturan,
 * dihitung sejak mulai_tanggal siswi. Tidak bergantung pada jawaban skrining.
 */
import { hariDari, tambahHari } from "@/lib/waktu";

export type Jadwal = { mulai_tanggal: string | null; hari_minum: number };

/** Apakah tanggal ini termasuk jadwal minum?  */
export function terjadwal(j: Jadwal, tanggal: string): boolean {
  if (!j.mulai_tanggal || tanggal < j.mulai_tanggal) return false;
  return hariDari(tanggal) === j.hari_minum;
}

/**
 * Kepatuhan: jadwal yang sudah lewat (sebelum hari ini) + hari ini jika sudah dicentang.
 * Hari ini yang belum dicentang tidak dihitung terlewat (masih ada waktu).
 */
export function hitungKepatuhan(j: Jadwal, diminum: Set<string>, hariIni: string, sampai?: string | null) {
  if (!j.mulai_tanggal) return { jadwal: 0, diminum: 0, persen: null as number | null };
  const akhir = sampai && sampai < hariIni ? sampai : hariIni;
  let jadwal = 0;
  let sudah = 0;
  for (let t = j.mulai_tanggal; t <= akhir; t = tambahHari(t, 1)) {
    if (!terjadwal(j, t)) continue;
    const ok = diminum.has(t);
    if (t === hariIni && !ok) continue;
    jadwal++;
    if (ok) sudah++;
  }
  return { jadwal, diminum: sudah, persen: jadwal ? Math.round((sudah / jadwal) * 100) : null };
}

/** Jadwal berikutnya mulai dari tanggal tertentu (termasuk tanggal itu). */
export function jadwalBerikutnya(j: Jadwal, dari: string): string | null {
  for (let i = 0; i < 8; i++) {
    const t = tambahHari(dari, i);
    if (terjadwal(j, t)) return t;
  }
  return null;
}

/** Centang boleh untuk tanggal jadwal dalam 7 hari terakhir (termasuk hari ini), bukan masa depan. */
export const BATAS_CENTANG_MUNDUR_HARI = 6;
