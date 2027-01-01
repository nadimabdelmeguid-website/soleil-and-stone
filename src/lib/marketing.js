import { catPill } from "./cat-pill.js";
// Marketing plan: calendar, posts and strategy. All content lives in the private
// marketing_plan table (admin-only), never in this public repository.
const $ = (s, root = document) => root.querySelector(s);
const el = (tag, attrs = {}, ...children) => {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith("on")) node.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) node.setAttribute(k, v === true ? "" : v);
  }
  node.append(...children.filter((c) => c != null));
  return node;
};

let ctx, rows = null, view = "calendar", month = null, open = null, focus = null, from = "posts", listTab = "todo";
const root = () => $("#section-marketing");
const day = (iso, opts = { weekday: "short", month: "short", day: "numeric" }) => new Date(`${iso}T12:00:00`).toLocaleDateString("en-US", opts);
const today = () => new Date().toLocaleDateString("en-CA");
const isRecap = (d) => /recap/i.test(d.title);
const kindName = (d) => isRecap(d) ? "Recap" : "Field Note";
const posts = () => rows.filter((r) => r.data.kind === "post").sort((a, b) => a.data.date.localeCompare(b.data.date));
// [link] is added after publishing, so it is not something he has to write.
const blanks = (text) => (text.match(/\[(?!link\])[^\]\n]+\](?!\()/g) || []).length;
const state = (post) => post.posted ? ["posted", "✓ Posted"] : blanks(post.text) ? ["needs", `Needs your words · ${blanks(post.text)}`] : ["ready", "Ready for your OK"];
const allPosted = (d) => d.posts.every((p) => p.posted);
// A Field Note or recap counts as posted once it is published on the site.
const published = (d) => (isRecap(d) ? ctx.state.recaps : ctx.state.fieldNotes).some((n) => n.title.trim().toLowerCase() === d.title.toLowerCase() && n.status === "published" && !(n.published_at && new Date(n.published_at) > new Date()));
const chip = ([kind, text]) => el("span", { class: `mk-chip mk-${kind}` }, text);

async function load() {
  const { data, error } = await ctx.supabase.from("marketing_plan").select("*");
  if (error) throw error;
  rows = data;
}

async function save(row, button) {
  button.disabled = true;
  const { error } = await ctx.supabase.from("marketing_plan").upsert({ id: row.id, data: row.data, updated_at: new Date().toISOString() });
  button.disabled = false;
  ctx.showToast(error ? "Not saved. Try again." : "Saved.", error ? "error" : "success");
  return !error;
}

// target: "note" or the index of a LinkedIn post, so a calendar tap lands on that exact piece.
function show(next, id = null, target = null, source = "posts") {
  view = next; open = id; focus = target; from = source; render();
  if (!id) return;
  const card = target == null ? null : root().querySelector(`[data-piece="${target}"]`);
  (card || root()).scrollIntoView({ block: "start" });
}

