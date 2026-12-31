// Serves the site's images from Vercel instead of Supabase (whose free bandwidth is small).
// Runs after `astro build`: copies every public cms-media file the pages use into dist/media
// and points the pages at the copy. Downloads are kept in the build cache, so a file is only
// fetched again when it changes. If a file cannot be fetched, its Supabase link is left as is.
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';

const DIST = path.resolve('dist');
const CACHE = path.resolve('node_modules/.cache/cms-media');
const SITE = 'https://www.soleilandstone.com';
const BUCKET = `${process.env.PUBLIC_SUPABASE_URL?.trim() || 'https://szdhkttphzvtmljuhcqs.supabase.co'}/storage/v1/object/public/cms-media/`;
const escaped = BUCKET.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const link = new RegExp(`${escaped}[^"'\\s)<>&\\\\,?#]+(?![^"'\\s)<>\\\\,]*[?&])`, 'g');

async function pages(dir) {
  const out = [];
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (file !== path.join(DIST, 'admin')) out.push(...await pages(file)); // the admin keeps live links
    } else if (/\.(html|xml|css)$/.test(entry.name)) out.push(file);
  }
  return out;
}

const request = (url, method) => fetch(url, { method, signal: AbortSignal.timeout(20_000) });
const md5 = (data) => createHash('md5').update(data).digest();

// A build with an empty cache takes the copy the live site already serves, but only
// when it matches Supabase's fingerprint of the file, so nothing is downloaded twice.
async function fromLiveSite(url, etag) {
  const want = etag?.replace(/^W\/|"/g, '');
  if (!want) return null;
  const res = await request(`${SITE}/media/${url.slice(BUCKET.length)}`, 'GET').catch(() => null);
  if (!res?.ok) return null;
  const bytes = Buffer.from(await res.arrayBuffer().catch(() => new ArrayBuffer(0)));
  const whole = md5(bytes);
  return [whole.toString('hex'), `${md5(whole).toString('hex')}-1`].includes(want) ? bytes : null;
}

async function mirror(url) {
  const name = decodeURIComponent(url.slice(BUCKET.length));
  if (name.split('/').includes('..')) return null;
  const key = createHash('sha1').update(url).digest('hex');
  const saved = path.join(CACHE, key);
  const meta = await fs.readFile(`${saved}.etag`, 'utf8').catch(() => null);
  const head = await request(url, 'HEAD').catch(() => null);
  const etag = head?.ok ? head.headers.get('etag') : null;
  let bytes = meta && (!etag || etag === meta) ? await fs.readFile(saved).catch(() => null) : null;
  let version = meta;
  let downloaded = 0;
  if (!bytes) {
    bytes = await fromLiveSite(url, etag);
    if (bytes) {
      version = etag;
      await fs.writeFile(saved, bytes);
      await fs.writeFile(`${saved}.etag`, version);
    }
  }
  if (!bytes) {
    const res = await request(url, 'GET');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    bytes = Buffer.from(await res.arrayBuffer());
    version = res.headers.get('etag') ?? createHash('sha1').update(bytes).digest('hex');
    await fs.writeFile(saved, bytes);
    await fs.writeFile(`${saved}.etag`, version);
    downloaded = bytes.length;
  }
  const target = path.join(DIST, 'media', name);
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.writeFile(target, bytes);
  const stamp = createHash('sha1').update(version).digest('hex').slice(0, 10);
  return { to: `/media/${url.slice(BUCKET.length)}?v=${stamp}`, size: bytes.length, downloaded };
}

async function main() {
  // The GitHub build check deploys nothing and has no cache: it would download every image each run.
  if (process.env.GITHUB_ACTIONS) return;
  await fs.mkdir(CACHE, { recursive: true });
  const files = await pages(DIST);
  const text = new Map();
  const urls = new Set();
  for (const file of files) {
    const body = await fs.readFile(file, 'utf8');
    const found = body.match(link);
    if (found) { text.set(file, body); found.forEach((u) => urls.add(u)); }
  }
  const done = new Map();
  const queue = [...urls];
  await Promise.all(Array.from({ length: 8 }, async () => {
    for (let url; (url = queue.pop()); ) {
      try {
        const result = await mirror(url);
        if (result) done.set(url, result);
      } catch (error) {
        console.warn(`mirror-media: left on Supabase: ${url} (${error.message})`);
      }
    }
  }));
  const local = (s) => s.replace(link, (u) => done.get(u)?.to ?? u);
  const absolute = (s) => s.replace(link, (u) => (done.has(u) ? SITE + done.get(u).to : u));
  for (const [file, body] of text) {
    let next = body;
    if (file.endsWith('.xml')) next = absolute(next);
    else {
      // Link previews and structured data need full addresses.
      next = next
        .replace(/<meta\b[^>]*>/g, absolute)
        .replace(/<script\b[^>]*application\/ld\+json[^>]*>[\s\S]*?<\/script>/g, absolute);
      next = local(next);
    }
    await fs.writeFile(file, next);
  }
  const total = [...done.values()].reduce((n, r) => n + r.size, 0);
  const fetched = [...done.values()].reduce((n, r) => n + r.downloaded, 0);
  console.log(`mirror-media: ${done.size}/${urls.size} images, ${(total / 1e6).toFixed(1)} MB served by Vercel, ${(fetched / 1e6).toFixed(1)} MB downloaded from Supabase this build`);
}

main().catch((error) => console.warn('mirror-media skipped:', error.message));
