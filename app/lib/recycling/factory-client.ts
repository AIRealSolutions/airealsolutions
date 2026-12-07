// Browser client for the Factory's Supabase project (AIrealsolutions.com): email-code sign-in, REST and RPC calls.
// Same approach as the Factory's own onboarding (publishable key + the user's session; no secrets in the browser).

export const SUPABASE_URL = process.env.NEXT_PUBLIC_FACTORY_SUPABASE_URL || "https://xqdsmbyealtammgmpsqe.supabase.co";
export const SUPABASE_KEY = process.env.NEXT_PUBLIC_FACTORY_SUPABASE_KEY || "sb_publishable_78q5LVudkA7u2hqsecLmAw_br2XlkUB";
// Hosted inside the Factory (airealsolutions.com/recycling): Factory links are same-origin.
export const FACTORY_URL = "";
export const VERTICAL = process.env.NEXT_PUBLIC_VERTICAL || "recycling";

// Same key as the Factory's own sign-in (app/build/FactorySavePanel.tsx), so one sign-in works across both.
const SESSION_KEY = "airealsolutions.factory.session.v1";

export type Session = {
  access_token: string;
  refresh_token?: string;
  expires_at?: number; // seconds since epoch
  user: { id: string; email?: string };
};

export class FactoryError extends Error {
  constructor(message: string, public status = 0, public code = "") {
    super(message);
  }
}

async function readError(res: Response, fallback: string) {
  const d = await res.json().catch(() => ({}));
  return new FactoryError(d?.message || d?.msg || d?.error_description || d?.hint || fallback, res.status, d?.code || "");
}

async function auth(path: string, body: unknown) {
  const res = await fetch(`${SUPABASE_URL}/auth/v1/${path}`, {
    method: "POST",
    headers: { apikey: SUPABASE_KEY, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw await readError(res, "Sign-in failed.");
  return res.json().catch(() => ({}));
}

function toSession(d: { access_token: string; refresh_token?: string; expires_in?: number; user?: { id: string; email?: string } }): Session {
  if (!d?.access_token || !d.user?.id) throw new FactoryError("Sign-in failed.");
  return {
    access_token: d.access_token,
    refresh_token: d.refresh_token,
    expires_at: Math.floor(Date.now() / 1000) + (d.expires_in ?? 3600),
    user: { id: d.user.id, email: d.user.email },
  };
}

/** Email a 6-digit sign-in code (and magic link). Creates the account on first use. */
export async function sendCode(email: string) {
  await auth("otp", { email: email.trim(), create_user: true });
}

export async function verifyCode(email: string, token: string): Promise<Session> {
  const s = toSession(await auth("verify", { type: "email", email: email.trim(), token: token.trim() }));
  saveSession(s);
  return s;
}

export function saveSession(s: Session | null) {
  try {
    if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s));
    else localStorage.removeItem(SESSION_KEY);
  } catch {
    /* storage unavailable: session lives for this page only */
  }
}

/** The stored session, refreshed if it expires within a minute. Null when signed out. */
export async function loadSession(): Promise<Session | null> {
  let s: Session | null = null;
  try {
    s = JSON.parse(localStorage.getItem(SESSION_KEY) || "null");
  } catch {
    return null;
  }
  if (!s?.access_token || !s.user?.id) return null;
  if (s.expires_at && s.expires_at - 60 > Date.now() / 1000) return s;
  if (!s.refresh_token) return s; // Factory sessions without expiry info: use as is

  try {
    const fresh = toSession(await auth("token?grant_type=refresh_token", { refresh_token: s.refresh_token }));
    saveSession(fresh);
    return fresh;
  } catch {
    saveSession(null);
    return null;
  }
}

/** PostgREST call. Pass a session for signed-in calls, or null for public (anon) reads. */
export async function rest<T>(path: string, session: Session | null, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${session?.access_token ?? SUPABASE_KEY}`,
      "Content-Type": "application/json",
      ...(init.headers || {}),
    },
  });
  if (!res.ok) throw await readError(res, `Request failed (${res.status}).`);
  if (res.status === 204) return null as T;
  return res.json() as Promise<T>;
}

export const rpc = <T>(fn: string, args: Record<string, unknown>, session: Session) =>
  rest<T>(`rpc/${fn}`, session, { method: "POST", body: JSON.stringify(args) });

/** Friendlier text for errors the onboarding can hit. */
export function explain(e: unknown): string {
  if (e instanceof FactoryError) {
    if (e.code === "P0402") return e.message + " Buy credits in the Factory, then try again.";
    if (e.status === 401 || e.code === "28000") return "Your sign-in expired. Sign in again.";
    return e.message;
  }
  return e instanceof Error ? e.message : "Something went wrong.";
}
