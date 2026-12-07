import { AlertTriangle } from "lucide-react";

export function SetupNotice({ message }: { message: string }) {
  return (
    <div className="card border-amber-200 bg-amber-50 p-6">
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-amber-100 text-amber-700">
          <AlertTriangle className="h-5 w-5" />
        </span>
        <div>
          <h2 className="font-bold text-amber-900">Konfigurasi belum lengkap</h2>
          <p className="mt-1 text-sm leading-relaxed text-amber-800">{message}</p>
          <p className="mt-3 text-xs text-amber-700/80">
            Lihat README.md pada bagian “Setup Supabase” untuk langkah lengkap.
          </p>
        </div>
      </div>
    </div>
  );
}
