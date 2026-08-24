export interface AvailableUpdate {
  version: string;
  install: () => Promise<void>;
}

/** No-ops outside the native app (dev-in-browser, etc.) since there's nothing to update. */
export async function checkForUpdate(): Promise<AvailableUpdate | null> {
  if (typeof window === "undefined" || !("__TAURI_INTERNALS__" in window)) return null;
  const { check } = await import("@tauri-apps/plugin-updater");
  const { relaunch } = await import("@tauri-apps/plugin-process");
  const update = await check();
  if (!update) return null;
  return {
    version: update.version,
    install: async () => {
      await update.downloadAndInstall();
      await relaunch();
    },
  };
}
