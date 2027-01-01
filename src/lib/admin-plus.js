// Home, autosaved drafts, instant publishing, shorter event form and picture pickers.
// Layered on top of the existing admin: every original field keeps its id and behaviour.

import { draftRows, loadDrafts } from "./drafts.js";
import { catPill, eventKind } from "./cat-pill.js";
import { swapped } from "./note-art.js";

const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => Array.from(root.querySelectorAll(s));
const el = (tag, attrs = {}, ...children) => {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith("on")) node.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) node.setAttribute(k, v === true ? "" : v);
  }
  node.append(...children.filter((c) => c != null));
  return node;
};
const button = (label, onclick, cls = "secondary-button") =>
  el("button", { type: "button", class: cls, onclick }, label);

const PRODUCTION_HOSTS = ["soleilandstone.com", "www.soleilandstone.com"];
const isLocal = () => ["localhost", "127.0.0.1"].includes(location.hostname);
export const isPreview = () => !PRODUCTION_HOSTS.includes(location.hostname) && !isLocal();
export const adminRedirect = (production) => (isPreview() ? `${location.origin}/admin/` : production);

// Google sign-in always returns to the live site, so previews use the emailed code instead.
if (typeof document !== "undefined") {
  document.addEventListener("click", (event) => {
    if (!isPreview() || !event.target.closest?.("#google-login-button")) return;
    event.stopImmediatePropagation();
    event.preventDefault();
    location.assign("/admin/login/");
  }, true);
}

let ctx = null;

/* ---------------- Publishing ---------------- */

const PUBLIC_TABLES = /\/rest\/v1\/(events|field_notes|event_recaps|media|communities|organizations|people|event_speakers|event_sponsors|featured_content|field_note_events)(\?|$)/;
const PENDING_KEY = "ss-publish-requested";
let publishTimer = null;
let pollTimer = null;

export async function cmsFetch(input, init) {
  const response = await fetch(input, init);
  const url = typeof input === "string" ? input : input.url ?? String(input);
  const method = (init?.method ?? input?.method ?? "GET").toUpperCase();
  if (response.ok && method !== "GET" && method !== "HEAD" && PUBLIC_TABLES.test(url)) queuePublish();
  return response;
}

function queuePublish() {
  localStorage.setItem(PENDING_KEY, String(Date.now()));
  setPill("busy", "Updating website…");
  clearTimeout(publishTimer);
  publishTimer = setTimeout(publishNow, 8000);
}

function setPill(kind, text, retry = false) {
  const pill = $("#ss-pill");
  if (!pill) return;
  pill.dataset.kind = kind;
  pill.replaceChildren(el("span", {}, text));
  if (retry) pill.append(button("Retry", publishNow, "ss-link"));
}

async function publishNow() {
  clearTimeout(publishTimer);
  publishTimer = null;
  localStorage.setItem(PENDING_KEY, String(Date.now()));
  setPill("busy", "Updating website…");
  try {
    const { data } = await ctx.supabase.auth.getSession();
    const res = await fetch("/api/publish", {
      method: "POST",
      keepalive: true,
      headers: { authorization: `Bearer ${data.session?.access_token ?? ""}` },
    });
    const body = await res.json();
    if (!res.ok) throw new Error(body.error);
    if (body.preview) {
      localStorage.removeItem(PENDING_KEY);
      setPill("preview", "Preview: live site not rebuilt");
      return;
    }
    watchBuild();
  } catch {
    setPill("error", "Website not updated", true);
  }
}

async function siteStatus() {
  const [{ data, error }, built] = await Promise.all([
    ctx.supabase.from("cms_publication_state").select("updated_at").eq("id", 1).maybeSingle(),
    fetch(`/publication.json?t=${Date.now()}`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)),
  ]);
  if (error || !built?.builtAt) return { known: false };
  const builtAt = new Date(built.builtAt).getTime();
  const released = [...ctx.state.fieldNotes, ...ctx.state.recaps].some((item) => {
    const at = item.status === "published" && item.published_at ? new Date(item.published_at).getTime() : 0;
    return at > builtAt && at <= Date.now();
  });
  const newer = data && (!built.state || new Date(data.updated_at) > new Date(built.state));
  return { known: true, builtAt, stale: Boolean(newer || released) };
}

function watchBuild() {
  clearTimeout(pollTimer);
  const requested = Number(localStorage.getItem(PENDING_KEY) || 0);
  const check = async () => {
    const status = await siteStatus().catch(() => ({ known: false }));
    // Allow for a small difference between this device's clock and the build server.
    if (status.known && status.builtAt > requested - 5000) {
      localStorage.removeItem(PENDING_KEY);
      setPill("ok", "Website up to date");
      return;
    }
    if (Date.now() - requested > 6 * 60000) return setPill("error", "Update delayed", true);
    pollTimer = setTimeout(check, 15000);
  };
  pollTimer = setTimeout(check, 15000);
}

