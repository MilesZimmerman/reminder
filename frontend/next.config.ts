import type { NextConfig } from "next";

// Auto-configure basePath/assetPrefix for GitHub Pages via environment variables
const repoBasePath = process.env.BASE_PATH || "";
const computedBasePath = repoBasePath && repoBasePath !== "/" ? repoBasePath : undefined;
const computedAssetPrefix = process.env.ASSET_PREFIX || computedBasePath || undefined;

const nextConfig: NextConfig = {
  reactStrictMode: true,
  output: "export",
  trailingSlash: true,
  images: { unoptimized: true },
  // Only set when needed (e.g., deploying under /<repo>)
  basePath: computedBasePath,
  assetPrefix: computedAssetPrefix,
};

export default nextConfig;


