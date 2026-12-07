"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowRight,
  KeyRound,
  Loader2,
  LogIn,
  ShieldCheck,
  UserRound,
  Users,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { readError } from "@/lib/errors";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { randomToken } from "@/lib/utils";

type JoinResult = {
  ok: boolean;
  existing: boolean;
  participant_id: string;
  room_id: string;
  room_code: string;
  display_name: string;
};

const storageKey = (code: string) => `aq:participant:${code}`;

export function JoinForm() {
  const params = useSearchParams();
  const router = useRouter();

  const [code, setCode] = useState((params.get("code") ?? "").toUpperCase());
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previous, setPrevious] = useState<{ name: string } | null>(null);

  useEffect(() => {
    if (!code) return;
    try {
      const raw = localStorage.getItem(storageKey(code));
      if (raw) {
        const parsed = JSON.parse(raw) as { display_name?: string };
        if (parsed.display_name) setPrevious({ name: parsed.display_name });
      }
    } catch {
      // ignore malformed local storage
    }
  }, [code]);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);

    const roomCode = code.trim().toUpperCase();
    if (roomCode.length !== 6) {
      setError("Kode room terdiri dari 6 karakter.");
      return;
    }
    if (name.trim().length < 2) {
      setError("Nama tampilan minimal 2 karakter.");
      return;
    }
    if (!isSupabaseConfigured) {
      setError("Supabase belum dikonfigurasi. Isi .env.local terlebih dahulu.");
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const { data: sessionData } = await supabase.auth.getSession();
      if (!sessionData.session) {
        const { error: anonError } = await supabase.auth.signInAnonymously();
        if (anonError) throw anonError;
      }

      const token =
        localStorage.getItem(`${storageKey(roomCode)}:token`) ?? randomToken();

      const { data, error: rpcError } = await supabase.rpc("join_room", {
        p_code: roomCode,
        p_display_name: name.trim(),
        p_session_token: token,
      });
      if (rpcError) throw rpcError;

      const result = data as JoinResult;
      localStorage.setItem(`${storageKey(roomCode)}:token`, token);
      localStorage.setItem(
        storageKey(roomCode),
        JSON.stringify({
          participant_id: result.participant_id,
          room_id: result.room_id,
          room_code: result.room_code,
          display_name: result.display_name,
          token,
        }),
      );

      router.push(`/play?code=${encodeURIComponent(result.room_code)}`);
    } catch (err) {
      setError(readError(err));
    } finally {
      setLoading(false);
    }
  }

  function continuePrevious() {
    const roomCode = code.trim().toUpperCase();
    router.push(`/play?code=${encodeURIComponent(roomCode)}`);
  }

  return (
    <div className="grid gap-10 lg:grid-cols-[0.95fr_1.05fr] lg:items-center">
      <div className="animate-in">
        <span className="inline-flex items-center gap-2 rounded-full border border-brand-200 bg-brand-50 px-3.5 py-1.5 text-[11px] font-extrabold uppercase tracking-[0.16em] text-brand-600">
          <Users className="h-3.5 w-3.5" /> Masuk sebagai peserta
        </span>
        <h1 className="mt-5 text-4xl font-extrabold leading-[1.08] tracking-[-0.03em] text-ink-950 sm:text-5xl">
          Gabung ke room
          <span className="block text-brand-500">dan mulai bertanding.</span>
        </h1>
        <p className="mt-4 max-w-md text-sm leading-relaxed text-ink-500 sm:text-base">
          Minta kode 6 karakter dari moderator. Satu tim terdiri dari beberapa
          peserta; moderator akan menempatkan Anda ke tim sebelum ronde dimulai.
        </p>

        <div className="mt-8 space-y-2.5">
          {[
            {
              icon: KeyRound,
              title: "Kode room unik",
              body: "Tanpa huruf I/O dan angka 0/1 agar mudah dibacakan.",
            },
            {
              icon: ShieldCheck,
              title: "Sesi aman",
              body: "Identitas peserta memakai Supabase Anonymous Auth, bukan nama bebas.",
            },
            {
              icon: Users,
              title: "Satu perangkat, satu peserta",
              body: "Muat ulang halaman tidak menghilangkan posisi Anda di tim.",
            },
          ].map((item) => (
            <div
              key={item.title}
              className="flex gap-3 rounded-xl border border-line bg-surface/60 p-3.5 transition hover:border-line-strong hover:bg-white"
            >
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white text-brand-500 shadow-sm">
                <item.icon className="h-4 w-4" />
              </span>
              <div>
                <p className="text-sm font-bold text-ink-950">{item.title}</p>
                <p className="text-xs leading-relaxed text-ink-500">{item.body}</p>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div
        className="animate-in relative"
        style={{ animationDelay: "80ms" }}
      >
        <div aria-hidden className="absolute -right-6 -top-6 h-28 w-28 rounded-full bg-brand-100/80 blur-2xl" />
        <div className="card relative p-6 sm:p-8">
          <div className="mb-6 flex items-center gap-3">
            <span className="grid h-11 w-11 place-items-center rounded-xl bg-brand-500 text-white shadow-[0_10px_24px_-12px_rgba(255,23,68,0.65)]">
              <LogIn className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-lg font-extrabold tracking-tight text-ink-950">
                Form bergabung
              </h2>
              <p className="text-xs text-ink-500">Isi kode room dan nama tampilan.</p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="code" className="label">
                Kode room
              </label>
              <input
                id="code"
                value={code}
                onChange={(event) =>
                  setCode(
                    event.target.value
                      .toUpperCase()
                      .replace(/[^A-Z0-9]/g, "")
                      .slice(0, 6),
                  )
                }
                placeholder="AB12CD"
                autoComplete="off"
                spellCheck={false}
                className="input text-center font-mono text-2xl font-extrabold uppercase tracking-[0.35em]"
                maxLength={6}
                required
              />
            </div>

            <div>
              <label htmlFor="name" className="label">
                Nama tampilan
              </label>
              <div className="relative">
                <UserRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" />
                <input
                  id="name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="Contoh: Rani"
                  className="input pl-10"
                  maxLength={80}
                  required
                />
              </div>
              <p className="mt-1.5 text-[11px] text-ink-400">
                Nama harus unik di dalam room. Boleh nama panggilan.
              </p>
            </div>

            {error && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
                {error}
              </div>
            )}

            <button type="submit" className="btn-primary w-full py-3" disabled={loading}>
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> Menghubungkan...
                </>
              ) : (
                <>
                  Masuk ke room <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>

          {previous && (
            <button
              type="button"
              onClick={continuePrevious}
              className="btn-secondary mt-3 w-full"
            >
              Lanjutkan sebagai {previous.name}
            </button>
          )}

          <p className="mt-5 text-center text-xs text-ink-400">
            Staf moderator?{" "}
            <Link
              href="/moderator/login"
              className="font-bold text-brand-500 hover:text-brand-600 hover:underline"
            >
              Masuk di sini
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
