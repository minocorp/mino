import { ChevronDown, Folder, GitBranch, Laptop, Plus, Server } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { isHostOffline, type KnownHost } from "@mino/client";
import type { Checkout, Project } from "@mino/proto";
import type { Place } from "@mino/state";

import { bridgeSync } from "../../client/bridge";
import { cn } from "../../lib/utils";
import { minoStore, useMino } from "../../state/useStore";
import { Button } from "../../components/ui/button";
import { Spinner } from "../../components/ui/kbd";
import { MenuDivider, MenuItem, Popover } from "../../components/ui/popover";

export interface ChosenPlace {
  host: KnownHost;
  project: Project | null;
}

interface ProjectChoice {
  id: string;
  name: string;
  note: string;
  place: Place;
  isOffline: boolean;
  isChosen: boolean;
}

export function resolvePlace(hosts: KnownHost[], place: Place): ChosenPlace | null {
  const host =
    hosts.find((h) => h.id === place.host && !isHostOffline(h.state)) ??
    hosts.find((h) => h.isLocal) ??
    hosts[0];
  if (!host) return null;
  const project = host.projects.find((p) => p.id === place.project) ?? null;
  return { host, project };
}

function listProjectChoices(hosts: KnownHost[], chosen: ChosenPlace): ProjectChoice[] {
  const names = new Map<string, Array<{ host: KnownHost; project: Project }>>();
  const order: string[] = [];
  for (const host of hosts) {
    for (const project of host.projects) {
      if (!names.has(project.name)) {
        order.push(project.name);
        names.set(project.name, []);
      }
      names.get(project.name)?.push({ host, project });
    }
  }

  const out: ProjectChoice[] = [];
  for (const name of order) {
    const located = names.get(name) ?? [];
    const distinctHosts = new Set(located.map((l) => l.host.id));
    const isAmbiguous = distinctHosts.size < located.length;
    if (isAmbiguous) {
      for (const loc of located) {
        out.push({
          id: `${loc.host.id}/${loc.project.id}`,
          name,
          note: loc.project.path,
          place: { host: loc.host.id, project: loc.project.id },
          isOffline: isHostOffline(loc.host.state),
          isChosen: loc.host.id === chosen.host.id && loc.project.id === chosen.project?.id,
        });
      }
    } else {
      const picked =
        located.find((l) => l.host.id === chosen.host.id) ??
        located.find((l) => !isHostOffline(l.host.state)) ??
        located[0];
      if (picked) {
        out.push({
          id: `${picked.host.id}/${picked.project.id}`,
          name,
          note: "",
          place: { host: picked.host.id, project: picked.project.id },
          isOffline: isHostOffline(picked.host.state),
          isChosen: picked.host.id === chosen.host.id && picked.project.id === chosen.project?.id,
        });
      }
    }
  }
  return out;
}

function listHostChoices(hosts: KnownHost[], chosen: ChosenPlace): Array<{ host: KnownHost; place: Place }> {
  const out: Array<{ host: KnownHost; place: Place }> = [];
  for (const host of hosts) {
    const same = chosen.project ? host.projects.find((p) => p.name === chosen.project?.name) : undefined;
    if (chosen.project && !same) continue;
    out.push({ host, place: { host: host.id, project: same?.id ?? null } });
  }
  return out;
}

export function OfflineNote({
  host,
  detail,
  onStartLocal,
  startingLocal = false,
}: {
  host: KnownHost | null;
  detail?: string;
  onStartLocal: () => void;
  startingLocal?: boolean;
}) {
  const isLocal = host?.isLocal ?? true;
  return (
    <div className="rounded-xl bg-card border border-input text-muted-foreground text-[14px] leading-[20px]">
      {isLocal ? (
        <div className="pl-4 pr-[10px] py-[10px] flex items-center gap-3">
          <span className="flex-1">Local daemon is not running.</span>
          <Button variant="outline" size="sm" disabled={startingLocal} onClick={onStartLocal} className="gap-2">
            {startingLocal && <Spinner side={13} />}
            <span>Start</span>
          </Button>
        </div>
      ) : (
        <div className="px-4 py-[14px]">
          {host?.name || "Remote host"} is offline.{detail ? ` ${detail}` : ""}
        </div>
      )}
    </div>
  );
}

