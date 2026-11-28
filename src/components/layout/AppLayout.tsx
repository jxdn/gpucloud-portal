import { Outlet } from "react-router";
import { Sidebar } from "./Sidebar";

/** AppLayout is the signed-in shell: sidebar, top bar with the hub URL, page content. */
export function AppLayout() {
  return (
    <div className="flex min-h-screen">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 items-center justify-end border-b bg-card px-6">
          <span className="text-xs text-muted-foreground">
            Hub <span className="font-mono text-foreground">{window.location.origin}</span>
          </span>
        </header>
        <main className="flex-1 px-6 py-8 lg:px-8">
          <div className="mx-auto max-w-6xl">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
