"use client";

import { useState } from "react";
import type { Answers } from "../../lib/onboarding/answers";
import type { IndustryDef } from "../../lib/onboarding/industries";
import { labelOf, NOTICE_HOURS, PORTAL_CHANNELS } from "../../lib/onboarding/systems";

type Tab = "requests" | "schedule" | "messages";
type Req = { title: string; when: string; status: string; ok?: boolean };

/** A working mock of the customer portal the owner is designing: requests, schedule changes and messages. */
export default function PortalPreview({ a, def }: { a: Answers; def: IndustryDef }) {
  const [tab, setTab] = useState<Tab>("requests");
  const reqOptions = def.portal.requestTypes.filter((r) => a.portalRequests.includes(r.value));
  const firstType = def.scheduling.types.find((t) => a.bookingTypes.includes(t.value)) ?? def.scheduling.types[0];
  const [reqs, setReqs] = useState<Req[]>([
    { title: reqOptions[0]?.label ?? "General request", when: "2 days ago", status: "In progress" },
    { title: reqOptions[1]?.label ?? "Question", when: "Last week", status: "Done", ok: true },
  ]);
  const [newReq, setNewReq] = useState("");
  const [appt, setAppt] = useState({ label: `${firstType?.label ?? "Appointment"} — Thu 10:00 AM`, status: "Confirmed" });
  const [msgs, setMsgs] = useState([{ from: a.businessName || "Your team", text: `Hi! Your ${def.portal.scheduleNoun} is confirmed. Message us here anytime.` }]);
  const [draft, setDraft] = useState("");
  const name = a.brandName || a.businessName || "Your business";
  const style = { "--pp-brand": a.primaryColor, "--pp-accent": a.accentColor } as React.CSSProperties;
  const notice = labelOf(NOTICE_HOURS, a.noticeHours);

  function reschedule() {
    if (a.rescheduleRule === "staff_only") return;
    setAppt({
      label: `${firstType?.label ?? "Appointment"} — Fri 2:30 PM`,
      status: a.rescheduleRule === "self_serve" ? "Rescheduled ✓" : "Change requested — awaiting approval",
    });
  }

  return (
    <div className="portal-preview" style={style} aria-label="Customer portal preview">
      <div className="pp-bar">
        <span>{name} · {def.portal.clientNoun[0].toUpperCase() + def.portal.clientNoun.slice(1)} portal</span>
        <small>Preview — try it</small>
      </div>
      <div className="pp-tabs" role="tablist">
        {(["requests", "schedule", "messages"] as Tab[]).map((t) => (
          <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)}>
            {t === "requests" ? "My requests" : t === "schedule" ? `My ${def.portal.scheduleNoun}s` : "Messages"}
          </button>
        ))}
      </div>
      <div className="pp-body">
        {tab === "requests" && (
          <>
            {reqs.map((r, i) => (
              <div className="pp-row" key={i}>
                <div>{r.title}<small>{r.when}</small></div>
                <span className={`pp-status ${r.ok ? "ok" : "wait"}`}>{r.status}</span>
              </div>
            ))}
            <div className="pp-form">
              <select aria-label="Request type" value={newReq} onChange={(e) => setNewReq(e.target.value)}>
                <option value="">New request…</option>
                {reqOptions.map((r) => <option key={r.value} value={r.label}>{r.label}</option>)}
              </select>
              <button
                type="button"
                className="btn btn-small pp-accent"
                disabled={!newReq}
                onClick={() => { setReqs((x) => [{ title: newReq, when: "Just now", status: "Received" }, ...x]); setNewReq(""); }}
              >
                Send request
              </button>
            </div>
          </>
        )}
        {tab === "schedule" && (
          <>
            <div className="pp-row">
              <div>{appt.label}<small>Reminders by {a.portalChannels.filter((c) => c !== "messages" && c !== "video").map((c) => labelOf(PORTAL_CHANNELS, c).toLowerCase()).join(" & ") || "portal message"}</small></div>
              <span className={`pp-status ${appt.status.startsWith("Change") ? "wait" : "ok"}`}>{appt.status}</span>
            </div>
            {a.rescheduleRule === "staff_only" ? (
              <p className="note">Customers ask your team to change {def.portal.scheduleNoun}s by message.</p>
            ) : (
              <div className="pp-form" style={{ gridTemplateColumns: "1fr 1fr" }}>
                <button type="button" className="btn btn-small pp-accent" onClick={reschedule}>
                  {a.rescheduleRule === "self_serve" ? "Reschedule" : "Request a new time"}
                </button>
                <button type="button" className="btn btn-small btn-ghost" onClick={() => setAppt((x) => ({ ...x, status: "Cancelled" }))}>Cancel</button>
              </div>
            )}
            <p className="note" style={{ marginTop: ".6rem" }}>Changes allowed up to {notice} before the {def.portal.scheduleNoun}.</p>
          </>
        )}
        {tab === "messages" && (
          <>
            {msgs.map((m, i) => (
              <div className="pp-row" key={i}><div><small>{m.from}</small>{m.text}</div></div>
            ))}
            <form className="pp-form" onSubmit={(e) => {
              e.preventDefault();
              if (!draft.trim()) return;
              setMsgs((x) => [...x, { from: "You", text: draft.trim() }, { from: `${name} (AI assistant)`, text: "Thanks — we got it. Someone from the team will reply shortly." }]);
              setDraft("");
            }}>
              <input aria-label="Message" placeholder="Write a message…" value={draft} onChange={(e) => setDraft(e.target.value)} />
              <button type="submit" className="btn btn-small pp-accent">Send</button>
            </form>
          </>
        )}
        <div className="pp-features">
          {def.portal.features.filter((f) => a.portalFeatures.includes(f.value)).map((f) => <span key={f.value}>{f.label}</span>)}
        </div>
      </div>
    </div>
  );
}
