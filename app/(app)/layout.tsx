import AppShell from "@/components/AppShell";
import LangRoot from "@/components/LangRoot";
import YouTubeDock from "@/components/music/YouTubeDock";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <LangRoot>
        <AppShell />
      </LangRoot>
      <YouTubeDock />
      {children}
    </>
  );
}
