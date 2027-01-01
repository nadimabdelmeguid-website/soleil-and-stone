// Home "Drafts" card: everything not yet on the site, each with an aimed-for date.
// The date is a reminder only. It never schedules or publishes anything.
// Dates live in the private marketing_plan table: planned pieces use their plan
// date (so the Marketing calendar matches), other drafts go in the "targets" row.
import { forgetPlan, startNote } from "./marketing.js";

let rows = [];
let failed = false;

export async function loadDrafts(ctx) {
  const { data, error } = await ctx.supabase.from("marketing_plan").select("*");
  failed = Boolean(error);
  if (!error) rows = data;
}

const same = (a, b) => String(a || "").trim().toLowerCase() === String(b || "").trim().toLowerCase();

export function listDrafts(state) {
  const targets = rows.find((r) => r.id === "targets")?.data.dates ?? {};
  const plan = rows.filter((r) => r.data.kind === "post" && !r.data.story)
    .map((r) => ({ row: r, type: /recap/i.test(r.data.title) ? "recap" : "field-note" }));
  const used = new Set();
  const out = [];
  for (const [type, list, label] of [["field-note", state.fieldNotes, "Field Note"], ["recap", state.recaps, "Recap"], ["event", state.events, "Event"]]) {
    for (const item of list) {
      const planned = plan.find((p) => p.type === type && same(p.row.data.title, item.title));
      if (planned) used.add(planned.row.id);
      if (item.status !== "draft") continue;
      out.push({ key: item.id, id: item.id, type, title: item.title || `Untitled ${label}`, kind: label, written: true,
        date: planned?.row.data.date ?? targets[item.id] ?? "", planId: planned?.row.id });
    }
  }
  for (const { row, type } of plan) {
    if (used.has(row.id)) continue;
    const label = type === "recap" ? "Recap" : "Field Note";
    out.push({ key: row.id, planId: row.id, row, type, title: row.data.title, date: row.data.date ?? "",
      kind: label, written: Boolean(row.data.note) });
  }
  return out.sort((a, b) => (a.date || "9999").localeCompare(b.date || "9999"));
}

async function saveDate(ctx, draft, date) {
  const id = draft.planId ?? "targets";
  // Read the row again so a date change never overwrites newer edits to it.
  const { data: current, error: readError } = await ctx.supabase.from("marketing_plan").select("*").eq("id", id).maybeSingle();
  let error = readError;
  if (!error) {
    const data = current?.data ?? { kind: "targets", dates: {} };
    if (draft.planId) data.date = date;
    else data.dates = { ...data.dates, [draft.key]: date };
    ({ error } = await ctx.supabase.from("marketing_plan").upsert({ id, data, updated_at: new Date().toISOString() }));
  }
  ctx.showToast(error ? "Date not saved. Try again." : "Target date saved.", error ? "error" : "success");
  if (error) return;
  forgetPlan();
  await loadDrafts(ctx);
}

// Drops a planned piece from Drafts and the calendar. Its LinkedIn posts stay ("story" means LinkedIn only).
async function removePlanned(ctx, draft, rerender) {
  const { data: current, error: readError } = await ctx.supabase.from("marketing_plan").select("*").eq("id", draft.planId).maybeSingle();
  let error = readError;
  if (!error && current) {
    ({ error } = await ctx.supabase.from("marketing_plan").upsert({ id: draft.planId, data: { ...current.data, story: true }, updated_at: new Date().toISOString() }));
  }
  ctx.showToast(error ? "Not removed. Try again." : "Removed from Drafts.", error ? "error" : "success");
  if (error) return;
  forgetPlan();
  await loadDrafts(ctx);
  rerender();
}

// Two taps, so a stray one removes nothing.
function removeButton(ctx, draft, button, rerender) {
  const node = button("Remove", () => {
    if (node.textContent !== "Confirm remove") { node.textContent = "Confirm remove"; return; }
    node.disabled = true;
    removePlanned(ctx, draft, rerender);
  }, "ss-link");
  return node;
}

export function draftRows(ctx, { el, button, open, rerender }) {
  const today = new Date().toLocaleDateString("en-CA");
  const drafts = listDrafts(ctx.state);
  if (failed) return [el("p", { class: "ss-empty" }, "Couldn't load planned drafts. Refresh to try again.")];
  if (!drafts.length) return [el("p", { class: "ss-empty" }, "No drafts right now.")];
  return drafts.map((d) => {
    // A planned piece with no recorded date cannot be cleared back to empty: the calendar needs one.
    const input = el("input", { type: "date", class: "input ss-target", value: d.date, "aria-label": `Target date for ${d.title}` });
    input.addEventListener("change", () => { if (input.value >= "2026-01-01") saveDate(ctx, d, input.value); });
    const late = d.date && d.date < today;
    return el("div", { class: "ss-row ss-draft" },
      el("div", { class: "ss-row-text" }, el("strong", {}, d.title),
        el("span", { class: "ss-draft-meta" },
          el("b", { class: `ss-state ${d.written ? "ss-written" : "ss-unwritten"}` }, d.written ? "Written" : "Not written yet"),
          late ? `${d.kind} · target date passed` : d.kind)),
      el("label", { class: "ss-target-label" }, el("span", {}, "Aim to post"), input),
      button(d.row ? "Open" : "Edit", () => (d.row ? startNote(d.row) : open(d.type, d.id))),
      d.row ? removeButton(ctx, d, button, rerender) : null);
  });
}
