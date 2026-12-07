"use client";

import { useActionState } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Loader2, Plus } from "lucide-react";
import { createRoomAction, type RoomActionState } from "@/actions/rooms";

export function CreateRoomForm() {
  const [state, action, pending] = useActionState<RoomActionState, FormData>(
    createRoomAction,
    null,
  );

  return (
    <div className="card p-5 sm:p-6">
      <div className="flex items-center gap-2.5">
        <span className="grid h-9 w-9 place-items-center rounded-lg bg-brand-50 text-brand-500">
          <Plus className="h-4 w-4" />
        </span>
        <div>
          <h2 className="font-bold text-ink-950">Buat room baru</h2>
          <p className="text-xs text-ink-500">Kode 6 karakter dibuat otomatis oleh server.</p>
        </div>
      </div>

      <form action={action} className="mt-4 grid gap-3 sm:grid-cols-[1.3fr_0.5fr_0.5fr_0.6fr_auto]">
        <div>
          <label htmlFor="name" className="label">
            Nama room
          </label>
          <input
            id="name"
            name="name"
            required
            minLength={3}
            maxLength={120}
            defaultValue="Turnamen Administrasi"
            className="input"
            placeholder="Contoh: Diksar 2026"
          />
        </div>
        <div>
          <label htmlFor="max_teams" className="label">
            Maks tim
          </label>
          <input
            id="max_teams"
            name="max_teams"
            type="number"
            min={2}
            max={20}
            defaultValue={8}
            className="input"
          />
        </div>
        <div>
          <label htmlFor="questions_per_round" className="label">
            Soal / ronde
          </label>
          <input
            id="questions_per_round"
            name="questions_per_round"
            type="number"
            min={1}
            max={20}
            defaultValue={1}
            className="input"
          />
        </div>
        <div>
          <label htmlFor="duration" className="label">
            Durasi (detik)
          </label>
          <input
            id="duration"
            name="duration"
            type="number"
            min={10}
            max={10800}
            defaultValue={300}
            className="input"
          />
        </div>
        <div className="flex items-end">
          <button type="submit" className="btn-primary h-[42px] w-full" disabled={pending}>
            {pending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <>
                <Plus className="h-4 w-4" /> Buat
              </>
            )}
          </button>
        </div>
      </form>

      {state?.error && (
        <div className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
          {state.error}
        </div>
      )}
      {state?.success && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-700">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4" /> {state.success}
          </span>
          {state.roomId && (
            <Link
              href={`/moderator/room/${state.roomId}`}
              className="inline-flex items-center gap-1 font-bold text-emerald-800 hover:underline"
            >
              Buka room <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
