// Fills the real public templates with what is currently typed in the admin. Nothing is saved.
import { marked } from "marked";

export const KEY = "ss-preview";
export const read = () => JSON.parse(localStorage.getItem(KEY) || "null");

export const longDate = (value, month = "long") =>
  new Date(String(value).length === 10 ? `${value}T12:00:00` : value)
    .toLocaleDateString("en-US", { month, day: "numeric", year: "numeric" });

export const markdown = (text) => marked.parse(text || "", { gfm: true });

// Looking only: links would otherwise leave the preview.
export function freezeLinks() {
  document.addEventListener("click", (event) => {
    if (event.target.closest("a")) event.preventDefault();
  }, true);
}
