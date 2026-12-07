import type { Metadata } from "next";
import Status from "../../_components/Status";

export const metadata: Metadata = { title: "Your project" };

export default function StatusPage() {
  return <Status />;
}
