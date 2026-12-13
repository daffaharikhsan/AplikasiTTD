/**
 * Supabase/PostgREST diam-diam memotong hasil query di 1000 baris (tanpa error).
 * Helper ini membaca semua baris per halaman. Query WAJIB diurutkan pada kolom unik
 * (mis. .order("id")) agar halaman tidak tumpang tindih / terlewat.
 */
type HasilQuery = PromiseLike<{
  data: unknown[] | null;
  error: { message: string } | null;
}>;

export const UKURAN_HALAMAN = 1000;

export async function semuaBaris<T>(halaman: (dari: number, sampai: number) => HasilQuery): Promise<T[]> {
  const hasil: T[] = [];
  for (let dari = 0; ; dari += UKURAN_HALAMAN) {
    const { data, error } = await halaman(dari, dari + UKURAN_HALAMAN - 1);
    if (error) throw new Error(error.message);
    hasil.push(...((data ?? []) as T[]));
    if (!data || data.length < UKURAN_HALAMAN) return hasil;
  }
}

/** Pecah daftar id agar filter .in() tidak membuat URL terlalu panjang. */
export function potong<T>(xs: T[], n = 150): T[][] {
  const hasil: T[][] = [];
  for (let i = 0; i < xs.length; i += n) hasil.push(xs.slice(i, i + n));
  return hasil;
}

/** semuaBaris untuk filter .in() dengan banyak id: tiap potongan id dibaca semua halamannya. */
export async function semuaBarisPerId<T>(
  ids: string[],
  halaman: (idPotong: string[], dari: number, sampai: number) => HasilQuery,
): Promise<T[]> {
  const bagian = await Promise.all(potong(ids).map((p) => semuaBaris<T>((dari, sampai) => halaman(p, dari, sampai))));
  return bagian.flat();
}
