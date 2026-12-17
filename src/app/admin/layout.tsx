import { Logo } from "@/components/logo";
import { logoutAction } from "@/server/auth/actions";

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <div className="flex flex-1 flex-col">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4">
          <div className="flex items-center gap-3">
            <Logo href="/admin" />
            <span className="rounded-md bg-ink px-2 py-0.5 text-xs font-medium text-white">Super Admin</span>
          </div>
          <form action={logoutAction}>
            <button className="text-sm text-muted hover:text-ink">Log out</button>
          </form>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-5 py-8">{children}</main>
    </div>
  );
}
