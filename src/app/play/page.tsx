import type { Metadata } from "next";
import { Suspense } from "react";
import { PlayClient } from "./play-client";

export const metadata: Metadata = {
  title: "Ruang Permainan",
};

export default function PlayPage() {
  return (
    <Suspense
      fallback={
        <div className="grid min-h-dvh place-items-center text-sm text-ink-500">
          Memuat permainan...
        </div>
      }
    >
      <PlayClient />
    </Suspense>
  );
}
