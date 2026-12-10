import type { StatusResult } from "../lib/daemon";

export type View = "Inbox" | "Tasks" | "Memory" | "Settings";

type SidebarProps = {
  views: View[];
  active: View;
  onSelect: (view: View) => void;
  status: StatusResult | null;
};

export function Sidebar({ views, active, onSelect, status }: SidebarProps) {
  return (
    <nav className="flex w-56 flex-col border-r border-edge bg-panel p-3">
      <h1 className="px-2.5 pb-4 text-[15px] font-bold tracking-wide">mino</h1>
      <ul className="flex-1 list-none">
        {views.map((view) => (
          <li
            key={view}
            onClick={() => onSelect(view)}
            className={`cursor-default rounded-md px-2.5 py-1.5 ${
              view === active ? "bg-raised text-text" : "text-muted hover:bg-hover"
            }`}
          >
            {view}
          </li>
        ))}
      </ul>
      <div className={`px-2.5 pt-2 text-xs ${status ? "text-faint" : "text-warn"}`}>
        {status ? `daemon ${status.version}` : "daemon off"}
      </div>
    </nav>
  );
}
