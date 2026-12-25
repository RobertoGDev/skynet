import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Lee su archivo de datos del disco: no se puede empaquetar
  serverExternalPackages: ["all-the-cities"],
};

export default nextConfig;
