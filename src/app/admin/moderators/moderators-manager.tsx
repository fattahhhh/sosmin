"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import {
  AlertCircle,
  CheckCircle2,
  Crown,
  Loader2,
  ShieldCheck,
  Trash2,
  UserPlus,
  UsersRound,
} from "lucide-react";
import {
  createModeratorAction,
  deleteModeratorAction,
  updateModeratorRoleAction,
} from "@/actions/moderators";
import type { ManageState } from "@/actions/questions";
import { cn, formatDateTime, initials } from "@/lib/utils";

type StaffRow = {
  id: string;
  full_name: string;
  email: string;
  role: "super_admin" | "moderator";
  is_active: boolean;
  created_at: string;
};

export function ModeratorsManager({
  rows,
  currentUserId,
}: {
  rows: StaffRow[];
  currentUserId: string;
}) {
  const [deleteState, deleteAction] = useActionState<ManageState, FormData>(
    deleteModeratorAction,
    null,
  );
  const activeCount = rows.filter((row) => row.is_active).length;

  return (
    <div>
      <div className="mb-5">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-500">
          Super Admin
        </p>
        <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-ink-950">
          Akun staf
        </h1>
        <p className="mt-1 text-sm text-ink-500">
          Kelola moderator dan Super Admin. Akun yang dihapus tidak dapat dipulihkan.
        </p>
      </div>

      {deleteState?.error && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{deleteState.error}</span>
        </div>
      )}
      {deleteState?.success && (
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-700">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{deleteState.success}</span>
        </div>
      )}

      <div className="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-3">
        <Stat label="Total akun" value={String(rows.length)} />
        <Stat label="Aktif" value={String(activeCount)} />
        <Stat
          label="Super Admin"
          value={String(rows.filter((row) => row.role === "super_admin").length)}
        />
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_380px]">
        <div className="space-y-2">
          {rows.map((row) => (
            <div key={row.id} className="card flex flex-wrap items-center gap-3 p-4">
              <span
                className={cn(
                  "grid h-10 w-10 shrink-0 place-items-center rounded-xl text-xs font-extrabold",
                  row.role === "super_admin"
                    ? "bg-brand-500 text-white"
                    : "bg-surface-2 text-ink-800",
                )}
              >
                {initials(row.full_name)}
              </span>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="truncate font-semibold text-ink-950">
                    {row.full_name}
                  </p>
                  {row.role === "super_admin" ? (
                    <span className="badge border-brand-200 bg-brand-50 text-brand-500">
                      <Crown className="h-2.5 w-2.5" /> super admin
                    </span>
                  ) : (
                    <span className="badge border-line bg-surface text-ink-600">
                      moderator
                    </span>
                  )}
                  {row.id === currentUserId && (
                    <span className="badge border-emerald-200 bg-emerald-50 text-emerald-600">
                      anda
                    </span>
                  )}
                  {!row.is_active && (
                    <span className="badge border-rose-200 bg-rose-50 text-rose-600">
                      nonaktif
                    </span>
                  )}
                </div>
                <p className="truncate text-xs text-ink-500">{row.email}</p>
                <p className="text-[10px] text-ink-400">
                  Dibuat {formatDateTime(row.created_at)}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <form action={updateModeratorRoleAction}>
                  <input type="hidden" name="profile_id" value={row.id} />
                  <select
                    name="role"
                    defaultValue={row.role}
                    onChange={(event) => event.currentTarget.form?.requestSubmit()}
                    disabled={row.id === currentUserId}
                    className="input w-auto py-1.5 text-xs"
                  >
                    <option value="moderator">Moderator</option>
                    <option value="super_admin">Super Admin</option>
                  </select>
                </form>

                <form
                  action={deleteAction}
                  onSubmit={(event) => {
                    if (
                      !window.confirm(
                        `Hapus akun staf "${row.full_name}" (${row.email})? Akun yang dihapus tidak dapat dipulihkan.`,
                      )
                    ) {
                      event.preventDefault();
                    }
                  }}
                >
                  <input type="hidden" name="profile_id" value={row.id} />
                  <DeleteStaffButton disabled={row.id === currentUserId} />
                </form>
              </div>
            </div>
          ))}

          {rows.length === 0 && (
            <div className="card grid place-items-center p-12 text-center">
              <UsersRound className="h-8 w-8 text-ink-400" />
              <p className="mt-3 font-semibold text-ink-950">Belum ada akun staf</p>
            </div>
          )}
        </div>

        <div className="lg:sticky lg:top-4 lg:self-start">
          <CreateStaffForm />
        </div>
      </div>
    </div>
  );
}

function CreateStaffForm() {
  const [state, action, pending] = useActionState<ManageState, FormData>(
    createModeratorAction,
    null,
  );

  return (
    <div className="card p-5">
      <div className="flex items-center gap-2">
        <span className="grid h-9 w-9 place-items-center rounded-lg bg-brand-50 text-brand-500">
          <UserPlus className="h-4 w-4" />
        </span>
        <div>
          <h2 className="font-bold text-ink-950">Tambah akun staf</h2>
          <p className="text-xs text-ink-500">Email dikonfirmasi otomatis.</p>
        </div>
      </div>

      <form action={action} className="mt-4 space-y-3">
        <div>
          <label className="label">Nama lengkap</label>
          <input
            name="full_name"
            required
            minLength={2}
            maxLength={120}
            className="input"
            placeholder="Nama moderator"
          />
        </div>
        <div>
          <label className="label">Email</label>
          <input
            name="email"
            type="email"
            required
            className="input"
            placeholder="moderator@organisasi.id"
          />
        </div>
        <div>
          <label className="label">Password awal</label>
          <input
            name="password"
            type="password"
            required
            minLength={8}
            className="input"
            placeholder="Minimal 8 karakter"
          />
        </div>
        <div>
          <label className="label">Peran</label>
          <select name="role" className="input" defaultValue="moderator">
            <option value="moderator">Moderator</option>
            <option value="super_admin">Super Admin</option>
          </select>
        </div>

        {state?.error && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
            {state.error}
          </div>
        )}
        {state?.success && (
          <div className="flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700">
            <CheckCircle2 className="h-3.5 w-3.5" /> {state.success}
          </div>
        )}

        <button type="submit" className="btn-primary w-full" disabled={pending}>
          {pending ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <ShieldCheck className="h-4 w-4" />
          )}
          Buat akun
        </button>
      </form>
    </div>
  );
}

function DeleteStaffButton({ disabled }: { disabled?: boolean }) {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      disabled={pending || disabled}
      className="btn-danger btn-sm"
      title={
        disabled && !pending
          ? "Tidak dapat menghapus akun Anda sendiri"
          : "Hapus akun staf"
      }
    >
      {pending ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
      ) : (
        <Trash2 className="h-3.5 w-3.5" />
      )}
      {pending ? "Menghapus…" : "Hapus"}
    </button>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-line bg-surface px-3 py-2.5">
      <p className="font-mono text-lg font-extrabold text-ink-950">{value}</p>
      <p className="text-[10px] uppercase tracking-wider text-ink-400">{label}</p>
    </div>
  );
}
