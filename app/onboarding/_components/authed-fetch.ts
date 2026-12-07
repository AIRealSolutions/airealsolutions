// Calls an onboarding AI endpoint as the registered build: the user's token and the build id go with every request.
// A 401 means the build isn't registered to this account (or the sign-in ended): the wizard asks them to register again.

export type BuildAuth = { token: string; buildId: string };
export type GetAuth = () => Promise<BuildAuth | null>;

export async function authedFetch(getAuth: GetAuth, onAuthLost: () => void, url: string, init: RequestInit): Promise<Response> {
  const auth = await getAuth();
  if (!auth) {
    onAuthLost();
    throw new Error("Please register to continue your build.");
  }
  const res = await fetch(url, {
    ...init,
    headers: { "content-type": "application/json", authorization: `Bearer ${auth.token}`, "x-onboarding-build": auth.buildId, ...(init.headers || {}) },
  });
  if (res.status === 401) {
    onAuthLost();
    throw new Error("Please register to continue your build.");
  }
  return res;
}
