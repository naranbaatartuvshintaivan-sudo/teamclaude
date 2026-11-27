import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Дээд folder-т өөр package-lock.json байвал Next буруу root сонгохоос сэргийлнэ
  outputFileTracingRoot: process.cwd(),
};
export default nextConfig;
