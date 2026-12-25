/* Hook lines for Field Notes. Photos are Nadim's choice: a hero image set in
   the admin, or one he picked, listed by slug in "picked". Nothing is auto-filled. */
const picked = {};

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

export function noteArt(post) {
  return {
    photo: post.data.heroImage || picked[post.id] || "",
    position: "50% 50%",
    hook: hooks[post.id] || (post.data.description || "").match(/^.*?[.!?](?=\s|$)/)?.[0] || post.data.description || ""
  };
}
