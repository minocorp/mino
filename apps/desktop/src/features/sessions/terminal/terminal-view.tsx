import { useEffect, useEffectEvent, useRef } from "react";
import { FitAddon } from "@xterm/addon-fit";
import { Terminal as Xterm } from "@xterm/xterm";
import "@xterm/xterm/css/xterm.css";

import type { TerminalEvent } from "@mino/client";
import { useTheme } from "@mino/ui/components/theme-provider";
import { platform } from "@mino/ui/lib/hotkey";

import { useWorkspace } from "../use-workspace";

import { bytesOf } from "./bytes";
import { terminalFont, terminalTheme } from "./terminal-theme";

type TerminalViewProps = {
  host: string;
  id: string;
  isVisible: boolean;
  onExit: () => void;
};

const FONT_SIZE = 13;
const LINE_HEIGHT = 1.2;
const SCROLLBACK_LINES = 5000;
const RESIZE_DELAY_MS = 100;

export function TerminalView({ host, id, isVisible, onExit }: TerminalViewProps) {
  const { hosts } = useWorkspace();
  const { resolvedTheme } = useTheme();
  const box = useRef<HTMLDivElement>(null);
  const shown = useRef<Xterm | null>(null);
  const exit = useEffectEvent(onExit);

  useEffect(() => {
    const element = box.current;
    if (!element) {
      return;
    }
    const link = hosts.link(host);
    const xterm = new Xterm({
      fontFamily: terminalFont(element),
      fontSize: FONT_SIZE,
      lineHeight: LINE_HEIGHT,
      cursorBlink: true,
      scrollback: SCROLLBACK_LINES,
      theme: terminalTheme(element),
    });
    const fit = new FitAddon();
    xterm.loadAddon(fit);
    xterm.attachCustomKeyEventHandler(isForTerminal);
    xterm.open(element);
    shown.current = xterm;

    const typing = xterm.onData((data) => {
      link.writeTerminal(id, data).catch(() => undefined);
    });
    let resizeTimer: ReturnType<typeof setTimeout> | undefined;
    const resizing = xterm.onResize(({ cols, rows }) => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        link.resizeTerminal(id, { cols, rows }).catch(() => undefined);
      }, RESIZE_DELAY_MS);
    });
    const stop = link.subscribe<TerminalEvent>({ terminal: id }, (event) => {
      switch (event.kind) {
        case "snapshot":
          xterm.reset();
          xterm.write(bytesOf(event.data));
          return;
        case "output":
          xterm.write(bytesOf(event.data));
          return;
        case "exited":
          exit();
          return;
      }
    });
    const observer = new ResizeObserver(() => {
      if (element.offsetWidth > 0 && element.offsetHeight > 0) {
        fit.fit();
      }
    });
    observer.observe(element);

    return () => {
      observer.disconnect();
      stop();
      typing.dispose();
      resizing.dispose();
      clearTimeout(resizeTimer);
      shown.current = null;
      xterm.dispose();
    };
  }, [hosts, host, id]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      if (shown.current && box.current) {
        shown.current.options.theme = terminalTheme(box.current);
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [resolvedTheme]);

  useEffect(() => {
    if (isVisible) {
      shown.current?.focus();
    }
  }, [isVisible]);

  return (
    <div className="min-h-0 flex-1 py-2 pl-3">
      <div ref={box} className="size-full" />
    </div>
  );
}

function isForTerminal(event: KeyboardEvent): boolean {
  return platform !== "mac" || !event.metaKey;
}
