"use client";

import { useActionState, useState } from "react";
import {
  CheckCircle2,
  FolderTree,
  Loader2,
  Pencil,
  Plus,
  Power,
  Trash2,
  X,
} from "lucide-react";
import {
  deleteCategoryAction,
  saveCategoryAction,
  toggleCategoryAction,
} from "@/actions/categories";
import type { ManageState } from "@/actions/questions";
import { cn } from "@/lib/utils";

type Category = {
  id: string;
  name: string;
  description: string | null;
  is_active: boolean;
  created_at: string;
  questions: { count: number }[] | null;
};

export function CategoriesManager({ categories }: { categories: Category[] }) {
  const [editing, setEditing] = useState<Category | null>(null);
  const [creating, setCreating] = useState(false);

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-500">
            Super Admin
          </p>
          <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-ink-950">
            Kategori materi
          </h1>
          <p className="mt-1 text-sm text-ink-500">
            Kelompokkan bank soal berdasarkan topik administrasi.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setEditing(null);
            setCreating(true);
          }}
          className="btn-primary"
        >
          <Plus className="h-4 w-4" /> Kategori baru
        </button>
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_380px]">
        <div className="grid gap-2 sm:grid-cols-2">
          {categories.map((category) => (
            <div
              key={category.id}
              className={cn(
                "card p-4",
                editing?.id === category.id && "border-brand-300",
                !category.is_active && "opacity-60",
              )}
            >
              <div className="flex items-start justify-between gap-2">
                <span className="grid h-9 w-9 place-items-center rounded-lg bg-brand-50 text-brand-500">
                  <FolderTree className="h-4 w-4" />
                </span>
                <span
                  className={cn(
                    "badge",
                    category.is_active
                      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                      : "border-line bg-surface text-ink-500",
                  )}
                >
                  {category.is_active ? "aktif" : "arsip"}
                </span>
              </div>

              <h3 className="mt-2.5 font-bold text-ink-950">{category.name}</h3>
              <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-ink-500">
                {category.description ?? "Tanpa deskripsi."}
              </p>
              <p className="mt-2 text-[11px] text-ink-400">
                {category.questions?.[0]?.count ?? 0} soal
              </p>

              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setCreating(false);
                    setEditing(category);
                  }}
                  className="btn-secondary btn-sm"
                >
                  <Pencil className="h-3.5 w-3.5" /> Edit
                </button>
                <form action={toggleCategoryAction}>
                  <input type="hidden" name="category_id" value={category.id} />
                  <input
                    type="hidden"
                    name="is_active"
                    value={String(!category.is_active)}
                  />
                  <button type="submit" className="btn-ghost btn-sm">
                    <Power className="h-3.5 w-3.5" />
                    {category.is_active ? "Arsipkan" : "Aktifkan"}
                  </button>
                </form>
                <form
                  action={deleteCategoryAction}
                  onSubmit={(event) => {
                    if (
                      !window.confirm(
                        "Hapus kategori? Hanya kategori tanpa soal yang dapat dihapus.",
                      )
                    ) {
                      event.preventDefault();
                    }
                  }}
                >
                  <input type="hidden" name="category_id" value={category.id} />
                  <button
                    type="submit"
                    className="btn-ghost btn-sm text-rose-600 hover:bg-rose-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </form>
              </div>
            </div>
          ))}

          {categories.length === 0 && (
            <div className="card col-span-full grid place-items-center p-12 text-center">
              <FolderTree className="h-8 w-8 text-ink-400" />
              <p className="mt-3 font-semibold text-ink-950">Belum ada kategori</p>
            </div>
          )}
        </div>

        <div className="lg:sticky lg:top-4 lg:self-start">
          {editing || creating ? (
            <CategoryEditor
              key={editing?.id ?? "new"}
              initial={editing ?? undefined}
              onClose={() => {
                setEditing(null);
                setCreating(false);
              }}
            />
          ) : (
            <div className="card p-6 text-center">
              <FolderTree className="mx-auto h-7 w-7 text-ink-400" />
              <p className="mt-2 text-sm font-semibold text-ink-950">
                Pilih kategori untuk diedit
              </p>
              <p className="mt-1 text-xs text-ink-500">
                Kategori yang sudah dipakai soal tidak dapat dihapus; arsipkan
                saja agar riwayat tetap utuh.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function CategoryEditor({
  initial,
  onClose,
}: {
  initial?: Category;
  onClose: () => void;
}) {
  const [state, action, pending] = useActionState<ManageState, FormData>(
    saveCategoryAction,
    null,
  );

  return (
    <div className="card p-5">
      <div className="mb-4 flex items-start justify-between gap-2">
        <h2 className="font-bold text-ink-950">
          {initial ? "Edit kategori" : "Kategori baru"}
        </h2>
        <button type="button" onClick={onClose} className="btn-ghost btn-sm">
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <form action={action} className="space-y-3.5">
        <input type="hidden" name="category_id" value={initial?.id ?? ""} />
        <div>
          <label className="label">Nama kategori</label>
          <input
            name="name"
            defaultValue={initial?.name ?? ""}
            required
            minLength={2}
            maxLength={100}
            className="input"
            placeholder="Contoh: Surat-menyurat"
          />
        </div>
        <div>
          <label className="label">Deskripsi</label>
          <textarea
            name="description"
            defaultValue={initial?.description ?? ""}
            rows={4}
            className="input resize-y text-sm"
            placeholder="Ruang lingkup materi kategori ini..."
          />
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
            <CheckCircle2 className="h-4 w-4" />
          )}
          {initial ? "Simpan perubahan" : "Simpan kategori"}
        </button>
      </form>
    </div>
  );
}
