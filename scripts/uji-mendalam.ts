/**
 * Uji mendalam: bug tersembunyi yang TIDAK tercakup uji-logika, uji-fuzz, dan uji-keamanan.
 * Setiap uji membuktikan satu dugaan dengan data nyata; ❌ = bug terbukti.
 *
 * Membuat data uji sementara berpenanda "ZZMENDALAM" (siswi bertanggal 2020 agar tidak
 * tersentuh cron sungguhan), lalu menghapus semuanya di akhir.
 *
 * Jalankan: npm run uji-mendalam
 *   TARGET=http://localhost:3100   server aplikasi untuk uji HTTP (default: lokal; uji HTTP dilewati bila mati)
 *   SKALA=350                      jumlah siswi uji untuk uji skala cron (0 = lewati)
 *   LEWATI_RATE=1                  lewati uji rate limit login (memblokir IP Anda ~5 menit)
 */
import { createClient } from "@supabase/supabase-js";
import { createECDH, randomBytes } from "node:crypto";
import net from "node:net";
import { hitungKepatuhan } from "../src/lib/jadwal";
import { saatLokal, tambahHari, hariDari } from "../src/lib/waktu";

const TARGET = (process.env.TARGET || "http://localhost:3100").replace(/\/$/, "");
const SKALA = Number(process.env.SKALA ?? 350);
const SB_URL = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/\/rest\/v1\/?$/, "").replace(/\/$/, "");
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const admin = createClient(SB_URL, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
const PENANDA = "ZZMENDALAM";

type Baris = { bagian: string; nama: string; ok: boolean; rincian: string };
const laporan: Baris[] = [];
const catat = (bagian: string, nama: string, ok: boolean, rincian: string) => {
  laporan.push({ bagian, nama, ok, rincian });
  console.log(`${ok ? "✅" : "❌"} [${bagian}] ${nama}\n     ${rincian}`);
};
const lewati = (bagian: string, nama: string, alasan: string) => console.log(`⏭️  [${bagian}] ${nama} — dilewati: ${alasan}`);

async function pool<T>(n: number, tugas: (() => Promise<T>)[]): Promise<T[]> {
  const hasil: T[] = new Array(tugas.length);
  let i = 0;
  await Promise.all(Array.from({ length: n }, async () => { while (i < tugas.length) { const k = i++; hasil[k] = await tugas[k](); } }));
  return hasil;
}

// ---------- Data uji ----------
const dibuat = { users: [] as string[], penerima: [] as string[] };
async function buatSiswi(opsi: Record<string, unknown> = {}) {
  const no = "6289" + String(Math.floor(Math.random() * 1e9)).padStart(9, "0");
  const email = `${no}@siswi.pengingat-ttd.app`;
  const pin = String(Math.floor(100000 + Math.random() * 899999));
  let u = await admin.auth.admin.createUser({ email, password: pin, email_confirm: true });
  for (let coba = 0; u.error && coba < 3; coba++) u = await admin.auth.admin.createUser({ email, password: pin, email_confirm: true });
  if (u.error) throw u.error;
  dibuat.users.push(u.data.user.id);
  const r = await admin.from("siswi").insert({
    id: u.data.user.id, nama: `${PENANDA} Siswi`, usia: 16, kelas: "XI", sekolah: `SMA ${PENANDA}`, no_wa: no,
    setuju_penelitian: true, zona_waktu: "Asia/Jakarta", ...opsi,
  });
  if (r.error) throw r.error;
  return { id: u.data.user.id, email, pin, no };
}
async function buatPenerima(peran: "ortu" | "guru", siswiId: string) {
  const p = await admin.from("penerima")
    .insert({ peran, nama: `${PENANDA} ${peran}`, no_wa: "6289" + String(Math.floor(Math.random() * 1e9)).padStart(9, "0") })
    .select("id, token").single();
  if (p.error) throw p.error;
  dibuat.penerima.push(p.data.id);
  await admin.from("siswi_penerima").insert({ siswi_id: siswiId, penerima_id: p.data.id });
  return p.data as { id: string; token: string };
}
async function bersihkan() {
  await pool(10, dibuat.users.map((id) => () => admin.auth.admin.deleteUser(id)));
  if (dibuat.penerima.length) await admin.from("penerima").delete().in("id", dibuat.penerima);
  await admin.from("push_langganan").delete().like("endpoint", "%zzmendalam%");
  const sisa = await admin.from("siswi").select("id", { count: "exact", head: true }).like("sekolah", `%${PENANDA}%`);
  const sisaP = await admin.from("penerima").select("id", { count: "exact", head: true }).like("nama", `%${PENANDA}%`);
  return (sisa.count ?? 0) + (sisaP.count ?? 0);
}
const kunciPush = () => ({
  p256dh: createECDH("prime256v1").generateKeys().toString("base64url"),
  auth: randomBytes(16).toString("base64url"),
});
const hariIniWIB = () => saatLokal("Asia/Jakarta").tanggal;

// =====================================================================
// 1. Riwayat kepatuhan berubah surut saat kategori / hari minum diganti
// =====================================================================
function ujiKepatuhanSurut() {
  const B = "Kepatuhan";
  // Siswi "belum diketahui", jadwal tiap Senin sejak Senin 5 Jan 2026, minum di keempat Senin.
  const s = { status: "belum_diketahui" as const, hari_minum: 1, mulai_tanggal: "2026-01-05" };
  const diminum = new Set(["2026-01-05", "2026-01-12", "2026-01-19", "2026-01-26"]);
  const hariIni = "2026-02-01";
  const awal = hitungKepatuhan(s, diminum, hariIni);
  // (a) Periksa Hb, hasil 11 g/dL → kategori anemia (aplikasi mengajak siswi "belum diketahui" melakukannya)
  const anemia = hitungKepatuhan({ ...s, status: "anemia" }, diminum, hariIni);
  catat(B, "Skrining ulang (belum diketahui → anemia) tidak mengubah kepatuhan minggu-minggu yang sudah lewat",
    anemia.jadwal === awal.jadwal && anemia.diminum === awal.diminum,
    `sebelum: ${awal.diminum}/${awal.jadwal} (${awal.persen}%) → sesudah: ${anemia.diminum}/${anemia.jadwal} (${anemia.persen}%). ` +
    `Semua hari sejak 5 Jan dianggap jadwal harian yang terlewat.`);
  // (b) Ganti hari minum dari Senin ke Rabu di halaman Pengingat
  const rabu = hitungKepatuhan({ ...s, hari_minum: 3 }, diminum, hariIni);
  catat(B, "Ganti hari minum (Senin → Rabu) tidak menghapus centang yang sudah ada",
    rabu.diminum === awal.diminum,
    `sebelum: ${awal.diminum}/${awal.jadwal} (${awal.persen}%) → sesudah: ${rabu.diminum}/${rabu.jadwal} (${rabu.persen ?? "–"}%). ` +
    `4 centang Senin tidak lagi dihitung, Rabu yang lalu dihitung terlewat.`);
}

async function ujiKepatuhanSurutDb() {
  const B = "Kepatuhan";
  const hi = hariIniWIB();
  const mulai = tambahHari(hi, -21);
  const s = await buatSiswi({ status: "belum_diketahui", jam_minum: "07:00", hari_minum: hariDari(mulai), mulai_tanggal: mulai });
  await admin.from("konsumsi").insert([0, 7, 14, 21].map((n) => ({ siswi_id: s.id, tanggal: tambahHari(mulai, n) })));
  const baca = async () => (await admin.from("rekap_kepatuhan_siswi").select("jumlah_jadwal, jumlah_diminum, persen_kepatuhan").eq("siswi_id", s.id).single()).data!;
  const a = await baca();
  await admin.from("siswi").update({ status: "anemia" }).eq("id", s.id);
  const b = await baca();
  catat(B, "View ekspor peneliti (rekap_kepatuhan_siswi) juga tidak berubah surut",
    a.jumlah_jadwal === b.jumlah_jadwal,
    `sebelum: ${a.jumlah_diminum}/${a.jumlah_jadwal} (${a.persen_kepatuhan}%) → sesudah status anemia: ${b.jumlah_diminum}/${b.jumlah_jadwal} (${b.persen_kepatuhan}%)`);

  // Hari ini yang belum dicentang: aplikasi tidak menghitungnya, view menghitungnya sebagai terlewat
  const m2 = tambahHari(hi, -2);
  const s2 = await buatSiswi({ status: "anemia", jam_minum: "23:55", mulai_tanggal: m2 });
  await admin.from("konsumsi").insert([m2, tambahHari(hi, -1)].map((t) => ({ siswi_id: s2.id, tanggal: t })));
  const v = (await admin.from("rekap_kepatuhan_siswi").select("jumlah_jadwal, jumlah_diminum, persen_kepatuhan").eq("siswi_id", s2.id).single()).data!;
  const app = hitungKepatuhan({ status: "anemia", hari_minum: null, mulai_tanggal: m2 }, new Set([m2, tambahHari(hi, -1)]), hi);
  catat(B, "Dasbor/ekspor peneliti dan kalender siswi menghitung kepatuhan yang sama",
    v.jumlah_jadwal === app.jadwal,
    `kalender siswi: ${app.diminum}/${app.jadwal} (${app.persen}%) · dasbor & ekspor: ${v.jumlah_diminum}/${v.jumlah_jadwal} (${v.persen_kepatuhan}%) — ` +
    `jadwal hari ini (jam 23.55, belum waktunya) sudah dihitung terlewat oleh view`);
}

// =====================================================================
// 2. Batas 1000 baris per query Supabase
// =====================================================================
async function ujiBatas1000() {
  const B = "Batas 1000";
  const s = await buatSiswi({ status: "anemia", jam_minum: "07:00", mulai_tanggal: "2023-01-01" });
  const total = (await admin.from("rekap_kepatuhan_harian").select("tanggal", { count: "exact", head: true }).eq("siswi_id", s.id)).count ?? 0;
  const r = await admin.from("rekap_kepatuhan_harian").select("tanggal").eq("siswi_id", s.id);
  catat(B, "Query tanpa .range() mengembalikan semua baris",
    (r.data?.length ?? 0) === total,
    `ada ${total} baris, yang dikembalikan ${r.data?.length} → Supabase memotong diam-diam di 1000 (tanpa error). ` +
    `ambilSemua() sudah menangani ini, tetapi query di pengingat.ts dan /o/[token] tidak.`);
}

async function ujiCronSkala() {
  const B = "Cron";
  if (!SKALA) return lewati(B, "Cron dengan banyak siswi", "SKALA=0");
  // Siswi uji bertanggal 2020 → cron sungguhan tidak pernah memprosesnya; pastikan tidak ada siswi asli di rentang ini
  const asli = await admin.from("siswi").select("id", { count: "exact", head: true }).lte("mulai_tanggal", "2020-06-02").not("sekolah", "like", `%${PENANDA}%`);
  if ((asli.count ?? 0) > 0) return lewati(B, "Cron dengan banyak siswi", "ada siswi asli dengan mulai_tanggal ≤ 2020-06-02");

  console.log(`   · membuat ${SKALA} siswi uji (semuanya SUDAH minum di 2020-05-31, 06-01, 06-02)…`);
  const t0 = performance.now();
  const siswi = await pool(8, Array.from({ length: SKALA }, () => () => buatSiswi({ status: "anemia", jam_minum: "07:00", mulai_tanggal: "2020-05-01" })));
  const konsumsi = siswi.flatMap((s) => ["2020-05-31", "2020-06-01", "2020-06-02"].map((tanggal) => ({ siswi_id: s.id, tanggal })));
  for (let i = 0; i < konsumsi.length; i += 500) {
    const r = await admin.from("konsumsi").insert(konsumsi.slice(i, i + 500));
    if (r.error) throw r.error;
  }
  console.log(`   · data siap dalam ${((performance.now() - t0) / 1000).toFixed(0)} dtk; menjalankan mesin pengingat pada 1 Jun 2020 07.10 WIB`);

  // Diagnosis: query yang dipakai pengingat.ts untuk "siapa yang sudah minum"
  const ids = siswi.map((s) => s.id);
  const q = await admin.from("konsumsi").select("siswi_id, tanggal").gte("tanggal", "2020-05-31").lte("tanggal", "2020-06-02").in("siswi_id", ids);

  const { jalankanPengingat } = await import("../src/lib/pengingat");
  const t1 = performance.now();
  const ringkasan = await jalankanPengingat(new Date("2020-06-01T00:10:00Z"));
  const durasi = (performance.now() - t1) / 1000;
  const klaim = await admin.from("klaim_pengingat").select("siswi_id", { count: "exact", head: true }).eq("tanggal", "2020-06-01").in("siswi_id", ids.slice(0, 300));
  catat(B, `${SKALA} siswi yang sudah minum tidak dikirimi pengingat "waktunya minum TTD"`,
    ringkasan.diproses === 0,
    `konsumsi di jendela 3 hari: ${konsumsi.length} baris, query mengembalikan ${q.data?.length ?? 0}${q.error ? ` (error: ${q.error.message})` : ""} → ` +
    `${ringkasan.diproses} siswi tetap diproses/diingatkan padahal sudah minum (klaim tercatat, ≥ ${klaim.count} di 300 pertama). Durasi lokal ${durasi.toFixed(1)} dtk.`);
}

// =====================================================================
// 3. Langganan push
// =====================================================================
async function hidup() {
  try { const r = await fetch(TARGET + "/masuk", { redirect: "manual" }); return r.status > 0; } catch { return false; }
}

async function ujiPush(httpHidup: boolean) {
  const B = "Push";
  const s = await buatSiswi({ status: "anemia", jam_minum: "07:00", mulai_tanggal: "2020-05-01" });
  const ortu = await buatPenerima("ortu", s.id);

  // 3a. Siswi membuka link ortu di HP-nya sendiri: halaman /o/<token> otomatis mengirim ulang langganan HP ini
  if (httpHidup) {
    const endpoint = `https://fcm.googleapis.com/fcm/send/zzmendalam-${randomBytes(8).toString("hex")}`;
    const k = kunciPush();
    await admin.from("push_langganan").insert({ siswi_id: s.id, endpoint, ...k });
    // Persis yang dikirim AktifkanNotifikasi (useEffect) saat halaman ortu dibuka di HP yang sudah aktif
    const r = await fetch(TARGET + "/api/push", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ subscription: { endpoint, keys: k }, token: ortu.token }),
    });
    const baris = (await admin.from("push_langganan").select("siswi_id, penerima_id").eq("endpoint", endpoint).single()).data;
    catat(B, "Membuka link ortu di HP siswi (tanpa menekan tombol apa pun) tidak mematikan pengingat siswi",
      baris?.siswi_id === s.id,
      `POST /api/push ${r.status} → langganan HP ini sekarang milik ${baris?.siswi_id ? "siswi" : "ortu"}; ` +
      `siswi tidak lagi menerima pengingat dan baru pulih bila membuka halaman Pengingat/Aktifkan (kalender tidak menyinkronkan ulang).`);

    // 3b. Banjir langganan: satu token ortu bisa mendaftarkan endpoint tanpa batas
    const N = 150;
    const hasil = await pool(15, Array.from({ length: N }, (_, i) => () => fetch(TARGET + "/api/push", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ subscription: { endpoint: `https://jahat.example/zzmendalam/${i}-${randomBytes(4).toString("hex")}`, keys: kunciPush() }, token: ortu.token }),
    }).then((x) => x.status).catch(() => 0)));
    const jml = (await admin.from("push_langganan").select("id", { count: "exact", head: true }).eq("penerima_id", ortu.id)).count ?? 0;
    catat(B, `Jumlah perangkat per ortu/siswi dibatasi (${N} endpoint palsu dikirim dengan 1 token)`,
      jml < 20,
      `${hasil.filter((x) => x === 200).length}/${N} diterima, ${jml} langganan tersimpan untuk 1 ortu; cron akan mengirim ke semuanya satu per satu. ` +
      `Endpoint boleh URL https apa saja (server mengirim POST ke alamat pilihan penyerang).`);
    await admin.from("push_langganan").delete().eq("penerima_id", ortu.id).like("endpoint", "https://jahat.example/%");
  } else {
    lewati(B, "Uji HTTP /api/push", `server ${TARGET} tidak hidup`);
  }

  // 3c. Endpoint yang tidak pernah menjawab menggantung pengiriman (web-push tanpa timeout)
  const server = net.createServer((sock) => { sock.on("error", () => {}); /* terima koneksi, tidak pernah menjawab */ });
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  const port = (server.address() as net.AddressInfo).port;
  const guru = await buatPenerima("guru", s.id);
  await admin.from("push_langganan").insert({ penerima_id: guru.id, endpoint: `https://127.0.0.1:${port}/zzmendalam`, ...kunciPush() });
  const { kirimPush } = await import("../src/lib/notifikasi");
  const BATAS = 20_000;
  const t0 = performance.now();
  const hasil = await Promise.race([
    kirimPush({ penerimaId: guru.id }, { judul: "uji", isi: "uji", url: "/" }).then(() => "selesai"),
    new Promise<string>((ok) => setTimeout(() => ok("menggantung"), BATAS)),
  ]);
  const dtk = ((performance.now() - t0) / 1000).toFixed(1);
  catat(B, "Satu endpoint push yang tidak menjawab tidak menghentikan pengiriman ke siswi lain",
    hasil === "selesai",
    `${hasil} setelah ${dtk} dtk (batas uji ${BATAS / 1000} dtk). Pengiriman berurutan + tanpa timeout → cron (maxDuration 60 dtk) bisa habis waktu; ` +
    `log_notifikasi baru ditulis di akhir sehingga ikut hilang.`);
  server.close(); // koneksi yang menggantung ikut berakhir saat proses keluar
}

