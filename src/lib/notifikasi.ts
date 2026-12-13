import "server-only";
import { sendNotification, setVapidDetails } from "web-push";
import { supabaseAdmin } from "@/lib/supabase/server";
import type { IsiNotifikasi } from "@/lib/pesan";

let vapidSiap = false;
function siapkanVapid() {
  if (vapidSiap) return true;
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) return false;
  setVapidDetails(process.env.VAPID_SUBJECT || "mailto:peneliti@example.com", pub, priv);
  vapidSiap = true;
  return true;
}

/** Batas waktu satu kiriman push (koneksi + jawaban layanan push). */
const BATAS_WAKTU_PUSH_MS = 8_000;

/** Cadangan bila timeout soket web-push tidak terpicu (mis. macet saat jabat tangan TLS). */
function denganBatasWaktu<T>(janji: Promise<T>, ms = BATAS_WAKTU_PUSH_MS + 2_000): Promise<T> {
  let t: ReturnType<typeof setTimeout>;
  return Promise.race([
    janji,
    new Promise<T>((_, tolak) => {
      t = setTimeout(() => tolak(new Error("Batas waktu push terlampaui")), ms);
    }),
  ]).finally(() => clearTimeout(t));
}

type Pemilik = { siswiId: string } | { penerimaId: string };

export type HasilKirim = {
  kanal: "push" | "tidak_ada";
  status: "terkirim" | "gagal" | "dilewati";
  detail?: string;
};

/**
 * Kirim push ke semua perangkat milik siswi/penerima. Langganan yang sudah
 * kedaluwarsa (404/410) dihapus otomatis. Mengembalikan jumlah yang terkirim.
 */
export async function kirimPush(pemilik: Pemilik, isi: IsiNotifikasi & { url: string; tag?: string }) {
  if (!siapkanVapid()) return { terkirim: 0, total: 0, galat: "VAPID belum diatur" };
  const db = supabaseAdmin();
  const kolom = "siswiId" in pemilik ? "siswi_id" : "penerima_id";
  const nilai = "siswiId" in pemilik ? pemilik.siswiId : pemilik.penerimaId;
  const { data: langganan } = await db.from("push_langganan").select("id, endpoint, p256dh, auth").eq(kolom, nilai);

  let terkirim = 0;
  let kedaluwarsa = 0;
  let galat = "";
  const payload = JSON.stringify({
    title: isi.judul,
    body: isi.isi,
    url: isi.url,
    tag: isi.tag,
  });
  // Semua perangkat dikirimi bersamaan; tiap kiriman dibatasi waktunya agar satu endpoint
  // yang tidak menjawab tidak menggantung seluruh cron.
  await Promise.all(
    (langganan ?? []).map(async (l) => {
      const kirim = () =>
        denganBatasWaktu(
          sendNotification({ endpoint: l.endpoint, keys: { p256dh: l.p256dh, auth: l.auth } }, payload, {
            TTL: 60 * 60 * 6,
            urgency: "high",
            timeout: BATAS_WAKTU_PUSH_MS,
          }),
        );
      try {
        try {
          await kirim();
        } catch (e: unknown) {
          // Gangguan sementara layanan push (jaringan, 429, 5xx) → coba sekali lagi; batas waktu tidak diulang
          const kode = (e as { statusCode?: number }).statusCode;
          if (kode !== undefined && kode !== 429 && kode < 500) throw e;
          if (/timeout|batas waktu/i.test((e as Error).message ?? "")) throw e;
          await new Promise((r) => setTimeout(r, 1000));
          await kirim();
        }
        terkirim++;
      } catch (e: unknown) {
        const kode = (e as { statusCode?: number }).statusCode;
        if (kode === 404 || kode === 410) {
          await db.from("push_langganan").delete().eq("id", l.id);
          kedaluwarsa++;
        } else {
          galat = `push ${kode ?? ""} ${(e as Error).message ?? ""}`.trim();
        }
      }
    }),
  );
  if (!galat && kedaluwarsa) galat = "Langganan kedaluwarsa (perlu aktifkan pengingat lagi)";
  return { terkirim, total: langganan?.length ?? 0, kedaluwarsa, galat };
}

/** Satu-satunya kanal pengingat adalah push notification (WhatsApp gateway tidak dipakai). */
export async function kirimKe(
  pemilik: Pemilik,
  isi: IsiNotifikasi & { url: string; tag?: string },
): Promise<HasilKirim> {
  const push = await kirimPush(pemilik, isi);
  if (push.terkirim > 0)
    return {
      kanal: "push",
      status: "terkirim",
      detail: `${push.terkirim}/${push.total} perangkat`,
    };
  if (push.total > 0 && push.kedaluwarsa === push.total)
    return { kanal: "push", status: "dilewati", detail: push.galat };
  if (push.total > 0) return { kanal: "push", status: "gagal", detail: push.galat };
  return {
    kanal: "tidak_ada",
    status: "dilewati",
    detail: "Belum mengaktifkan notifikasi",
  };
}
