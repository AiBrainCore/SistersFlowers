#!/usr/bin/env node
/**
 * Split a full Canva PNG into two Brother Legal-pass PDFs.
 *
 *   node --import tsx scripts/export-canva-two-pass.mjs
 */
import path from "path";
import { fileURLToPath } from "url";
import { writeRasterTwoPassFiles } from "../src/lib/cards/raster-two-pass.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "..");
const imagePath = path.join(root, "public/cards/jobs/nha-com-full.png");
const outDir = "/opt/cursor/artifacts";

async function run(gapWidthMm, swapHalves) {
  const result = await writeRasterTwoPassFiles({
    imagePath,
    outDir,
    basename: "nha-com",
    gapWidthMm,
    swapHalves,
    dpi: 300,
  });
  console.log(
    JSON.stringify(
      {
        gapWidthMm,
        swapHalves,
        paths: result.paths,
        meta: result.meta,
      },
      null,
      2,
    ),
  );
}

await run(1, false);
await run(0, false);
await run(1, true);
