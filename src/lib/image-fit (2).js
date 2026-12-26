// Keeps uploads light without visible loss: up to 2560px on the long edge (sharp on
// high-density screens), high quality, and only when it actually saves space.
const MAX_EDGE = 2560;
const PRIVATE_BUCKET = "venture-private-files";
const PUBLIC_BUCKET = "cms-media";

export async function fitImage(file) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size < 250_000) return file;
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const context = canvas.getContext("2d", { willReadFrequently: true });
    context.imageSmoothingQuality = "high";
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    let type = file.type;
    if (type === "image/png") {
      // Opaque PNGs become JPEG (works in every link preview); logos keep transparency.
      const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
      let clear = false;
      for (let i = 3; i < pixels.length; i += 4) if (pixels[i] < 255) { clear = true; break; }
      type = clear ? "image/webp" : "image/jpeg";
    }
    const blob = await new Promise((done) => canvas.toBlob(done, type, file.type === "image/png" ? 0.95 : 0.92));
    if (!blob || blob.type !== type || blob.size > file.size * 0.7) return file;
    const extension = type === "image/jpeg" ? "jpg" : "webp";
    return new File([blob], file.name.replace(/\.[^.]+$/, "") + `.${extension}`, { type });
  } catch {
    return file;
  }
}

// The untouched original goes to the private bucket before anything is replaced.
export async function keepOriginal(supabase, path, blob) {
  const { error } = await supabase.storage.from(PRIVATE_BUCKET)
    .upload(`image-originals/${path}`, blob, { contentType: blob.type || "application/octet-stream", upsert: false });
  if (error && !/exists|duplicate/i.test(error.message || "")) throw error;
}

async function typeOf(file) {
  const head = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  if (head[0] === 0xff && head[1] === 0xd8) return "image/jpeg";
  if (String.fromCharCode(...head.slice(8, 12)) === "WEBP") return "image/webp";
  if (head[1] === 0x50 && head[2] === 0x4e) return "image/png";
  return null;
}

// Replaces one existing website image with a smaller copy of the same file name,
// so every page keeps the same link.
export async function swapImage(supabase, file) {
  const type = await typeOf(file);
  if (!type) throw new Error("Choose a JPG, PNG or WebP image.");
  let path = null;
  const year = new Date().getFullYear();
  for (const folder of ["legacy/github", `uploads/${year}`, `uploads/${year - 1}`]) {
    const { data, error } = await supabase.storage.from(PUBLIC_BUCKET).list(folder, { search: file.name, limit: 5 });
    if (error) throw error;
    if (data?.some((item) => item.name === file.name)) { path = `${folder}/${file.name}`; break; }
  }
  if (!path) throw new Error("No website image has that file name.");
  const { data: original, error: readError } = await supabase.storage.from(PUBLIC_BUCKET).download(path);
  if (readError) throw readError;
  if (file.size > original.size) throw new Error("That copy isn't smaller.");
  await keepOriginal(supabase, path, original);
  const { error } = await supabase.storage.from(PUBLIC_BUCKET)
    .update(path, await file.arrayBuffer(), { contentType: type, cacheControl: "31536000" });
  if (error) throw error;
  await supabase.from("media").update({ file_size: file.size, mime_type: type }).eq("storage_path", path);
  return `${path}: ${Math.round(original.size / 1000)} KB to ${Math.round(file.size / 1000)} KB`;
}