// =====================================================================
// 4. Halaman siswi yang login: parameter aneh
// =====================================================================
async function cookieSesi(email: string, pin: string) {
  const c = createClient(SB_URL, ANON, { auth: { persistSession: false } });
  const { data, error } = await c.auth.signInWithPassword({ email, password: pin });
  if (error || !data.session) throw new Error("login uji gagal: " + error?.message);
  const ref = new URL(SB_URL).hostname.split(".")[0];
  const nilai = "base64-" + Buffer.from(JSON.stringify(data.session)).toString("base64url");
  const potong = nilai.match(/.{1,3180}/g)!;
  const nama = `sb-${ref}-auth-token`;
  return potong.length === 1 ? `${nama}=${nilai}` : potong.map((p, i) => `${nama}.${i}=${p}`).join("; ");
}

async function ujiHalamanLogin(httpHidup: boolean) {
  const B = "Halaman";
  if (!httpHidup) return lewati(B, "Halaman siswi dengan parameter aneh", `server ${TARGET} tidak hidup`);
  const hi = hariIniWIB();
  const s = await buatSiswi({ status: "anemia", jam_minum: "07:00", mulai_tanggal: tambahHari(hi, -3) });
  await buatPenerima("ortu", s.id);
  const cookie = await cookieSesi(s.email, s.pin);
  const cek = await fetch(TARGET + "/kalender/harian", { headers: { cookie }, redirect: "manual" });
  const isiCek = await cek.text();
  if (!isiCek.includes("Kepatuhan")) return lewati(B, "Halaman siswi dengan parameter aneh", `sesi uji tidak diterima (status ${cek.status})`);

  const bulan = ["2026-13", "2026-00", "0000-01", "9999-12", "2026-99", "1970-01", "2026-1", "abc", "%3Cscript%3E", "2026-02".repeat(500)];
  const r = await pool(5, bulan.map((b) => async () => {
    const x = await fetch(`${TARGET}/kalender/harian?bulan=${b}`, { headers: { cookie }, redirect: "manual" });
    const t = await x.text();
    const judul = t.match(/<b class="text-base">([^<]*)<!-- -->\s*<!-- -->([^<]*)<\/b>/);
    // Nama bulan kosong / undefined / NaN di judul kalender = bulan tidak valid ikut ditampilkan
    const namaBulanRusak = !judul || !judul[1].trim() || /undefined|NaN/.test(judul[1] + judul[2]);
    return { b, status: x.status, rusak: namaBulanRusak || x.status >= 500 || /Application error/.test(t), judul: judul && judul[1].trim() ? `${judul[1]} ${judul[2]}`.trim() : "nama bulan kosong" };
  }));
  const rusak = r.filter((x) => x.rusak);
  catat(B, `Kalender dengan ?bulan= aneh (${bulan.length} variasi) tetap tampil wajar`,
    rusak.length === 0,
    rusak.length ? rusak.map((x) => `?bulan=${x.b.slice(0, 12)} → "${x.judul}" (${x.status})`).join(" · ") : "semua wajar");
}

