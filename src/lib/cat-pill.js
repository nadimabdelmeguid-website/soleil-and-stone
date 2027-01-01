// One colored pill per content category, used across the admin.
const KINDS = {
  recap: ["Recap", '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>'],
  "field-note": ["Field Note", '<path d="M4 20l4-1L19 8a2.8 2.8 0 0 0-4-4L4 15z"/>'],
  event: ["Event", '<rect x="4" y="5" width="16" height="16" rx="2"/><path d="M4 10h16M8 3v4M16 3v4"/>'],
  hosted: ["Event hosted", '<path d="M12 3l2.7 5.8 6.3.7-4.7 4.3 1.3 6.2-5.6-3.2L6.4 20l1.3-6.2L3 9.5l6.3-.7z"/>'],
  linkedin: ["LinkedIn post", '<path d="M6 10v9M6 5.5v.1M11 19v-9M11 13.5a3.5 3.5 0 0 1 7 0V19"/>'],
};

export const eventKind = (event) => (["hosted", "co-organized"].includes(event?.participation) ? "hosted" : "event");

export function catPill(kind) {
  const [label, paths] = KINDS[kind];
  const pill = document.createElement("b");
  pill.className = `ss-kind ss-kind-${kind}`;
  pill.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${paths}</svg>${label}`;
  return pill;
}
