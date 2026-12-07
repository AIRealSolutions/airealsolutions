// POST /api/recycling/checkout { project: "<project id>" } with the Factory session as `Authorization: Bearer <jwt>`.
// Creates (or reuses) the YardBoost invoice for the project's current plan and returns the /pay link (Stripe Checkout).
// When the invoice is paid, the database trigger factory_vertical_invoice_paid unlocks the build.
import type { Catalog } from "../../../lib/recycling/catalog";
import { checkoutQuote } from "../../../lib/recycling/checkout";
import { HttpError, errorResponse, readJson, requireUser, userRest } from "../../../lib/integrations/server";
import { asService } from "../../../lib/office/server";

type Status = {
  project_id: string; name: string; slug: string; vertical: string | null; packages: string[] | null; launch_status?: string | null;
};
type Invoice = { id: string; status: string; total_cents: number; paid_cents: number; public_token: string };

const UUID = /^[0-9a-f-]{36}$/i;
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date());

export async function POST(request: Request) {
  try {
    const user = await requireUser(request);
    const body = await readJson<{ project?: string }>(request);
    if (!body.project || !UUID.test(body.project)) throw new HttpError(400, "project is required.");

    // Membership check and current plan, as the signed-in user.
    const st = await userRest<Status>(user, "rpc/factory_vertical_project_status", { method: "POST", body: JSON.stringify({ p_project: body.project }) });
    if (!st?.vertical || !st.packages?.length) throw new HttpError(400, "This project wasn't created through industry onboarding.");
    if (st.launch_status === undefined) throw new HttpError(503, "Online checkout is being switched on. Please try again shortly.");
    if (st.launch_status === "paid" || st.launch_status === "building" || st.launch_status === "live") {
      throw new HttpError(409, "This project is already paid. Add-on changes are billed with your monthly plan.");
    }

    const rest = asService();
    const catalog = await rest<Catalog | null>("rpc/factory_vertical_catalog", { method: "POST", body: JSON.stringify({ p_vertical: st.vertical }) });
    if (!catalog?.vertical) throw new HttpError(500, "Catalog not found.");
    const quote = checkoutQuote(catalog, st.packages, st.name);
    if (quote.total_cents <= 0) throw new HttpError(400, "Nothing to pay for yet.");

    const biz = (await rest<{ id: string; entity_id: string }[]>("office_businesses?slug=eq.yardboost&select=id,entity_id&limit=1"))[0];
    if (!biz) throw new HttpError(500, "YardBoost billing is not set up (office business 'yardboost').");

    // Reuse an open invoice for the same amount; void an unpaid one whose plan changed.
    const vp = (await rest<{ invoice_id: string | null }[]>(`factory_vertical_projects?project_id=eq.${st.project_id}&select=invoice_id&limit=1`))[0];
    if (vp?.invoice_id) {
      const old = (await rest<Invoice[]>(`bill_invoices?id=eq.${vp.invoice_id}&select=id,status,total_cents,paid_cents,public_token&limit=1`))[0];
      if (old && old.status !== "void" && old.status !== "paid") {
        if (old.total_cents === quote.total_cents || old.paid_cents > 0) {
          return Response.json({ pay_url: `/pay/${old.public_token}`, total_cents: old.total_cents, reused: true });
        }
        await rest(`bill_invoices?id=eq.${old.id}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ status: "void", voided_at: new Date().toISOString() }) });
      }
    }

    // Customer: one per email under YardBoost.
    const email = user.email?.toLowerCase() ?? null;
    let customer = email
      ? (await rest<{ id: string }[]>(`bill_customers?entity_id=eq.${biz.entity_id}&business_id=eq.${biz.id}&email=eq.${encodeURIComponent(email)}&select=id&limit=1`))[0]
      : undefined;
    if (!customer) {
      customer = (await rest<{ id: string }[]>("bill_customers", {
        method: "POST",
        headers: { Prefer: "return=representation" },
        body: JSON.stringify({ entity_id: biz.entity_id, business_id: biz.id, name: st.name, email, notes: `YardBoost project ${st.slug}` }),
      }))[0];
    }

    const projectUrl = `https://airealsolutions.com/recycling/start/status?project=${st.project_id}`;
    const inv = (await rest<Invoice[]>("bill_invoices", {
      method: "POST",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify({
        entity_id: biz.entity_id, customer_id: customer.id, business_id: biz.id, kind: "invoice", status: "sent",
        issue_date: today(), due_date: today(), sent_at: new Date().toISOString(),
        memo: `YardBoost launch for ${st.name}. Development starts when this invoice is paid; monthly billing begins at launch. Your project: ${projectUrl}`,
      }),
    }))[0];
    await rest("bill_invoice_lines", {
      method: "POST",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify(quote.lines.map((l, i) => ({ invoice_id: inv.id, description: l.description, quantity: 1, unit_price_cents: l.unit_price_cents, sort_order: i }))),
    });
    await rest(`factory_vertical_projects?project_id=eq.${st.project_id}`, {
      method: "PATCH",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify({
        invoice_id: inv.id, status: "checkout", updated_at: new Date().toISOString(),
        checkout: { setup_credits: quote.setup_credits, total_cents: quote.total_cents, monthly_cents: quote.monthly_cents, lines: quote.lines, at: new Date().toISOString() },
      }),
    });
    await rest("factory_project_events", {
      method: "POST",
      headers: { Prefer: "return=minimal" },
      body: JSON.stringify({ project_id: st.project_id, actor_id: user.id, event_type: "vertical.checkout", detail: { invoice_id: inv.id, total_cents: quote.total_cents } }),
    });
    return Response.json({ pay_url: `/pay/${inv.public_token}`, total_cents: quote.total_cents, reused: false });
  } catch (e) {
    return errorResponse(e);
  }
}
