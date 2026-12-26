import type { Metadata } from "next";
import CompanyBanner from "./CompanyBanner";
import PickGroup from "./PickGroup";
import PinGate from "./PinGate";
import Shell from "./Shell";
import { serif } from "./font";
import { getSettings } from "./lib/api";
import { currentGroup, NO_GROUP } from "./lib/group";
import { checkPin, getPin, getPinError } from "./lib/pin";
import styles from "./golf.module.css";

export const metadata: Metadata = {
  title: { default: "Golf Buddy", template: "%s | Golf Buddy" },
  description: "Keep a Wolf scorecard on your phone, add comments on every hole, and share the round with your group.",
};

export default async function GolfLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  // A group's pages need the group open on this device, and its PIN when it has one (the admin PIN works too).
  // Shared matches and the front page don't: see OPEN in Shell.tsx.
  const settings = await getSettings();
  let gate: React.ReactNode = null;
  if (!settings.group) gate = <PickGroup stale={![NO_GROUP, ""].includes(await currentGroup())} />;
  else if (settings.pinRequired) {
    const pin = await getPin();
    const result = await checkPin(pin);
    if (!result.role) gate = <PinGate error={(await getPinError()) || (pin ? result.error ?? "" : "")} />;
  }
  return (
    <main className={`${styles.golf} ${serif.variable}`}>
      <Shell group={settings.group?.slug ?? null} gate={gate} banner={<CompanyBanner />}>
        {children}
      </Shell>
    </main>
  );
}
