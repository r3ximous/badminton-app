/** @type {import('next').NextConfig} */
import { withSerwist } from "@serwist/next";

const nextConfig = {
  reactStrictMode: true,
  swcMinify: true,
};

const withSerwistConfig = withSerwist({
  swSrc: "app/sw.ts",
  swDest: "public/sw.js",
  cacheOnFrontEndNav: true,
  aggressiveFrontEndNavCaching: true,
  reloadOnOnline: true,
  fallbacks: {
    document: "/offline.html",
  },
});

export default withSerwistConfig(nextConfig);
