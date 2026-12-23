import { type BrowserWindow, shell } from "electron";

import { isWebLink } from "./web-link";

export async function openWebLink(target: string): Promise<void> {
  if (isWebLink(target)) await shell.openExternal(target);
}

export function keepOnApp({ webContents }: BrowserWindow): void {
  webContents.setWindowOpenHandler(({ url }) => {
    void openWebLink(url);
    return { action: "deny" };
  });
  webContents.on("will-navigate", (event) => {
    if (event.url === webContents.getURL()) return;
    event.preventDefault();
    void openWebLink(event.url);
  });
}
