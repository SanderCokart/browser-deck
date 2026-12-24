/** Twice the largest size an icon is shown at, for sharp screens. */
const ICON_PX = 64;
const FILE_MAX = 10 * 1024 * 1024;

export const IMAGE_TYPES = "image/png,image/jpeg,image/webp,image/svg+xml";

/** Firefox gives an SVG without a size no pixels to draw, so give it one. */
async function sized(file: File): Promise<Blob> {
  if (file.type !== "image/svg+xml") return file;
  const svg = new DOMParser().parseFromString(await file.text(), "image/svg+xml").documentElement;
  const [, , width = 0, height = 0] = (svg.getAttribute("viewBox") ?? "")
    .split(/[\s,]+/)
    .map(Number);
  const ratio = width > 0 && height > 0 ? width / height : undefined;
  const fixed = (name: string) => /^[\d.]+(px)?$/.test(svg.getAttribute(name) ?? "");
  if (ratio || !fixed("width") || !fixed("height")) {
    svg.setAttribute("width", String(ICON_PX * Math.min(1, ratio ?? 1)));
    svg.setAttribute("height", String(ICON_PX / Math.max(1, ratio ?? 1)));
  }
  return new Blob([new XMLSerializer().serializeToString(svg)], { type: file.type });
}

/**
 * Turns an image file into a small square picture as a data URL. An SVG becomes
 * pixels too, so nothing inside it can run or load later. Throws with a message
 * for the user.
 */
export async function shrinkImage(file: File): Promise<string> {
  if (!IMAGE_TYPES.split(",").includes(file.type)) {
    throw new Error("Choose a PNG, JPG, WebP or SVG image.");
  }
  if (file.size > FILE_MAX) throw new Error("This image is larger than 10 MB.");
  const url = URL.createObjectURL(await sized(file));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = ICON_PX / Math.max(image.naturalWidth, image.naturalHeight);
    const width = image.naturalWidth * scale;
    const height = image.naturalHeight * scale;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = ICON_PX;
    const context = canvas.getContext("2d")!;
    context.imageSmoothingQuality = "high";
    context.drawImage(image, (ICON_PX - width) / 2, (ICON_PX - height) / 2, width, height);
    // A browser that cannot write WebP answers with PNG.
    return canvas.toDataURL("image/webp", 0.9);
  } catch {
    throw new Error("This image could not be read.");
  } finally {
    URL.revokeObjectURL(url);
  }
}
