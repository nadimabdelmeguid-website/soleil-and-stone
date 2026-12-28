// Every 15 minutes: rebuild only if public content is newer than the live build
// (covers scheduled posts and any save whose immediate rebuild did not run).
import { handleSchedule } from '@vercel/schedules';

const SITE = 'https://www.soleilandstone.com';
const SUPABASE_URL = process.env.PUBLIC_SUPABASE_URL ?? 'https://szdhkttphzvtmljuhcqs.supabase.co';
const SUPABASE_KEY = process.env.PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? 'sb_publishable_iN7aDql5whleXHRCRVNS-w_Awl-iQez';
const hookPath = /^\/v1\/integrations\/deploy\/prj_[A-Za-z0-9]+\/[A-Za-z0-9_-]+$/;

async function json(url, headers) {
  const res = await fetch(url, { headers, cache: 'no-store', signal: AbortSignal.timeout(8_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${new URL(url).pathname}`);
  return res.json();
}

export async function needsRebuild(now = new Date()) {
  const headers = { apikey: SUPABASE_KEY, authorization: `Bearer ${SUPABASE_KEY}` };
  // A failed read throws, so an outage never turns into repeated rebuilds.
  const built = await json(`${SITE}/publication.json?t=${now.getTime()}`);
  if (!built.builtAt) return true;
  const [state] = await json(`${SUPABASE_URL}/rest/v1/cms_publication_state?select=updated_at&id=eq.1`, headers);
  if (state && (!built.state || new Date(state.updated_at) > new Date(built.state))) return true;
  for (const table of ['field_notes', 'event_recaps']) {
    const due = await json(`${SUPABASE_URL}/rest/v1/${table}?select=id&limit=1&published_at=gt.${encodeURIComponent(built.builtAt)}&published_at=lte.${encodeURIComponent(now.toISOString())}`, headers);
    if (due.length) return true;
  }
  return false;
}

export const POST = handleSchedule(async () => {
  if (process.env.VERCEL_ENV !== 'production') return;
  if (!(await needsRebuild())) return;
  const url = new URL(process.env.SOLEIL_DAILY_DEPLOY_HOOK ?? '');
  if (url.origin !== 'https://api.vercel.com' || !hookPath.test(url.pathname)) throw new Error('The deploy hook is invalid.');
  const res = await fetch(url, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(`Deploy hook returned HTTP ${res.status}.`);
  console.info('publish-check queued a rebuild');
});
