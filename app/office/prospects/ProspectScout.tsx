"use client";

// Prospect Onboarding: snap a photo of a business, let the Prospect Scout fill the form, scan their website,
// let the Opportunity Planner pick products, then save it as a CRM company, contact and deal with an onboarding link.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import styles from "../office.module.css";
import s from "./prospects.module.css";
import { BusinessSelect, ErrorBox } from "../components";
import { useBusinesses } from "../useBusinesses";
import { api } from "../../factory/connections/session";
import { officeInsert, officePatch, officeRest, prettyDateTime } from "../lib/client";
import { INDUSTRIES, startPath, wizardPath } from "../../lib/onboarding/industries";
import type { KnowledgeBase } from "../../lib/onboarding/knowledge";
import type { OpportunityPlan, ProspectRead } from "../../lib/agents/office-agents";
import type { PlaceGuess } from "../../lib/office/prospects";

type Form = {
  business_name: string; contact_name: string; contact_title: string; phone: string; email: string; website: string;
  street: string; city: string; state: string; zip: string; industry: string; services: string[]; notes: string;
  photo_kind: string; photo_summary: string; observations: string[];
};
type Pick = OpportunityPlan["picks"][number] & { name: string; kind: string; monthly_usd: number };
type CatalogItem = { code: string; name: string; kind: string; summary: string; monthly_usd: number };
type Recommend = { industry: string; industry_name: string; catalog_source: string; plan: Omit<OpportunityPlan, "picks"> & { picks: Pick[] }; catalog: CatalogItem[] };
type Chosen = { code: string; name: string; kind: string; monthly_usd: number; why: string };
type Saved = { id: string; deal_id: string | null; contact_id: string | null; company_id: string | null };
type Row = { id: string; business_name: string; city: string | null; state: string | null; industry: string; status: string; monthly_cents: number; photo_kind: string | null; deal_id: string | null; created_at: string };

const BLANK: Form = {
  business_name: "", contact_name: "", contact_title: "", phone: "", email: "", website: "", street: "", city: "", state: "", zip: "",
  industry: "general", services: [], notes: "", photo_kind: "", photo_summary: "", observations: [],
};
const BUSINESS_INDUSTRIES = INDUSTRIES.filter((d) => d.track === "business");
const STATUSES = ["new", "contacted", "onboarding", "won", "lost", "archived"];
const PHOTO_LABEL: Record<string, string> = { storefront: "Storefront", sign: "Sign", business_card: "Business card", vehicle: "Vehicle", flyer: "Flyer", menu_or_price_list: "Menu / prices", screen: "Screen", other: "Photo" };
const usd = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: n % 1 ? 2 : 0 });

/** Shrink a photo to at most `max` pixels on its long side, as JPEG. Phones take 4000px+ photos; the AI needs ~1600. */
async function shrink(file: File, max = 1600): Promise<{ base64: string; mediaType: string; preview: string }> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error("That file couldn't be opened as a photo."));
      i.src = url;
    });
    const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    const preview = canvas.toDataURL("image/jpeg", 0.85);
    return { base64: preview.split(",")[1], mediaType: "image/jpeg", preview };
  } finally {
    URL.revokeObjectURL(url);
  }
}

function locate(): Promise<GeolocationPosition | null> {
  if (!("geolocation" in navigator)) return Promise.resolve(null);
  return new Promise((resolve) => navigator.geolocation.getCurrentPosition(resolve, () => resolve(null), { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }));
}

const cleanSite = (w: string) => w.trim().replace(/\s+/g, "");