async function initialStatus() {
  if (isPreview()) return setPill("preview", "Preview: saves change real content");
  const status = await siteStatus().catch(() => ({ known: false }));
  const requested = Number(localStorage.getItem(PENDING_KEY) || 0);
  if (requested && status.known && status.builtAt < requested - 5000) return publishNow();
  if (!status.known) return setPill("error", "Website status unknown", true);
  localStorage.removeItem(PENDING_KEY);
  if (status.stale) return publishNow();
  setPill("ok", "Website up to date");
}

/* ---------------- Autosaved drafts ---------------- */

const EDITORS = {
  event: { modal: "#event-modal", form: "#event-form", record: "#event-record-id", title: "#event-title", label: "Event", open: (id) => ctx.openEventModal(id) },
  "field-note": { modal: "#field-note-modal", form: "#field-note-form", record: "#field-note-record-id", title: "#field-note-title", label: "Field Note", open: (id) => ctx.openFieldNoteModal(id) },
  recap: { modal: "#recap-modal", form: "#recap-form", record: "#recap-record-id", title: "#recap-title", label: "Recap", open: (id) => ctx.openRecapModal(id) },
};
const sessions = {};
const REPEATERS = { speakers: ["#event-speaker-list", ".event-speaker-card", "addEventSpeakerEntry"], sponsors: ["#event-sponsor-list", ".event-sponsor-card", "addEventSponsorEntry"] };

const prefix = () => `ss-draft:${ctx.state.user?.id ?? "me"}:`;
const draftKey = (type, id) => `${prefix()}${type}:${id || "new"}`;
const readDraft = (key) => {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
};
const writeDraft = (key, value) => {
  try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
};

const fieldValue = (f) =>
  f.type === "checkbox" ? f.checked : f.multiple ? Array.from(f.selectedOptions, (o) => o.value) : f.value;

function serialize(type) {
  const form = $(EDITORS[type].form);
  const fields = {};
  for (const f of $$("input[id], select[id], textarea[id]", form)) {
    if (f.type === "file" || f.dataset.plus !== undefined || f.closest(".repeat-card")) continue;
    fields[f.id] = fieldValue(f);
  }
  const lists = {};
  if (type === "event") {
    for (const [name, [list, card]] of Object.entries(REPEATERS)) {
      lists[name] = $$(`${list} ${card}`).map((c) => ({
        id: c.dataset.recordId || "",
        values: $$("input:not([type=file]), select, textarea", c).map(fieldValue),
      }));
    }
  }
  return { fields, lists };
}

function setValue(f, value) {
  if (f.type === "checkbox") f.checked = value;
  else if (f.multiple) Array.from(f.options).forEach((o) => { o.selected = value.includes(o.value); });
  else f.value = value;
}

function apply(type, snapshot) {
  const fill = () => {
    for (const [id, value] of Object.entries(snapshot.fields)) {
      const f = document.getElementById(id);
      if (f) setValue(f, value);
    }
  };
  fill();
  $$("select", $(EDITORS[type].form)).forEach((s) => s.dispatchEvent(new Event("change", { bubbles: true })));
  fill();
  if (type === "event") {
    for (const [name, [list, card, add]] of Object.entries(REPEATERS)) {
      const saved = snapshot.lists?.[name] ?? [];
      $(list).innerHTML = "";
      saved.forEach((entry) => {
        ctx[add]({ id: entry.id });
        const node = $$(`${list} ${card}`).at(-1);
        $$("input:not([type=file]), select, textarea", node).forEach((f, i) => {
          setValue(f, entry.values[i] ?? "");
          if (f.tagName === "SELECT") f.dispatchEvent(new Event("change", { bubbles: true }));
        });
      });
    }
    ctx.syncEventConditionalFields();
    ctx.renderEventAdditionalImage();
  } else {
    $(type === "recap" ? "#recap-content" : "#field-note-content")?.dispatchEvent(new Event("input", { bubbles: true }));
  }
}

function note(type, text, ...actions) {
  const body = $(`${EDITORS[type].form} .modal-body`);
  $(".ss-note", body)?.remove();
  if (text) body.prepend(el("div", { class: "ss-note" }, el("span", {}, text), ...actions));
}

const clock = (at) => new Date(at).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

function autosave(type) {
  const s = sessions[type];
  if (!s) return;
  const current = JSON.stringify(serialize(type));
  if (current === s.last) return;
  s.last = current;
  const status = $(`${EDITORS[type].form} .ss-saved`);
  if (current === s.baseline) {
    localStorage.removeItem(s.key);
    if (status) status.textContent = "";
    return;
  }
  const ok = writeDraft(s.key, {
    type, id: s.id, at: Date.now(), baseline: s.baseline, data: JSON.parse(current),
    title: $(EDITORS[type].title).value.trim(),
  });
  if (status) status.textContent = ok ? "Draft saved on this device" : "Draft could not be saved";
}

