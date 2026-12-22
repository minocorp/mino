import { FitAddon } from "@xterm/addon-fit";
import { Unicode11Addon } from "@xterm/addon-unicode11";
import { WebLinksAddon } from "@xterm/addon-web-links";
import { WebglAddon } from "@xterm/addon-webgl";
import { Terminal as XTerm } from "@xterm/xterm";
import { useEffect, useRef } from "react";

import { bridgeSync } from "../../client/bridge";

export function TerminalPane({
  host,
  terminalId,
  isVisible,
  themeMode,
  onExited,
}: {
  host: string;
  terminalId: string;
  isVisible: boolean;
  themeMode: "dark" | "light";
  onExited?: () => void;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const termRef = useRef<XTerm | null>(null);
  const fitRef = useRef<FitAddon | null>(null);
  const webglRef = useRef<WebglAddon | null>(null);
  const onExitedRef = useRef(onExited);
  onExitedRef.current = onExited;

  useEffect(() => {
    const container = hostRef.current;
    if (!container) return;

    const term = new XTerm({
      fontFamily: '"SF Mono", "JetBrains Mono", ui-monospace, Menlo, monospace',
      fontSize: 13,
      lineHeight: 1.2,
      cursorBlink: true,
      allowProposedApi: true,
      theme: terminalTheme(themeMode),
    });

    const fit = new FitAddon();
    const links = new WebLinksAddon((_event, uri) => {
      void bridgeSync().openExternal(uri);
    });
    const unicode = new Unicode11Addon();

    term.loadAddon(fit);
    term.loadAddon(links);
    term.loadAddon(unicode);
    term.unicode.activeVersion = "11";
    term.open(container);
    fit.fit();

    termRef.current = term;
    fitRef.current = fit;

    const inputDisposable = term.onData((data) => {
      const encoded = btoa(String.fromCharCode(...new TextEncoder().encode(data)));
      void bridgeSync().rpc(host, "terminals/write", { id: terminalId, data: encoded }).catch(() => {});
    });

    const resizeDisposable = term.onResize(({ cols, rows }) => {
      void bridgeSync()
        .rpc(host, "terminals/resize", { id: terminalId, size: { cols, rows } })
        .catch(() => {});
    });

    let unsub: (() => Promise<void>) | null = null;
    let disposed = false;

    void bridgeSync()
      .subscribeTerminal(host, terminalId, (ev) => {
        if (disposed) return;
        if (ev.kind === "snapshot") {
          term.reset();
          term.write(ev.bytes);
        } else if (ev.kind === "output") {
          term.write(ev.bytes);
        } else {
          onExitedRef.current?.();
        }
      })
      .then((fn) => {
        if (disposed) void fn();
        else unsub = fn;
      })
      .catch((err) => {
        term.writeln(`\x1b[31mFailed to attach terminal: ${String(err)}\x1b[0m`);
      });

    const ro = new ResizeObserver(() => {
      try {
        fit.fit();
      } catch {
        // ignore resize during hidden state
      }
    });
    ro.observe(container);

    return () => {
      disposed = true;
      ro.disconnect();
      inputDisposable.dispose();
      resizeDisposable.dispose();
      webglRef.current?.dispose();
      webglRef.current = null;
      term.dispose();
      termRef.current = null;
      fitRef.current = null;
      if (unsub) void unsub();
    };
  }, [host, terminalId]);

  useEffect(() => {
    const term = termRef.current;
    if (!term) return;
    term.options.theme = terminalTheme(themeMode);
  }, [themeMode]);

  useEffect(() => {
    const term = termRef.current;
    if (!term) return;
    if (isVisible) {
      if (!webglRef.current) {
        try {
          const gl = new WebglAddon();
          gl.onContextLoss(() => {
            gl.dispose();
            webglRef.current = null;
          });
          term.loadAddon(gl);
          webglRef.current = gl;
        } catch {
          // Canvas/DOM fallback
        }
      }
      fitRef.current?.fit();
      term.focus();
    } else if (webglRef.current) {
      webglRef.current.dispose();
      webglRef.current = null;
    }
  }, [isVisible]);

  return (
    <div data-testid={`terminal-pane-${terminalId}`} className="flex-1 min-h-0 py-2 pl-3 pr-1 overflow-hidden bg-background">
      <div ref={hostRef} className="w-full h-full" />
    </div>
  );
}

function terminalTheme(mode: "dark" | "light") {
  if (mode === "light") {
    return {
      background: "#ffffff",
      foreground: "#1e1e24",
      cursor: "#1e1e24",
      selectionBackground: "#d8d4f2",
    };
  }
  return {
    background: "#0d0d0f",
    foreground: "#efefef",
    cursor: "#efefef",
    selectionBackground: "#3a3552",
  };
}
