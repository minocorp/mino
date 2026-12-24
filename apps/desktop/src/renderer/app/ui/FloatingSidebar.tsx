import { useEffect } from "react";

import { setMenuOverPanel } from "@/shared/model/overlay";
import { useMino } from "@/shared/model/store";
import { closeFloatingSidebar } from "@/shared/model/windowView";
import { Sidebar } from "@/widgets/sidebar";

export function FloatingSidebar() {
  const width = useMino((s) => s.sidebarWidth);

  useEffect(() => {
    setMenuOverPanel(true);
    return () => setMenuOverPanel(false);
  }, []);

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) closeFloatingSidebar();
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, []);

  return (
    <div className="absolute inset-0 z-40 flex">
      <button
        type="button"
        aria-label="Close sidebar"
        tabIndex={-1}
        onClick={closeFloatingSidebar}
        className="absolute inset-0 animate-in bg-black/20 fade-in-0"
      />
      <div className="relative h-full max-w-[85%] animate-in overflow-hidden rounded-r-xl shadow-lg slide-in-from-left-4">
        <Sidebar width={width} />
      </div>
    </div>
  );
}
