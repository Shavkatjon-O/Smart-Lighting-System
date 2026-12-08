import type { NextConfig } from "next"

const devOrigin = process.env.SLS_DEV_ORIGIN || "http://127.0.0.1:8760"

const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  agentRules: false,
  images: { unoptimized: true },
  ...(process.env.NODE_ENV === "development"
    ? {
        skipTrailingSlashRedirect: true,
        async rewrites() {
          return [{ source: "/api/:path*", destination: `${devOrigin}/api/:path*` }]
        },
      }
    : {}),
}

export default nextConfig
