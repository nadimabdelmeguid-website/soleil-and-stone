// Rebuild the live site right after the admin saves. Signed-in administrator only.
const SUPABASE_URL = process.env.PUBLIC_SUPABASE_URL ?? 'https://szdhkttphzvtmljuhcqs.supabase.co';
const SUPABASE_KEY = process.env.PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? 'sb_publishable_iN7aDql5whleXHRCRVNS-w_Awl-iQez';
const ADMIN_EMAIL = 'nadimabdelmeguid@gmail.com';
const hookPath = /^\/v1\/integrations\/deploy\/prj_[A-Za-z0-9]+\/[A-Za-z0-9_-]+$/;

const reply = (status, body) =>
  Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

async function isAdmin(authorization) {
  if (!authorization?.startsWith('Bearer ')) return false;
  const res = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
    headers: { apikey: SUPABASE_KEY, authorization },
    signal: AbortSignal.timeout(8_000),
  });
  if (!res.ok) return false;
  const user = await res.json();
  return user?.email?.toLowerCase() === ADMIN_EMAIL;
}

export async function POST(request) {
  try {
    if (!(await isAdmin(request.headers.get('authorization')))) return reply(401, { error: 'Sign in again.' });
    if (process.env.VERCEL_ENV !== 'production') return reply(200, { preview: true });
    const url = new URL(process.env.SOLEIL_DAILY_DEPLOY_HOOK ?? '');
    if (url.origin !== 'https://api.vercel.com' || !hookPath.test(url.pathname)) throw new Error('bad hook');
    const res = await fetch(url, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10_000) });
    if (!res.ok) throw new Error(`hook ${res.status}`);
    return reply(200, { queued: true, at: new Date().toISOString() });
  } catch (error) {
    console.error('publish failed', error?.message);
    return reply(502, { error: 'Could not start the website update.' });
  }
}