function startSession(type) {
  const editor = EDITORS[type];
  const id = $(editor.record).value;
  const key = draftKey(type, id);
  const baseline = JSON.stringify(serialize(type));
  sessions[type] = { id, key, baseline, last: baseline };
  note(type, "");
  const saved = $(`${editor.form} .ss-saved`);
  if (saved) saved.textContent = "";

  const restore = (draft) => {
    apply(type, draft.data);
    note(type, `Restored unsaved changes from ${clock(draft.at)}`, button("Discard", () => discard(type, key), "ss-link"));
  };
  const older = readDraft(`${key}:older`);
  const draft = readDraft(key);
  if (draft) {
    if (!id || draft.baseline === baseline) restore(draft);
    else {
      // The record changed since this draft was typed: never overwrite it without asking.
      writeDraft(`${key}:older`, draft);
      localStorage.removeItem(key);
    }
  }
  const stale = readDraft(`${key}:older`) ?? older;
  if (stale) {
    note(type, `Unsaved changes from ${clock(stale.at)}, made on an older version`,
      button("Restore", () => { localStorage.removeItem(`${key}:older`); restore(stale); }, "ss-link"),
      button("Discard", () => { localStorage.removeItem(`${key}:older`); note(type, ""); }, "ss-link"));
  }
  sessions[type].timer = setInterval(() => autosave(type), 1000);
  refreshPickers($(editor.form));
}

function discard(type, key) {
  if (!confirm("Discard these unsaved changes?")) return;
  localStorage.removeItem(key);
  const id = sessions[type].id;
  clearInterval(sessions[type].timer);
  delete sessions[type];
  EDITORS[type].open(id);
  startSession(type);
  renderHome();
}

export function draftSaved(type) {
  const s = sessions[type];
  if (!s) return;
  clearInterval(s.timer);
  localStorage.removeItem(s.key);
  delete sessions[type];
}

function endSession(type) {
  const s = sessions[type];
  if (!s) return;
  autosave(type);
  clearInterval(s.timer);
  delete sessions[type];
  if (readDraft(s.key)) ctx.showToast("Kept as an unsaved draft. Find it on Home.");
  renderHome();
}

function watchEditors() {
  for (const [type, editor] of Object.entries(EDITORS)) {
    const modal = $(editor.modal);
    new MutationObserver(() => {
      const open = !modal.classList.contains("hidden");
      if (open && !sessions[type]) startSession(type);
      if (!open && sessions[type]) endSession(type);
    }).observe(modal, { attributes: true, attributeFilter: ["class"] });
    $(`${editor.form} .modal-header > div`)?.append(el("p", { class: "ss-saved", "aria-live": "polite" }));
  }
  const flush = () => Object.keys(sessions).forEach(autosave);
  window.addEventListener("pagehide", () => { flush(); if (publishTimer) publishNow(); });
  document.addEventListener("visibilitychange", () => { if (document.hidden) flush(); });
}

/* ---------------- Picture and event pickers ---------------- */

const PICTURES = ["event-cover-media", "event-community-track-media", "event-industry-logo-media", "field-note-hero-media", "recap-hero-media"];
const pickers = [];

function picturePicker(select) {
  const search = el("input", { class: "input", type: "search", placeholder: "Search pictures", "data-plus": "" });
  const grid = el("div", { class: "ss-thumbs" });
  let all = false;
  let signature = "";
  const render = (force) => {
    const next = `${select.value}|${select.options.length}|${search.value}|${all}`;
    if (!force && next === signature) return;
    signature = next;
    const q = search.value.trim().toLowerCase();
    const options = Array.from(select.options).filter((o) => o.value && o.text.toLowerCase().includes(q));
    const isLogo = (o) => ctx.state.media.find((m) => String(m.id) === o.value)?.media_kind === "logo";
    // Chosen first, then photos before logos (logo fields only hold logos anyway).
    options.sort((a, b) => (b.value === select.value) - (a.value === select.value) || isLogo(a) - isLogo(b));
    const shown = all || q ? options : options.slice(0, 7);
    grid.replaceChildren(...shown.map((o) => {
      const media = ctx.state.media.find((m) => String(m.id) === o.value);
      return el("button", {
        type: "button", class: "ss-thumb", title: o.text, "aria-label": o.text,
        "aria-pressed": String(o.value === select.value),
        onclick: () => {
          select.value = o.value === select.value ? "" : o.value;
          select.dispatchEvent(new Event("change", { bubbles: true }));
          render();
        },
      }, media?.public_url ? el("img", { src: media.public_url, alt: "", loading: "lazy" }) : el("span", {}, o.text));
    }));
    if (!q && options.length > 7) grid.append(button(all ? "Fewer" : `All ${options.length}`, () => { all = !all; render(); }, "ss-thumb ss-more"));
  };
  search.addEventListener("input", () => render());
  select.classList.add("ss-hidden");
  select.after(search, grid);
  return render;
}

