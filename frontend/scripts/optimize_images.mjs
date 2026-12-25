import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const ROOT = path.resolve(process.cwd(), "public", "images");

const TARGETS = [
  { dir: "hero", maxWidth: 1440, quality: 80 },
  { dir: "cuisines", maxWidth: 960, quality: 78 },
  { dir: "dishes", maxWidth: 960, quality: 80 },
];

async function run() {
  let totalBefore = 0;
  let totalAfter = 0;
  const rows = [];

  for (const target of TARGETS) {
    const dirPath = path.join(ROOT, target.dir);
    let entries = [];
    try {
      entries = await fs.readdir(dirPath);
    } catch {
      continue;
    }

    for (const file of entries) {
      if (!/\.(jpe?g)$/i.test(file)) continue;
      const fullPath = path.join(dirPath, file);
      const beforeBuf = await fs.readFile(fullPath);
      const beforeBytes = beforeBuf.byteLength;
      const meta = await sharp(beforeBuf).metadata();

      const afterBuf = await sharp(beforeBuf)
        .rotate()
        .resize({
          width: Math.min(meta.width ?? target.maxWidth, target.maxWidth),
          withoutEnlargement: true,
        })
        .jpeg({
          quality: target.quality,
          mozjpeg: true,
          progressive: true,
          chromaSubsampling: "4:2:0",
        })
        .toBuffer();

      // Write optimized file only if smaller (never degrade size)
      if (afterBuf.byteLength < beforeBytes) {
        await fs.writeFile(fullPath, afterBuf);
      }
      const finalBytes = Math.min(beforeBytes, afterBuf.byteLength);
      const afterMeta = await sharp(finalBytes === afterBuf.byteLength ? afterBuf : beforeBuf).metadata();

      totalBefore += beforeBytes;
      totalAfter += finalBytes;
      rows.push({
        file: `${target.dir}/${file}`,
        dims: `${meta.width}x${meta.height} -> ${afterMeta.width}x${afterMeta.height}`,
        beforeKB: (beforeBytes / 1024).toFixed(1),
        afterKB: (finalBytes / 1024).toFixed(1),
        savedPct: `${(((beforeBytes - finalBytes) / beforeBytes) * 100).toFixed(1)}%`,
      });
    }
  }

  console.table(rows);
  console.log(
    JSON.stringify({
      filesOptimized: rows.length,
      totalBeforeKB: Number((totalBefore / 1024).toFixed(1)),
      totalAfterKB: Number((totalAfter / 1024).toFixed(1)),
      totalSavedPct: `${(((totalBefore - totalAfter) / Math.max(1, totalBefore)) * 100).toFixed(1)}%`,
    }),
  );
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
