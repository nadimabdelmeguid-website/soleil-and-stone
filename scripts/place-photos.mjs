/* Adds the openly licensed photos listed in src/data/field-note-photos.json
   into a Field Note body, spread between sections, each with its credit. */
const esc = (value) =>
  String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const link = (href, text) =>
  href ? `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(text)}</a>` : esc(text);

const figure = (photo) =>
  `<figure class="note-photo"><img src="${esc(photo.src)}" alt="${esc(photo.alt)}" width="${photo.width}" height="${photo.height}" loading="lazy" decoding="async" />` +
  `<figcaption>Photo: ${link(photo.source, photo.credit)}, ${link(photo.licenseUrl, photo.license)}</figcaption></figure>`;

export function placePhotos(markdown, photos = []) {
  if (!photos.length) return markdown;
  const blocks = markdown.replace(/\r\n/g, "\n").trim().split(/\n{2,}/);
  const isHeading = (block) =>
    /^#{1,6}\s/.test(block) || (!block.includes("\n") && block.length < 80 && !/[.!?:,"”’)]$/.test(block) && !/^([-*>|<]|\d+\.)/.test(block));
  /* A photo may go before a block only if that does not split a list or a lead-in from what follows. */
  const safe = (i) => !/^([-*]|\d+\.)\s/.test(blocks[i]) && !/:$/.test(blocks[i - 1]) && !isHeading(blocks[i - 1]);
  const headings = blocks.map((_, i) => i).filter((i) => i > 1 && isHeading(blocks[i]) && safe(i));
  const any = blocks.map((_, i) => i).filter((i) => i > 1 && safe(i));
  const taken = new Map();
  photos.forEach((photo, n) => {
    const target = (blocks.length * (n + 1)) / (photos.length + 1);
    const nearest = (list) =>
      list.filter((i) => !taken.has(i)).sort((a, b) => Math.abs(a - target) - Math.abs(b - target))[0];
    let at = nearest(headings);
    if (at === undefined || Math.abs(at - target) > blocks.length / (photos.length + 1) / 2) at = nearest(any) ?? at;
    taken.set(at ?? blocks.length, photo);
  });
  const out = [];
  for (let i = 0; i <= blocks.length; i++) {
    if (taken.has(i)) out.push(figure(taken.get(i)));
    if (i < blocks.length) out.push(blocks[i]);
  }
  return out.join("\n\n");
}
