"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import styles from "./office.module.css";
import { moduleForPath, moduleRoles, OFFICE_GROUPS, OFFICE_MODULES } from "./lib/modules";
import { officeRole, SESSION_KEY, signedInEmail, type OfficeRole } from "./lib/client";
import { OfficeRoleContext } from "./useOfficeRole";
import { factoryToken } from "../factory/connections/session";

type Gate = "checking" | "ok" | "denied" | "error";
const ROLE_LABEL: Record<OfficeRole, string> = { owner: "Owner", assistant: "Assistant", cpa: "CPA" };

/**
 * Admin gate + side navigation for every /office page.
 * The gate is for the screen only; the database's row-level security is what actually protects the data.
 */
export default function OfficeShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() || "/office";
  const [gate, setGate] = useState<Gate>("checking");
  const [email, setEmail] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [role, setRole] = useState<OfficeRole>("owner");
  // Open compartments: the one you're in, plus any you open yourself.
  const [open, setOpen] = useState<Set<string>>(() => new Set([moduleForPath(pathname)?.group ?? ""]));

  useEffect(() => {
    void (async () => {
      const token = await factoryToken();
      if (!token) {
        window.location.assign(`/login?next=${encodeURIComponent(pathname)}`);
        return;
      }
      setEmail(signedInEmail());
      try {
        const r = await officeRole();
        if (!r) { setGate("denied"); return; }
        setRole(r);
        // A CPA works in the books; their home is Accounting.
        if (r === "cpa" && pathname === "/office") { window.location.replace("/office/accounting"); return; }
        setGate("ok");
      } catch (e) {
        setError(e instanceof Error ? e.message : "Could not check your access.");
        setGate("error");
      }
    })();
    // Run once on first load; navigation inside the Office keeps the same shell.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // On phones the menu is one sideways-scrolling row: bring the current section into view.
  // The service worker shows phone notifications and lets the Office install as an app.
  useEffect(() => {
    if (gate === "ok" && "serviceWorker" in navigator) navigator.serviceWorker.register("/office-sw.js", { scope: "/office" }).catch(() => undefined);
  }, [gate]);

  // Arriving in a department opens its compartment.
  useEffect(() => {
    const g = moduleForPath(pathname)?.group;
    if (g) setOpen((o) => (o.has(g) ? o : new Set([...o, g])));
  }, [pathname]);

  useEffect(() => {
    if (gate === "ok") document.querySelector('[aria-label="Office sections"] [data-current], [aria-label="Office sections"] > [aria-current="page"]')?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [gate, pathname]);

  function signOut() {
    localStorage.removeItem(SESSION_KEY);
    window.location.assign("/login");
  }

  if (gate !== "ok") {
    return (
      <div className={styles.gate}>
        {gate === "checking" && <p>Opening the Office…</p>}
        {gate === "denied" && (
          <>
            <h1>No Office access for this account</h1>
            <p>{email ? `${email} is signed in but isn't on the AI Real Solutions team.` : "This account isn't on the team."} If you were invited, sign in with the email address the invitation went to.</p>
            <a className="button button-primary" href="/factory/dashboard">Go to My Factory</a>
          </>
        )}
        {gate === "error" && (
          <>
            <h1>Could not open the Office</h1>
            <p>{error}</p>
            <button className="button button-primary" onClick={() => window.location.reload()}>Try again</button>
          </>
        )}
      </div>
    );
  }

  const allowed = (slug: string) => { const m = OFFICE_MODULES.find((x) => x.slug === slug); return !m || moduleRoles(m).includes(role); };
  const here = moduleForPath(pathname);
  const isActive = (slug: string) => {
    const href = slug ? `/office/${slug}` : "/office";
    return slug ? pathname === href || pathname.startsWith(`${href}/`) : pathname === "/office";
  };
  const compartments = OFFICE_GROUPS.map((g) => ({ ...g, pages: OFFICE_MODULES.filter((m) => m.group === g.key && allowed(m.slug)) })).filter((g) => g.pages.length);
  const tabs = here?.group && here.group !== "Dashboard" ? compartments.find((c) => c.key === here.group) : undefined;
  const toggle = (key: string) => setOpen((o) => { const n = new Set(o); if (n.has(key)) n.delete(key); else n.add(key); return n; });

  return (
    <div className={styles.shell}>
      <aside className={styles.sidebar}>
        <a className={styles.brand} href="/office">
          <span className="brand-mark"><img src="/brand/lightbulb-ai.svg" alt="AI" width="64" height="64" /></span>
          <span>
            <strong>The Office</strong>
            <small>AI Real Solutions LLC</small>
          </span>
        </a>
        {/* A div, not <nav>: globals.css hides header <nav> links on small screens.
            Each department is a compartment: one row in the menu, opened to show its pages. */}
        <div className={styles.nav} role="navigation" aria-label="Office sections">
          {compartments.map(({ key, label, pages }) => {
            if (!label) {
              const m = pages[0];
              return (
                <a key={key} href="/office" className={`${styles.compRow} ${isActive("") ? styles.navActive : ""}`} aria-current={isActive("") ? "page" : undefined}>
                  <span>{m.label}</span>
                </a>
              );
            }
            const current = key === here?.group;
            const isOpen = open.has(key);
            if (pages.length === 1) {
              const m = pages[0];
              return (
                <a key={key} href={`/office/${m.slug}`} className={`${styles.compRow} ${current ? styles.navActive : ""}`} aria-current={current ? "page" : undefined}>
                  <span>{label}</span>
                </a>
              );
            }
            return (
              <div key={key} className={`${styles.comp} ${current ? styles.compCurrent : ""}`}>
                <div className={styles.compHead}>
                  <a href={`/office/${pages[0].slug}`} className={styles.compRow} data-current={current || undefined}>
                    <span>{label}</span>
                  </a>
                  <button type="button" className={styles.compToggle} aria-expanded={isOpen} aria-label={`${isOpen ? "Close" : "Open"} ${label}`} onClick={() => toggle(key)}>
                    <small>{pages.length}</small>{isOpen ? "▾" : "▸"}
                  </button>
                </div>
                {isOpen && (
                  <div className={styles.compPages}>
                    {pages.map((m) => (
                      <a key={m.slug} href={`/office/${m.slug}`} className={isActive(m.slug) ? styles.navActive : undefined} aria-current={isActive(m.slug) ? "page" : undefined}>
                        <span>{m.label}</span>
                        {!m.ready && <small>P{m.phase}</small>}
                      </a>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
        <div className={styles.sideFooter}>
          {role === "owner" && <a href="/factory/dashboard">Open the Factory →</a>}
          <small>{email}{role !== "owner" && ` · ${ROLE_LABEL[role]}`}</small>
          <button type="button" onClick={signOut}>Sign out</button>
        </div>
      </aside>
      <div className={styles.content}>
        <OfficeRoleContext.Provider value={role}>
          {here && !moduleRoles(here).includes(role) ? (
            <section className={styles.page}>
              <header className={styles.pageHeader}><h1>{here.label}</h1><p>This part of the Office isn&apos;t open to the {ROLE_LABEL[role]} role. Ask the owner if you need it.</p></header>
            </section>
          ) : (
            <>
              {tabs && tabs.pages.length > 1 && (
                <div className={styles.compTabs} role="navigation" aria-label={`${tabs.label} pages`}>
                  <span>{tabs.label}</span>
                  {tabs.pages.map((m) => (
                    <a key={m.slug} href={`/office/${m.slug}`} className={isActive(m.slug) ? styles.compTabActive : undefined} aria-current={isActive(m.slug) ? "page" : undefined}>{m.label}</a>
                  ))}
                </div>
              )}
              {role === "cpa" && <div className={styles.readOnlyBar} role="note">Read-only CPA access: you can view and export, but not change the books.</div>}
              {children}
            </>
          )}
        </OfficeRoleContext.Provider>
      </div>
    </div>
  );
}
