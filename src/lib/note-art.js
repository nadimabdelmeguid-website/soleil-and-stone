import fieldNotePhotos from "../data/field-note-photos.json";

/* Hook lines for Field Notes. A hero image set in the admin wins; otherwise the
   real event photo listed by slug in "picked" is used. */
const picked = {
  "remember-the-last-conversation-688327": "https://szdhkttphzvtmljuhcqs.supabase.co/storage/v1/object/public/cms-media/legacy/github/7fa8aec7158efac1a9fe274088a1cac43ca08c18.jpg",
  "i-look-for-a-plan-not-all-the-answers-c378ad": "https://szdhkttphzvtmljuhcqs.supabase.co/storage/v1/object/public/cms-media/uploads/2026/e4105445-fa36-4729-a99e-e2864be02b20-defense-tech-2.jpg",
  "video-is-faster-in-person-goes-further-21e522": "https://szdhkttphzvtmljuhcqs.supabase.co/storage/v1/object/public/cms-media/legacy/github/dc93179c5d283b53a9c9b0ccd96df2222ad781b8.jpg",
  "what-works-now-may-not-scale-1ef723": "https://szdhkttphzvtmljuhcqs.supabase.co/storage/v1/object/public/cms-media/uploads/2026/03592649-c9bf-4595-a695-76a433ed6133-mix-exhibitors.jpg",
  "when-i-can-t-help-i-make-the-introduction-99c759": "https://szdhkttphzvtmljuhcqs.supabase.co/storage/v1/object/public/cms-media/uploads/2026/077cdc99-7f2d-4528-92b2-d0785d5b8e47-picture-1.jpg",
  "the-trade-off-is-part-of-the-answer-231ff9": "https://szdhkttphzvtmljuhcqs.supabase.co/storage/v1/object/public/cms-media/uploads/2026/7763f82f-04c7-4225-bea4-e9fb7cba037c-stmicroelectronics-booth.jpg",
  "start-with-the-use-case-7e85e0": "https://szdhkttphzvtmljuhcqs.supabase.co/storage/v1/object/public/cms-media/uploads/2026/a5eeb01b-7d64-4ac1-90a5-6534af36bd9e-biotech-3.jpg",
  "what-trade-shows-reveal": "https://szdhkttphzvtmljuhcqs.supabase.co/storage/v1/object/public/cms-media/uploads/2026/ca353a73-a27d-44bf-8196-543df04034bb-robotics-lab-tech-talks.jpg",
  "acoustic-reality-gap": "https://szdhkttphzvtmljuhcqs.supabase.co/storage/v1/object/public/cms-media/uploads/2026/22dee105-b8c4-4302-b8c1-6d94a10e3457-scale-1.jpg",
  "beyond-the-prototype": "https://szdhkttphzvtmljuhcqs.supabase.co/storage/v1/object/public/cms-media/uploads/2026/7644658d-b066-4044-b237-2aa498c8ae31-nearshoring-3.jpg",
  "grassroots-mixer": "https://szdhkttphzvtmljuhcqs.supabase.co/storage/v1/object/public/cms-media/uploads/2026/e950bf23-fc8c-4f72-a97c-9b1686da0fc7-whatsapp-image-2026-10-14-at-10-40-24-am-5.jpeg",
  "san-diego-community": "https://szdhkttphzvtmljuhcqs.supabase.co/storage/v1/object/public/cms-media/uploads/2026/80eecd1a-f2fa-49e1-80b0-08404c8c15cb-biotech-1.jpg",
};

const hooks = {
  "remember-the-last-conversation-688327": "The work after a trade show is often as important as the show itself."
};

/* The dark pull-quote band. */
export const pullQuote = {
  id: "when-i-can-t-help-i-make-the-introduction-99c759",
  text: "Not every conversation needs to become",
  accent: "business",
  tail: "for me."
};

/* Each picture shows at most twice on the whole site (Dec 2026). Covers that are also
   recap photos are swapped here for free stock photos. A different hero set in the
   admin no longer matches the old file name, so it wins as usual. */
const swaps = {
  "dc93179c5d283b53a9c9b0ccd96df2222ad781b8": "video",
  "nearshoring-3": "beyond",
  "mix-exhibitors": "scale",
  "whatsapp-image-2026-10-14-at-10-40-24-am-5": "grassroots",
  "scale-1": "acoustic",
  "biotech-1": "community",
  "biotech-3": "usecase",
  "stmicroelectronics-booth": "tradeoff",
  "picture-1": "intro",
  "defense-tech-2": "plan",
  "7fa8aec7158efac1a9fe274088a1cac43ca08c18": "conversation"
};

export const swapped = (url) => {
  const key = Object.keys(swaps).find((name) => url.includes(name));
  return key ? `/field-notes/cover-${swaps[key]}.jpg` : url;
};

/* Listing cards must not repeat a cover that already shows on its note and once in a list,
   so the second list spot uses one of the note's own inline photos instead. */
const extras = {
  "what-hosting-the-mixer-has-taught-me-df8d91": {
    home: "/field-notes/cover-mixer-card.jpg",
    list: "/field-notes/cover-mixer-list.jpg"
  }
};

export function cardArt(post, spot) {
  const own = fieldNotePhotos[post.id] || [];
  const extra = extras[post.id];
  if (spot === "home") return extra?.home || own[0]?.src || noteArt(post).photo;
  return extra?.list || own[1]?.src || noteArt(post).photo;
}

export function noteArt(post) {
  return {
    photo: swapped(post.data.heroImage || picked[post.id] || ""),
    position: "50% 50%",
    hook: hooks[post.id] || (post.data.description || "").match(/^.*?[.!?](?=\s|$)/)?.[0] || post.data.description || ""
  };
}