export function PlaceBar({
  place,
  checkout,
  onChooseCheckout,
  onOpenAddProject,
}: {
  place: ChosenPlace;
  checkout: Checkout;
  onChooseCheckout: (next: Checkout) => void;
  onOpenAddProject: () => void;
}) {
  const hosts = useMino((s) => s.hosts);
  const offline = isHostOffline(place.host.state);

  return (
    <div className="h-[42px] px-[6px] flex items-end gap-1">
      {!offline && (
        <>
          <ProjectMenu place={place} onOpenAddProject={onOpenAddProject} />
          {hosts.length > 1 && <HostMenu place={place} />}
          {place.project?.branch && (
            <BranchMenu
              host={place.host}
              projectId={place.project.id}
              current={place.project.branch}
              checkout={checkout}
              onChoose={onChooseCheckout}
            />
          )}
        </>
      )}
    </div>
  );
}

function PlaceLabel({
  icon,
  label,
  isProminent = false,
  isOpen = false,
}: {
  icon: React.ReactNode;
  label: string;
  isProminent?: boolean;
  isOpen?: boolean;
}) {
  return (
    <button
      type="button"
      className={cn(
        "h-[30px] px-[10px] rounded-full inline-flex items-center gap-2 text-[14px] leading-[20px] transition-colors duration-100 cursor-pointer",
        isOpen ? "bg-accent" : "hover:bg-accent/65 active:bg-accent",
      )}
    >
      <span className="text-muted-foreground shrink-0 flex items-center">{icon}</span>
      <span className={cn("truncate max-w-[180px]", isProminent ? "text-foreground" : "text-muted-foreground")}>
        {label}
      </span>
      <ChevronDown size={10} strokeWidth={2.2} className="text-muted-foreground shrink-0" />
    </button>
  );
}

function ProjectMenu({ place, onOpenAddProject }: { place: ChosenPlace; onOpenAddProject: () => void }) {
  const hosts = useMino((s) => s.hosts);
  const [open, setOpen] = useState(false);
  const choices = useMemo(() => listProjectChoices(hosts, place), [hosts, place]);

  return (
    <Popover
      open={open}
      onOpenChange={setOpen}
      side="bottom"
      align="start"
      trigger={
        <PlaceLabel
          icon={<Folder size={13.5} />}
          label={place.project?.name ?? "No project"}
          isProminent
          isOpen={open}
        />
      }
    >
      <div className="w-[228px] flex flex-col gap-[1px]">
        <div className="max-h-[260px] overflow-y-auto mino-scroll flex flex-col gap-[1px]">
          {choices.map((c) => (
            <MenuItem
              key={c.id}
              title={c.name}
              note={c.isOffline ? "Offline" : c.note || undefined}
              isChecked={c.isChosen}
              disabled={c.isOffline}
              onClick={() => {
                minoStore.getState().setPlace(c.place);
                setOpen(false);
              }}
            />
          ))}
          <MenuItem
            title="No project"
            isChecked={place.project === null}
            onClick={() => {
              const targetHost = isHostOffline(place.host.state) ? "local" : place.host.id;
              minoStore.getState().setPlace({ host: targetHost, project: null });
              setOpen(false);
            }}
          />
        </div>
        <MenuDivider />
        <MenuItem
          title="Add Project…"
          icon={<Plus size={12.5} className="text-muted-foreground" />}
          onClick={() => {
            setOpen(false);
            onOpenAddProject();
          }}
        />
      </div>
    </Popover>
  );
}

