import { Camera, Code, Monitor, RefreshCw, Smartphone } from "lucide-react";
import { type FormEvent, useRef, useState } from "react";
import type { InboxItem } from "@mino/client";

import { Input } from "@mino/ui/components/input";
import { attachFiles } from "@/entities/draft";
import { keyOf } from "@/entities/session";
import { bridgeSync } from "@/shared/api/bridge";
import { showToast } from "@/shared/lib/toast";
import { useOverlay } from "@/shared/model/overlay";
import { minoStore } from "@/shared/model/store";
import { IconButton } from "@/shared/ui/IconButton";
import type { Viewport } from "../lib/nativeBounds";
import { toPreviewUrl } from "../lib/previewUrl";
import { usePreviewBounds } from "../model/usePreviewBounds";

function pngFile(base64: string): File {
  const bytes = Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
  return new File([bytes], "preview-screenshot.png", { type: "image/png" });
}

export function PreviewPane({
  tabId,
  item,
  initialUrl,
  isVisible,
}: {
  tabId: string;
  item: InboxItem;
  initialUrl: string;
  isVisible: boolean;
}) {
  const [firstUrl] = useState(initialUrl);
  const [address, setAddress] = useState(initialUrl);
  const [viewport, setViewport] = useState<Viewport>("desktop");
  const isCovered = useOverlay((s) => s.overlay !== null || s.isMenuOverPanel);
  const containerRef = useRef<HTMLDivElement>(null);
  const { preview } = bridgeSync();
  usePreviewBounds(containerRef, { tabId, url: firstUrl, viewport, isVisible: isVisible && !isCovered });

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const url = toPreviewUrl(address);
    if (!url) {
      showToast({ title: "Preview opens localhost addresses only", tone: "error" });
      return;
    }
    setAddress(url);
    minoStore.getState().setPreviewUrl(tabId, url);
    void preview.navigate(tabId, url);
  };

  const attachScreenshot = async () => {
    const png = await preview.screenshot(tabId);
    if (!png) {
      showToast({ title: "Could not capture the preview", tone: "error" });
      return;
    }
    await attachFiles(item.host, keyOf(item), [pngFile(png)]);
  };

  return (
    <div data-testid={`preview-pane-${tabId}`} className="flex min-h-0 flex-1 flex-col">
      <form onSubmit={handleSubmit} className="flex h-9 shrink-0 items-center gap-0.5 border-b border-border px-2">
        <Input
          spellCheck={false}
          aria-label="Preview address"
          value={address}
          onChange={(event) => setAddress(event.target.value)}
          placeholder="localhost:3000"
          className="mr-1 h-6 flex-1 rounded-md px-2 font-mono text-xs md:text-xs"
        />
        <IconButton label="Reload" size="icon-xs" onClick={() => void preview.reload(tabId)}>
          <RefreshCw />
        </IconButton>
        <IconButton
          label={viewport === "desktop" ? "Use mobile width" : "Use full width"}
          size="icon-xs"
          onClick={() => setViewport(viewport === "desktop" ? "mobile" : "desktop")}
        >
          {viewport === "desktop" ? <Smartphone /> : <Monitor />}
        </IconButton>
        <IconButton label="Developer Tools" size="icon-xs" onClick={() => void preview.toggleDevTools(tabId)}>
          <Code />
        </IconButton>
        <IconButton
          label="Attach Screenshot to Message"
          size="icon-xs"
          data-testid="btn-preview-screenshot"
          onClick={() => void attachScreenshot()}
        >
          <Camera />
        </IconButton>
      </form>
      <div ref={containerRef} className="min-h-0 flex-1 bg-card" />
    </div>
  );
}
