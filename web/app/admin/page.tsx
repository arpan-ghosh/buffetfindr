import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { ADMIN_COOKIE, isValidAdminCookie } from "@/lib/admin-auth";
import { AdminDashboard } from "@/components/AdminDashboard";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin | BuffetFindr",
  robots: { index: false, follow: false },
};

export default async function AdminPage() {
  const configured = Boolean(process.env.ADMIN_SECRET?.trim());
  const cookieStore = await cookies();
  const initialAuthed = configured && isValidAdminCookie(cookieStore.get(ADMIN_COOKIE)?.value);

  return (
    <div className="min-h-dvh bg-[var(--bg)] font-[family-name:var(--font-geist-sans)]">
      <header className="sticky top-0 z-10 bg-white/90 backdrop-blur-sm border-b border-[var(--border)] px-4 py-3 flex items-center gap-2.5 text-sm">
        <Link href="/" className="flex items-center gap-2 text-[var(--muted)] hover:text-[var(--text)] transition-colors">
          <img src="/icon.png" alt="BuffetFindr" className="w-6 h-6 rounded-lg object-cover" />
          <span className="font-semibold">BuffetFindr</span>
        </Link>
        <span className="text-[var(--border)]">/</span>
        <span className="font-semibold text-[var(--text)]">Admin</span>
      </header>

      <AdminDashboard initialAuthed={initialAuthed} configured={configured} />
    </div>
  );
}