function HostMenu({ place }: { place: ChosenPlace }) {
  const hosts = useMino((s) => s.hosts);
  const [open, setOpen] = useState(false);
  const choices = useMemo(() => listHostChoices(hosts, place), [hosts, place]);

  return (
    <Popover
      open={open}
      onOpenChange={setOpen}
      side="bottom"
      align="start"
      trigger={
        <PlaceLabel
          icon={place.host.isLocal ? <Laptop size={13.5} /> : <Server size={13.5} />}
          label={place.host.name}
          isOpen={open}
        />
      }
    >
      <div className="w-[200px] flex flex-col gap-[1px]">
        {choices.map(({ host, place: next }) => {
          const offline = isHostOffline(host.state);
          return (
            <MenuItem
              key={host.id}
              title={host.name}
              note={offline ? "Offline" : undefined}
              isChecked={host.id === place.host.id}
              disabled={offline}
              onClick={() => {
                minoStore.getState().setPlace(next);
                setOpen(false);
              }}
            />
          );
        })}
      </div>
    </Popover>
  );
}

function BranchMenu({
  host,
  projectId,
  current,
  checkout,
  onChoose,
}: {
  host: KnownHost;
  projectId: string;
  current: string;
  checkout: Checkout;
  onChoose: (next: Checkout) => void;
}) {
  const [open, setOpen] = useState(false);
  const [listed, setListed] = useState<string[]>([]);
  const [query, setQuery] = useState("");

  useEffect(() => {
    let cancelled = false;
    void bridgeSync()
      .rpc(host.id, "projects/branches", { id: projectId })
      .then((list) => {
        if (!cancelled) setListed(list);
      })
      .catch(() => {
        if (!cancelled) setListed([]);
      });
    return () => {
      cancelled = true;
    };
  }, [host.id, projectId]);

  const branches = useMemo(() => (listed.includes(current) ? listed : [current, ...listed]), [listed, current]);
  const shown = useMemo(
    () => (query.trim() ? branches.filter((b) => b.toLowerCase().includes(query.trim().toLowerCase())) : branches),
    [branches, query],
  );

  const workingCount = useMemo(
    () =>
      host.sessions.filter(
        (s) =>
          s.project === projectId &&
          !s.worktree_branch &&
          (s.status === "working" || s.status === "question"),
      ).length,
    [host.sessions, projectId],
  );

  const label =
    checkout.kind === "worktree" ? "New worktree" : checkout.kind === "branch" ? checkout.name : current;

  const isChosen = (branch: string) =>
    checkout.kind === "current" ? branch === current : checkout.kind === "branch" && checkout.name === branch;

  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) setQuery("");
      }}
      side="bottom"
      align="start"
      trigger={<PlaceLabel icon={<GitBranch size={13.5} />} label={label} isOpen={open} />}
    >
      <div className="w-[236px] flex flex-col gap-[1px]">
        {branches.length > 7 && (
          <>
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search branches…"
              className="h-[30px] px-[9px] bg-transparent outline-none text-[13px] text-foreground placeholder:text-muted-foreground"
            />
            <MenuDivider />
          </>
        )}
        <div className="max-h-[260px] overflow-y-auto mino-scroll flex flex-col gap-[1px]">
          {workingCount > 0 && (
            <div className="px-[9px] py-1 text-[12px] text-muted-foreground">
              {workingCount} active {workingCount === 1 ? "session" : "sessions"} on current checkout
            </div>
          )}
          {shown.length === 0 ? (
            <div className="py-3 text-center text-[13px] text-muted-foreground">No matching branches</div>
          ) : (
            shown.map((branch) => (
              <MenuItem
                key={branch}
                title={branch}
                isChecked={isChosen(branch)}
                disabled={workingCount > 0 && branch !== current}
                onClick={() => {
                  onChoose(branch === current ? { kind: "current" } : { kind: "branch", name: branch });
                  setOpen(false);
                }}
              />
            ))
          )}
        </div>
        <MenuDivider />
        <MenuItem
          title="New worktree"
          isChecked={checkout.kind === "worktree"}
          onClick={() => {
            onChoose({ kind: "worktree" });
            setOpen(false);
          }}
        />
      </div>
    </Popover>
  );
}
