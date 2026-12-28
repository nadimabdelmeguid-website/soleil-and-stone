// Finds event links that are gone, so the site can stop showing them.
// Only clear proof counts: 404, 410, or a domain that no longer exists.
// Blocks (403/429), server errors and timeouts are NOT treated as dead.
// The database is never changed, so a link comes back if the page does.

const AGENT =
  "Mozilla/5.0 (compatible; SoleilStoneLinkCheck/1.0; +https://www.soleilandstone.com)";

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

// Eventship pages that were listed publicly on Dec 26, 2026. If one of these
// later drops out of the sitemap, it was removed. Unlisted and invite-only
// events never appear there, so they are only hidden on a real 404.
const LISTED_EVENTSHIP = new Set(`07-16-25-hussein-s-startup-mixer-july-2025
10-07-25-seamless-connections-ai-powered-matchmaking-between-startups-and-experts
11-13-25-san-diego-medtech-mixer
11-20-25-san-diego-s-fastest-growing-business-networking-group
11-21-25-a-tea-chat-for-life-sciences-maggie-teske-the-invention-of-tarragon
agentic-coding-cloudflare-wrangler
find-the-demand
founder-fridays-1
founder-fridays-6
founders-fire-daytime-demo-day
global-locals-mixer-burgers-edition
global-locals-taco-tuesday-birthday-edition
how-to-find-good-business-ideas
howl-house-san-diego-s-top-tech-party
howl-o-ween-presented-by-howl-house
hussein-s-north-county-sd-startup-mixer-feb-2026
hussein-s-north-county-sd-startup-mixer-jan-2026
hussein-s-north-county-sd-startup-mixer-march-2026
in-n-out-cookout-open-house
san-diego-county-startup-mixer
san-diego-county-startup-mixer-1
san-diego-county-startup-mixer-2
san-diego-county-startup-mixer-3
san-diego-county-startup-mixer-4
san-diego-county-startup-mixer-5
san-diego-county-startup-mixer-6
san-diego-county-startup-mixer-7
san-diego-county-startup-mixer-8
san-diego-county-startup-mixer-9
san-diego-county-startup-mixer-copy
san-diego-medtech-mixer
san-diego-medtech-mixer-2
the-insider-series-u-s-workplace-culture-confidence-for-international-professionals
vibecraft-slopathon-compete-for-a-chance-to-win-big`.split("\n"));

export async function findDeadLinks(
  events: { url?: string | null }[]
): Promise<Set<string>> {
  const dead = new Set<string>();
  const sitemap = await eventshipList();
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
          const slug = parsed.pathname.replace("/event/", "");
          if (
            parsed.hostname.endsWith("eventship.com") &&
            LISTED_EVENTSHIP.has(slug) &&
            !sitemap.includes(`eventship.com/event/${slug}<`)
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
