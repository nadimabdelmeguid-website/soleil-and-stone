// One colored pill per content category, used across the admin.
const KINDS = {
  recap: ["Recap", '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>'],
  "field-note": ["Field Note", '<path d="M4 20l4-1L19 8a2.8 2.8 0 0 0-4-4L4 15z"/>'],
  event: ["Event", '<rect x="4" y="5" width="16" height="16" rx="2"/><path d="M4 10h16M8 3v4M16 3v4"/>'],
  hosted: ["Event hosted", '<path d="M12 3l2.7 5.8 6.3.7-4.7 4.3 1.3 6.2-5.6-3.2L6.4 20l1.3-6.2L3 9.5l6.3-.7z"/>'],
  "co-organized": ["Co-organized", '<circle cx="9" cy="12" r="6"/><circle cx="15" cy="12" r="6"/>'],
  exhibitor: ["Exhibitor", '<path d="M3 10l2-6h14l2 6M3 10h18M5 10v10h14V10"/>'],
  "trade-show": ["Trade show", '<path d="M3 21h18M5 21V8l7-5 7 5v13M10 21v-6h4v6"/>'],
  conference: ["Conference", '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>'],
  mixer: ["Mixer", '<path d="M4 4h16l-8 9zM12 13v7M8 20h8"/>'],
  meetup: ["Meetup", '<circle cx="9" cy="8" r="3"/><path d="M3 20a6 6 0 0 1 12 0M16 5a3 3 0 0 1 0 6M18 14a6 6 0 0 1 3 6"/>'],
  workshop: ["Workshop", '<path d="M14 6a4 4 0 0 0 5 5L9 21l-6-6L13 5z"/>'],
  "demo-day": ["Demo day", '<path d="M7 4l13 8-13 8z"/>'],
  photo: ["Photo", '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 16l5-5 4 4 3-3 6 6"/>'],
  logo: ["Logo", '<path d="M12 3l9 9-9 9-9-9z"/>'],
  linkedin: ["LinkedIn post", '<path d="M6 10v9M6 5.5v.1M11 19v-9M11 13.5a3.5 3.5 0 0 1 7 0V19"/>'],
};

// My own role wins (hosted, co-organized, exhibitor); otherwise the kind of event.
export function eventKind(event) {
  if (["hosted", "co-organized", "exhibitor"].includes(event?.participation)) return event.participation;
  return KINDS[event?.event_type] ? event.event_type : "event";
}

export function catPill(kind) {
  const [label, paths] = KINDS[kind];
  const pill = document.createElement("b");
  pill.className = `ss-kind ss-kind-${kind}`;
  pill.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${paths}</svg>${label}`;
  return pill;
}
