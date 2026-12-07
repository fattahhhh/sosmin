import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Brand } from "@/components/brand";
import { createClient } from "@/lib/supabase/server";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Masuk Staf" };
export const dynamic = "force-dynamic";

export default async function ModeratorLoginPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("role, is_active")
      .eq("id", user.id)
      .maybeSingle();
    if (profile?.is_active) redirect("/moderator/dashboard");
  }

  return (
    <main className="relative flex min-h-dvh flex-col overflow-hidden bg-white">
      <div aria-hidden className="grid-fade pointer-events-none absolute inset-0 opacity-70" />
      <div aria-hidden className="pointer-events-none absolute -right-24 top-10 h-72 w-72 rounded-full bg-brand-100/60 blur-3xl" />

      <header className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between border-b border-line px-5 py-4">
        <Brand />
        <span className="badge border-line-strong bg-white text-ink-500">Staf</span>
      </header>

      <div className="relative z-10 flex flex-1 items-center justify-center px-5 py-12">
        <LoginForm />
      </div>
    </main>
  );
}
