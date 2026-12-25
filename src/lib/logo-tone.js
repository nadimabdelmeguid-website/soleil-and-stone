// Partner and trade show logos are tinted beige by a CSS filter, which paints every
// opaque pixel. A logo saved with a solid background (white, grey, a flattened
// checkerboard or one colour) would show as a beige box, so clear that background
// in the browser first. Logos that are already transparent are left as they are.
const SELECTOR = "img.contributor-logo-image, img.trade-show-logo";
const MAX_SIDE = 600;
const cache = new Map();

function load(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = src;
  });
}

async function clearBackground(src) {
  const retry = `${src}${src.includes("?") ? "&" : "?"}tone=1`;
  const image = await load(src).catch(() => load(retry));
  const scale = Math.min(1, MAX_SIDE / Math.max(image.naturalWidth, image.naturalHeight));
  const width = Math.max(1, Math.round(image.naturalWidth * scale));
  const height = Math.max(1, Math.round(image.naturalHeight * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  context.drawImage(image, 0, 0, width, height);
  const pixels = context.getImageData(0, 0, width, height);
  const data = pixels.data;

  const border = [];
  for (let x = 0; x < width; x++) border.push(x * 4, ((height - 1) * width + x) * 4);
  for (let y = 0; y < height; y++) border.push(y * width * 4, (y * width + width - 1) * 4);
  const solid = border.filter((i) => data[i + 3] > 200);
  if (solid.length < border.length * 0.6) return null;

  const isPale = (i) => {
    const low = Math.min(data[i], data[i + 1], data[i + 2]);
    const high = Math.max(data[i], data[i + 1], data[i + 2]);
    return low > 185 && high - low < 18;
  };

  let isBackground = isPale;
  if (solid.filter(isPale).length < solid.length * 0.8) {
    const middle = [0, 1, 2].map((c) => solid.map((i) => data[i + c]).sort((a, b) => a - b)[solid.length >> 1]);
    isBackground = (i) => Math.hypot(data[i] - middle[0], data[i + 1] - middle[1], data[i + 2] - middle[2]) < 48;
    // No single background colour: a photo or artwork. Leave it alone.
    if (solid.filter(isBackground).length < solid.length * 0.8) return null;
  }

  let kept = 0;
  let left = width, top = height, right = 0, bottom = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (isBackground(i)) data[i + 3] = 0;
    else if (data[i + 3] > 40) {
      kept++;
      const x = (i / 4) % width;
      const y = Math.floor(i / 4 / width);
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  }
  // Nothing left to show (for example a very pale logo): keep the original.
  if (kept < width * height * 0.005) return null;
  context.putImageData(pixels, 0, 0);
  // Trim the emptied margin so the logo displays at the same size as the others.
  const trimmed = document.createElement("canvas");
  trimmed.width = right - left + 1;
  trimmed.height = bottom - top + 1;
  trimmed.getContext("2d").drawImage(canvas, -left, -top);
  return trimmed.toDataURL("image/png");
}

function tone(img) {
  const src = img.currentSrc || img.src;
  if (!src || src.startsWith("data:")) return;
  if (!cache.has(src)) cache.set(src, clearBackground(src).catch(() => null));
  cache.get(src).then((cleared) => {
    if (cleared) img.src = cleared;
  });
}

document.querySelectorAll(SELECTOR).forEach(tone);
