import { Camera, Monitor, RefreshCw, Smartphone, TerminalSquare } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { bridgeSync } from "../../client/bridge";
import { Button, IconButton } from "../../components/ui/button";

export function PreviewPane({
  tabId,
  initialUrl,
  isVisible,
  onCaptureScreenshot,
  onToast,
}: {
  tabId: string;
  initialUrl: string;
  isVisible: boolean;
  onCaptureScreenshot: (base64Png: string) => void;
  onToast: (title: string, detail?: string, tone?: "default" | "error") => void;
}) {
  const [urlInput, setUrlInput] = useState(initialUrl);
  const [viewport, setViewport] = useState<"desktop" | "mobile">("desktop");
  const containerRef = useRef<HTMLDivElement>(null);

  const syncBounds = () => {
    const el = containerRef.current;
    if (!el || !isVisible) return;
    const rect = el.getBoundingClientRect();
    const width = viewport === "mobile" ? Math.min(390, Math.round(rect.width)) : Math.round(rect.width);
    const x = Math.round(rect.left + (rect.width - width) / 2);
    void bridgeSync().preview.open(tabId, urlInput, {
      x,
      y: Math.round(rect.top),
      width: Math.max(100, width),
      height: Math.max(100, Math.round(rect.height)),
    });
  };

  useEffect(() => {
    if (!isVisible) {
      void bridgeSync().preview.hide();
      return;
    }
    syncBounds();
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => syncBounds());
    ro.observe(el);
    window.addEventListener("resize", syncBounds);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", syncBounds);
      void bridgeSync().preview.hide();
    };
  }, [tabId, isVisible, viewport]);

  const handleNavigate = (e: React.FormEvent) => {
    e.preventDefault();
    void bridgeSync().preview.navigate(tabId, urlInput);
  };

  const handleScreenshot = async () => {
    const png = await bridgeSync().preview.screenshot(tabId);
    if (!png) {
      onToast("Preview capture unavailable", undefined, "error");
      return;
    }
    onCaptureScreenshot(png);
    onToast("Attached preview screenshot to composer");
  };

  return (
    <div data-testid={`preview-pane-${tabId}`} className="flex-1 min-h-0 flex flex-col bg-background">
      <form
        onSubmit={handleNavigate}
        className="h-[34px] px-2.5 flex items-center gap-1.5 border-b border-border shrink-0"
      >
        <input
          type="text"
          value={urlInput}
          onChange={(e) => setUrlInput(e.target.value)}
          className="flex-1 min-w-0 h-[24px] px-2 rounded-sm bg-card border border-border text-foreground mino-mono text-[12px] outline-none"
          placeholder="http://localhost:3000"
        />
        <IconButton label="Reload" side={24} onClick={() => void bridgeSync().preview.reload(tabId)}>
          <RefreshCw size={12} />
        </IconButton>
        <IconButton
          label="Toggle Mobile/Desktop viewport"
          side={24}
          onClick={() => setViewport((v) => (v === "desktop" ? "mobile" : "desktop"))}
        >
          {viewport === "desktop" ? <Smartphone size={12} /> : <Monitor size={12} />}
        </IconButton>
        <IconButton label="Toggle Preview DevTools" side={24} onClick={() => void bridgeSync().preview.toggleDevTools(tabId)}>
          <TerminalSquare size={12} />
        </IconButton>
        <Button variant="inverted" size="xs" data-testid="btn-preview-screenshot" onClick={() => void handleScreenshot()} className="gap-1">
          <Camera size={11} />
          <span>Snap</span>
        </Button>
      </form>

      <div ref={containerRef} className="flex-1 min-h-0 flex items-center justify-center bg-card text-[12px] text-muted-foreground">
        Localhost Preview ({urlInput})
      </div>
    </div>
  );
}
