import type { Metadata } from "next";
import { DemoProvider } from "@/demo/store";
import { Toaster } from "@/demo/ui";
import { DemoSwitcher } from "@/demo/demo-switcher";

export const metadata: Metadata = { title: "Demo", robots: { index: false } };

export default function DemoLayout({ children }: LayoutProps<"/demo">) {
  return (
    <DemoProvider>
      {children}
      <DemoSwitcher />
      <Toaster />
    </DemoProvider>
  );
}
