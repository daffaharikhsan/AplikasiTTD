/**
 * Pertanyaan skrining (PRD Perubahan Skrining dan Pengingat TTD).
 * Deskriptif saja: jawaban per butir disimpan apa adanya, tanpa skor batas, kategori,
 * atau pengaruh ke jadwal.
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

/** Hanya teh & kopi: ada pedomannya (Kemenkes 2023, hlm. 27–28). */
export const POLA_MAKAN = [
  {
    kolom: "teh_kopi_saat_makan",
    tanya: "Apakah kamu sering minum teh atau kopi bersamaan dengan makan utama?",
    opsi: [
      { nilai: "ya", label: "Ya" },
      { nilai: "tidak", label: "Tidak" },
    ],
  },
] as const;

/** Kolom ya/tidak yang disimpan sebagai boolean di database. */
export const KOLOM_BOOLEAN = new Set(["teh_kopi_saat_makan"]);
