import { app } from "electron";
import { autoUpdater } from "electron-updater";

/** Events can arrive often; GitHub is asked at most this often. */
const MIN_CHECK_GAP_MS = 60 * 60 * 1000;
/** A download finishing this soon after launch is installed straight away. */
const STARTUP_INSTALL_WINDOW_MS = 2 * 60 * 1000;

export type UpdateState = {
  phase:
    | "idle"
    | "checking"
    | "up-to-date"
    | "downloading"
    | "ready"
    | "error"
    | "unsupported";
  currentVersion: string;
  latestVersion: string | null;
  percent: number;
  transferredBytes: number;
  totalBytes: number;
  checkedAt: number | null;
};

const startedAt = Date.now();
let lastCheckAt = 0;
let listener: (state: UpdateState) => void = () => {};

let state: Omit<UpdateState, "currentVersion"> = {
  phase: "idle",
  latestVersion: null,
  percent: 0,
  transferredBytes: 0,
  totalBytes: 0,
  checkedAt: null,
};

export const getUpdateState = (): UpdateState => ({
  ...state,
  // A development run cannot install anything.
  phase: app.isPackaged ? state.phase : "unsupported",
  currentVersion: app.getVersion(),
});

/** Version downloaded and waiting for a restart, if any. */
export const getReadyVersion = (): string | null =>
  state.phase === "ready" ? state.latestVersion : null;

const setState = (patch: Partial<typeof state>): void => {
  state = { ...state, ...patch };
  listener(getUpdateState());
};

const isBusy = () => ["checking", "downloading", "ready"].includes(state.phase);

/**
 * There is no timer: the app calls this on launch, when the POS connects and
 * from the tray menu or the window's button.
 */
export function checkForUpdates({ force = false } = {}): void {
  if (!app.isPackaged || isBusy()) {
    return;
  }
  if (!force && Date.now() - lastCheckAt < MIN_CHECK_GAP_MS) {
    return;
  }
  lastCheckAt = Date.now();
  setState({ phase: "checking" });
  autoUpdater.checkForUpdates().catch((error: unknown) => {
    // Offline or GitHub unreachable: the next event tries again.
    lastCheckAt = 0;
    setState({ phase: "error" });
    console.warn("[updater] check failed:", error);
  });
}

export function installUpdate(): void {
  if (state.phase !== "ready") {
    return;
  }
  // Silent install, then start the agent again.
  autoUpdater.quitAndInstall(true, true);
}

export function initUpdater(options: {
  onChange: (state: UpdateState) => void;
  install: () => void;
}): void {
  listener = options.onChange;
  autoUpdater.autoDownload = true;
  // Linux packages ask for a password, so they only install on request.
  autoUpdater.autoInstallOnAppQuit = process.platform === "win32";

  autoUpdater.on("update-available", (info) => {
    setState({ phase: "downloading", latestVersion: info.version, percent: 0 });
  });
  autoUpdater.on("update-not-available", (info) => {
    setState({ phase: "up-to-date", latestVersion: info.version, checkedAt: Date.now() });
  });
  autoUpdater.on("download-progress", (progress) => {
    setState({
      phase: "downloading",
      percent: Math.round(progress.percent),
      transferredBytes: progress.transferred,
      totalBytes: progress.total,
    });
  });
  autoUpdater.on("error", (error) => {
    lastCheckAt = 0;
    setState({ phase: "error" });
    console.warn("[updater]", error);
  });
  autoUpdater.on("update-downloaded", (info) => {
    setState({
      phase: "ready",
      latestVersion: info.version,
      percent: 100,
      checkedAt: Date.now(),
    });
    // Right after launch nothing is printing yet, so restarting is harmless.
    if (
      process.platform === "win32" &&
      Date.now() - startedAt < STARTUP_INSTALL_WINDOW_MS
    ) {
      options.install();
    }
  });
  checkForUpdates({ force: true });
}
