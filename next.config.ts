import type { NextConfig } from "next";

const requiredPublicEnv = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
] as const;

const missingPublicEnv = requiredPublicEnv.filter(
  (name) => !process.env[name] || process.env[name]?.startsWith("YOUR-"),
);

if (missingPublicEnv.length > 0) {
  console.warn(
    `\n[sosmin] Variabel environment berikut belum diisi: ${missingPublicEnv.join(", ")}.` +
      "\n[sosmin] Aplikasi akan tampil dalam mode setup (tanpa Supabase)." +
      "\n[sosmin] Lokal: isi .env.local. Vercel: Project Settings -> Environment Variables, lalu redeploy.\n",
  );
}

const nextConfig: NextConfig = {
  reactStrictMode: true,
};

export default nextConfig;
