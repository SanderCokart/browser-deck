// Prepares the pictures and clips of both apps for the site, from the same files
// the READMEs use (apps/*/docs). Output: public/media/ (not committed) and
// .vitepress/media.json (sizes, so pages do not jump while they load).
import { copyFileSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const site = fileURLToPath(new URL("..", import.meta.url));
const MAX_WIDTH = 1800;
const media = {};
const jobs = [];

/** Whether `out` is missing or older than `from`. */
const stale = (from, out) => !existsSync(out) || statSync(out).mtimeMs < statSync(from).mtimeMs;
const names = (dir, ext) =>
  existsSync(dir)
    ? readdirSync(dir)
        .filter((file) => file.endsWith(ext))
        .map((file) => file.slice(0, -ext.length))
    : [];

for (const app of ["chrome-deck", "zen-deck"]) {
  const docs = path.join(site, "..", "apps", app, "docs");
  const out = path.join(site, "public", "media", app);
  mkdirSync(out, { recursive: true });
  const shots = {};
  const clips = {};
  media[app] = { shots, clips };
  copyFileSync(
    path.join(site, "..", "apps", app, "public/icon/128.png"),
    path.join(out, "icon.png"),
  );

  for (const name of names(path.join(docs, "screenshots"), ".png")) {
    const light = path.join(docs, "screenshots", `${name}.png`);
    const dark = path.join(docs, "screenshots", "dark", `${name}.png`);
    const hasDark = existsSync(dark);
    jobs.push(async () => {
      const { width, height } = await sharp(light).metadata();
      shots[name] = { w: width, h: height, dark: hasDark };
      for (const [from, to] of [
        [light, `${name}.webp`],
        ...(hasDark ? [[dark, `${name}-dark.webp`]] : []),
      ]) {
        const target = path.join(out, to);
        if (!stale(from, target)) continue;
        await sharp(from)
          .resize({ width: MAX_WIDTH, withoutEnlargement: true })
          .webp({ quality: 82 })
          .toFile(target);
      }
    });
  }

  for (const name of names(path.join(docs, "recordings"), ".mp4")) {
    const video = path.join(docs, "recordings", `${name}.mp4`);
    const gif = path.join(docs, "gifs", `${name}.gif`);
    jobs.push(async () => {
      if (stale(video, path.join(out, `${name}.mp4`))) {
        copyFileSync(video, path.join(out, `${name}.mp4`));
      }
      // The GIF of the same flow gives the still that shows before the clip plays.
      const { width, pageHeight, height, pages = 1 } = await sharp(gif).metadata();
      clips[name] = { w: width, h: pageHeight ?? height };
      const poster = path.join(out, `${name}-poster.webp`);
      if (stale(gif, poster)) {
        await sharp(gif, { page: Math.floor(pages * 0.6) })
          .webp({ quality: 78 })
          .toFile(poster);
      }
    });
  }
}

await Promise.all(
  Array.from({ length: 6 }, async () => {
    for (let job = jobs.pop(); job; job = jobs.pop()) await job();
  }),
);
writeFileSync(path.join(site, ".vitepress", "media.json"), `${JSON.stringify(media, null, 1)}\n`);
console.log("Media ready.");
