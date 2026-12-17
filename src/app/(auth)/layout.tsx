import { Logo } from "@/components/logo";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex flex-1 flex-col items-center px-5 py-8 sm:py-14">
      <Logo />
      <main className="mt-8 w-full max-w-md">{children}</main>
    </div>
  );
}
