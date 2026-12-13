"use server";

import { redirect } from "next/navigation";
import { supabaseAdmin } from "@/lib/supabase/server";
import { siswiLogin, langkahBerikutnya, URL_LANGKAH } from "@/lib/siswi";
import { normalisasiNomor } from "@/lib/telepon";
import { ambilPengaturan } from "@/lib/pengaturan";
import { saatLokal } from "@/lib/waktu";
import { zonaSiswi } from "@/lib/zona";
import { GEJALA_5L, KOLOM_BOOLEAN, POLA_MAKAN, TEH_KOPI } from "@/lib/skrining";

export type HasilForm = { galat?: string } | undefined;
const ambil = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

async function hubungkan(siswiId: string, peran: "ortu" | "guru", data: { nama: string | null; hubungan?: string | null; no_wa: string } | null) {
  const db = supabaseAdmin();
  // Lepas penerima lama dengan peran yang sama
  const { data: lama } = await db
    .from("siswi_penerima")
    .select("penerima_id, penerima:penerima_id (peran)")
    .eq("siswi_id", siswiId);
  const idLama = (lama ?? [])
    .filter((r) => (r.penerima as unknown as { peran: string } | null)?.peran === peran)
    .map((r) => r.penerima_id as string);
  if (idLama.length) await db.from("siswi_penerima").delete().eq("siswi_id", siswiId).in("penerima_id", idLama);
  if (!data) return;

  const baris: Record<string, unknown> = { peran, no_wa: data.no_wa };
  if (data.nama) baris.nama = data.nama;
  if (data.hubungan) baris.hubungan = data.hubungan;
  const { data: p, error } = await db
    .from("penerima")
    .upsert(baris, { onConflict: "peran,no_wa" })
    .select("id")
    .single();
  if (error || !p) throw new Error(error?.message ?? "gagal menyimpan kontak");
  await db.from("siswi_penerima").upsert({ siswi_id: siswiId, penerima_id: p.id });
}

export async function simpanKontak(_: HasilForm, fd: FormData): Promise<HasilForm> {
  const s = await siswiLogin();
  const noOrtu = normalisasiNomor(ambil(fd, "no_ortu"));
  if (!noOrtu) return { galat: "Nomor WhatsApp orang tua/wali belum benar." };
  if (noOrtu === s.no_wa) return { galat: "Nomor orang tua tidak boleh sama dengan nomormu sendiri." };

  const rawGuru = ambil(fd, "no_guru");
  const noGuru = rawGuru ? normalisasiNomor(rawGuru) : null;
  if (rawGuru && !noGuru) return { galat: "Nomor WhatsApp guru belum benar." };
  if (noGuru && noGuru === s.no_wa) return { galat: "Nomor guru tidak boleh sama dengan nomormu sendiri." };

  try {
    await hubungkan(s.id, "ortu", { nama: ambil(fd, "nama_ortu") || null, hubungan: ambil(fd, "hubungan") || null, no_wa: noOrtu });
    await hubungkan(s.id, "guru", noGuru ? { nama: ambil(fd, "nama_guru") || null, no_wa: noGuru } : null);
  } catch (e) {
    return { galat: "Gagal menyimpan: " + (e as Error).message };
  }

  if (fd.get("dari") === "profil") redirect("/profil");
  redirect(URL_LANGKAH[langkahBerikutnya({ ...s, jumlah_kontak: Math.max(1, s.jumlah_kontak) })]);
}

export async function simpanSkrining(_: HasilForm, fd: FormData): Promise<HasilForm> {
  const s = await siswiLogin();
  if (s.mulai_tanggal) redirect("/kalender"); // skrining hanya sekali

  // Jawaban per butir disimpan apa adanya (deskriptif), tidak memengaruhi jadwal
  const jawaban: Record<string, number | string | boolean> = {};
  for (const g of GEJALA_5L) {
    const v = ambil(fd, g.kolom);
    if (!["0", "1", "2"].includes(v)) return { galat: `Jawab dulu pertanyaan "${g.nama}".` };
    jawaban[g.kolom] = Number(v);
  }
  const tk = ambil(fd, TEH_KOPI.kolom);
  if (!["0", "1", "2"].includes(tk)) return { galat: "Jawab dulu pertanyaan teh atau kopi." };
  jawaban[TEH_KOPI.kolom] = Number(tk);
  for (const q of POLA_MAKAN) {
    const v = ambil(fd, q.kolom);
    if (!q.opsi.some((o) => o.nilai === v)) return { galat: "Jawab dulu semua pertanyaan kebiasaan makan." };
    jawaban[q.kolom] = KOLOM_BOOLEAN.has(q.kolom) ? v === "ya" : v;
  }

  const db = supabaseAdmin();
  const { error } = await db.from("skrining").insert({ siswi_id: s.id, ...jawaban });
  if (error) return { galat: "Gagal menyimpan: " + error.message };

  // Jadwal seragam (hari & jam dari pengaturan) mulai dihitung hari ini
  const cfg = await ambilPengaturan();
  const hariIni = saatLokal(zonaSiswi(s, cfg.zonaWaktu)).tanggal;
  const { error: e2 } = await db
    .from("siswi")
    .update({ mulai_tanggal: hariIni, updated_at: new Date().toISOString() })
    .eq("id", s.id);
  if (e2) return { galat: "Gagal menyimpan: " + e2.message };

  redirect("/mulai/tersimpan");
}
