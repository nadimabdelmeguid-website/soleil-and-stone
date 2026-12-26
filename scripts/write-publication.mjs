// Records what the site was built from, so the admin can say "up to date" truthfully.
// Runs before the content sync: anything saved afterwards counts as newer.
import fs from 'node:fs/promises';

const url = process.env.PUBLIC_SUPABASE_URL ?? 'https://szdhkttphzvtmljuhcqs.supabase.co';
const key = process.env.PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? 'sb_publishable_iN7aDql5whleXHRCRVNS-w_Awl-iQez';
const builtAt = new Date().toISOString();
let state = null;
try {
  const res = await fetch(`${url}/rest/v1/cms_publication_state?select=updated_at&id=eq.1`, {
    headers: { apikey: key, authorization: `Bearer ${key}` },
    signal: AbortSignal.timeout(10_000),
  });
  if (res.ok) state = (await res.json())[0]?.updated_at ?? null;
} catch (error) {
  console.warn('publication state unavailable:', error.message);
}
await fs.writeFile(new URL('../public/publication.json', import.meta.url), JSON.stringify({ state, builtAt }));