// =====================================================================
// 5. Rate limit login: semua login siswi lewat server aplikasi (satu IP)
// =====================================================================
async function ujiRateLimitLogin() {
  const B = "Login";
  if (process.env.LEWATI_RATE) return lewati(B, "Rate limit login dengan PIN benar", "LEWATI_RATE=1");
  const s = await buatSiswi();
  const c = createClient(SB_URL, ANON, { auth: { persistSession: false } });
  let ok = 0, dibatasi = 0, keKe = 0;
  for (let i = 1; i <= 40; i++) {
    const r = await c.auth.signInWithPassword({ email: s.email, password: s.pin });
    if (!r.error) ok++;
    else if (r.error.status === 429 || /rate|too many/i.test(r.error.message)) { dibatasi++; keKe ||= i; }
  }
  catat(B, "40 login dengan PIN BENAR dari satu alamat IP semuanya berhasil",
    dibatasi === 0,
    `${ok} berhasil, ${dibatasi} ditolak rate limit (mulai login ke-${keKe || "-"}). Form masuk/daftar memanggil Supabase dari server aplikasi, ` +
    `jadi satu kelas yang login bersamaan berbagi kuota ini; penolakan ditampilkan sebagai "Nomor atau PIN salah".`);
}

// ---------- Main ----------
(async () => {
  console.log(`Uji mendalam → Supabase ${new URL(SB_URL).hostname} · aplikasi ${TARGET}\n`);
  let sisa = -1;
  try {
    const httpHidup = await hidup();
    ujiKepatuhanSurut();
    await ujiKepatuhanSurutDb();
    await ujiBatas1000();
    await ujiCronSkala();
    await ujiPush(httpHidup);
    await ujiHalamanLogin(httpHidup);
    await ujiRateLimitLogin();
  } catch (e) {
    catat("Skrip", "Uji berjalan sampai selesai", false, (e as Error).stack ?? String(e));
  } finally {
    sisa = await bersihkan();
    console.log(`\nPembersihan: ${dibuat.users.length} akun & ${dibuat.penerima.length} ortu/guru uji dihapus · sisa data uji: ${sisa}`);
  }
  const gagal = laporan.filter((b) => !b.ok);
  console.log(`\n${laporan.length - gagal.length}/${laporan.length} lulus${gagal.length ? ` · ${gagal.length} bug terbukti` : ""}`);
  process.exit(gagal.length ? 1 : 0);
})();