function eventPicker(select) {
  const search = el("input", { class: "input", type: "search", placeholder: "Search events", "data-plus": "" });
  const list = el("div", { class: "ss-options" });
  let signature = "";
  const render = (force) => {
    const chosen = Array.from(select.selectedOptions, (o) => o.value).filter(Boolean);
    const next = `${chosen.join()}|${select.options.length}|${search.value}`;
    if (!force && next === signature) return;
    signature = next;
    const q = search.value.trim().toLowerCase();
    const options = Array.from(select.options).filter((o) => o.value);
    const picked = options.filter((o) => chosen.includes(o.value));
    const rest = options.filter((o) => !chosen.includes(o.value) && o.text.toLowerCase().includes(q)).slice(0, q ? 30 : 5);
    list.replaceChildren(...[...picked, ...rest].map((o) => el("button", {
      type: "button", class: "ss-option", "aria-pressed": String(chosen.includes(o.value)),
      onclick: () => {
        if (select.multiple) o.selected = !o.selected;
        else select.value = chosen.includes(o.value) ? "" : o.value;
        select.dispatchEvent(new Event("change", { bubbles: true }));
        render();
      },
    }, o.text)));
  };
  search.addEventListener("input", () => render());
  select.classList.add("ss-hidden");
  // The original single select is "required"; a hidden required field would block saving silently.
  if (select.required) select.required = false;
  select.after(search, list);
  return render;
}

function setupPickers() {
  PICTURES.forEach((id) => { const s = document.getElementById(id); if (s) pickers.push([s, picturePicker(s)]); });
  ["field-note-related-events", "recap-event-id"].forEach((id) => { const s = document.getElementById(id); if (s) pickers.push([s, eventPicker(s)]); });
  setInterval(() => pickers.forEach(([s, render]) => { if (!s.closest(".modal-backdrop.hidden")) render(); }), 600);
}
const refreshPickers = (form) => pickers.forEach(([s, render]) => { if (form.contains(s)) render(true); });

/* ---------------- Shorter event form ---------------- */

function shortenEventForm() {
  const body = $("#event-form .modal-body");
  const fieldOf = (id) => document.getElementById(id)?.closest(".form-field");
  const byId = (id) => document.getElementById(id);
  const sections = $$(":scope > .form-section", body);
  const location = sections.find((s) => s.contains(byId("event-venue")));
  const images = sections.find((s) => s.contains(byId("event-cover-media")));
  const details = sections.find((s) => s.contains(byId("event-title")));
  if (!location || !images || !details) return;

  const essentials = el("div", { class: "form-grid ss-essentials" },
    fieldOf("event-title"), fieldOf("event-start-date"), fieldOf("event-end-date"),
    fieldOf("event-participation"), fieldOf("event-community"), fieldOf("event-type"),
    fieldOf("event-cover-media"),
    byId("industry-event-logo-field"), byId("hardware-community-image-field"));
  const fold = (title, ...nodes) => el("details", { class: "ss-fold" }, el("summary", {}, title), el("div", { class: "form-grid" }, ...nodes));
  const description = fold("Description", fieldOf("event-description"), fieldOf("event-full-description"));
  const place = fold("Location", ...["event-venue", "event-city", "event-region", "event-country", "event-address"].map(fieldOf));
  const more = fold("Label, button and extra image", fieldOf("event-status"), fieldOf("event-type-label"), fieldOf("event-button-label"), byId("event-image-url").closest(".form-field"));
  const hosted = byId("hosted-event-section");
  $(".form-section-body", hosted).prepend(el("div", { class: "form-grid" }, byId("event-registrations-field"), byId("event-attendees-field")));

  // Anything not placed above (e.g. the Feature switch) moves into the last fold; nothing is dropped.
  [location, images].forEach((section) => $$(".form-section-body .form-grid > *", section).forEach((n) => $(".form-grid", more).append(n)));
  [location, images].forEach((section) => $$(".form-section-body > :not(.form-grid)", section).forEach((n) => $(".form-grid", more).append(n)));
  $("summary", more).textContent = "Unpublish, label, button and extra image";

  details.replaceWith(essentials);
  essentials.after(description, place, hosted, more);
  location.remove();
  images.remove();
}

/* ---------------- Articles: title, photo, text first ---------------- */

function simplifyArticle(type) {
  const body = $(`${EDITORS[type].form} .modal-body`);
  const fieldOf = (id) => document.getElementById(id)?.closest(".form-field");
  const keys = type === "recap"
    ? ["recap-title", "recap-event-id", "recap-hero-media", "recap-content", "recap-picture-list", "recap-excerpt"]
    : ["field-note-title", "field-note-category", "field-note-hero-media", "field-note-content", "field-note-picture-list", "field-note-excerpt"];
  const main = keys.map(fieldOf).filter(Boolean);
  main.forEach((n) => n.classList.add("full"));
  const essentials = el("div", { class: "form-grid ss-essentials" }, ...main);
  const rest = Array.from(body.children).filter((n) => !n.classList.contains("ss-note"));
  const more = el("details", { class: "ss-fold" }, el("summary", {}, "More options: schedule, unpublish, search settings"), el("div", { class: "ss-fold-body" }, ...rest));
  body.append(essentials, more);
}

