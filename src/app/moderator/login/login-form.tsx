"use client";

import { useActionState } from "react";
import Link from "next/link";
import { ArrowLeft, Loader2, LogIn, ShieldCheck } from "lucide-react";
import { signInAction, type AuthState } from "@/actions/auth";

export function LoginForm() {
  const [state, action, pending] = useActionState<AuthState, FormData>(
    signInAction,
    null,
  );

  return (
    <div className="w-full max-w-md">
      <div className="card p-6 sm:p-8">
        <div className="mb-7 flex items-center gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-xl bg-brand-500 text-white shadow-[0_10px_24px_-12px_rgba(255,23,68,0.65)]">
            <ShieldCheck className="h-5 w-5" />
          </span>
          <div>
            <h1 className="text-lg font-extrabold tracking-tight text-ink-950">
              Masuk staf
            </h1>
            <p className="text-xs text-ink-500">Moderator & Super Admin</p>
          </div>
        </div>

        <form action={action} className="space-y-4">
          <div>
            <label htmlFor="email" className="label">
              Email
            </label>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              required
              className="input"
              placeholder="nama@organisasi.id"
            />
          </div>

          <div>
            <label htmlFor="password" className="label">
              Password
            </label>
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
              className="input"
              placeholder="••••••••"
            />
          </div>

          {state?.error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
              {state.error}
            </div>
          )}

          <button type="submit" className="btn-primary w-full py-3" disabled={pending}>
            {pending ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" /> Memeriksa...
              </>
            ) : (
              <>
                <LogIn className="h-4 w-4" /> Masuk
              </>
            )}
          </button>
        </form>

        <div className="mt-5 rounded-xl border border-line bg-surface px-3.5 py-3 text-center text-[11px] leading-relaxed text-ink-500">
          Akun staf dibuat oleh Super Admin.{" "}
          <Link href="/" className="font-bold text-brand-500 hover:text-brand-600 hover:underline">
            Kembali ke beranda
          </Link>
        </div>
      </div>

      <Link
        href="/"
        className="mt-4 flex items-center justify-center gap-1.5 text-xs font-semibold text-ink-400 transition hover:text-ink-950"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Halaman utama
      </Link>
    </div>
  );
}
