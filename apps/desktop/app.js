const views = document.querySelectorAll("#views li");
const title = document.getElementById("view-title");
const empty = document.getElementById("empty");
const emptyText = {
  inbox: "Nothing needs your attention.",
  tasks: "No tasks yet.",
  memory: "Nothing to remember yet.",
  settings: "Nothing to configure yet.",
};

for (const view of views) {
  view.addEventListener("click", () => {
    for (const other of views) {
      other.classList.toggle("active", other === view);
    }
    title.textContent = view.textContent;
    empty.textContent = emptyText[view.dataset.view];
  });
}

const daemon = document.getElementById("daemon");
const invoke = window.__TAURI__.core.invoke;

async function refreshDaemon() {
  try {
    const status = await invoke("daemon_status");
    daemon.textContent = status ? `daemon ${status.version}` : "daemon off";
    daemon.classList.toggle("off", !status);
  } catch {
    daemon.textContent = "daemon off";
    daemon.classList.add("off");
  }
}

refreshDaemon();
setInterval(refreshDaemon, 2000);
