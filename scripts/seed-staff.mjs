#!/usr/bin/env node
/**
 * Creates (or updates) the first Super Admin account.
 * Usage: npm run seed:staff
 * Requires SUPABASE_SERVICE_ROLE_KEY in .env.local
 */
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

function loadEnv() {
  for (const file of [".env.local", ".env"]) {
    const full = path.join(process.cwd(), file);
    if (!fs.existsSync(full)) continue;
    const text = fs.readFileSync(full, "utf8");
    for (const line of text.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const index = trimmed.indexOf("=");
      if (index === -1) continue;
      const key = trimmed.slice(0, index).trim();
      let value = trimmed.slice(index + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      if (!(key in process.env)) process.env[key] = value;
    }
  }
}

loadEnv();

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const email = process.env.SEED_ADMIN_EMAIL ?? "admin@adminquest.local";
const password = process.env.SEED_ADMIN_PASSWORD ?? "";
const fullName = process.env.SEED_ADMIN_NAME ?? "Super Admin";

if (!url || !serviceKey) {
  console.error(
    "\n[!] NEXT_PUBLIC_SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY wajib diisi di .env.local\n",
  );
  process.exit(1);
}

const weakPasswords = new Set([
  "ChangeMe123!",
  "ganti-dengan-password-kuat",
  "password",
  "password123",
  "admin",
  "admin123",
  "12345678",
]);

if (!password) {
  console.error(
    "\n[!] SEED_ADMIN_PASSWORD belum diisi di .env.local. Isi dengan password kuat (min. 10 karakter, ada angka dan simbol).\n",
  );
  process.exit(1);
}

if (weakPasswords.has(password) || password.length < 10) {
  console.error(
    "\n[!] SEED_ADMIN_PASSWORD terlalu lemah atau masih nilai contoh. Gunakan password lain minimal 10 karakter dengan angka dan simbol.\n",
  );
  process.exit(1);
}

const admin = createClient(url, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

async function findUserByEmail(target) {
  let page = 1;
  for (;;) {
    const { data, error } = await admin.auth.admin.listUsers({
      page,
      perPage: 200,
    });
    if (error) throw error;
    const found = data.users.find(
      (user) => user.email?.toLowerCase() === target.toLowerCase(),
    );
    if (found) return found;
    if (data.users.length < 200) return null;
    page += 1;
  }
}

async function main() {
  console.log(`\nSOSMIN — seed staff\n${"-".repeat(40)}`);
  console.log(`Project : ${url}`);
  console.log(`Email   : ${email}`);

  let user = await findUserByEmail(email);

  if (user) {
    console.log("• User Auth sudah ada, menyelaraskan password...");
    const { error } = await admin.auth.admin.updateUserById(user.id, {
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName },
    });
    if (error) throw error;
  } else {
    console.log("• Membuat user Auth baru...");
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName },
    });
    if (error) throw error;
    user = data.user;
  }

  const { error: profileError } = await admin.from("profiles").upsert(
    {
      id: user.id,
      full_name: fullName,
      role: "super_admin",
      is_active: true,
    },
    { onConflict: "id" },
  );
  if (profileError) throw profileError;

  console.log("✓ Profil Super Admin siap.");
  console.log(`\nLogin di /moderator/login dengan:\n  email    : ${email}\n  password : ${password}\n`);
  console.log("Segera ganti password setelah login pertama.\n");
}

main().catch((error) => {
  console.error("\n[!] Gagal:", error.message ?? error);
  process.exit(1);
});
