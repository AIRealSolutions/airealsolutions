import type { Metadata } from "next";
import Wizard from "../_components/Wizard";

export const metadata: Metadata = { title: "Design your yard's system" };

export default function StartPage() {
  return <Wizard />;
}
