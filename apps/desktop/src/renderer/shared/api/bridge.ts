import type { MinoBridgeApi } from "../../../preload/index";
import { createMockBridge } from "./mock/bridge";

declare global {
  interface Window {
    mino?: MinoBridgeApi;
    __minoMock?: ReturnType<typeof createMockBridge>;
  }
}

let resolvedBridge: MinoBridgeApi | null = null;
let initPromise: Promise<MinoBridgeApi> | null = null;

export function getBridge(): Promise<MinoBridgeApi> {
  if (resolvedBridge) return Promise.resolve(resolvedBridge);
  if (initPromise) return initPromise;

  initPromise = (async () => {
    const forceMock = import.meta.env.VITE_MINO_MOCK === "1";
    if (forceMock || !window.mino) {
      const mock = createMockBridge();
      window.__minoMock = mock;
      resolvedBridge = mock;
      return mock;
    }
    const diag = await window.mino.diagnostics().catch(() => ({ isMock: false }));
    if (diag.isMock) {
      const mock = createMockBridge();
      window.__minoMock = mock;
      resolvedBridge = {
        ...mock,
        zoomFactor: window.mino.zoomFactor,
        preview: window.mino.preview,
        diagnostics: window.mino.diagnostics,
        onFullscreen: window.mino.onFullscreen,
        onCommand: window.mino.onCommand,
        setThemeBg: window.mino.setThemeBg,
        newWindow: window.mino.newWindow,
      };
      return resolvedBridge;
    }
    resolvedBridge = window.mino;
    return resolvedBridge;
  })();

  return initPromise;
}

export function bridgeSync(): MinoBridgeApi {
  if (resolvedBridge) return resolvedBridge;
  if (window.mino) return window.mino;
  if (!window.__minoMock) {
    window.__minoMock = createMockBridge();
  }
  return window.__minoMock;
}

export const rpc: MinoBridgeApi["rpc"] = (hostId, method, params) => bridgeSync().rpc(hostId, method, params);
