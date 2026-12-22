import { Plus, Trash2, X } from "lucide-react";
import { useEffect, useState } from "react";
import type { MachineSettings, Status } from "@mino/proto";
import type { ThemePreference, ViewDensity } from "@mino/state";

import { bridgeSync } from "../../client/bridge";
import { cn } from "../../lib/utils";
import { minoStore, useMino } from "../../state/useStore";
import { Button, IconButton } from "../../components/ui/button";
import { AlertConfirmDialog, ModalOverlay } from "../../components/ui/dialog";
import { Kbd, Spinner } from "../../components/ui/kbd";
import { Switch } from "../../components/ui/switch";

export type SettingsTab = "computer" | "appearance" | "shortcuts";

const SHORTCUT_ROWS: Array<{ label: string; keys: string[] }> = [
  { label: "New Session", keys: ["⌘", "N"] },
  { label: "Search Sessions", keys: ["⌘", "K"] },
  { label: "Move Selection", keys: ["↑", "↓"] },
  { label: "Toggle Sidebar", keys: ["⌘", "B"] },
  { label: "Back", keys: ["⌘", "["] },
  { label: "Forward", keys: ["⌘", "]"] },
  { label: "Toggle Side Panel", keys: ["⌘", "J"] },
  { label: "New Terminal", keys: ["⌘", "T"] },
  { label: "Add Project", keys: ["⇧", "⌘", "O"] },
  { label: "Send Message", keys: ["↩"] },
  { label: "New Line", keys: ["⇧", "↩"] },
  { label: "Queue Message", keys: ["⌥", "↩"] },
  { label: "Stop Session", keys: ["⌘", "."] },
  { label: "Settings", keys: ["⌘", ","] },
  { label: "Keyboard Shortcuts", keys: ["⌘", "/"] },
];