function calendar() {
  const events = [...posts().flatMap((r) => [
    { date: r.data.date, id: r.id, kind: "note", target: "note", done: published(r.data), name: kindName(r.data), label: r.data.story ? null : r.data.title },
    ...r.data.posts.map((p, i) => ({ date: p.date, id: r.id, kind: "post", target: i, done: !!p.posted, fieldNote: !i && (r.data.story ? /^Field Note/i.test(r.data.title) : kindName(r.data) === "Field Note"), label: i || r.data.story ? p.label.replace(/^Second post(, [^:]+)?: /, "").replace(/^Post$/, r.data.title) : r.data.title })),
  ]).filter((e) => e.label),
    ...(rows.find((r) => r.id === "photo-tasks")?.data.tasks ?? []).map((t) => ({ date: t.date, kind: "photo", label: t.title, shots: t.shots }))]
    .sort((a, b) => a.date.localeCompare(b.date));
  if (!month) month = (events.find((e) => !e.done && e.date >= today())?.date ?? today()).slice(0, 7);
  const [y, m] = month.split("-").map(Number);
  const move = (by) => { month = new Date(y, m - 1 + by, 15).toLocaleDateString("en-CA").slice(0, 7); render(); };
  const grid = el("div", { class: "mk-grid" }, ...["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => el("div", { class: "mk-dow" }, d)));
  const lead = (new Date(y, m - 1, 1).getDay() + 6) % 7;
  for (let i = 0; i < lead; i++) grid.append(el("div", { class: "mk-day mk-empty" }));
  const openItem = (e) => (e.kind === "photo"
    ? document.getElementById(`mk-${e.date}`)?.scrollIntoView({ behavior: "smooth", block: "center" })
    : show("posts", e.id, e.target, "calendar"));
  // One wording everywhere: what goes on the website, what goes on LinkedIn, what to photograph.
  const kindLabel = (e) => (e.kind === "note" ? `${e.name === "Recap" ? "Recap" : "Note"} live` : e.kind === "photo" ? "Photos" : e.fieldNote ? "LinkedIn: note" : "LinkedIn");
  // Phone cells are narrow, so the same words sit on two lines.
  const shortLabel = (e) => `${e.done ? "✓ " : ""}${kindLabel(e).replace(": ", "\n").replace(" live", "\nlive")}`;
  const item = (e) => el("button", { type: "button", class: `mk-event mk-event-${e.kind}${e.name === "Recap" ? " mk-event-recap" : ""}${e.fieldNote ? " mk-event-fieldnote" : ""}${e.done ? " mk-done" : ""}`, title: e.done ? `Posted: ${e.label}` : e.label, onclick: () => openItem(e) },
    el("b", {}, `${e.done ? "✓ Posted · " : ""}${kindLabel(e)}`), el("span", {}, ` ${e.label}`),
    el("i", { class: "mk-short" }, shortLabel(e)));
  const legend = el("div", { class: "mk-legend" }, ...[["note", "Note live", "on the website"], ["note mk-event-recap", "Recap live", "on the website"], ["post mk-event-fieldnote", "LinkedIn: note", "post about a note"], ["post", "LinkedIn", "other post"], ["photo", "Photos", "shots to take"]]
    .map(([kind, name, what]) => el("span", {}, el("b", { class: `mk-event mk-event-${kind}` }, name), ` ${what}`)));
  const agenda = el("div", { class: "mk-agenda" });
  for (let d = 1; d <= new Date(y, m, 0).getDate(); d++) {
    const iso = `${month}-${String(d).padStart(2, "0")}`;
    const list = events.filter((e) => e.date === iso);
    // On a phone each cell shows short tappable labels, and the list below gives the titles.
    grid.append(el("div", { class: `mk-day${iso === today() ? " mk-today" : ""}`, onclick: (event) => {
      if (!list.length || event.target.closest("button") || window.innerWidth > 700) return;
      if (list.length === 1) openItem(list[0]);
      else document.getElementById(`mk-${iso}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
    } }, el("span", { class: "mk-num" }, String(d)), ...list.map(item)));
    if (list.length) agenda.append(el("div", { class: "mk-agenda-day", id: `mk-${iso}` }, el("strong", {}, day(iso)), ...list.map(item),
      ...list.filter((e) => e.shots).map((e) => el("ul", { class: "mk-shots" }, ...e.shots.map((shot) => el("li", {}, shot))))));
  }
  while (grid.children.length % 7) grid.append(el("div", { class: "mk-day mk-empty" }));
  const months = [...new Set(events.map((e) => e.date.slice(0, 7)))].sort();
  return el("div", {},
    el("div", { class: "filters mk-months" }, ...months.map((key) => el("button", { type: "button", class: `filter-button${key === month ? " active" : ""}`, onclick: () => { month = key; render(); } },
      new Date(`${key}-15T12:00:00`).toLocaleDateString("en-US", { month: "short", year: "numeric" })))),
    el("div", { class: "mk-month" },
      el("button", { type: "button", class: "secondary-button", "aria-label": "Previous month", onclick: () => move(-1) }, "←"),
      el("h2", {}, new Date(y, m - 1, 15).toLocaleDateString("en-US", { month: "long", year: "numeric" })),
      el("button", { type: "button", class: "secondary-button", "aria-label": "Next month", onclick: () => move(1) }, "→")),
    legend, grid, agenda);
}

export function startNote(row) {
  const d = row.data;
  if (isRecap(d)) {
    // He picks the event in the editor; the title is filled in for him.
    const found = ctx.state.recaps.find((n) => n.title.trim().toLowerCase() === d.title.toLowerCase());
    ctx.openRecapModal(found?.id || "");
    if (!found) setTimeout(() => {
      const field = document.getElementById("recap-title");
      if (!field.value) { field.value = d.title; field.dispatchEvent(new Event("input", { bubbles: true })); }
    }, 200);
    return;
  }
  const existing = ctx.state.fieldNotes.find((n) => n.title.trim().toLowerCase() === d.title.toLowerCase());
  ctx.openFieldNoteModal(existing?.id || "");
  if (existing) return;
  // Let the editor restore any unsaved draft before prefilling an empty one.
  setTimeout(() => {
    for (const [id, value] of [["field-note-title", d.title], ["field-note-excerpt", d.excerpt], ["field-note-content", d.note]]) {
      const field = document.getElementById(id);
      if (!field.value && value) { field.value = value; field.dispatchEvent(new Event("input", { bubbles: true })); }
    }
  }, 200);
}

function detail(row) {
  const d = row.data;
  const linkedIn = d.posts.map((post) => {
    const status = el("span", {}, chip(state(post)));
    const box = el("textarea", { class: "textarea mk-text", "aria-label": post.label });
    box.value = post.text;
    box.rows = Math.max(5, post.text.split("\n").length + 3);
    const update = () => status.replaceChildren(chip(state(post)));
    box.addEventListener("input", () => { post.text = box.value; update(); });
    const keep = el("button", { type: "button", class: "primary-button", onclick: () => save(row, keep) }, "Save");
    const done = el("button", { type: "button", class: "secondary-button", onclick: async () => {
      post.posted = !post.posted;
      if (!(await save(row, done))) post.posted = !post.posted;
      update(); done.textContent = post.posted ? "Not posted yet" : "Mark as posted";
    } }, post.posted ? "Not posted yet" : "Mark as posted");
    return el("section", { class: `mk-card${focus === d.posts.indexOf(post) ? " mk-focus" : ""}`, "data-piece": d.posts.indexOf(post) },
      el("div", { class: "mk-head" }, el("h3", {}, `${post.label.startsWith("Second") ? "Second LinkedIn post" : "LinkedIn post"} · ${day(post.date)}`), status),
      box,
      ...(post.text.match(/https:\/\/[^\s)]+/g) ?? []).map((url) => el("a", { class: "mk-link", href: url, target: "_blank", rel: "noopener" }, "Open link: " + url.replace(/^https:\/\/(www\.)?/, "").replace(/\/$/, ""))),
      el("div", { class: "mk-actions" }, keep,
        el("button", { type: "button", class: "secondary-button", onclick: () => navigator.clipboard.writeText(post.text).then(() => ctx.showToast("Copied.")) }, "Copy"),
        done));
  });
  return el("div", { class: "mk-detail" },
    el("button", { type: "button", class: "quiet-button", onclick: () => show(from) }, from === "calendar" ? "← Calendar" : "← All posts"),
    el("h2", { class: "mk-title" }, d.title),
    el("p", { class: "mk-sub" }, `${day(d.date)} · your voice note by ${d.by}`),
    d.story ? null : el("section", { class: `mk-card${focus === "note" ? " mk-focus" : ""}`, "data-piece": "note" },
      el("div", { class: "mk-head" }, el("h3", {}, kindName(d)), chip(published(d) ? ["posted", "✓ Posted"] : d.note ? ["ready", "Draft written · needs your OK"] : ["needs", "Needs your voice note"])),
      el("p", {}, d.angle),
      el("p", { class: "mk-sub" }, "Tell me in 2 minutes:"),
      el("ul", {}, ...d.record.map((r) => el("li", {}, r))),
      d.note ? el("details", {}, el("summary", {}, "Read the draft"), el("div", { class: "mk-draft" }, d.note.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1"))) : null,
      el("div", { class: "mk-actions" }, el("button", { type: "button", class: "primary-button", onclick: () => startNote(row) }, d.note ? "Open in editor" : `Start the ${kindName(d)}`))),
    d.story ? el("section", { class: "mk-card" }, el("p", {}, `${d.angle}`), el("ul", {}, ...d.record.map((r) => el("li", {}, r)))) : null,
    ...linkedIn);
}

function list() {
  if (open) return detail(rows.find((r) => r.id === open));
  const todo = posts().filter((r) => !allPosted(r.data));
  const done = posts().filter((r) => allPosted(r.data));
  const tab = (key, label) => el("button", { type: "button", class: `filter-button${listTab === key ? " active" : ""}`, onclick: () => { listTab = key; render(); } }, label);
  const shown = listTab === "posted" ? done : todo;
  const items = shown.map((r) => {
    const d = r.data;
    const left = d.posts.filter((p) => !p.posted);
    const status = !left.length ? ["posted", "✓ Posted"] : left.length < d.posts.length ? ["ready", `${d.posts.length - left.length} of ${d.posts.length} posted`] : d.note ? ["ready", "Draft ready for your OK"] : ["needs", "Needs your words"];
    return el("button", { type: "button", class: "mk-row", onclick: () => show("posts", r.id) },
      el("span", { class: "mk-date" }, el("strong", {}, day(d.date, { day: "numeric" })), day(d.date, { month: "short" })),
      el("span", { class: "mk-row-text" }, el("strong", {}, d.title), el("span", { class: "ss-pills" }, catPill(d.story ? "linkedin" : isRecap(d) ? "recap" : "field-note"), chip(status)),
        el("span", {}, d.story ? "LinkedIn only" : `${kindName(d)} + ${d.posts.length} LinkedIn post${d.posts.length > 1 ? "s" : ""}`)));
  });
  return el("div", {},
    el("div", { class: "filters mk-months" }, tab("todo", `To do (${todo.length})`), tab("posted", `Posted (${done.length})`)),
    shown.length ? el("div", { class: "mk-list" }, ...items) : el("div", { class: "empty-state" }, el("strong", {}, listTab === "posted" ? "Nothing posted yet" : "All posted"), listTab === "posted" ? "Posts move here once you mark them as posted." : ""));
}

function strategy() {
  const s = rows.find((r) => r.id === "strategy").data;
  return el("div", {},
    el("h2", { class: "mk-title" }, s.title), el("p", { class: "mk-intro" }, s.intro),
    ...s.groups.map((g, i) => el("details", { class: "mk-card", open: i === 0 }, el("summary", {}, g.h),
      el("dl", {}, ...g.rows.flatMap(([k, v]) => [el("dt", {}, k), el("dd", {}, v)])))));
}

function render() {
  if (!rows) return;
  const tab = (key, label) => el("button", { type: "button", class: `filter-button${view === key ? " active" : ""}`, onclick: () => show(key) }, label);
  root().replaceChildren(
    el("div", { class: "filters mk-tabs" }, tab("calendar", "Calendar"), tab("posts", "Posts"), tab("strategy", "Strategy")),
    view === "calendar" ? calendar() : view === "posts" ? list() : strategy());
}

// Home changes target dates too; reload before the next look so old copies are never saved back.
export function forgetPlan() { rows = null; }

export function initMarketing(context) {
  if (ctx) return;
  ctx = context;
  const section = root();
  new MutationObserver(async () => {
    if (section.classList.contains("hidden")) return;
    if (!rows) {
      section.replaceChildren(el("p", {}, "Loading…"));
      try { await load(); } catch {
        section.replaceChildren(el("div", { class: "empty-state" }, el("strong", {}, "Couldn't load the plan"), "Refresh the page to try again."));
        return;
      }
    }
    open = null;
    render();
  }).observe(section, { attributes: true, attributeFilter: ["class"] });
}
