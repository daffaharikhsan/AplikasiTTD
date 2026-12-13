/**
 * Pertanyaan skrining (PRD Perubahan Skrining dan Pengingat TTD + Tabel 1 spesifikasi formulir
 * skrining & layar konfirmasi). Deskriptif saja: jawaban per butir disimpan apa adanya, tanpa skor
 * total, kategori, atau pengaruh ke jadwal.
 */

export const SKALA_5L = [
  { nilai: 0, label: "Tidak pernah" },
  { nilai: 1, label: "Kadang" },
  { nilai: 2, label: "Sering" },
] as const;

/** Urutan & istilah 5L mengikuti Buku Saku Pencegahan Anemia (Kemenkes RI, 2023, hlm. 5). */
export const GEJALA_5L = [
  { kolom: "g_lesu", nama: "Lesu", tanya: "Apakah kamu sering mengantuk atau tidak bersemangat di siang hari?" },
  { kolom: "g_letih", nama: "Letih", tanya: "Apakah kamu cepat letih walau aktivitasnya ringan?" },
  { kolom: "g_lemah", nama: "Lemah", tanya: "Apakah kamu sering merasa tidak bertenaga untuk beraktivitas?" },
  { kolom: "g_lelah", nama: "Lelah", tanya: "Apakah kamu mudah merasa lelah setelah beraktivitas atau berolahraga?" },
  { kolom: "g_lalai", nama: "Lalai", tanya: "Apakah kamu sulit berkonsentrasi atau mudah lupa?" },
] as const;

/** Teh/kopi: format sama dengan butir 5L (Tabel 1; Kemenkes 2023 hlm. 27–28). */
export const TEH_KOPI = {
  kolom: "teh_kopi_setelah_makan",
  tanya: "Apakah kamu sering minum teh atau kopi setelah makan?",
} as const;

/** Kebiasaan makan lain (deskriptif). Sarapan dihapus sesuai PRD; yang lain dipertahankan atas keputusan klien. */
export const POLA_MAKAN = [
  {
    kolom: "makan_zat_besi",
    tanya: "Seberapa sering kamu makan sumber zat besi (daging merah, hati, bayam, kacang-kacangan) dalam seminggu?",
    opsi: [
      { nilai: "tidak_pernah", label: "Tidak pernah" },
      { nilai: "1_2x", label: "1–2x" },
      { nilai: "3_4x", label: "3–4x" },
      { nilai: "5x_lebih", label: "≥5x" },
    ],
  },
  {
    kolom: "diet_pembatasan",
    tanya: "Apakah kamu sedang menjalani diet pembatasan makan (termasuk untuk menurunkan berat badan)?",
    opsi: [
      { nilai: "ya", label: "Ya" },
      { nilai: "tidak", label: "Tidak" },
    ],
  },
  {
    kolom: "vitamin_c_saat_makan",
    tanya: "Apakah kamu makan buah atau sumber vitamin C bersamaan dengan makan utama?",
    opsi: [
      { nilai: "ya", label: "Ya" },
      { nilai: "tidak", label: "Tidak" },
      { nilai: "tidak_tahu", label: "Tidak tahu" },
    ],
  },
] as const;

/** Kolom ya/tidak yang disimpan sebagai boolean di database. */
export const KOLOM_BOOLEAN = new Set(["diet_pembatasan"]);

// ---------------- Layar konfirmasi (Tabel 1) ----------------
// Kalimat identik untuk semua siswi; yang berbeda hanya pengulangan butir yang dijawab.

/** Gabung daftar ala EYD: "a", "a dan b", "a, b, dan c". */
const gabung = (xs: string[]) =>
  xs.length < 3 ? xs.join(" dan ") : `${xs.slice(0, -1).join(", ")}, dan ${xs[xs.length - 1]}`;

/** Butir 5L yang dijawab Kadang/Sering (huruf kecil); bila tidak ada → seluruh daftar 5L. */
export function gejalaDiulang(jawaban: Record<string, number | null | undefined>) {
  const dipilih = GEJALA_5L.filter((g) => (jawaban[g.kolom] ?? 0) >= 1).map((g) => g.nama.toLowerCase());
  return gabung(dipilih.length ? dipilih : GEJALA_5L.map((g) => g.nama.toLowerCase()));
}

/** "sering" / "kadang" bila teh/kopi dijawab Kadang/Sering; selain itu null (kalimat tidak ditampilkan). */
export function tehKopiDiulang(nilai: number | null | undefined) {
  return nilai === 2 ? "sering" : nilai === 1 ? "kadang" : null;
}
