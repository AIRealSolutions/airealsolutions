import type { Metadata } from "next";
import CompanyBanner from "./CompanyBanner";
import PinGate from "./PinGate";
import Shell from "./Shell";
import { serif } from "./font";
import { getSettings } from "./lib/api";
import { checkPin, getPin, getPinError } from "./lib/pin";
import styles from "./golf.module.css";

export const metadata: Metadata = {
  title: { default: "Golf Buddy", template: "%s | Golf Buddy" },
  description: "Keep a Wolf scorecard on your phone, add comments on every hole, and share the round with your group.",
};

export default async function GolfLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  // Every page but the front one (/golf) is behind the group PIN (the admin PIN works too) once a group PIN is set.
  const settings = await getSettings();
  let unlocked = true;
  let gateError = "";
  if (settings.pinRequired) {
    const pin = await getPin();
    const result = await checkPin(pin);
    unlocked = Boolean(result.role);
    gateError = (await getPinError()) || (pin ? result.error ?? "" : "");
  }
  return (
    <main className={`${styles.golf} ${serif.variable}`}>
      <Shell gate={unlocked ? null : <PinGate error={gateError} />} banner={<CompanyBanner />}>
        {children}
      </Shell>
    </main>
  );
}
