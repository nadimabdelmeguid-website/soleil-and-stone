/* Which Field Notes the homepage suggests. Runs at every build, so a new post
   is picked up as soon as the site rebuilds.
   - The newest note always leads.
   - The other places go to the highest scores: freshness (halves every 90 days),
     depth (read time, up to 8 minutes) and a boost for notes featured on Home
     in the admin. One note per topic first, so the row stays varied. */
const DAY = 86_400_000;

export function scoreNote(post, now) {
  const age = Math.max(0, (now - post.data.published) / DAY);
  const depth = Math.min(post.data.readingMinutes ?? 1, 8) / 8;
  return 0.5 ** (age / 90) + 0.3 * depth + (post.data.featured ? 0.25 : 0);
}

export function pickFieldNotes(posts, now = new Date(), count = 3) {
  const live = posts
    .filter((post) => !post.data.draft && post.data.published <= now)
    .sort((a, b) => b.data.published - a.data.published);
  if (!live.length) return [];

  const [latest, ...rest] = live;
  const ranked = rest.sort((a, b) => scoreNote(b, now) - scoreNote(a, now));
  const picks = [latest];
  const topics = new Set([latest.data.categorySlug]);

  for (const post of ranked) {
    if (picks.length >= count) break;
    if (!topics.has(post.data.categorySlug)) {
      picks.push(post);
      topics.add(post.data.categorySlug);
    }
  }
  for (const post of ranked) {
    if (picks.length >= count) break;
    if (!picks.includes(post)) picks.push(post);
  }
  return picks;
}
