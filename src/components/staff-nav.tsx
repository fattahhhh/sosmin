import Link from "next/link";
import {
  BookOpen,
  DoorOpen,
  FolderTree,
  LayoutDashboard,
  LogOut,
  UsersRound,
} from "lucide-react";
import { Brand } from "./brand";
import { signOutAction } from "@/actions/auth";
import { cn } from "@/lib/utils";

export function StaffNav({
  name,
  role,
  active,
}: {
  name: string;
  role: "super_admin" | "moderator";
  active?: "dashboard" | "questions" | "categories" | "moderators" | "rooms";
}) {
  const items = [
    { key: "dashboard", href: "/moderator/dashboard", label: "Dashboard", icon: LayoutDashboard },
    { key: "rooms", href: "/admin/rooms", label: "Room", icon: DoorOpen, admin: true },
    { key: "questions", href: "/admin/questions", label: "Bank Soal", icon: BookOpen, admin: true },
    { key: "categories", href: "/admin/categories", label: "Kategori", icon: FolderTree, admin: true },
    { key: "moderators", href: "/admin/moderators", label: "Staf", icon: UsersRound, admin: true },
  ] as const;

  return (
    <header className="mb-7 border-b border-line pb-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Brand href="/moderator/dashboard" />
        <div className="flex items-center gap-2.5">
          <span className="hidden text-right sm:block">
            <span className="block text-[13px] font-bold text-ink-900">{name}</span>
            <span className="block text-[10px] font-extrabold uppercase tracking-[0.14em] text-brand-500">
              {role === "super_admin" ? "Super Admin" : "Moderator"}
            </span>
          </span>
          <form action={signOutAction}>
            <button type="submit" className="btn-ghost btn-sm">
              <LogOut className="h-3.5 w-3.5" /> Keluar
            </button>
          </form>
        </div>
      </div>

      <nav className="mt-4 flex flex-wrap gap-1">
        {items
          .filter((item) => !("admin" in item && item.admin) || role === "super_admin")
          .map((item) => (
            <Link
              key={item.key}
              href={item.href}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition",
                active === item.key
                  ? "bg-brand-50 text-brand-600"
                  : "text-ink-500 hover:bg-surface hover:text-ink-950",
              )}
            >
              <item.icon className="h-3.5 w-3.5" /> {item.label}
            </Link>
          ))}
      </nav>
    </header>
  );
}