/* ---------------- One Publish button ---------------- */

const STATE_LIST = { event: "events", "field-note": "fieldNotes", recap: "recaps" };
const publishers = [];

function addPublishButton(type) {
  const editor = EDITORS[type];
  const form = $(editor.form);
  const save = $("[type=submit]", form);
  const select = document.getElementById(`${type}-status`);
  const savedStatus = () => ctx.state[STATE_LIST[type]].find((i) => String(i.id) === $(editor.record).value)?.status;
  const choose = (value) => { select.value = value; select.dispatchEvent(new Event("change", { bubbles: true })); };
  const publish = button("Publish", () => {
    if (!form.reportValidity()) return;
    choose("published");
    form.requestSubmit(save);
  }, "primary-button ss-publish");
  save.after(publish);
  // "Save draft" must never publish, even after a Publish attempt that failed.
  save.addEventListener("click", () => { if (select.value === "published" && savedStatus() !== "published") choose("draft"); });
  publishers.push(() => {
    const value = select.value;
    const live = savedStatus() === "published";
    const offer = value !== "scheduled" && value !== "archived" && !live;
    publish.hidden = !offer;
    publish.disabled = save.disabled;
    save.classList.toggle("primary-button", !offer);
    save.classList.toggle("secondary-button", offer);
    const label = offer ? "Save draft" : value === "scheduled" ? "Schedule" : live && value === "published" ? "Update" : live && value === "draft" ? "Unpublish" : "Save";
    if (!save.disabled && save.textContent.trim() !== label) save.textContent = label;
  });
}

function setupPublishing() {
  Object.keys(EDITORS).forEach(addPublishButton);
  setInterval(() => publishers.forEach((sync) => sync()), 300);
}

/* ---------------- Preview before publishing ---------------- */

const val = (id) => document.getElementById(id)?.value.trim() ?? "";
const mediaUrl = (id) => ctx.state.media.find((m) => String(m.id) === val(id))?.public_url ?? "";
const lines = (text) => text.split("\n").map((l) => l.trim()).filter(Boolean);
const pairs = (id) => lines(val(id)).map((l) => {
  const at = l.indexOf("::");
  return at === -1 ? [l, ""] : [l.slice(0, at).trim(), l.slice(at + 2).trim()];
});
// The date readers will see: the scheduled one, the original one, or today.
function publishDate(type, items) {
  const scheduled = val(`${type}-status`) === "scheduled" && val(`${type}-published-at`);
  return scheduled || items.find((i) => i.id === val(`${type}-record-id`))?.published_at || new Date().toISOString();
}

const PREVIEW = {
  event: () => ({
    title: val("event-title"), startDate: val("event-start-date"), endDate: val("event-end-date"),
    participation: val("event-participation"), city: val("event-city"), description: val("event-description"),
    image: mediaUrl("event-cover-media") || val("event-image-url"),
    partners: lines(val("event-partners")),
    sponsors: $$("#event-sponsor-list .sponsor-name").map((i) => i.value.trim()).filter(Boolean),
    speakers: $$("#event-speaker-list .event-speaker-card").map((c) => [".speaker-name", ".speaker-title", ".speaker-company"].map((s) => $(s, c).value.trim()).filter(Boolean).join(" · ")).filter(Boolean),
  }),
  "field-note": () => ({
    title: val("field-note-title"), excerpt: val("field-note-excerpt"), category: val("field-note-category"),
    content: val("field-note-content"), hero: mediaUrl("field-note-hero-media"),
    minutes: val("field-note-reading-minutes"), published: publishDate("field-note", ctx.state.fieldNotes),
  }),
  recap: () => {
    const event = ctx.state.events.find((e) => e.id === val("recap-event-id"));
    const [label, name, url] = ["label", "name", "url"].map((k) => val(`recap-photo-credit-${k}`));
    return {
      title: val("recap-title"), eyebrow: val("recap-eyebrow"), excerpt: val("recap-excerpt"), content: val("recap-content"),
      hero: mediaUrl("recap-hero-media"), minutes: val("recap-reading-minutes"), published: publishDate("recap", ctx.state.recaps),
      tags: [...new Set(val("recap-tags").split(/,|\n/).map((t) => t.trim()).filter(Boolean))],
      stats: pairs("recap-stats").map(([value, l]) => ({ value, label: l })).filter((x) => x.value),
      links: pairs("recap-links").filter(([l, u]) => l && u).map(([l, u]) => ({ label: l, url: u })),
      credit: label || name || url ? { label: label || "Photography", name, url } : null,
      event: event ? { city: event.city, date: event.start_date, community: Boolean(event.community_id) } : null,
    };
  },
};

