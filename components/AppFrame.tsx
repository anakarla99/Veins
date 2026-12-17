"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { supabase } from "../lib/supabase";

const tabs = [
  ["/owner", "Home", "M3 10 12 3l9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z"],
  ["/pets", "Pets", "M6 17c0-2 4-7 6-7s6 5 6 7c0 5-4 3-6 3s-6 2-6-3ZM2 10a1.6 2.2 0 1 0 3.2 0A1.6 2.2 0 1 0 2 10ZM7 5a1.6 2.2 0 1 0 3.2 0A1.6 2.2 0 1 0 7 5Zm7 0a1.6 2.2 0 1 0 3.2 0A1.6 2.2 0 1 0 14 5Zm5 5a1.6 2.2 0 1 0 3.2 0A1.6 2.2 0 1 0 19 10Z"],
  ["/neighbour", "Sits", "M12 21 3.5 12C-2 5 7 0 12 7c5-7 14-2 8.5 5Z"],
  ["/history", "History", "M3 11a9 9 0 1 1 2 7M3 5v6h6m3-4v6l3 2"],
  ["/profile", "Profile", "M8 7a4 4 0 1 0 8 0 4 4 0 1 0-8 0ZM4 21a8 7 0 0 1 16 0Z"],
];

export default function AppFrame({ children }: { children: ReactNode }) {
  const path = usePathname();
  const signedOut = path === "/sign-in" || path === "/reset-password" || path === "/guest";
  useEffect(() => {
    if (signedOut) return;
    const { data: { subscription } } = supabase.auth.onAuthStateChange(event => {
      if (event === "SIGNED_OUT") window.location.replace("/sign-in");
    });
    function restore(event: PageTransitionEvent) {
      if (event.persisted) window.location.reload();
    }
    window.addEventListener("pageshow", restore);
    return () => { subscription.unsubscribe(); window.removeEventListener("pageshow", restore); };
  }, [signedOut]);

  return (
    <div className={signedOut ? "phone guest" : "phone"}>
      <header className="app-header">
        <a className="brand" href={signedOut ? "/sign-in" : "/owner"} aria-label="Veins home">
          <svg width="30" height="30" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d={tabs[1][2]} /></svg>
          veïns
        </a>
        {!signedOut && <a className="invite" href="/connections">Neighbours</a>}
      </header>
      {children}
      {!signedOut && <nav className="tabs" aria-label="Main">
        {tabs.map(([href, label, icon]) => (
          <a key={href} href={href} aria-current={(path === "/" ? "/owner" : path) === href ? "page" : undefined}>
            <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={icon} /></svg>
            <span>{label}{href === "/neighbour" && <PendingCount />}</span>
          </a>
        ))}
      </nav>}
    </div>
  );
}

function PendingCount() {
  const [count, setCount] = useState(0);

  useEffect(() => {
    let stopped = false;
    let version = 0;
    let channel: ReturnType<typeof supabase.channel> | undefined;
    let timer: number | undefined;
    let retry: number | undefined;

    async function watch() {
      const { data: { user } } = await supabase.auth.getUser();
      if (stopped) return;
      if (!user) {
        retry = window.setTimeout(watch, 15000);
        return;
      }
      const userId = user.id;
      async function refresh() {
        if (stopped || document.hidden) return;
        const current = ++version;
        const result = await supabase.from("requests").select("id", { count: "exact", head: true })
          .eq("sitter_id", userId).eq("status", "pending");
        if (!stopped && current === version && result.count !== null) setCount(result.count);
      }
      function notify() {
        if (stopped) return;
        void refresh();
        window.dispatchEvent(new Event("veins:sits"));
      }
      channel = supabase.channel("incoming:" + userId)
        .on("postgres_changes", {
          event: "*", schema: "public", table: "requests", filter: "sitter_id=eq." + userId,
        }, notify)
        .subscribe(status => { if (status === "SUBSCRIBED") notify(); });
      void refresh();
      timer = window.setInterval(refresh, 15000);
      document.addEventListener("visibilitychange", refresh);
      window.addEventListener("veins:answered", refresh);
      cleanup = () => {
        document.removeEventListener("visibilitychange", refresh);
        window.removeEventListener("veins:answered", refresh);
      };
    }

    let cleanup = () => {};
    void watch();
    return () => {
      stopped = true;
      cleanup();
      window.clearTimeout(retry);
      window.clearInterval(timer);
      if (channel) void supabase.removeChannel(channel);
    };
  }, []);

  return <span aria-live="polite" aria-atomic="true">
    {count > 0 && <span className="pending-count" aria-label={count + " pending requests"}>{count}</span>}
  </span>;
}
