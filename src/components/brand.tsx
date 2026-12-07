import Link from "next/link";
import { Sparkles } from "lucide-react";

export function Brand({
  href = "/",
  compact = false,
}: {
  href?: string;
  compact?: boolean;
}) {
  return (
    <Link href={href} className="group flex items-center gap-2.5">
      <span className="grid h-9 w-9 place-items-center rounded-[11px] bg-brand-500 text-white shadow-[0_8px_18px_-8px_rgba(255,23,68,0.7)] transition group-hover:-translate-y-0.5 group-hover:bg-brand-600">
        <Sparkles className="h-4.5 w-4.5" strokeWidth={2.4} />
      </span>
      {!compact && (
        <span className="text-[15px] font-extrabold tracking-[0.16em] text-ink-950">
          SOS<span className="text-brand-500">MIN</span>
        </span>
      )}
    </Link>
  );
}
