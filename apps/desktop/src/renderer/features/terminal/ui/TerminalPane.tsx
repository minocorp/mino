import { FitAddon } from "@xterm/addon-fit";
import { Unicode11Addon } from "@xterm/addon-unicode11";
import { WebLinksAddon } from "@xterm/addon-web-links";
import { WebglAddon } from "@xterm/addon-webgl";
import { Terminal } from "@xterm/xterm";
import { useEffect, useRef, useState } from "react";

import { useIsConnected } from "@/entities/host";
import { bridgeSync } from "@/shared/api/bridge";
import { useThemeName } from "@/shared/model/theme";
import { terminalTheme } from "../lib/terminalTheme";
import { attachTerminal } from "../model/attachTerminal";

interface OpenTerminal {
  terminal: Terminal;
  fit: FitAddon;
}

function createTerminal(container: HTMLElement): OpenTerminal {
  const terminal = new Terminal({
    fontFamily: '"SF Mono", "JetBrains Mono", ui-monospace, Menlo, monospace',
    fontSize: 12,
    lineHeight: 1.35,
    cursorBlink: true,
    allowProposedApi: true,
    theme: terminalTheme(),
  });
  const fit = new FitAddon();
  terminal.loadAddon(fit);
  terminal.loadAddon(new WebLinksAddon((_event, url) => void bridgeSync().openExternal(url)));
  terminal.loadAddon(new Unicode11Addon());
  terminal.unicode.activeVersion = "11";
  terminal.open(container);
  return { terminal, fit };
}

function loadWebgl(terminal: Terminal): WebglAddon | null {
  try {
    const webgl = new WebglAddon();
    webgl.onContextLoss(() => webgl.dispose());
    terminal.loadAddon(webgl);
    return webgl;
  } catch {
    return null;
  }
}

export function TerminalPane({
  host,
  terminalId,
  isVisible,
  onExited,
}: {
  host: string;
  terminalId: string;
  isVisible: boolean;
  onExited: () => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState<OpenTerminal | null>(null);
  const themeName = useThemeName();
  const isConnected = useIsConnected(host);
  const latestOnExited = useRef(onExited);
  latestOnExited.current = onExited;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const created = createTerminal(container);
    setOpen(created);
    return () => {
      setOpen(null);
      created.terminal.dispose();
    };
  }, []);

  useEffect(() => {
    if (!open || !isConnected) return;
    return attachTerminal(open.terminal, { host, id: terminalId, onExited: () => latestOnExited.current() });
  }, [open, isConnected, host, terminalId]);

  useEffect(() => {
    if (open) open.terminal.options.theme = terminalTheme();
  }, [open, themeName]);

  useEffect(() => {
    const container = containerRef.current;
    if (!open || !container || !isVisible) return;
    const { terminal, fit } = open;
    const webgl = loadWebgl(terminal);
    const observer = new ResizeObserver(() => fit.fit());
    observer.observe(container);
    terminal.focus();
    return () => {
      observer.disconnect();
      webgl?.dispose();
    };
  }, [open, isVisible]);

  return (
    <div data-testid={`terminal-pane-${terminalId}`} className="min-h-0 flex-1 overflow-hidden py-2 pr-1 pl-3">
      <div ref={containerRef} className="size-full" />
    </div>
  );
}
