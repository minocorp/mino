import { app, type BaseWindow, BrowserWindow, Menu, type MenuItemConstructorOptions } from "electron";

import type { ZoomStep } from "./zoom";

function asBrowserWindow(win?: BaseWindow): BrowserWindow | null {
  return win instanceof BrowserWindow ? win : null;
}

export function installAppMenu(
  createWindow: () => void,
  sendCommand: (win: BrowserWindow | null, command: string) => void,
  zoom: (step: ZoomStep) => void,
): void {
  const isMac = process.platform === "darwin";
  const settingsItem: MenuItemConstructorOptions = {
    label: "Settings…",
    accelerator: "CmdOrCtrl+,",
    click: (_item: unknown, win?: BaseWindow) => sendCommand(asBrowserWindow(win), "open-settings"),
  };
  const template: MenuItemConstructorOptions[] = [
    ...(isMac
      ? [
          {
            label: app.name,
            submenu: [
              { role: "about" as const },
              { type: "separator" as const },
              settingsItem,
              { type: "separator" as const },
              { role: "services" as const },
              { type: "separator" as const },
              { role: "hide" as const },
              { role: "hideOthers" as const },
              { role: "unhide" as const },
              { type: "separator" as const },
              { role: "quit" as const },
            ],
          },
        ]
      : []),
    {
      label: "File",
      submenu: [
        {
          label: "New Session",
          accelerator: "CmdOrCtrl+N",
          click: (_item, win) => sendCommand(asBrowserWindow(win), "new-session"),
        },
        {
          label: "New Window",
          accelerator: "CmdOrCtrl+Shift+N",
          click: () => createWindow(),
        },
        {
          label: "Add Project…",
          accelerator: "CmdOrCtrl+Shift+O",
          click: (_item, win) => sendCommand(asBrowserWindow(win), "add-project"),
        },
        ...(isMac ? [] : [{ type: "separator" as const }, settingsItem]),
        { type: "separator" },
        isMac ? { role: "close" } : { role: "quit" },
      ],
    },
    {
      label: "Edit",
      submenu: [
        { role: "undo" },
        { role: "redo" },
        { type: "separator" },
        { role: "cut" },
        { role: "copy" },
        { role: "paste" },
        { role: "selectAll" },
      ],
    },
    {
      label: "View",
      submenu: [
        {
          label: "Command Palette…",
          accelerator: "CmdOrCtrl+K",
          click: (_item, win) => sendCommand(asBrowserWindow(win), "open-search"),
        },
        {
          label: "Toggle Sidebar",
          accelerator: "CmdOrCtrl+B",
          click: (_item, win) => sendCommand(asBrowserWindow(win), "toggle-sidebar"),
        },
        {
          label: "Toggle Side Panel",
          accelerator: "CmdOrCtrl+J",
          click: (_item, win) => sendCommand(asBrowserWindow(win), "toggle-panel"),
        },
        { type: "separator" },
        {
          label: "Back",
          accelerator: "CmdOrCtrl+[",
          click: (_item, win) => sendCommand(asBrowserWindow(win), "nav-back"),
        },
        {
          label: "Forward",
          accelerator: "CmdOrCtrl+]",
          click: (_item, win) => sendCommand(asBrowserWindow(win), "nav-forward"),
        },
        {
          label: "Jump to Next Needs You",
          accelerator: "CmdOrCtrl+Shift+Enter",
          click: (_item, win) => sendCommand(asBrowserWindow(win), "next-needed"),
        },
        {
          label: "Go to Session",
          submenu: Array.from({ length: 9 }, (_, index) => ({
            label: `Session ${index + 1}`,
            accelerator: `CmdOrCtrl+${index + 1}`,
            click: (_item: unknown, win?: BaseWindow) =>
              sendCommand(asBrowserWindow(win), `open-session-${index + 1}`),
          })),
        },
        { type: "separator" },
        { label: "Zoom In", accelerator: "CmdOrCtrl+Plus", click: () => zoom("in") },
        { label: "Zoom In", accelerator: "CmdOrCtrl+=", visible: false, click: () => zoom("in") },
        { label: "Zoom In", accelerator: "CmdOrCtrl+numadd", visible: false, click: () => zoom("in") },
        { label: "Zoom Out", accelerator: "CmdOrCtrl+-", click: () => zoom("out") },
        { label: "Zoom Out", accelerator: "CmdOrCtrl+numsub", visible: false, click: () => zoom("out") },
        { label: "Actual Size", accelerator: "CmdOrCtrl+0", click: () => zoom("reset") },
        { type: "separator" },
        { role: "reload" },
        { role: "toggleDevTools" },
        { role: "togglefullscreen" },
      ],
    },
    {
      label: "Session",
      submenu: [
        {
          label: "Stop",
          accelerator: "CmdOrCtrl+.",
          click: (_item, win) => sendCommand(asBrowserWindow(win), "stop-session"),
        },
        {
          label: "New Terminal",
          accelerator: "CmdOrCtrl+T",
          click: (_item, win) => sendCommand(asBrowserWindow(win), "new-terminal"),
        },
        {
          label: "Find File…",
          accelerator: "CmdOrCtrl+P",
          click: (_item, win) => sendCommand(asBrowserWindow(win), "find-file"),
        },
        { type: "separator" },
        {
          label: "Rename Session",
          click: (_item, win) => sendCommand(asBrowserWindow(win), "rename-session"),
        },
      ],
    },
    {
      label: "Window",
      submenu: [{ role: "minimize" }, { role: "zoom" }, ...(isMac ? [{ role: "front" as const }] : [])],
    },
    {
      label: "Help",
      submenu: [
        {
          label: "Keyboard Shortcuts",
          accelerator: "CmdOrCtrl+/",
          click: (_item, win) => sendCommand(asBrowserWindow(win), "open-shortcuts"),
        },
        {
          label: "Show Logs",
          click: (_item, win) => sendCommand(asBrowserWindow(win), "show-logs"),
        },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}
