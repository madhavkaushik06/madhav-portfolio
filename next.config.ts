import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactCompiler: true,
  async redirects() {
    return ["contact", "projects", "experience"].map((page) => ({
      source: `/${page}`,
      destination: `/#${page}`,
      permanent: false,
    }));
  },
};

export default nextConfig;
