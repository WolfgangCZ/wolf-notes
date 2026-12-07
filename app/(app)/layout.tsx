import AppShell from "@/components/AppShell";
import LangRoot from "@/components/LangRoot";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <LangRoot>
        <AppShell />
      </LangRoot>
      {children}
    </>
  );
}
