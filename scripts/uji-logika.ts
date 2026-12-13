/**
 * Uji cepat logika jadwal tanpa database.
 * Jalankan: npx tsx scripts/uji-logika.ts
 */
import assert from "node:assert/strict";
import { terjadwal, hitungKepatuhan, jadwalBerikutnya } from "../src/lib/jadwal";
import { waktuPengingat, tahapJatuhTempo } from "../src/lib/tahap";
import { saatLokal, hariDari, tambahHari, formatTanggalPanjang } from "../src/lib/waktu";
import { normalisasiNomor, tampilNomor } from "../src/lib/telepon";
import { zonaValid, zonaSiswi, labelZona } from "../src/lib/zona";
import { gejalaDiulang, tehKopiDiulang } from "../src/lib/skrining";

// Tanggal
assert.equal(hariDari("2026-11-14"), 6); // Sabtu
assert.equal(tambahHari("2026-11-30", 1), "2026-12-01");
assert.equal(formatTanggalPanjang("2026-11-14"), "Sabtu, 14 November");
const wib = saatLokal("Asia/Jakarta", new Date("2026-11-14T17:30:00Z")); // 00:30 WIB tgl 15
assert.deepEqual(wib, { tanggal: "2026-11-15", menit: 30, hari: 0 });

// Jadwal mingguan (Senin) mulai Rabu 11 Nov
const mingguan = { hari_minum: 1, mulai_tanggal: "2026-11-11" };
assert.equal(terjadwal(mingguan, "2026-11-09"), false); // sebelum mulai
assert.equal(terjadwal(mingguan, "2026-11-16"), true);
assert.equal(terjadwal(mingguan, "2026-11-17"), false);
assert.equal(jadwalBerikutnya(mingguan, "2026-11-12"), "2026-11-16");

// Kepatuhan: hari ini (23 Nov, Senin) belum dicentang → tidak dihitung
let k = hitungKepatuhan(mingguan, new Set(["2026-11-16"]), "2026-11-23");
assert.deepEqual(k, { jadwal: 1, diminum: 1, persen: 100 });
k = hitungKepatuhan(mingguan, new Set(["2026-11-16", "2026-11-23"]), "2026-11-23");
assert.deepEqual(k, { jadwal: 2, diminum: 2, persen: 100 });
k = hitungKepatuhan(mingguan, new Set([]), "2026-11-24");
assert.deepEqual(k, { jadwal: 2, diminum: 0, persen: 0 });

// Jadwal seragam Rabu: centang di hari lain diabaikan
const rabu = { hari_minum: 3, mulai_tanggal: "2026-11-10" };
k = hitungKepatuhan(rabu, new Set(["2026-11-10", "2026-11-11", "2026-11-13"]), "2026-11-19");
assert.deepEqual(k, { jadwal: 2, diminum: 1, persen: 50 });
assert.equal(terjadwal({ hari_minum: 3, mulai_tanggal: null }, "2026-11-11"), false); // belum skrining

// Pengingat: 07.00, 07.30, dan 30 menit sebelum pulang (14.00 → 13.30)
const w = waktuPengingat({ jamMinum: "07:00", jedaPengingat2Menit: 30, menitPengingat3SebelumPulang: 30, jamSekolah: { selesai: "14:00" } });
assert.deepEqual(w, { t1: 420, t2: 450, t3: 810 });
assert.equal(tahapJatuhTempo(w.t1, 30, w.t3, 419), null);
assert.equal(tahapJatuhTempo(w.t1, 30, w.t3, 420), 1);
assert.equal(tahapJatuhTempo(w.t1, 30, w.t3, 450), 2);
assert.equal(tahapJatuhTempo(w.t1, 30, w.t3, 600), null); // di antara tahap 2 dan 3
assert.equal(tahapJatuhTempo(w.t1, 30, w.t3, 810), 3);

// Nomor WA
assert.equal(normalisasiNomor("0812-3456-7890"), "6281234567890");
assert.equal(normalisasiNomor("+62 812 3456 7890"), "6281234567890");
assert.equal(normalisasiNomor("812 3456 7890"), "6281234567890");
assert.equal(normalisasiNomor("021 555 1234"), null);
assert.equal(tampilNomor("6281234567890"), "0812-3456-7890");

// Zona waktu per siswi: detik yang sama, waktu lokal berbeda
const t = new Date("2026-11-14T16:30:00Z"); // 23:30 WIB
assert.deepEqual(saatLokal("Asia/Jakarta", t), { tanggal: "2026-11-14", menit: 23 * 60 + 30, hari: 6 });
assert.deepEqual(saatLokal("Asia/Makassar", t), { tanggal: "2026-11-15", menit: 30, hari: 0 }); // 00:30 WITA, sudah Minggu
assert.deepEqual(saatLokal("Asia/Jayapura", t), { tanggal: "2026-11-15", menit: 90, hari: 0 }); // 01:30 WIT
assert.deepEqual(saatLokal("Europe/London", t), { tanggal: "2026-11-14", menit: 16 * 60 + 30, hari: 6 });
assert.equal(zonaValid("Asia/Makassar"), true);
assert.equal(zonaValid("Bukan/Zona"), false);
assert.equal(zonaValid("<script>"), false);
assert.equal(zonaSiswi({ zona_waktu: null }, "Asia/Jakarta"), "Asia/Jakarta");
assert.equal(zonaSiswi({ zona_waktu: "Asia/Jayapura" }, "Asia/Jakarta"), "Asia/Jayapura");
assert.equal(labelZona("Asia/Makassar"), "WITA");
assert.equal(labelZona("Asia/Jayapura"), "WIT");

// Layar konfirmasi skrining (Tabel 1): ulang butir Kadang/Sering; bila tidak ada → seluruh daftar 5L
const semua0 = { g_lesu: 0, g_letih: 0, g_lemah: 0, g_lelah: 0, g_lalai: 0 };
assert.equal(gejalaDiulang(semua0), "lesu, letih, lemah, lelah, dan lalai");
assert.equal(gejalaDiulang({ ...semua0, g_letih: 1 }), "letih");
assert.equal(gejalaDiulang({ ...semua0, g_lesu: 2, g_lalai: 1 }), "lesu dan lalai");
assert.equal(gejalaDiulang({ ...semua0, g_lesu: 2, g_lemah: 1, g_lalai: 2 }), "lesu, lemah, dan lalai");
assert.equal(gejalaDiulang({}), "lesu, letih, lemah, lelah, dan lalai");
assert.equal(tehKopiDiulang(2), "sering");
assert.equal(tehKopiDiulang(1), "kadang");
assert.equal(tehKopiDiulang(0), null);
assert.equal(tehKopiDiulang(null), null);

console.log("Semua uji logika lulus ✓");
