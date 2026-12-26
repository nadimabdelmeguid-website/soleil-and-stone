// Finds event links that are gone, so the site can stop showing them.
// Only clear proof counts: 404, 410, or a domain that no longer exists.
// Blocks (403/429), server errors and timeouts are NOT treated as dead.
// The database is never changed, so a link comes back if the page does.

const AGENT =
  "Mozilla/5.0 (compatible; SoleilStoneLinkCheck/1.0; +https://www.soleilandstone.co)";

async function get(url: string) {
  return fetch(url, {
    redirect: "follow",
    headers: { "user-agent": AGENT },
    signal: AbortSignal.timeout(10000)
  });
}

// Eventship blocks automated page reads, so its public sitemap is the signal.
async function eventshipList(): Promise<string> {
  try {
    const response = await get("https://eventship.com/sitemap.xml");
    if (!response.ok) return "";
    const text = await response.text();
    return (text.match(/eventship\.com\/event\//g) || []).length > 1000 ? text : "";
  } catch {
    return "";
  }
}

export async function findDeadLinks(
  events: { url?: string | null; start_date?: string | null }[]
): Promise<Set<string>> {
  const dead = new Set<string>();
  const sitemap = await eventshipList();
  const cutoff = Date.now() - 14 * 86400000;
  const queue = events.filter((event) => event.url && /^https?:/.test(event.url));

  async function worker() {
    for (let event = queue.pop(); event; event = queue.pop()) {
      const url = event.url as string;
      try {
        const response = await get(url);
        await response.body?.cancel();

        if (response.status === 404 || response.status === 410) {
          dead.add(url);
        } else if (response.status === 403 && sitemap) {
          const parsed = new URL(url);
          // Past events only: a new listing can take a while to reach the sitemap.
          if (
            parsed.hostname.endsWith("eventship.com") &&
            event.start_date &&
            Date.parse(event.start_date) < cutoff &&
            !sitemap.includes(`eventship.com${parsed.pathname}<`)
          ) {
            dead.add(url);
          }
        }
      } catch (error: any) {
        if (error?.cause?.code === "ENOTFOUND") dead.add(url);
      }
    }
  }

  await Promise.all(Array.from({ length: 6 }, worker));
  return dead;
}