export default function ProspectScout() {
  const { businesses, error: bizError } = useBusinesses();
  const [error, setError] = useState("");
  const [sellingFor, setSellingFor] = useState("");
  const [useLocation, setUseLocation] = useState(true);
  const [photo, setPhoto] = useState<string | null>(null);
  const [form, setForm] = useState<Form>(BLANK);
  const [place, setPlace] = useState<PlaceGuess | null>(null);
  const [aiRead, setAiRead] = useState<ProspectRead | null>(null);
  const [knowledge, setKnowledge] = useState<KnowledgeBase | null>(null);
  const [rec, setRec] = useState<Recommend | null>(null);
  const [chosen, setChosen] = useState<Chosen[]>([]);
  const [busy, setBusy] = useState<"" | "reading" | "scanning" | "recommending" | "saving">("");
  const [saved, setSaved] = useState<Saved | null>(null);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [copied, setCopied] = useState("");
  const [manual, setManual] = useState(false);
  const camera = useRef<HTMLInputElement>(null);
  const library = useRef<HTMLInputElement>(null);

  // Sell as AI Real Solutions by default.
  useEffect(() => {
    if (!sellingFor && businesses.length) setSellingFor((businesses.find((b) => b.relationship === "parent") ?? businesses[0]).id);
  }, [businesses, sellingFor]);

  const loadRows = useCallback(async () => {
    try {
      setRows(await officeRest<Row[]>("office_prospects?select=id,business_name,city,state,industry,status,monthly_cents,photo_kind,deal_id,created_at&order=created_at.desc&limit=50"));
    } catch (e) {
      setRows([]);
      const m = e instanceof Error ? e.message : "";
      if (/office_prospects/.test(m)) setError("Run docs/office-prospects.sql in Supabase to save prospects. Reading photos and scanning sites already work.");
    }
  }, []);
  useEffect(() => { void loadRows(); }, [loadRows]);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));
  const monthly = useMemo(() => chosen.reduce((t, c) => t + c.monthly_usd, 0), [chosen]);

  function reset() {
    setManual(false); setPhoto(null); setForm(BLANK); setPlace(null); setAiRead(null); setKnowledge(null); setRec(null); setChosen([]); setSaved(null); setError("");
  }

  async function recommend(f: Form, k: KnowledgeBase | null) {
    if (!f.business_name.trim() && !f.photo_summary) return;
    setBusy("recommending");
    try {
      const r = await api<Recommend>("/api/office/prospects/recommend", { method: "POST", body: JSON.stringify({ prospect: f, knowledge: k }) });
      setRec(r);
      setChosen(r.plan.picks.filter((p) => p.priority <= 2).map(({ code, name, kind, monthly_usd, why }) => ({ code, name, kind, monthly_usd, why })));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not pick products.");
    } finally {
      setBusy("");
    }
  }

  async function scan(f: Form = form, auto = false) {
    const site = cleanSite(f.website);
    if (!site) return setError("Enter the website address to scan.");
    setBusy("scanning"); setError("");
    try {
      const { knowledge: k } = await api<{ knowledge: KnowledgeBase }>("/api/office/prospects/scan", { method: "POST", body: JSON.stringify({ website: site }) });
      setKnowledge(k);
      // Fill only blanks from what the site says; the photo and the owner's edits win.
      const b = k.business;
      const next: Form = {
        ...f,
        business_name: f.business_name || b.name, phone: f.phone || b.phone, email: f.email || b.email,
        street: f.street || b.street, city: f.city || b.city, state: f.state || b.state, zip: f.zip || b.zip,
        industry: f.industry === "general" && k.industry.code !== "general" && k.industry.confidence !== "low" ? k.industry.code : f.industry,
        services: f.services.length ? f.services : k.services.slice(0, 10),
      };
      setForm(next);
      if (!auto || k.sources.some((x) => x.status === "read")) await recommend(next, k);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not scan that website.");
    } finally {
      setBusy((v) => (v === "scanning" ? "" : v));
    }
  }

  async function onPhoto(file: File | undefined) {
    if (!file) return;
    reset();
    setBusy("reading");
    try {
      const [img, pos] = await Promise.all([shrink(file), useLocation ? locate() : Promise.resolve(null)]);
      setPhoto(img.preview);
      const body = { image: img.base64, mediaType: img.mediaType, ...(pos ? { lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy } : {}) };
      const r = await api<{ prospect: ProspectRead | null; place: PlaceGuess | null; ai: boolean; error?: string }>("/api/office/prospects/read", { method: "POST", body: JSON.stringify(body) });
      setPlace(r.place);
      const a = r.place?.address;
      if (!r.prospect) {
        setForm((f) => ({ ...f, street: a?.street ?? "", city: a?.city ?? "", state: a?.state ?? "", zip: a?.zip ?? "" }));
        if (r.error) setError(r.error);
        return;
      }
      const p = r.prospect;
      setAiRead(p);
      if (!p.is_business) setError("The AI didn't see a business in that photo. Fill the form by hand or try another photo.");
      const next: Form = {
        business_name: p.business_name, contact_name: p.contact_name, contact_title: p.contact_title, phone: p.phone, email: p.email, website: p.website,
        street: p.street || a?.street || "", city: p.city || a?.city || "", state: p.state || a?.state || "", zip: p.zip || a?.zip || "",
        industry: p.industry || "general", services: p.services, notes: "", photo_kind: p.photo_kind, photo_summary: p.photo_summary, observations: p.observations,
      };
      setForm(next);
      setBusy("");
      // A website on the photo: scan it straight away (it also picks products). Otherwise pick products from the photo.
      if (p.is_business && cleanSite(p.website)) await scan(next, true);
      else if (p.is_business) await recommend(next, null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not read that photo.");
    } finally {
      setBusy("");
      if (camera.current) camera.current.value = "";
      if (library.current) library.current.value = "";
    }
  }

  function usePlace(p: PlaceGuess["nearby"][number]) {
    setForm((f) => ({
      ...f,
      business_name: f.business_name || p.name,
      phone: f.phone || p.phone,
      website: f.website || p.website,
      street: p.street || f.street,
    }));
  }

  function toggle(item: Chosen) {
    setChosen((c) => (c.some((x) => x.code === item.code) ? c.filter((x) => x.code !== item.code) : [...c, item]));
  }

  async function save() {
    if (!form.business_name.trim()) return setError("Enter the business name.");
    setBusy("saving"); setError("");
    try {
      const name = form.business_name.trim();
      const site = cleanSite(form.website) || null;
      const address = [form.street, form.city, [form.state, form.zip].filter(Boolean).join(" ")].filter(Boolean).join(", ");
      const summary = [
        rec?.plan.summary,
        form.photo_summary && `Photo: ${form.photo_summary}`,
        address && `Address: ${address}`,
        form.observations.length ? `Noticed: ${form.observations.join("; ")}` : "",
        knowledge?.issues.length ? `Website gaps: ${knowledge.issues.join("; ")}` : "",
        chosen.length ? `Products: ${chosen.map((c) => `${c.name} (${usd(c.monthly_usd)}/mo)`).join(", ")}` : "",
        rec?.plan.custom.length ? `Custom builds: ${rec.plan.custom.map((c) => c.name).join(", ")}` : "",
        form.notes,
      ].filter(Boolean).join("\n");

      // Company: reuse one with the same name.
      const existing = await officeRest<{ id: string }[]>(`office_companies?name=ilike.${encodeURIComponent(name.replace(/[%_*,()]/g, ""))}&select=id&limit=1`);
      const companyId = existing[0]?.id ?? (await officeInsert<{ id: string }>("office_companies", { name, website: site, phone: form.phone.trim() || null, notes: address || null })).id;

      // Contact: only when we have a person (reuse one with the same email).
      let contactId: string | null = null;
      if (form.contact_name.trim()) {
        const email = form.email.trim().toLowerCase() || null;
        const same = email ? await officeRest<{ id: string }[]>(`office_contacts?email=eq.${encodeURIComponent(email)}&select=id&limit=1`) : [];
        contactId = same[0]?.id ?? (await officeInsert<{ id: string }>("office_contacts", {
          name: form.contact_name.trim(), title: form.contact_title.trim() || null, email, phone: form.phone.trim() || null, company_id: companyId, source: "prospect-scout",
        })).id;
        if (sellingFor) await officeRest("office_contact_businesses", { method: "POST", headers: { Prefer: "resolution=ignore-duplicates,return=minimal" }, body: JSON.stringify({ contact_id: contactId, business_id: sellingFor, role: "prospect" }) });
      }

      // Deal in the selling business's pipeline (first stage).
      const pipes = await officeRest<{ id: string; business_id: string | null; stages: { key: string }[] }[]>("office_pipelines?select=id,business_id,stages&order=sort_order.asc");
      const pipe = pipes.find((p) => p.business_id === sellingFor) ?? pipes[0];
      let dealId: string | null = null;
      if (pipe) {
        const deal = await officeInsert<{ id: string }>("office_deals", {
          pipeline_id: pipe.id, business_id: sellingFor || null, title: `${name}${chosen.length ? ` — ${chosen[0].name}` : " — onboarding"}`,
          contact_id: contactId, company_id: companyId, stage: pipe.stages[0].key,
          value_cents: Math.round(monthly * 12 * 100), recurring_cents: Math.round(monthly * 100),
          next_step: rec?.plan.next_step?.slice(0, 300) || "Send their onboarding link", source: "prospect-scout",
        });
        dealId = deal.id;
        await officeInsert("office_activities", { deal_id: dealId, company_id: companyId, contact_id: contactId, kind: "note", subject: "Scouted in person", body: summary || null });
      }

      const row = await officeInsert<{ id: string }>("office_prospects", {
        business_id: sellingFor || null, business_name: name, contact_name: form.contact_name.trim() || null, contact_title: form.contact_title.trim() || null,
        phone: form.phone.trim() || null, email: form.email.trim() || null, website: site, street: form.street.trim() || null, city: form.city.trim() || null,
        state: form.state.trim() || null, zip: form.zip.trim() || null, industry: form.industry, services: form.services, notes: form.notes.trim() || null,
        photo_kind: form.photo_kind || null, photo_summary: form.photo_summary || null, observations: form.observations,
        lat: place?.lat ?? null, lng: place?.lng ?? null, place, knowledge, plan: rec?.plan ?? null, products: chosen,
        monthly_cents: Math.round(monthly * 100), company_id: companyId, contact_id: contactId, deal_id: dealId,
      });
      setSaved({ id: row.id, deal_id: dealId, contact_id: contactId, company_id: companyId });
      await loadRows();
    } catch (e) {
      const m = e instanceof Error ? e.message : "Could not save.";
      setError(/office_prospects/.test(m) ? "The CRM records were made, but the prospect list needs docs/office-prospects.sql run in Supabase." : m);
    } finally {
      setBusy("");
    }
  }

  async function copy(label: string, text: string) {
    try { await navigator.clipboard.writeText(text); setCopied(label); setTimeout(() => setCopied(""), 1800); } catch { setError("Copy isn't allowed here; select the text instead."); }
  }

  async function setStatus(id: string, status: string) {
    try { await officePatch("office_prospects", `id=eq.${id}`, { status }); setRows((r) => r?.map((x) => (x.id === id ? { ...x, status } : x)) ?? r); }
    catch (e) { setError(e instanceof Error ? e.message : "Could not update."); }
  }

  const origin = typeof window === "undefined" ? "" : window.location.origin;
  const onboardingLink = `${origin}${startPath(form.industry)}`;
  const working = busy !== "";
  const hasForm = Boolean(manual || photo || form.business_name || aiRead);
  const otherItems = (rec?.catalog ?? []).filter((c) => !rec?.plan.picks.some((p) => p.code === c.code));

  return (
    <>
      <ErrorBox message={error || bizError} />

      {/* 1. Snap */}
      <section className={`${styles.card} ${s.snap}`}>
        <div className={s.snapRow}>
          <div className={s.snapButtons}>
            <button type="button" className={`button button-primary ${s.big}`} disabled={working} onClick={() => camera.current?.click()}>📷 Snap a photo</button>
            <button type="button" className="button button-secondary" disabled={working} onClick={() => library.current?.click()}>Choose a photo</button>
            <button type="button" className={styles.linkButton} disabled={working} onClick={() => { reset(); setManual(true); setTimeout(() => document.getElementById("ps-name")?.focus(), 0); }}>…or type it in</button>
            <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={(e) => onPhoto(e.target.files?.[0])} />
            <input ref={library} type="file" accept="image/*" hidden onChange={(e) => onPhoto(e.target.files?.[0])} />
          </div>
          <div className={s.snapOptions}>
            <BusinessSelect businesses={businesses} value={sellingFor} onChange={setSellingFor} allowNone={false} label="Selling for" />
            <label className={s.check}><input type="checkbox" checked={useLocation} onChange={(e) => setUseLocation(e.target.checked)} /> Use my location to find the address</label>
          </div>
        </div>
        <p className={styles.muted}>Storefronts, signs, business cards, truck wraps and flyers all work. The AI fills the form; you check it before anything is saved.</p>
        {busy === "reading" && <p className={s.working}>Reading the photo{useLocation ? " and finding where you are" : ""}…</p>}
      </section>

      {(hasForm || busy === "reading") && (
        <div className={s.grid}>
          {/* 2. The form */}
          <section className={styles.card}>
            <div className={styles.cardHead}>
              <h2>Prospect</h2>
              {aiRead && <span className={styles.pill}>{PHOTO_LABEL[aiRead.photo_kind] ?? "Photo"} · AI {aiRead.confidence}</span>}
            </div>
            {photo && <img src={photo} alt="The photo you took" className={s.photo} />}
            {form.photo_summary && <p>{form.photo_summary}</p>}
            {form.observations.length > 0 && (
              <ul className={s.chips}>{form.observations.map((o) => <li key={o}>{o}</li>)}</ul>
            )}
            <div className={styles.formGrid}>
              <label className={styles.field}>Business name<input id="ps-name" value={form.business_name} onChange={(e) => set("business_name", e.target.value)} required /></label>
              <label className={styles.field}>Industry
                <select value={form.industry} onChange={(e) => set("industry", e.target.value)}>
                  {BUSINESS_INDUSTRIES.map((d) => <option key={d.code} value={d.code}>{d.name}</option>)}
                </select>
              </label>
              <label className={styles.field}>Contact name<input value={form.contact_name} onChange={(e) => set("contact_name", e.target.value)} /></label>
              <label className={styles.field}>Title<input value={form.contact_title} onChange={(e) => set("contact_title", e.target.value)} placeholder="Owner" /></label>
              <label className={styles.field}>Phone<input type="tel" value={form.phone} onChange={(e) => set("phone", e.target.value)} /></label>
              <label className={styles.field}>Email<input type="email" value={form.email} onChange={(e) => set("email", e.target.value)} /></label>
              <label className={`${styles.field} ${s.wide}`}>Website
                <span className={s.inline}>
                  <input value={form.website} onChange={(e) => set("website", e.target.value)} placeholder="example.com" />
                  <button type="button" className="button button-secondary" disabled={working || !cleanSite(form.website)} onClick={() => scan()}>{busy === "scanning" ? "Scanning…" : knowledge ? "Re-scan" : "Scan website"}</button>
                </span>
              </label>
              <label className={`${styles.field} ${s.wide}`}>Street<input value={form.street} onChange={(e) => set("street", e.target.value)} /></label>
              <label className={styles.field}>City<input value={form.city} onChange={(e) => set("city", e.target.value)} /></label>
              <span className={s.pair}>
                <label className={styles.field}>State<input value={form.state} onChange={(e) => set("state", e.target.value.toUpperCase().slice(0, 2))} /></label>
                <label className={styles.field}>ZIP<input inputMode="numeric" value={form.zip} onChange={(e) => set("zip", e.target.value)} /></label>
              </span>
              <label className={`${styles.field} ${s.wide}`}>Services<input value={form.services.join(", ")} onChange={(e) => set("services", e.target.value.split(",").map((x) => x.trim()).filter(Boolean))} placeholder="Haircuts, beard trims" /></label>
              <label className={`${styles.field} ${s.wide}`}>Notes<textarea rows={3} value={form.notes} onChange={(e) => set("notes", e.target.value)} placeholder="Who you spoke with, what they said, when to follow up" /></label>
            </div>

            {place && (
              <div className={s.place}>
                <strong>📍 Where you took it</strong>
                <small>{place.address?.display || `${place.lat.toFixed(5)}, ${place.lng.toFixed(5)}`}{place.accuracy_m ? ` (±${place.accuracy_m} m)` : ""}</small>
                {place.nearby.length > 0 && (
                  <>
                    <small>Businesses within ~80 m — tap one to fill blanks:</small>
                    <div className={s.nearby}>
                      {place.nearby.map((p) => (
                        <button type="button" key={p.name} onClick={() => usePlace(p)} title={[p.kind, p.street, p.phone, p.website].filter(Boolean).join(" · ")}>
                          {p.name} <small>{p.kind}{p.distance_m ? ` · ${p.distance_m} m` : ""}</small>
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}
          </section>

          {/* 3. Website scan + products */}
          <div className={s.side}>
            {(knowledge || busy === "scanning") && (
              <section className={styles.card}>
                <h2>Website scan</h2>
                {busy === "scanning" && <p className={s.working}>Reading their website and social pages…</p>}
                {knowledge && (
                  <>
                    <ul className={s.sources}>
                      {knowledge.sources.map((x) => <li key={x.url || x.kind}><span className={`${s.dot} ${s[`dot_${x.status}`]}`} />{x.kind}{x.url ? `: ${x.url.replace(/^https?:\/\//, "").slice(0, 48)}` : ""}<small>{x.note}</small></li>)}
                    </ul>
                    {knowledge.issues.length > 0 && (<><h3>Gaps to fix</h3><ul className={styles.list}>{knowledge.issues.map((i) => <li key={i}>{i}</li>)}</ul></>)}
                    {knowledge.tools_detected.length > 0 && <p><strong>Already uses:</strong> {knowledge.tools_detected.join(", ")}</p>}
                    {knowledge.social.length > 0 && <p><strong>Social:</strong> {knowledge.social.map((x) => x.network).join(", ")}</p>}
                    {knowledge.business.hours && <p><strong>Hours:</strong> {knowledge.business.hours}</p>}
                    <p className={styles.muted}><small>{knowledge.services.length} services, {knowledge.faqs.length} FAQs, {knowledge.testimonials.length} testimonials found · read by {knowledge.method === "ai" ? "AI" : "rules"}</small></p>
                  </>
                )}
              </section>
            )}

            <section className={styles.card}>
              <div className={styles.cardHead}>
                <h2>Products to offer</h2>
                <button type="button" className={styles.linkButton} disabled={working || !form.business_name.trim()} onClick={() => recommend(form, knowledge)}>{rec ? "Re-pick" : "Pick with AI"}</button>
              </div>
              {busy === "recommending" && <p className={s.working}>Matching them to the {BUSINESS_INDUSTRIES.find((d) => d.code === form.industry)?.name ?? ""} catalog…</p>}
              {!rec && busy !== "recommending" && <p>Products come from the Factory catalog for their industry. Fill in the business name, then pick with AI.</p>}
              {rec && (
                <>
                  <p>{rec.plan.summary}</p>
                  {rec.plan.pains.length > 0 && <ul className={styles.list}>{rec.plan.pains.map((p) => <li key={p}>{p}</li>)}</ul>}
                  <ul className={s.picks}>
                    {rec.plan.picks.map((p) => (
                      <li key={p.code}>
                        <label>
                          <input type="checkbox" checked={chosen.some((c) => c.code === p.code)} onChange={() => toggle(p)} />
                          <span><strong>{p.name}</strong> <em className={s[`prio${p.priority}`]}>{p.priority === 1 ? "lead with" : p.priority === 2 ? "add-on" : "later"}</em><small>{p.why}</small></span>
                          <b>{p.monthly_usd ? `${usd(p.monthly_usd)}/mo` : "included"}</b>
                        </label>
                      </li>
                    ))}
                  </ul>
                  {otherItems.length > 0 && (
                    <label className={styles.field}>Add another product
                      <select value="" onChange={(e) => { const c = otherItems.find((x) => x.code === e.target.value); if (c) toggle({ ...c, why: "Added by you" }); }}>
                        <option value="">Choose…</option>
                        {otherItems.map((c) => <option key={c.code} value={c.code} disabled={chosen.some((x) => x.code === c.code)}>{c.name} — {c.monthly_usd ? `${usd(c.monthly_usd)}/mo` : "included"}</option>)}
                      </select>
                    </label>
                  )}
                  {chosen.filter((c) => !rec.plan.picks.some((p) => p.code === c.code)).map((c) => (
                    <p key={c.code} className={s.extra}>+ {c.name} ({usd(c.monthly_usd)}/mo) <button type="button" className={styles.linkButton} onClick={() => toggle(c)}>remove</button></p>
                  ))}
                  {rec.plan.custom.length > 0 && (
                    <div className={s.custom}>
                      <h3>Custom builds to quote</h3>
                      <ul className={styles.list}>{rec.plan.custom.map((c) => <li key={c.name}><strong>{c.name}</strong>{c.est_monthly_usd ? ` (~${usd(c.est_monthly_usd)}/mo)` : ""}: {c.why}</li>)}</ul>
                    </div>
                  )}
                  <p className={s.total}>Selected: <strong>{usd(monthly)}/month</strong> · {usd(monthly * 12)} first year</p>
                  {rec.plan.pitch && (
                    <div className={s.pitch}>
                      <small>Opening line</small>
                      <p>{rec.plan.pitch}</p>
                      <button type="button" className={styles.linkButton} onClick={() => copy("pitch", rec.plan.pitch)}>{copied === "pitch" ? "Copied ✓" : "Copy"}</button>
                    </div>
                  )}
                  {rec.plan.next_step && <p><strong>Next step:</strong> {rec.plan.next_step}</p>}
                  {rec.catalog_source === "built-in" && <p className={styles.muted}><small>Standard prices (the live catalog couldn&apos;t be reached).</small></p>}
                </>
              )}
            </section>

            {/* 4. Save + onboarding */}
            <section className={styles.card}>
              <h2>Onboard them</h2>
              {!saved ? (
                <>
                  <p>Saving creates the company{form.contact_name.trim() ? ", the contact" : ""} and a deal in the CRM with the products above, and keeps this scout on the list below.</p>
                  <div className={styles.rowEnd}>
                    <button type="button" className={styles.linkButton} disabled={working} onClick={reset}>Start over</button>
                    <button type="button" className="button button-primary" disabled={working || !form.business_name.trim()} onClick={save}>{busy === "saving" ? "Saving…" : "Save to CRM"}</button>
                  </div>
                </>
              ) : (
                <>
                  <p>✅ Saved. {saved.deal_id ? "The deal is in the pipeline's first stage." : ""}</p>
                  <div className={s.links}>
                    {saved.deal_id && <a className="button button-secondary" href={`/office/crm/deals/${saved.deal_id}`}>Open the deal</a>}
                    {saved.contact_id && <a className="button button-secondary" href={`/office/crm/contacts/${saved.contact_id}`}>Open the contact</a>}
                    <button type="button" className="button button-primary" onClick={reset}>Scout the next one</button>
                  </div>
                </>
              )}
              <div className={s.pitch}>
                <small>Their onboarding link ({BUSINESS_INDUSTRIES.find((d) => d.code === form.industry)?.name})</small>
                <p className={s.mono}>{onboardingLink}</p>
                <span className={s.links}>
                  <button type="button" className={styles.linkButton} onClick={() => copy("link", onboardingLink)}>{copied === "link" ? "Copied ✓" : "Copy link"}</button>
                  {form.phone && <a className={styles.linkButton} href={`sms:${form.phone.replace(/[^\d+]/g, "")}?&body=${encodeURIComponent(`${rec?.plan.pitch ? rec.plan.pitch + " " : ""}${onboardingLink}`)}`}>Text it</a>}
                  {form.email && <a className={styles.linkButton} href={`mailto:${form.email}?subject=${encodeURIComponent(`Ideas for ${form.business_name}`)}&body=${encodeURIComponent(`${rec?.plan.pitch ?? ""}\n\nYou can see what we'd build for you here: ${onboardingLink}`)}`}>Email it</a>}
                  <a className={styles.linkButton} href={wizardPath(form.industry)} target="_blank" rel="noopener">Start it with them now</a>
                </span>
              </div>
            </section>
          </div>
        </div>
      )}

      {/* 5. Recent scouts */}
      <h2 className={styles.sectionTitle}>Scouted prospects</h2>
      <div className={`${styles.card} ${styles.tableWrap}`}>
        {rows === null ? <p>Loading…</p> : rows.length === 0 ? <p>No prospects yet. Snap your first one above.</p> : (
          <table className={styles.table}>
            <thead><tr><th>When</th><th>Business</th><th>Industry</th><th>Products</th><th>Status</th><th /></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td>{prettyDateTime(r.created_at)}</td>
                  <td><strong>{r.business_name}</strong><br /><small className={styles.muted}>{[r.city, r.state].filter(Boolean).join(", ")}{r.photo_kind ? ` · ${PHOTO_LABEL[r.photo_kind] ?? r.photo_kind}` : ""}</small></td>
                  <td>{BUSINESS_INDUSTRIES.find((d) => d.code === r.industry)?.name ?? r.industry}</td>
                  <td>{r.monthly_cents ? `${usd(r.monthly_cents / 100)}/mo` : "—"}</td>
                  <td><select value={r.status} onChange={(e) => setStatus(r.id, e.target.value)}>{STATUSES.map((x) => <option key={x}>{x}</option>)}</select></td>
                  <td>{r.deal_id && <a className={styles.linkButton} href={`/office/crm/deals/${r.deal_id}`}>Deal →</a>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
