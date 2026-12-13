import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { siswiLogin } from "@/lib/siswi";
import { FormSkrining } from "./form";

export const metadata: Metadata = { title: "Skrining" };

/** Skrining diisi sekali saja (tidak ada pelacakan berulang). */
export default async function HalamanSkrining() {
  const s = await siswiLogin();
  if (s.mulai_tanggal) redirect("/kalender");
  if (!s.jumlah_kontak) redirect("/mulai/kontak");
  return <FormSkrining />;
}
