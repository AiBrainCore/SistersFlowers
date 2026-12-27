import { writeFile } from "node:fs/promises";
import {
  checkMerchantImage,
  type ImageCheck,
} from "../src/lib/google-merchant/image-validation";

const locales = ["vi", "en", "ru", "ko", "zh"] as const;

function decode(value: string) {
  return value.replace(
    /&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos);/gi,
    (match, entity: string) => {
      if (entity[0] === "#") {
        const code =
          entity[1].toLowerCase() === "x"
            ? parseInt(entity.slice(2), 16)
            : parseInt(entity.slice(1), 10);
        return String.fromCodePoint(code);
      }
      return (
        (
          { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" } as Record<
            string,
            string
          >
        )[entity.toLowerCase()] ?? match
      );
    },
  );
}

function tag(item: string, name: string) {
  return [
    ...item.matchAll(new RegExp(`<g:${name}>([\\s\\S]*?)</g:${name}>`, "g")),
  ].map((m) => decode(m[1].trim()));
}

async function fetchFeed(url: string): Promise<string> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch(url, {
        credentials: "omit",
        signal: AbortSignal.timeout(90_000),
      });
      if (!response.ok) {
        await response.body?.cancel();
        const error = new Error(`${url}: HTTP ${response.status}`);
        if (response.status !== 429 && response.status < 500) throw error;
        lastError = error;
      } else {
        return await response.text();
      }
    } catch (error) {
      lastError = error;
      if (
        error instanceof Error &&
        error.message.startsWith(`${url}: HTTP `)
      ) {
        throw error;
      }
    }
    if (attempt < 2) {
      await new Promise((resolve) => setTimeout(resolve, 1000 * (attempt + 1)));
    }
  }
  throw lastError;
}

async function main() {
  const args = process.argv.slice(2);
  const option = (name: string) => {
    const i = args.indexOf(name);
    return i >= 0 ? args[i + 1] : undefined;
  };
  const origin = (option("--origin") || "https://sistersflowers.vn").replace(
    /\/$/,
    "",
  );
  const output = option("--output");
  const images = new Map<string, Set<string>>();
  const problems: string[] = [];
  const feeds: Array<{ url: string; items: number }> = [];
  let baseline: Map<string, string> | undefined;

  for (const locale of locales) {
    const url = `${origin}/feeds/google-merchant.xml?lang=${locale}`;
    const xml = await fetchFeed(url);
    const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(
      (m) => m[1],
    );
    if (!xml.includes("</rss>") || items.length === 0) {
      throw new Error(`${url}: empty or invalid feed`);
    }
    feeds.push({ url, items: items.length });
    const current = new Map<string, string>();
    for (const item of items) {
      const id = tag(item, "id")[0] || "";
      const primary = tag(item, "image_link");
      const additional = tag(item, "additional_image_link");
      if (!id || current.has(id.toLowerCase())) {
        problems.push(`${locale}: missing or duplicate product ID ${id}`);
      }
      if (primary.length !== 1 || !primary[0]) {
        problems.push(`${locale}: ${id} has no single primary image`);
      }
      current.set(
        id.toLowerCase(),
        JSON.stringify([tag(item, "item_group_id"), primary, additional]),
      );
      for (const image of [...primary, ...additional]) {
        if (!images.has(image)) images.set(image, new Set());
        images.get(image)!.add(`${locale}:${id}`);
      }
    }
    if (baseline) {
      for (const id of new Set([...baseline.keys(), ...current.keys()])) {
        if (baseline.get(id) !== current.get(id)) {
          problems.push(`${locale}: ${id} differs from the Vietnamese feed`);
        }
      }
    } else {
      baseline = current;
    }
  }

  const urls = [...images.keys()];
  const results: ImageCheck[] = new Array(urls.length);
  let next = 0;
  let completed = 0;
  await Promise.all(
    Array.from({ length: Math.min(8, urls.length) }, async () => {
      while (next < urls.length) {
        const index = next++;
        results[index] = await checkMerchantImage(urls[index]);
        completed++;
        if (completed % 100 === 0) {
          console.log(`Checked ${completed}/${urls.length} unique images`);
        }
      }
    }),
  );

  const broken = results.filter((r) => !r.ok);
  const report = {
    checkedAt: new Date().toISOString(),
    feeds,
    uniqueImages: results.length,
    working: results.length - broken.length,
    broken: broken.length,
    redirected: results.filter((r) => r.redirects.length > 0).length,
    below500Pixels: results.filter(
      (r) => r.ok && ((r.width ?? 0) < 500 || (r.height ?? 0) < 500),
    ).length,
    problems,
    images: results.map((r) => ({
      ...r,
      products: [...images.get(r.url)!],
    })),
  };
  if (output) await writeFile(output, JSON.stringify(report, null, 2) + "\n");
  console.log(
    JSON.stringify(
      {
        feeds,
        uniqueImages: report.uniqueImages,
        working: report.working,
        broken: report.broken,
        redirected: report.redirected,
        below500Pixels: report.below500Pixels,
        problems: problems.length,
      },
      null,
      2,
    ),
  );
  for (const problem of problems.slice(0, 50)) console.error(problem);
  for (const image of broken) {
    console.error(
      `${image.url}: ${image.errors.join(", ")} (${[...images.get(image.url)!].join(", ")})`,
    );
  }
  if (broken.length || problems.length) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
