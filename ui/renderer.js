const pairBadge = document.getElementById("pair-badge");
const pairCopy = document.getElementById("pair-copy");
const pairForm = document.getElementById("pair-form");
const pairCode = document.getElementById("pair-code");
const pairSubmit = document.getElementById("pair-submit");
const pairHint = document.getElementById("pair-hint");
const unpairButton = document.getElementById("unpair-button");

const setText = (el, value) => {
  if (el) el.textContent = value;
};

const showHint = (message, isError = false) => {
  if (!pairHint) return;
  pairHint.classList.toggle("error", Boolean(isError && message));
  setText(pairHint, message || "");
};

const render = (status) => {
  if (pairSubmit) pairSubmit.disabled = false;
  if (pairCode) {
    pairCode.disabled = false;
    pairCode.readOnly = false;
  }

  if (status?.paired) {
    pairBadge.className = "badge ok";
    setText(pairBadge, "Paired");
    setText(pairCopy, "Paired. The local service is running. Manage printers from POS Web.");
    pairForm.hidden = true;
    unpairButton.hidden = false;
    showHint("");
    return;
  }

  pairForm.hidden = false;
  unpairButton.hidden = true;
  setText(
    pairCopy,
    "Enter the code from POS Web → Settings → Printers, then Confirm. The local service starts automatically.",
  );

  if (status?.pairingError || status?.lastError) {
    pairBadge.className = "badge";
    setText(pairBadge, "Not paired");
    showHint(status.pairingError || status.lastError, true);
  } else if (status?.pendingPairing) {
    pairBadge.className = "badge warn";
    setText(pairBadge, "Waiting");
    showHint("Waiting for POS Web to confirm this code…");
  } else {
    pairBadge.className = "badge";
    setText(pairBadge, "Not paired");
    showHint("");
  }
};

const submitPairingCode = async () => {
  showHint("");
  if (pairSubmit) pairSubmit.disabled = true;
  try {
    const status = await window.printAgent.setPendingCode(pairCode.value);
    render(status);
  } catch (error) {
    showHint(error?.message || "Could not save pairing code", true);
  } finally {
    if (pairSubmit) pairSubmit.disabled = false;
  }
};

pairForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  await submitPairingCode();
});

pairSubmit?.addEventListener("click", async (event) => {
  event.preventDefault();
  await submitPairingCode();
});

unpairButton?.addEventListener("click", async () => {
  if (!window.confirm("Unpair this agent? The local service will stop.")) return;
  try {
    const status = await window.printAgent.unpair();
    pairForm?.reset();
    if (pairCode) pairCode.value = "";
    if (pairSubmit) pairSubmit.disabled = false;
    render(status);
  } catch (error) {
    showHint(error?.message || "Could not unpair", true);
  }
});

window.printAgent.onStatus(render);
window.printAgent.getStatus().then(render).catch((error) => {
  showHint(error?.message || "Could not read agent status", true);
});

const updateCurrent = document.getElementById("update-current");
const updateHint = document.getElementById("update-hint");
const updateProgress = document.getElementById("update-progress");
const updateInstall = document.getElementById("update-install");
const updateCheck = document.getElementById("update-check");

const UPDATE_HINTS = {
  "up-to-date": () => "Up to date",
  downloading: (u) => `Downloading ${u.latestVersion}: ${u.percent}%`,
  ready: (u) => `Version ${u.latestVersion} is ready`,
  error: () => "Could not check for updates",
};

let updatePhase = "idle";

/** Disabled while a check runs, so it cannot be clicked twice. */
const setChecking = (checking) => {
  updateCheck.disabled = checking;
  updateCheck.textContent = checking ? "Checking for updates…" : "Check for updates";
};

const renderUpdate = (update) => {
  updatePhase = update.phase;
  setText(updateCurrent, `Version ${update.currentVersion}`);
  setText(updateHint, UPDATE_HINTS[update.phase]?.(update) || "");
  updateHint.classList.toggle("error", update.phase === "error");
  updateProgress.hidden = update.phase !== "downloading";
  updateProgress.value = update.percent;
  updateInstall.hidden = update.phase !== "ready";
  updateCheck.hidden = ["downloading", "ready"].includes(update.phase);
  setChecking(update.phase === "checking");
};

updateCheck.addEventListener("click", () => {
  setChecking(true);
  setText(updateHint, "");
  if (updatePhase === "unsupported") {
    // A development run has nothing to check; say so after a moment.
    setTimeout(() => {
      setChecking(false);
      setText(updateHint, "Works in the installed app only.");
    }, 1500);
    return;
  }
  void window.printAgent.checkForUpdates();
});
updateInstall.addEventListener("click", () => {
  updateInstall.disabled = true;
  void window.printAgent.installUpdate();
});

window.printAgent.onUpdateState(renderUpdate);
window.printAgent.getUpdateState().then(renderUpdate);
