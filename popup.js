// YouTube TV Mode — Popup Controller

const dot = document.getElementById("dot");
const statusText = document.getElementById("statusText");
const toggleBtn = document.getElementById("toggleBtn");
const openBtn = document.getElementById("openBtn");

const TV_RULESET_ID = "tv_ua_rules";

function render(enabled) {
  if (enabled) {
    dot.classList.remove("off");
    statusText.textContent = "Active";
    toggleBtn.textContent = "Disable";
    toggleBtn.className = "toggle-btn on";
  } else {
    dot.classList.add("off");
    statusText.textContent = "Disabled";
    toggleBtn.textContent = "Enable";
    toggleBtn.className = "toggle-btn off";
  }
}

// Load current state
chrome.storage.local.get({ enabled: true }, ({ enabled }) => render(enabled));

// Notify the background worker to toggle the ruleset + refresh its icon
async function syncToggle(newState) {
  try {
    await chrome.runtime.sendMessage({ type: "toggleRuleset", enabled: newState });
  } catch (e) {
    console.warn("Popup: background message failed", e);
  }
}

// Toggle
toggleBtn.addEventListener("click", async () => {
  const { enabled } = await chrome.storage.local.get({ enabled: true });
  const newState = !enabled;
  await chrome.storage.local.set({ enabled: newState });
  await syncToggle(newState);
  render(newState);
});

// Open YouTube TV
openBtn.addEventListener("click", () => {
  chrome.tabs.create({ url: "https://www.youtube.com/tv" });
  window.close();
});
