import type { Metadata } from "next";
import Wizard from "../_components/Wizard";

export const metadata: Metadata = { title: "Design your system" };

type Props = { searchParams: Promise<{ [key: string]: string | string[] | undefined }> };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function StartPage({ searchParams }: Props) {
  const q = await searchParams;
  const industry = one(q.industry)?.replace(/-/g, "_");
  return <Wizard industry={industry} path={one(q.path)} />;
}