export function SettingsModal({
  open,
  initialTab = "computer",
  onClose,
  onToast,
}: {
  open: boolean;
  initialTab?: SettingsTab;
  onClose: () => void;
  onToast: (title: string, detail?: string, tone?: "default" | "error") => void;
}) {
  const hosts = useMino((s) => s.hosts);
  const theme = useMino((s) => s.theme);
  const highContrast = useMino((s) => s.highContrast);
  const density = useMino((s) => s.density);
  const externalEditor = useMino((s) => s.externalEditor);
  const notifyOnQuestion = useMino((s) => s.notifyOnQuestion);
  const notifyOnFailed = useMino((s) => s.notifyOnFailed);
  const notifyOnFinished = useMino((s) => s.notifyOnFinished);

  const [tab, setTab] = useState<SettingsTab>(initialTab);
  const [machine, setMachine] = useState<{ status: Status | null; settings: MachineSettings | null; logFile: string } | null>(null);
  const [remoteAddr, setRemoteAddr] = useState("");
  const [daemonBusy, setDaemonBusy] = useState(false);
  const [confirmRestart, setConfirmRestart] = useState(false);

  useEffect(() => {
    if (open) setTab(initialTab);
  }, [open, initialTab]);

  useEffect(() => {
    if (!open) return;
    void bridgeSync().machineStatus("local").then(setMachine).catch(() => {});
  }, [open, hosts]);

  const localHost = hosts.find((h) => h.isLocal);
  const localWorking = localHost?.sessions.filter((s) => s.status === "working").length ?? 0;

  const runDaemonAction = async (restart: boolean) => {
    setDaemonBusy(true);
    try {
      if (restart) await bridgeSync().restartLocalDaemon();
      else await bridgeSync().startLocalDaemon();
      const next = await bridgeSync().machineStatus("local");
      setMachine(next);
    } catch (err) {
      onToast(String(err), undefined, "error");
    } finally {
      setDaemonBusy(false);
    }
  };

  const updateMachineSetting = async (patch: Partial<MachineSettings>) => {
    try {
      const updated = await bridgeSync().rpc("local", "settings/update", patch);
      setMachine((prev) => (prev ? { ...prev, settings: updated } : prev));
    } catch (err) {
      onToast(String(err), undefined, "error");
    }
  };

  const toggleRemoteAccess = async () => {
    const serving = machine?.status?.tailscale.state === "serving";
    try {
      if (serving) await bridgeSync().rpc("local", "tailscale/disable", null);
      else await bridgeSync().rpc("local", "tailscale/enable", { owners: null });
      const next = await bridgeSync().machineStatus("local");
      setMachine(next);
    } catch (err) {
      onToast(String(err), undefined, "error");
    }
  };

  const handleAddRemote = async () => {
    if (!remoteAddr.trim()) return;
    try {
      await bridgeSync().addRemoteHost(remoteAddr.trim());
      setRemoteAddr("");
      onToast("Added remote host");
    } catch (err) {
      onToast(String(err), undefined, "error");
    }
  };

  const navItems: Array<{ id: SettingsTab; label: string; heading: string }> = [
    { id: "computer", label: "Computer", heading: "This Computer" },
    { id: "appearance", label: "Appearance", heading: "Appearance" },
    { id: "shortcuts", label: "Shortcuts", heading: "Keyboard Shortcuts" },
  ];
  const activeNav = navItems.find((n) => n.id === tab) ?? navItems[0];

  const daemonStatusText = machine?.status
    ? `Running · PID ${machine.status.pid} · v${machine.status.version}`
    : "Daemon is stopped";

  return (
    <>
      <ModalOverlay open={open} onClose={onClose} testId="settings-modal">
        <div className="w-full max-w-[640px] h-[440px] rounded-[12px] overflow-hidden bg-popover border border-border shadow-[0_12px_28px_rgba(0,0,0,0.34)] flex">
          {/* Left 164px Nav matching SettingsNav.swift */}
          <nav className="w-[164px] shrink-0 h-full bg-sidebar p-3 flex flex-col gap-[2px] border-r border-border">
            <div className="px-2 pb-2 text-[12px] leading-[16px] font-medium text-muted-foreground">Settings</div>
            {navItems.map((item) => {
              const selected = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={cn(
                    "w-full h-[30px] px-2 rounded-md text-left text-[14px] transition-colors duration-100 cursor-pointer",
                    selected
                      ? "bg-sidebar-accent text-foreground font-medium"
                      : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-foreground",
                  )}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Right Pane matching SettingsPane.swift */}
          <div className="flex-1 min-w-0 h-full flex flex-col">
            <div className="px-6 pt-4 pb-3 flex items-center justify-between shrink-0">
              <h2 className="text-[16px] leading-[24px] font-medium text-foreground">{activeNav.heading}</h2>
              <IconButton label="Close" onClick={onClose}>
                <X size={13.5} />
              </IconButton>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto mino-scroll px-6 pb-6">
              {tab === "computer" && (
                <div className="flex flex-col gap-[22px]">
                  <SettingField title="Daemon" detail={daemonStatusText}>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={daemonBusy}
                      onClick={() => {
                        if (!machine?.status) void runDaemonAction(false);
                        else if (localWorking > 0) setConfirmRestart(true);
                        else void runDaemonAction(true);
                      }}
                      className="gap-2"
                    >
                      {daemonBusy && <Spinner side={12} />}
                      <span>{machine?.status ? "Restart" : "Start"}</span>
                    </Button>
                  </SettingField>

                  <SettingField
                    title="Remote access"
                    detail={
                      machine?.status?.tailscale.state === "serving"
                        ? "Accepting connections on your tailnet"
                        : "Reach this computer from other Mino devices over Tailscale"
                    }
                  >
                    <Switch
                      checked={machine?.status?.tailscale.state === "serving"}
                      disabled={!machine?.status}
                      onCheckedChange={() => void toggleRemoteAccess()}
                    />
                  </SettingField>

                  <SettingField title="Keep awake" detail="Prevent sleep while an agent is working">
                    <Switch
                      checked={Boolean(machine?.settings?.keep_awake)}
                      disabled={!machine?.settings}
                      onCheckedChange={(v) => void updateMachineSetting({ keep_awake: v })}
                    />
                  </SettingField>

                  <SettingField title="Start at login" detail="Keep mino-daemon running in the background">
                    <Switch
                      checked={Boolean(machine?.settings?.start_at_login)}
                      disabled={!machine?.settings}
                      onCheckedChange={(v) => void updateMachineSetting({ start_at_login: v })}
                    />
                  </SettingField>

                  <SettingField title="Logs" detail="Show daemon log files in Finder">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={!machine?.logFile}
                      onClick={() => {
                        if (machine?.logFile) void bridgeSync().openPath(machine.logFile);
                      }}
                    >
                      Show Logs
                    </Button>
                  </SettingField>

                  {/* Remote Hosts */}
                  <div className="space-y-2 pt-1 border-t border-border">
                    <div className="text-[12px] font-medium text-muted-foreground pt-2">Remote Hosts</div>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={remoteAddr}
                        onChange={(e) => setRemoteAddr(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && !e.nativeEvent.isComposing) void handleAddRemote();
                        }}
                        placeholder="Tailscale IP (e.g. 100.64.0.12)"
                        className="flex-1 h-[32px] px-2.5 rounded-md bg-card border border-input text-[13px] mino-mono text-foreground outline-none"
                      />
                      <Button variant="inverted" size="sm" onClick={() => void handleAddRemote()} className="gap-1">
                        <Plus size={12} />
                        <span>Add</span>
                      </Button>
                    </div>
                    {hosts
                      .filter((h) => !h.isLocal)
                      .map((h) => (
                        <div
                          key={h.id}
                          className="h-[32px] px-2.5 rounded-md bg-card border border-border flex items-center justify-between text-[13px]"
                        >
                          <div className="truncate">
                            <span className="font-medium text-foreground">{h.name}</span>
                            <span className="mino-mono ml-2 text-[12px] text-muted-foreground">
                              {h.address} · {h.state}
                            </span>
                          </div>
                          <IconButton
                            label={`Remove ${h.name}`}
                            side={24}
                            onClick={() => void bridgeSync().removeRemoteHost(h.id)}
                            className="text-destructive hover:text-destructive"
                          >
                            <Trash2 size={12} />
                          </IconButton>
                        </div>
                      ))}
                  </div>
                </div>
              )}

              {tab === "appearance" && (
                <div className="flex flex-col gap-[22px]">
                  <SettingField title="Theme">
                    <SegmentedControl<ThemePreference>
                      value={theme}
                      options={[
                        { value: "system", label: "System" },
                        { value: "light", label: "Light" },
                        { value: "dark", label: "Dark" },
                      ]}
                      onChange={(v) => minoStore.getState().setTheme(v)}
                    />
                  </SettingField>

                  <SettingField title="High contrast" detail="WCAG AAA 7:1 OKLCH palette">
                    <Switch
                      checked={highContrast}
                      onCheckedChange={(v) => minoStore.getState().setHighContrast(v)}
                    />
                  </SettingField>

                  <SettingField title="Transcript density">
                    <SegmentedControl<ViewDensity>
                      value={density}
                      options={[
                        { value: "summary", label: "Summary" },
                        { value: "normal", label: "Normal" },
                        { value: "verbose", label: "Verbose" },
                      ]}
                      onChange={(v) => minoStore.getState().setDensity(v)}
                    />
                  </SettingField>

                  <SettingField title="External editor">
                    <SegmentedControl<typeof externalEditor>
                      value={externalEditor}
                      options={[
                        { value: "cursor", label: "Cursor" },
                        { value: "vscode", label: "VS Code" },
                        { value: "zed", label: "Zed" },
                        { value: "finder", label: "Finder" },
                      ]}
                      onChange={(v) => minoStore.getState().setExternalEditor(v)}
                    />
                  </SettingField>

                  <div className="space-y-4 pt-2 border-t border-border">
                    <SettingField title="Notify on question">
                      <Switch
                        checked={notifyOnQuestion}
                        onCheckedChange={(v) => minoStore.getState().setNotificationPref("notifyOnQuestion", v)}
                      />
                    </SettingField>
                    <SettingField title="Notify on failure">
                      <Switch
                        checked={notifyOnFailed}
                        onCheckedChange={(v) => minoStore.getState().setNotificationPref("notifyOnFailed", v)}
                      />
                    </SettingField>
                    <SettingField title="Notify when finished">
                      <Switch
                        checked={notifyOnFinished}
                        onCheckedChange={(v) => minoStore.getState().setNotificationPref("notifyOnFinished", v)}
                      />
                    </SettingField>
                  </div>
                </div>
              )}

              {tab === "shortcuts" && (
                <div className="flex flex-col">
                  {SHORTCUT_ROWS.map((row) => (
                    <div key={row.label} className="h-[32px] flex items-center justify-between gap-4">
                      <span className="text-[14px] text-foreground">{row.label}</span>
                      <div className="flex items-center gap-1">
                        {row.keys.map((k, idx) => (
                          <Kbd key={idx} keys={k} />
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </ModalOverlay>

      <AlertConfirmDialog
        open={confirmRestart}
        title="Restart Daemon?"
        message={`${localWorking} ${localWorking === 1 ? "session is" : "sessions are"} currently working and will be interrupted.`}
        confirmLabel="Restart"
        onCancel={() => setConfirmRestart(false)}
        onConfirm={() => {
          setConfirmRestart(false);
          void runDaemonAction(true);
        }}
      />
    </>
  );
}

function SettingField({
  title,
  detail,
  children,
}: {
  title: string;
  detail?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="flex-1 min-w-0 space-y-1">
        <div className="text-[14px] leading-[20px] font-medium text-foreground">{title}</div>
        {detail && <div className="text-[12px] leading-[16px] text-muted-foreground">{detail}</div>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

function SegmentedControl<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange: (v: T) => void;
}) {
  return (
    <div className="inline-flex items-center gap-[2px] p-[2px] rounded-md bg-muted border border-border">
      {options.map((opt) => {
        const selected = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            className={cn(
              "h-[24px] px-3 rounded-sm text-[12px] transition-colors duration-100 cursor-pointer",
              selected
                ? "bg-background text-foreground font-medium"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
