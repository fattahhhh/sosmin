import type { Metadata } from "next";
import { Suspense } from "react";
import { Brand } from "@/components/brand";
import { JoinForm } from "./join-form";

export const metadata: Metadata = {
  title: "Gabung Permainan",
};

export default function JoinPage() {
  return (
    <main className="mx-auto w-full max-w-6xl px-5 py-6">
      <header className="mb-10 flex items-center justify-between border-b border-line pb-4">
        <Brand />
        <span className="badge border-line-strong bg-surface text-ink-500">Peserta</span>
      </header>
      <Suspense
        fallback={
          <div className="card p-8 text-sm text-ink-500">Memuat form...</div>
        }
      >
        <JoinForm />
      </Suspense>
    </main>
  );
}
