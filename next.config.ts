import type { NextConfig } from "next";
import { locales } from "./src/i18n/config";

/**
 * Production deploys set NEXT_DIST_DIR=.next.new so `next build` never
 * removes the live `.next` the running Node process is serving.
 * Cutover swaps directories only after a successful build.
 */
const distDir = process.env.NEXT_DIST_DIR?.trim() || ".next";

const nextConfig: NextConfig = {
  distDir,
  images: {
    // Serve responsive WebP/AVIF via /_next/image — PageSpeed was serving
    // multi‑MB originals because unoptimized bypassed all resizing.
    formats: ["image/avif", "image/webp"],
    // Next 16 defaults qualities to [75] only — any other `quality` prop
    // (hero 50/60, thumbs 45–55, cards 68) was silently coerced to 75.
    qualities: [45, 50, 55, 60, 68, 72, 75],
    deviceSizes: [640, 750, 828, 1080, 1200, 1600],
    imageSizes: [48, 64, 96, 128, 256, 384],
    minimumCacheTTL: 60 * 60 * 24 * 30,
    remotePatterns: [
      {
        protocol: "https",
        hostname: "images.unsplash.com",
      },
      {
        protocol: "https",
        hostname: "vztzjqodazcolxfcljsf.supabase.co",
        pathname: "/storage/v1/object/public/**",
      },
    ],
  },
  // Limit static build workers on the production SUPER DATA VPS.
  // Keep generation sequential/low-concurrency so `next build` does not SIGABRT.
  experimental: {
    cpus: 1,
    workerThreads: false,
    // Keep prerender concurrency low — Supabase pooler + connection_limit
    // otherwise trips Prisma P2024 during sitemap/static export.
    staticGenerationMaxConcurrency: 1,
    staticGenerationMinPagesPerWorker: 50,
    // Studio order photos from iPhone can be multi‑MB before client compress.
    serverActions: {
      bodySizeLimit: "20mb",
    },
  },
  async redirects() {
    // Recover legacy structured-data image URLs that prefixed the site origin
    // to absolute Supabase URLs. Only the existing public catalog is allowed.
    const host = "vztzjqodazcolxfcljsf.supabase.co";
    const prefix = "/storage/v1/object/public/catalog";
    return [
      ...["", ...locales.map((locale) => `/${locale}`)].map((locale) => ({
        source: `${locale}/https\\:/${host}${prefix}/:path+`,
        destination: `https://${host}${prefix}/:path+`,
        permanent: true,
      })),
      // These public comparison URLs were reachable before Homepage V2.
      // Redirect directly to the matching locale home, never via another page.
      ...locales.flatMap((locale) =>
        ["classic", "hero-3d", "hero-preview"].map((page) => ({
          source: `/${locale}/${page}`,
          destination: `/${locale}`,
          permanent: true,
        })),
      ),
    ];
  },
  async headers() {
    return [
      {
        source: "/c4ba2b85967e444a8f233eb3b3e2057b.txt",
        headers: [
          { key: "Content-Type", value: "text/plain; charset=utf-8" },
          { key: "Cache-Control", value: "public, max-age=3600" },
        ],
      },
    ];
  },
  // Keep Prisma schema and required assets available in the Node server bundle.
  outputFileTracingIncludes: {
    "/**": ["./prisma/**/*"],
  },
};

export default nextConfig;
