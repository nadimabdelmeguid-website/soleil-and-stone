/* Cover photo and hook line for Field Notes that have no photo of their own.
   A hero image set in the admin always wins over the fallback here. */
const M = "https://szdhkttphzvtmljuhcqs.supabase.co/storage/v1/object/public/cms-media/";
const U = M + "uploads/2026/";
const L = M + "legacy/github/";

const art = {
  "remember-the-last-conversation-688327": [L + "7fa8aec7158efac1a9fe274088a1cac43ca08c18.jpg", "62% 40%", "The work after a trade show is often as important as the show itself."],
  "i-look-for-a-plan-not-all-the-answers-c378ad": [U + "e4105445-fa36-4729-a99e-e2864be02b20-defense-tech-2.jpg", "40% 50%"],
  "video-is-faster-in-person-goes-further-21e522": [U + "02240772-1a3b-4792-b911-224b91d12071-picture-3.jpg", "70% 50%"],
  "what-works-now-may-not-scale-1ef723": [U + "03592649-c9bf-4595-a695-76a433ed6133-mix-exhibitors.jpg", "55% 50%"],
  "when-i-can-t-help-i-make-the-introduction-99c759": [U + "077cdc99-7f2d-4528-92b2-d0785d5b8e47-picture-1.jpg", "50% 50%"],
  "the-trade-off-is-part-of-the-answer-231ff9": [U + "7763f82f-04c7-4225-bea4-e9fb7cba037c-stmicroelectronics-booth.jpg", "50% 50%"],
  "start-with-the-use-case-7e85e0": [U + "d88732e9-bb1d-4d47-b8ec-357bc5fdfb64-defense-tech-3.jpg", "50% 50%"],
  "what-trade-shows-reveal": [U + "ca353a73-a27d-44bf-8196-543df04034bb-robotics-lab-tech-talks.jpg", "50% 50%"],
  "acoustic-reality-gap": [U + "c2e30180-4232-4f86-95eb-e99ad35e22ae-scale-3.jpg", "50% 50%"],
  "beyond-the-prototype": [U + "7644658d-b066-4044-b237-2aa498c8ae31-nearshoring-3.jpg", "50% 50%"],
  "grassroots-mixer": [U + "e950bf23-fc8c-4f72-a97c-9b1686da0fc7-whatsapp-image-2026-10-14-at-10-40-24-am-5.jpeg", "50% 50%"],
  "san-diego-community": [L + "d0d6fc23bca27fce92ee9c91b1fcb6eda33b5c85.jpg", "50% 50%"]
};

/* The dark pull-quote band. */
export const pullQuote = {
  id: "when-i-can-t-help-i-make-the-introduction-99c759",
  text: "Not every conversation needs to become",
  accent: "business",
  tail: "for me."
};

export function noteArt(post) {
  const [photo, position, hook] = art[post.id] ?? [];
  return {
    photo: post.data.heroImage || photo || "",
    position: post.data.heroImage ? "50% 50%" : position || "50% 50%",
    hook: hook || (post.data.description || "").match(/^.*?[.!?](?=\s|$)/)?.[0] || post.data.description || ""
  };
}