function closePreview() {
  $("#ss-preview")?.remove();
  document.removeEventListener("keydown", escapePreview, true);
}
const escapePreview = (e) => { if (e.key === "Escape") { e.stopPropagation(); closePreview(); } };

function showPreview(type) {
  if (!writeDraft("ss-preview", PREVIEW[type]())) return ctx.showToast("Preview could not be opened on this device.", "error");
  closePreview();
  const frame = el("iframe", { src: `/admin/preview/${type}/`, title: "Preview of the public page" });
  const size = (phone) => {
    frame.classList.toggle("ss-phone", phone);
    bar.querySelectorAll("[data-size]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.size === (phone ? "phone" : "desktop"))));
  };
  const tab = (name, phone) => {
    const b = button(name, () => size(phone), "ss-tab");
    b.dataset.size = phone ? "phone" : "desktop";
    return b;
  };
  const bar = el("div", { class: "ss-preview-bar" }, el("strong", {}, "Preview · not published"),
    tab("Desktop", false), tab("Phone", true), button("Back to editing", closePreview, "ss-tab"));
  document.body.append(el("div", { id: "ss-preview", role: "dialog", "aria-modal": "true", "aria-label": "Preview" }, bar, frame));
  size(window.innerWidth <= 700);
  document.addEventListener("keydown", escapePreview, true);
}

function addPreviewButtons() {
  for (const [type, editor] of Object.entries(EDITORS)) {
    const save = $(`${editor.form} [type=submit]`);
    save?.before(button("Preview", () => showPreview(type), "secondary-button ss-preview-button"));
  }
}

/* ---------------- Home ---------------- */

const home = el("div", { id: "ss-home" });
let homeQueued = false;
let showAllAttention = false;

function openAndFocus(type, id, selector) {
  EDITORS[type].open(id);
  setTimeout(() => {
    const target = selector && $(selector)?.closest(".form-field");
    target?.closest("details")?.setAttribute("open", "");
    target?.scrollIntoView({ block: "center" });
  }, 100);
}

const FIELDS = {
  events: { "Primary image": "#event-cover-media", "Community image": "#event-community-track-media", "Industry event logo": "#event-industry-logo-media", Description: "#event-description", Location: "#event-venue" },
  "field-notes": { "Hero image": "#field-note-hero-media", "Short description": "#field-note-excerpt", "Article content": "#field-note-content" },
  recaps: { "Hero image": "#recap-hero-media", "Short description": "#recap-excerpt", "Recap content": "#recap-content" },
};
const TYPE = { events: "event", "field-notes": "field-note", recaps: "recap" };

function row(title, sub, ...actions) {
  return el("div", { class: "ss-row" }, el("div", { class: "ss-row-text" }, el("strong", {}, title),
    el("span", Array.isArray(sub) ? { class: "ss-draft-meta" } : {}, ...[].concat(sub))), ...actions);
}
const card = (title, ...children) => el("section", { class: "ss-card" }, el("h2", {}, title), ...children);

async function createFromLink(input) {
  const url = input.value.trim();
  if (!url) return input.focus();
  const key = draftKey("event", "");
  if (readDraft(key)) {
    if (!confirm("You have an unfinished new event. Replace it with this link?")) return;
    localStorage.removeItem(key);
  }
  ctx.openEventModal("");
  $("#event-url").value = url;
  input.value = "";
  await ctx.importEventFromUrl();
}

const linkInput = el("input", { class: "input", type: "url", placeholder: "Or paste a Luma, Eventship or Meetup link", "data-plus": "", "aria-label": "Event link" });
linkInput.addEventListener("keydown", (e) => { if (e.key === "Enter") createFromLink(linkInput); });
const tile = (title, sub, onclick) => el("button", { type: "button", class: "ss-tile", onclick }, el("strong", {}, title), el("span", {}, sub));
const headline = el("h2", { class: "ss-headline" }, "What are you ", el("em", {}, "adding?"));
const starter = el("section", { class: "ss-start" }, headline,
  el("div", { class: "ss-tiles" },
    tile("Event", "Date, place, picture", () => ctx.openEventModal("")),
    tile("Field Note", "Write an article", () => ctx.openFieldNoteModal("")),
    tile("Recap", "After an event", () => ctx.openRecapModal("")),
    tile("Photo", "Photos and logos", () => $('[data-section="media"]').click())),
  el("div", { class: "ss-import" }, linkInput, button("Import", () => createFromLink(linkInput), "primary-button")));

/* ---------------- Website-style header ---------------- */

function setupHeader() {
  const sidebar = $("#sidebar");
  const nav = $("#website-sidebar-nav");
  const item = (key) => $(`[data-section="${key}"]`, nav);
  const label = (key, text) => { const span = item(key)?.querySelector("span"); if (span) span.textContent = text; };
  label("field-notes", "Field Notes");
  label("recaps", "Recaps");
  label("media", "Photos");
  const more = el("details", { class: "ss-more-menu" }, el("summary", {}, "More"), el("div", {}));
  ["features", "communities", "organizations", "people", "evidence"].forEach((k) => item(k) && more.lastChild.append(item(k)));
  const signout = $("#signout-button");
  more.lastChild.append(signout);
  signout.className = "nav-button";
  $$(".sidebar-group-label", nav).forEach((n) => n.remove());
  nav.append(more, el("a", { class: "ss-view", href: "/", target: "_blank", rel: "noopener" }, "View site"));
  const toggle = el("button", { type: "button", class: "ss-burger", "aria-label": "Menu", onclick: () => sidebar.classList.toggle("open") }, "\u2630");
  const brand = $(".admin-brand", sidebar);
  brand.replaceChildren(el("img", { src: "/brand/v2/lockup.png", alt: "Soleil & Stone" }));
  brand.after(toggle);
  nav.addEventListener("click", (e) => { if (e.target.closest(".nav-button")) { more.open = false; sidebar.classList.remove("open"); window.scrollTo(0, 0); } });
  document.addEventListener("click", (e) => { if (!e.target.closest(".ss-more-menu")) more.open = false; });
}

/* ---------------- Pictures on list rows, whole row opens ---------------- */

const THUMB_KEYS = { "data-edit-event": "events", "data-edit-field-note": "fieldNotes", "data-edit-recap": "recaps" };

// Category and status pills lead the line under each title.
function tagRow(row, kind) {
  const meta = row.querySelector(".row-meta");
  if (!meta) return;
  const pills = el("span", { class: "ss-pills" }, ...(kind ? [catPill(kind)] : []));
  const status = meta.querySelector(".status-pill");
  if (status) pills.append(status);
  while (meta.lastElementChild?.textContent.trim() === "\u2022") meta.lastElementChild.remove();
  meta.prepend(pills);
}

// Communities, organizations and speakers have no category, just the status pill up front.
function tagPlainRows() {
  $$("[data-edit-community], [data-edit-organization], [data-edit-person]").forEach((edit) => {
    const row = edit.closest(".content-row");
    if (!row || row.querySelector(".ss-pills")) return;
    tagRow(row);
  });
}

// Photo cards: kind and status as the same pills as everywhere else.
function tagMedia() {
  $$("#media-grid .media-meta:not([data-ss-done])").forEach((meta) => {
    const [kind, status] = meta.textContent.split("\u00b7").map((t) => t.trim().toLowerCase());
    meta.dataset.ssDone = "1";
    meta.replaceChildren(catPill(kind === "logo" ? "logo" : "photo"), el("span", { class: `status-pill ${status}` }, status));
  });
}

function decorateRows() {
  tagPlainRows();
  tagMedia();
  for (const [attr, list] of Object.entries(THUMB_KEYS)) {
    $$(`.content-row [${attr}]`).forEach((edit) => {
      const row = edit.closest(".content-row");
      if (row.dataset.ssDone) return;
      row.dataset.ssDone = "1";
      const record = ctx.state[list].find((i) => String(i.id) === edit.getAttribute(attr));
      tagRow(row, list === "events" ? eventKind(record) : list === "recaps" ? "recap" : "field-note");
      const mediaId = record?.cover_media_id || record?.hero_media_id;
      const url = ctx.state.media.find((m) => String(m.id) === String(mediaId))?.public_url || record?.image_url;
      // Field Note rows show the same cover as the public page.
      row.prepend(url ? el("img", { class: "ss-row-img", src: list === "fieldNotes" ? swapped(url) : url, alt: "", loading: "lazy" }) : el("span", { class: "ss-row-img", "aria-hidden": "true" }));
      row.addEventListener("click", (e) => { if (!e.target.closest("button, a, input, select")) edit.click(); });
    });
  }
}

function watchLists() {
  ["events-list", "field-notes-list", "recaps-list", "communities-list", "organizations-list", "people-list", "media-grid"].forEach((id) => {
    const list = document.getElementById(id);
    if (list) new MutationObserver(decorateRows).observe(list, { childList: true });
  });
}

/* ---------------- Fewer upload fields up front ---------------- */

function shortenUpload() {
  const panel = $("#section-media .upload-panel");
  if (!panel) return;
  const fields = ["media-kind", "media-publish-targets", "media-alt-text", "media-credit"].map((id) => document.getElementById(id)?.parentElement);
  const fold = el("details", { class: "ss-fold" }, el("summary", {}, "More options"), el("div", {}, ...fields.filter(Boolean)));
  $("#upload-media-button").before(fold);
}

function renderHome() {
  if (homeQueued) return;
  homeQueued = true;
  setTimeout(() => {
    homeQueued = false;
    const { state } = ctx;
    const items = [
      ...state.events.map((i) => ({ ...i, contentSection: "events" })),
      ...state.fieldNotes.map((i) => ({ ...i, contentSection: "field-notes" })),
      ...state.recaps.map((i) => ({ ...i, contentSection: "recaps" })),
    ];
    const attention = items
      .filter((i) => i.status !== "archived")
      .map((i) => ({ ...i, missing: ctx.getContentMissingFields(i) }))
      .filter((i) => i.missing.length)
      .sort((a, b) => String(b.updated_at || "").localeCompare(String(a.updated_at || "")));

    const drafts = Object.keys(localStorage)
      .filter((k) => k.startsWith(prefix()))
      .map((k) => ({ key: k, ...readDraft(k) }))
      .filter((d) => EDITORS[d.type])
      .sort((a, b) => b.at - a.at);

    const today = new Date().toLocaleDateString("en-CA");
    const day = (v) => new Date(v.length === 10 ? `${v}T12:00:00` : v).toLocaleDateString([], { month: "short", day: "numeric" });
    const coming = [
      ...state.events.filter((e) => e.status !== "archived" && (e.end_date || e.start_date) >= today)
        .map((e) => ({ at: e.start_date, type: "event", id: e.id, title: e.title, kind: eventKind(e), sub: [day(e.start_date), e.city, e.status].filter(Boolean).join(" · ") })),
      ...items.filter((i) => i.contentSection !== "events" && i.status === "published" && new Date(i.published_at) > new Date())
        .map((i) => ({ at: i.published_at, type: TYPE[i.contentSection], id: i.id, title: i.title, kind: TYPE[i.contentSection], sub: `${day(i.published_at)} · scheduled post` })),
    ].sort((a, b) => String(a.at).localeCompare(String(b.at))).slice(0, 5);

    const shown = showAllAttention ? attention : attention.slice(0, 3);
    home.replaceChildren(...[
      drafts.length ? card("Unfinished", ...drafts.map((d) => row(d.title || `Untitled ${EDITORS[d.type].label}`, [catPill(d.type === "event" ? eventKind(state.events.find((e) => e.id === d.id)) : d.type), clock(d.at)],
        button("Continue", () => EDITORS[d.type].open(d.id)),
        button("Discard", () => { if (confirm("Discard this unsaved draft?")) { localStorage.removeItem(d.key); renderHome(); } }, "ss-link")))) : null,
      attention.length ? card(`To fix · ${attention.length}`,
        ...shown.map((i) => row(i.title, [catPill(i.contentSection === "events" ? eventKind(i) : TYPE[i.contentSection]),
          el("b", { class: "ss-state ss-unwritten ss-missing" }, `Missing ${i.missing.join(", ").toLowerCase()}`)],
          button(/image|logo/i.test(i.missing[0]) ? "Add image" : "Fix", () => openAndFocus(TYPE[i.contentSection], i.id, FIELDS[i.contentSection][i.missing[0]])))),
        attention.length > 3 ? button(showAllAttention ? "Show fewer" : `Show all ${attention.length}`, () => { showAllAttention = !showAllAttention; renderHome(); }, "ss-link") : null) : null,
      card("Drafts", ...draftRows(ctx, { el, button, open: (type, id) => EDITORS[type].open(id), rerender: renderHome })),
      coming.length ? card("Coming up", ...coming.map((c) => row(c.title, [catPill(c.kind), c.sub], button("Edit", () => EDITORS[c.type].open(c.id))))) : null,
    ].filter(Boolean));
    const count = $("#ss-home-count");
    if (count) count.textContent = attention.length || "";
  }, 50);
}

function setupHome() {
  setupHeader();
  watchLists();
  shortenUpload();
  const dashboard = $("#section-dashboard");
  dashboard.prepend(starter, home);
  dashboard.classList.add("ss-home-ready");
  const nav = $('[data-section="dashboard"]');
  if (nav) nav.replaceChildren(el("span", {}, "Home"));
  document.addEventListener("admin:rendered", renderHome);
  nav?.addEventListener("click", () => loadDrafts(ctx).then(renderHome));
}

/* ---------------- Start ---------------- */

export function initAdminPlus(context) {
  const first = !ctx;
  ctx = context;
  if (first) {
    $("#admin-app").classList.add("ss-plus");
    $("#sync-note")?.replaceWith(el("div", { id: "ss-pill", class: "ss-pill", role: "status" }));
    if (isPreview()) $(".main-inner").prepend(el("div", { class: "ss-preview" }, "Preview. Anything you save here changes the real content."));
    setupHome();
    shortenEventForm();
    setupPickers();
    watchEditors();
    addPreviewButtons();
    simplifyArticle("field-note");
    simplifyArticle("recap");
    setupPublishing();
  }
  renderHome();
  loadDrafts(ctx).then(renderHome);
  initialStatus();
}
