import { invoke } from "@tauri-apps/api/core";
import { open, save } from "@tauri-apps/plugin-dialog";
import "./styles.css";

type ScheduleType = "once" | "daily" | "weekly" | "monthly";
type Task = {
  id: string;
  name: string;
  program: string;
  entryPoint: string;
  arguments: string;
  workingDirectory: string;
  scheduleType: ScheduleType;
  scheduleDate: string;
  scheduleTime: string;
  days: string[];
  monthDay: number;
  enabled: boolean;
};
type TaskInput = Omit<Task, "id" | "enabled">;
type ImportResult = { imported: number; skipped: number; errors: string[] };
type Language = "en" | "id";

const LANGUAGE_KEY = "tempo-language";
const messages = {
  en: {
    workspace: "WORKSPACE", allTasks: "All tasks", connected: "Connected to system", navLabel: "Task navigation", statsLabel: "Task summary", languageLabel: "Language", textSize: "Text size", decreaseText: "Decrease text size", resetText: "Reset text size to default", increaseText: "Increase text size",
    dashboard: "CONTROL CENTER", appTitle: "Task scheduler", subtitle: "Schedule apps and scripts to run right on time.", import: "↓ Import", export: "↑ Export", newTask: "＋ New task",
    totalTasks: "Total tasks", active: "Active", registered: "registered", scheduled: "scheduled", next: "Next run", nearest: "nearest schedule", taskList: "Task list", manageTasks: "Manage your schedules and program execution.", search: "Search tasks...",
    all: "All", inactive: "Inactive", shown: "tasks shown", name: "TASK NAME", program: "PROGRAM", schedule: "SCHEDULE", status: "STATUS", noTasks: "No scheduled tasks yet", createFirst: "Create your first task to start scheduling.", noFilterTasks: "No tasks in this filter", tryOtherFilter: "Try another filter or create a new task.", createFirstButton: "＋ Create your first task", synced: "Synced with Windows Task Scheduler", refresh: "↻ Refresh list", footer: "Made to help your routine run automatically.",
    runNow: "Run now", editTask: "Edit task", duplicateTask: "Duplicate task", disableTask: "Disable", enableTask: "Enable", deleteTask: "Delete task", runTask: "Run", pauseTask: "Pause", enabled: "Enabled", disabled: "Disabled",
    once: "Once", daily: "Daily", weekly: "Weekly", monthly: "Monthly", everyDay: "Every day", monthlyDay: "Day {day} every month", today: "Today", tomorrow: "Tomorrow",
    editSchedule: "EDIT SCHEDULE", newSchedule: "NEW SCHEDULE", updateTask: "Edit task", createTask: "Create a task", chooseProgram: "Choose a program and when to run it.", close: "Close", taskName: "Task name", namePlaceholder: "Example: Database backup", programHelp: "DLLs run through rundll32 and must have a compatible exported entry point.", entryPoint: "DLL entry point", entryPlaceholder: "Example: EntryPoint", entryHelp: "Exported function name; 32-bit DLLs need a matching host.", arguments: "Arguments", optional: "OPTIONAL", argumentsPlaceholder: "Example: --silent --output backup.zip", workingDirectory: "Working directory", workingPlaceholder: "Leave blank to use the program folder", executionTime: "SCHEDULE", repeat: "Repeat", startDate: "Start date", time: "Time", dayOfMonth: "Day of month", days: "Days", cancel: "Cancel", saveChanges: "Save changes", saveSchedule: "Save schedule", saving: "Saving...", chooseFile: "Choose file", chooseProgramPlaceholder: "Choose an .exe, .bat, or .dll file", dllArchitectureHelp: "The DLL must export a function compatible with rundll32. 32-bit DLLs require a matching host.",
    weeklyValidation: "Select at least one day for a weekly schedule.", taskSaved: "Task scheduled successfully.", changesSaved: "Schedule changes saved.", taskDeleted: "Task deleted from the schedule.", taskDuplicated: "Task “{name}” duplicated successfully.", taskStarted: "Task “{name}” started.", taskDisabled: "Task disabled.", taskEnabled: "Task enabled again.", deleteConfirm: "Delete task “{name}” from Windows Task Scheduler?", loadError: "Tasks could not be loaded", retry: "Try again",
    exportFilter: "Tempo Scheduler JSON", exportDefault: "tempo-tasks.json", exportDone: "{count} task(s) exported successfully.", importConfirm: "Tasks from this file will be added to your current list. Name conflicts will be renamed automatically. Program paths come from the source computer and may need editing. Continue importing?", importDone: "{imported} task(s) imported; {skipped} skipped.",
  },
  id: {
    workspace: "RUANG KERJA", allTasks: "Semua task", connected: "Terhubung ke sistem", navLabel: "Navigasi task", statsLabel: "Ringkasan task", languageLabel: "Bahasa", textSize: "Ukuran teks", decreaseText: "Perkecil ukuran teks", resetText: "Reset ukuran teks ke default", increaseText: "Perbesar ukuran teks",
    dashboard: "PUSAT KENDALI", appTitle: "Penjadwal task", subtitle: "Atur aplikasi dan skrip berjalan tepat pada waktunya.", import: "↓ Impor", export: "↑ Ekspor", newTask: "＋ Task baru",
    totalTasks: "Total task", active: "Aktif", registered: "terdaftar", scheduled: "dijadwalkan", next: "Berikutnya", nearest: "jadwal terdekat", taskList: "Daftar task", manageTasks: "Kelola jadwal dan eksekusi program Anda.", search: "Cari task...",
    all: "Semua", inactive: "Nonaktif", shown: "task ditampilkan", name: "NAMA TASK", program: "PROGRAM", schedule: "JADWAL", status: "STATUS", noTasks: "Belum ada task terjadwal", createFirst: "Buat task pertama untuk mulai mengatur jadwal.", noFilterTasks: "Tidak ada task di filter ini", tryOtherFilter: "Coba filter lain atau buat task baru.", createFirstButton: "＋ Buat task pertama", synced: "Sinkron dengan Windows Task Scheduler", refresh: "↻ Perbarui daftar", footer: "Dibuat untuk membantu rutinitas Anda berjalan otomatis.",
    runNow: "Jalankan sekarang", editTask: "Edit task", duplicateTask: "Duplikat task", disableTask: "Nonaktifkan", enableTask: "Aktifkan", deleteTask: "Hapus task", runTask: "Jalankan", pauseTask: "Jeda", enabled: "Aktif", disabled: "Nonaktif",
    once: "Sekali", daily: "Setiap hari", weekly: "Mingguan", monthly: "Bulanan", everyDay: "Setiap hari", monthlyDay: "Tanggal {day} setiap bulan", today: "Hari ini", tomorrow: "Besok",
    editSchedule: "PERBARUI JADWAL", newSchedule: "JADWAL BARU", updateTask: "Edit task", createTask: "Buat task baru", chooseProgram: "Pilih program dan kapan task dijalankan.", close: "Tutup", taskName: "Nama task", namePlaceholder: "Contoh: Backup database", programHelp: "DLL dijalankan lewat rundll32 dan harus memiliki export yang kompatibel.", entryPoint: "Entry point DLL", entryPlaceholder: "Contoh: EntryPoint", entryHelp: "Nama fungsi export; DLL 32-bit memerlukan host yang sesuai.", arguments: "Argumen", optional: "OPSIONAL", argumentsPlaceholder: "Contoh: --silent --output backup.zip", workingDirectory: "Folder kerja", workingPlaceholder: "Kosongkan untuk memakai folder program", executionTime: "WAKTU EKSEKUSI", repeat: "Ulangi", startDate: "Mulai tanggal", time: "Jam", dayOfMonth: "Tanggal bulan", days: "Hari", cancel: "Batal", saveChanges: "Simpan perubahan", saveSchedule: "Simpan jadwal", saving: "Menyimpan...", chooseFile: "Pilih file", chooseProgramPlaceholder: "Pilih file .exe, .bat, atau .dll", dllArchitectureHelp: "DLL harus memiliki fungsi export yang kompatibel dengan rundll32. DLL 32-bit memerlukan host yang sesuai.",
    weeklyValidation: "Pilih minimal satu hari untuk jadwal mingguan.", taskSaved: "Task berhasil dijadwalkan.", changesSaved: "Perubahan jadwal disimpan.", taskDeleted: "Task dihapus dari jadwal.", taskDuplicated: "Task “{name}” berhasil diduplikat.", taskStarted: "Task “{name}” dijalankan.", taskDisabled: "Task dinonaktifkan.", taskEnabled: "Task diaktifkan kembali.", deleteConfirm: "Hapus task “{name}” dari Windows Task Scheduler?", loadError: "Task belum dapat dimuat", retry: "Coba lagi",
    exportFilter: "Tempo Scheduler JSON", exportDefault: "tempo-tasks.json", exportDone: "{count} task berhasil diekspor.", importConfirm: "Task dari file akan ditambahkan ke daftar yang ada. Jika nama task sudah dipakai, nama salinan akan dibuat otomatis. Jalur program mengikuti komputer asal dan mungkin perlu diedit. Lanjutkan impor?", importDone: "{imported} task diimpor; {skipped} dilewati.",
  },
} satisfies Record<Language, Record<string, string>>;

let language: Language = readLanguage();
const dayLabels: Record<string, Record<Language, string>> = {
  Monday: { en: "Mon", id: "Sen" }, Tuesday: { en: "Tue", id: "Sel" }, Wednesday: { en: "Wed", id: "Rab" }, Thursday: { en: "Thu", id: "Kam" },
  Friday: { en: "Fri", id: "Jum" }, Saturday: { en: "Sat", id: "Sab" }, Sunday: { en: "Sun", id: "Min" },
};
const scheduleNames: Record<ScheduleType, keyof typeof messages.en> = {
  once: "once", daily: "daily", weekly: "weekly", monthly: "monthly",
};
let tasks: Task[] = [];
let filter: "all" | "active" | "paused" = "all";
let editingTask: Task | null = null;
const FONT_SCALE_KEY = "tempo-font-scale";
const FONT_SCALE_MIN = 0.8;
const FONT_SCALE_MAX = 1.5;
let fontScale = readFontScale();

const root = document.querySelector<HTMLDivElement>("#app")!;

function readLanguage(): Language {
  return localStorage.getItem(LANGUAGE_KEY) === "id" ? "id" : "en";
}

function t(key: keyof typeof messages.en, values: Record<string, string | number> = {}): string {
  return messages[language][key].replace(/\{(\w+)\}/g, (_, name: string) => String(values[name] ?? `{${name}}`));
}

function locale(): string {
  return language === "id" ? "id-ID" : "en-US";
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);
}

function todayInput(): string {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function scheduleSummary(task: Task): string {
  const time = escapeHtml(task.scheduleTime);
  if (task.scheduleType === "once") {
    const date = new Date(`${task.scheduleDate}T${task.scheduleTime}`);
    return `${date.toLocaleDateString(locale(), { day: "numeric", month: "short", year: "numeric" })} · ${time}`;
  }
  if (task.scheduleType === "daily") return `${t("everyDay")} · ${time}`;
  if (task.scheduleType === "weekly") return `${task.days.map((day) => dayLabels[day]?.[language] ?? day).join(", ")} · ${time}`;
  return `${t("monthlyDay", { day: task.monthDay })} · ${time}`;
}

function nextOccurrence(task: Task): Date | null {
  const now = new Date();
  const start = new Date(`${task.scheduleDate}T00:00:00`);
  if (task.scheduleType === "once") {
    const date = new Date(`${task.scheduleDate}T${task.scheduleTime}`);
    return date > now ? date : null;
  }
  for (let offset = 0; offset < 370; offset += 1) {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
    if (date < start) continue;
    if (task.scheduleType === "weekly" && !task.days.includes(date.toLocaleDateString("en-US", { weekday: "long" }))) continue;
    if (task.scheduleType === "monthly" && date.getDate() !== task.monthDay) continue;
    date.setHours(Number(task.scheduleTime.slice(0, 2)), Number(task.scheduleTime.slice(3, 5)), 0, 0);
    if (date > now) return date;
  }
  return null;
}

function nextOccurrenceLabel(date: Date | null): string {
  if (!date) return "—";
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const tomorrow = today + 24 * 60 * 60 * 1000;
  const dateDay = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const time = date.toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" });
  if (dateDay === today) return `${t("today")} · ${time}`;
  if (dateDay === tomorrow) return `${t("tomorrow")} · ${time}`;
  return `${date.toLocaleDateString(locale(), { day: "numeric", month: "short" })} · ${time}`;
}

function basename(path: string): string {
  return path.split(/[\\/]/).filter(Boolean).pop() ?? path;
}

function formatDate(): string {
  return new Date().toLocaleDateString(locale(), { weekday: "long", day: "numeric", month: "long", year: "numeric" });
}

function readFontScale(): number {
  const stored = Number(localStorage.getItem(FONT_SCALE_KEY));
  return Number.isFinite(stored) && stored >= FONT_SCALE_MIN && stored <= FONT_SCALE_MAX ? stored : 1;
}

function applyFontScale(): void {
  document.documentElement.style.setProperty("--font-scale", String(fontScale));
  const reset = document.querySelector<HTMLButtonElement>("#font-reset");
  if (reset) reset.textContent = `${Math.round(fontScale * 100)}%`;
  const smaller = document.querySelector<HTMLButtonElement>("#font-smaller");
  const larger = document.querySelector<HTMLButtonElement>("#font-larger");
  if (smaller) smaller.disabled = fontScale <= FONT_SCALE_MIN;
  if (larger) larger.disabled = fontScale >= FONT_SCALE_MAX;
}

function changeFontScale(delta: number): void {
  fontScale = Math.min(FONT_SCALE_MAX, Math.max(FONT_SCALE_MIN, Math.round((fontScale + delta) * 10) / 10));
  localStorage.setItem(FONT_SCALE_KEY, String(fontScale));
  applyFontScale();
}

function render(): void {
  const visibleTasks = tasks.filter((task) => filter === "all" || (filter === "active" ? task.enabled : !task.enabled));
  const nextExecution = tasks.filter((task) => task.enabled).map((task) => nextOccurrence(task)).filter((date): date is Date => date !== null).sort((a, b) => a.getTime() - b.getTime())[0] ?? null;
  const activeCount = tasks.filter((task) => task.enabled).length;
  root.innerHTML = `
    <div class="shell">
      <aside class="sidebar">
        <div class="brand"><span class="brand-mark">◷</span><span>tempo<span class="brand-dot">.</span></span></div>
        <div class="workspace-label">${t("workspace")}</div>
        <nav class="nav-list" aria-label="${t("navLabel")}">
          <button class="nav-item selected" type="button"><span class="nav-icon">▦</span> ${t("allTasks")} <span class="nav-count">${tasks.length}</span></button>
        </nav>
        <div class="sidebar-bottom">
          <div class="system-card"><span class="online-dot"></span><div><strong>Windows Scheduler</strong><small>${t("connected")}</small></div></div>
          <div class="sidebar-foot">TEMPO DESKTOP <span>v0.1.0</span></div>
        </div>
      </aside>
      <main class="main-content">
        <header class="topbar"><div class="crumb">Tempo <span>/</span> <strong>${t("allTasks")}</strong></div><div class="topbar-right"><label class="language-picker"><span>${t("languageLabel")}</span><select id="language-select" aria-label="${t("languageLabel")}"><option value="en" ${language === "en" ? "selected" : ""}>English</option><option value="id" ${language === "id" ? "selected" : ""}>Bahasa Indonesia</option></select></label><div class="font-controls" role="group" aria-label="${t("textSize")}"><button class="font-control" id="font-smaller" type="button" title="${t("decreaseText")}" aria-label="${t("decreaseText")}">A−</button><button class="font-control font-reset" id="font-reset" type="button" title="${t("resetText")}" aria-label="${t("resetText")}">100%</button><button class="font-control" id="font-larger" type="button" title="${t("increaseText")}" aria-label="${t("increaseText")}">A+</button></div><span class="today-label">${formatDate()}</span></div></header>
        <section class="page-head">
          <div><p class="eyebrow">${t("dashboard")}</p><h1>${t("appTitle")}</h1><p class="page-subtitle">${t("subtitle")}</p></div>
          <div class="page-actions"><button class="secondary-button" id="import-tasks" type="button">${t("import")}</button><button class="secondary-button" id="export-tasks" type="button">${t("export")}</button><button class="primary-button" id="new-task">${t("newTask")}</button></div>
        </section>
        <section class="stats-grid" aria-label="${t("statsLabel")}">
          <article class="stat-card"><div class="stat-icon indigo">▦</div><div class="stat-copy"><span>${t("totalTasks")}</span><strong>${tasks.length}</strong></div><span class="stat-note">${t("registered")}</span></article>
          <article class="stat-card"><div class="stat-icon green">↗</div><div class="stat-copy"><span>${t("active")}</span><strong>${activeCount}</strong></div><span class="stat-note">${t("scheduled")}</span></article>
          <article class="stat-card"><div class="stat-icon amber">◷</div><div class="stat-copy"><span>${t("next")}</span><strong class="next-stat">${nextOccurrenceLabel(nextExecution)}</strong></div><span class="stat-note">${t("nearest")}</span></article>
        </section>
        <section class="task-panel">
          <div class="panel-head"><div><h2>${t("taskList")}</h2><p>${t("manageTasks")}</p></div><label class="search-box"><span>⌕</span><input id="search" type="search" placeholder="${t("search")}" aria-label="${t("search")}" /></label></div>
          <div class="filter-row"><div class="filters"><button class="filter-button ${filter === "all" ? "active" : ""}" data-filter="all">${t("all")} <span>${tasks.length}</span></button><button class="filter-button ${filter === "active" ? "active" : ""}" data-filter="active">${t("active")}</button><button class="filter-button ${filter === "paused" ? "active" : ""}" data-filter="paused">${t("inactive")}</button></div><span class="table-hint">${visibleTasks.length} ${t("shown")}</span></div>
          <div class="table-wrap"><table><thead><tr><th>${t("name")}</th><th>${t("program")}</th><th>${t("schedule")}</th><th>${t("status")}</th><th></th></tr></thead><tbody id="task-rows">${visibleTasks.length ? visibleTasks.map(taskRow).join("") : `<tr><td colspan="5"><div class="empty-state"><div class="empty-icon">◷</div><strong>${tasks.length ? t("noFilterTasks") : t("noTasks")}</strong><span>${tasks.length ? t("tryOtherFilter") : t("createFirst")}</span>${tasks.length ? "" : `<button class="secondary-button" id="empty-create">${t("createFirstButton")}</button>`}</div></td></tr>`}</tbody></table></div>
          <div class="panel-foot"><span><span class="online-dot"></span> ${t("synced")}</span><button class="text-button" id="refresh">${t("refresh")}</button></div>
        </section>
        <footer class="page-footer">${t("footer")}</footer>
      </main>
    </div>
    <div id="modal-host"></div><div id="toast-host" aria-live="polite"></div>
  `;
  applyFontScale();
  bindPageEvents();
}

function taskRow(task: Task): string {
  const programName = basename(task.program);
  const ext = programName.toLowerCase().endsWith(".bat") ? "BAT" : programName.toLowerCase().endsWith(".dll") ? "DLL" : "EXE";
  return `<tr>
    <td><div class="task-name-cell"><span class="file-icon ${ext.toLowerCase()}">${ext}</span><div><strong>${escapeHtml(task.name)}</strong><small>${escapeHtml(task.id.replace("SchedulerApp_", "ID · "))}</small></div></div></td>
    <td><div class="program-cell"><strong>${escapeHtml(programName)}</strong><small>${escapeHtml(task.program)}</small></div></td>
    <td><div class="schedule-cell"><strong>${scheduleSummary(task)}</strong><small>${scheduleNames[task.scheduleType]}</small></div></td>
    <td><span class="status-pill ${task.enabled ? "enabled" : "disabled"}"><i></i>${task.enabled ? t("enabled") : t("disabled")}</span></td>
    <td><div class="row-actions"><button class="icon-button run-action" data-id="${escapeHtml(task.id)}" title="${t("runNow")}" aria-label="${t("runTask")} ${escapeHtml(task.name)}">▶</button><button class="icon-button edit-action" data-id="${escapeHtml(task.id)}" title="${t("editTask")}" aria-label="${t("editTask")} ${escapeHtml(task.name)}">✎</button><button class="icon-button duplicate-action" data-id="${escapeHtml(task.id)}" title="${t("duplicateTask")}" aria-label="${t("duplicateTask")} ${escapeHtml(task.name)}">⧉</button><button class="icon-button more-action" data-id="${escapeHtml(task.id)}" title="${task.enabled ? t("disableTask") : t("enableTask")}" aria-label="${task.enabled ? t("pauseTask") : t("runTask")} ${escapeHtml(task.name)}">${task.enabled ? "Ⅱ" : "▶"}</button><button class="icon-button delete-action" data-id="${escapeHtml(task.id)}" title="${t("deleteTask")}" aria-label="${t("deleteTask")} ${escapeHtml(task.name)}">×</button></div></td>
  </tr>`;
}

function bindPageEvents(): void {
  document.querySelector("#new-task")?.addEventListener("click", () => openModal());
  document.querySelector("#export-tasks")?.addEventListener("click", () => void exportTasks());
  document.querySelector("#import-tasks")?.addEventListener("click", () => void importTasks());
  document.querySelector("#empty-create")?.addEventListener("click", () => openModal());
  document.querySelector("#refresh")?.addEventListener("click", () => void loadTasks());
  document.querySelector<HTMLSelectElement>("#language-select")?.addEventListener("change", (event) => {
    const form = document.querySelector<HTMLFormElement>("#task-form");
    const draft = form ? taskInputFromForm(form) : undefined;
    const modalWasOpen = Boolean(form);
    language = (event.currentTarget as HTMLSelectElement).value as Language;
    localStorage.setItem(LANGUAGE_KEY, language);
    render();
    if (modalWasOpen) openModal(editingTask ?? undefined, draft);
  });
  document.querySelector("#font-smaller")?.addEventListener("click", () => changeFontScale(-0.1));
  document.querySelector("#font-larger")?.addEventListener("click", () => changeFontScale(0.1));
  document.querySelector("#font-reset")?.addEventListener("click", () => {
    fontScale = 1;
    localStorage.setItem(FONT_SCALE_KEY, "1");
    applyFontScale();
  });
  document.querySelectorAll<HTMLButtonElement>("[data-filter]").forEach((button) => button.addEventListener("click", () => {
    filter = button.dataset.filter as typeof filter;
    render();
  }));
  document.querySelector<HTMLInputElement>("#search")?.addEventListener("input", (event) => {
    const query = (event.target as HTMLInputElement).value.toLowerCase();
    document.querySelectorAll<HTMLTableRowElement>("#task-rows tr[data-search]").forEach((row) => {
      row.hidden = !row.dataset.search!.includes(query);
    });
  });
  document.querySelectorAll<HTMLTableRowElement>("#task-rows tr").forEach((row) => {
    const task = tasks.find((item) => row.innerHTML.includes(item.id));
    if (task) row.dataset.search = `${task.name} ${task.program} ${task.scheduleType}`.toLowerCase();
  });
  document.querySelectorAll<HTMLButtonElement>(".run-action").forEach((button) => button.addEventListener("click", () => void performAction(button.dataset.id!, "run")));
  document.querySelectorAll<HTMLButtonElement>(".edit-action").forEach((button) => button.addEventListener("click", () => openModal(tasks.find((task) => task.id === button.dataset.id))));
  document.querySelectorAll<HTMLButtonElement>(".duplicate-action").forEach((button) => button.addEventListener("click", () => void performAction(button.dataset.id!, "duplicate")));
  document.querySelectorAll<HTMLButtonElement>(".more-action").forEach((button) => button.addEventListener("click", () => void performAction(button.dataset.id!, "toggle")));
  document.querySelectorAll<HTMLButtonElement>(".delete-action").forEach((button) => button.addEventListener("click", () => void performAction(button.dataset.id!, "delete")));
}

async function exportTasks(): Promise<void> {
  try {
    const path = await save({
      defaultPath: t("exportDefault"),
      filters: [{ name: t("exportFilter"), extensions: ["json"] }],
    });
    if (!path) return;
    const count = await invoke<number>("export_tasks", { path });
    showToast(t("exportDone", { count }));
  } catch (error) {
    showToast(displayError(error), "error");
  }
}

async function importTasks(): Promise<void> {
  try {
    const path = await open({
      multiple: false,
      filters: [{ name: t("exportFilter"), extensions: ["json"] }],
    });
    if (!path || Array.isArray(path)) return;
    if (!window.confirm(t("importConfirm"))) return;
    const result = await invoke<ImportResult>("import_tasks", { path });
    await loadTasks();
    const details = result.errors.length > 0 ? ` ${result.errors[0]}` : "";
    showToast(`${t("importDone", { imported: result.imported, skipped: result.skipped })}${details}`, result.skipped ? "error" : "success");
  } catch (error) {
    showToast(displayError(error), "error");
  }
}

function openModal(task?: Task, draft?: TaskInput): void {
  editingTask = task ?? null;
  const modalHost = document.querySelector<HTMLDivElement>("#modal-host")!;
  const value = task;
  const checkedDays = draft?.days ?? value?.days ?? [];
  modalHost.innerHTML = `
    <div class="modal-backdrop" id="modal-backdrop"><section class="modal-card" role="dialog" aria-modal="true" aria-labelledby="modal-title">
      <div class="modal-heading"><div><p class="eyebrow">${value ? t("editSchedule") : t("newSchedule")}</p><h2 id="modal-title">${value ? t("updateTask") : t("createTask")}</h2><p class="modal-subtitle">${t("chooseProgram")}</p></div><button class="close-button" id="modal-close" aria-label="${t("close")}">×</button></div>
      <form id="task-form">
        <label class="field-label">${t("taskName")}<input name="name" required maxlength="80" placeholder="${t("namePlaceholder")}" value="${escapeHtml(draft?.name ?? value?.name ?? "")}" /></label>
        <div class="field-label">${t("program")} <div class="program-picker"><input name="program" id="program-path" required placeholder="${t("chooseProgramPlaceholder")}" value="${escapeHtml(draft?.program ?? value?.program ?? "")}" /><button type="button" class="browse-button" id="browse-program">${t("chooseFile")}</button></div><small class="field-help">${t("programHelp")}</small></div>
        <label class="field-label" id="entry-point-field">${t("entryPoint")}<input name="entryPoint" id="entry-point" placeholder="${t("entryPlaceholder")}" value="${escapeHtml(draft?.entryPoint ?? value?.entryPoint ?? "")}" /><small class="field-help">${t("entryHelp")}</small></label>
        <label class="field-label">${t("arguments")} <span class="optional">${t("optional")}</span><input name="arguments" placeholder="${t("argumentsPlaceholder")}" value="${escapeHtml(draft?.arguments ?? value?.arguments ?? "")}" /></label>
        <label class="field-label">${t("workingDirectory")} <span class="optional">${t("optional")}</span><input name="workingDirectory" placeholder="${t("workingPlaceholder")}" value="${escapeHtml(draft?.workingDirectory ?? value?.workingDirectory ?? "")}" /></label>
        <div class="section-divider"><span>${t("executionTime")}</span></div>
        <div class="form-row"><label class="field-label">${t("repeat")}<select name="scheduleType" id="schedule-type"><option value="once" ${(draft?.scheduleType ?? value?.scheduleType) === "once" ? "selected" : ""}>${t("once")}</option><option value="daily" ${(draft?.scheduleType ?? value?.scheduleType) === "daily" ? "selected" : ""}>${t("daily")}</option><option value="weekly" ${(draft?.scheduleType ?? value?.scheduleType) === "weekly" ? "selected" : ""}>${t("weekly")}</option><option value="monthly" ${(draft?.scheduleType ?? value?.scheduleType) === "monthly" ? "selected" : ""}>${t("monthly")}</option></select></label><label class="field-label" id="date-field">${t("startDate")}<input name="scheduleDate" type="date" required value="${escapeHtml(draft?.scheduleDate ?? value?.scheduleDate ?? todayInput())}" /></label></div>
        <div class="form-row"><label class="field-label">${t("time")}<input name="scheduleTime" type="time" required value="${escapeHtml(draft?.scheduleTime ?? value?.scheduleTime ?? "09:00")}" /></label><label class="field-label month-day-field" id="month-day-field">${t("dayOfMonth")}<input name="monthDay" type="number" min="1" max="31" value="${draft?.monthDay ?? value?.monthDay ?? 1}" /></label></div>
        <div class="weekdays-field" id="weekdays-field"><span class="field-label">${t("days")}</span><div class="weekday-picks">${Object.keys(dayLabels).map((key) => `<label class="day-pick"><input type="checkbox" name="days" value="${key}" ${checkedDays.includes(key) ? "checked" : ""}><span>${dayLabels[key][language]}</span></label>`).join("")}</div></div>
        <div class="form-error" id="form-error"></div>
        <div class="modal-actions"><button type="button" class="secondary-button" id="modal-cancel">${t("cancel")}</button><button type="submit" class="primary-button" id="save-task">${value ? t("saveChanges") : t("saveSchedule")}</button></div>
      </form>
    </section></div>`;
  const close = () => { modalHost.innerHTML = ""; editingTask = null; };
  document.querySelector("#modal-close")?.addEventListener("click", close);
  document.querySelector("#modal-cancel")?.addEventListener("click", close);
  document.querySelector("#modal-backdrop")?.addEventListener("click", (event) => { if (event.target === event.currentTarget) close(); });
  document.querySelector("#browse-program")?.addEventListener("click", () => void browseProgram());
  document.querySelector<HTMLInputElement>("#program-path")?.addEventListener("input", updateProgramFields);
  document.querySelector("#schedule-type")?.addEventListener("change", updateScheduleFields);
  updateProgramFields();
  updateScheduleFields();
  document.querySelector<HTMLFormElement>("#task-form")?.addEventListener("submit", (event) => void saveTask(event));
}

function updateScheduleFields(): void {
  const type = document.querySelector<HTMLSelectElement>("#schedule-type")?.value;
  const dateField = document.querySelector<HTMLLabelElement>("#date-field");
  const dayField = document.querySelector<HTMLDivElement>("#weekdays-field");
  const monthField = document.querySelector<HTMLLabelElement>("#month-day-field");
  if (dateField) dateField.hidden = false;
  if (dayField) dayField.hidden = type !== "weekly";
  if (monthField) monthField.hidden = type !== "monthly";
}

function updateProgramFields(): void {
  const path = document.querySelector<HTMLInputElement>("#program-path")?.value ?? "";
  const entryField = document.querySelector<HTMLLabelElement>("#entry-point-field");
  if (entryField) entryField.hidden = !path.toLowerCase().endsWith(".dll");
}

async function browseProgram(): Promise<void> {
  try {
    const selected = await open({ multiple: false, directory: false, filters: [{ name: t("program"), extensions: ["exe", "bat", "dll"] }] });
    if (typeof selected === "string") {
      const input = document.querySelector<HTMLInputElement>("#program-path")!;
      input.value = selected;
      updateProgramFields();
      const workdir = document.querySelector<HTMLInputElement>('input[name="workingDirectory"]')!;
      if (!workdir.value) workdir.value = selected.replace(/[\\/][^\\/]+$/, "");
    }
  } catch (error) { showToast(displayError(error), "error"); }
}

async function saveTask(event: Event): Promise<void> {
  event.preventDefault();
  const form = event.currentTarget as HTMLFormElement;
  const input = taskInputFromForm(form);
  if (input.scheduleType === "weekly" && input.days.length === 0) {
    document.querySelector("#form-error")!.textContent = t("weeklyValidation");
    return;
  }
  const button = document.querySelector<HTMLButtonElement>("#save-task")!;
  button.disabled = true;
  button.textContent = t("saving");
  try {
    if (editingTask) await invoke("update_task", { id: editingTask.id, input });
    else await invoke("create_task", { input });
    document.querySelector("#modal-host")!.innerHTML = "";
    showToast(editingTask ? t("changesSaved") : t("taskSaved"));
    editingTask = null;
    await loadTasks();
  } catch (error) {
    document.querySelector("#form-error")!.textContent = displayError(error);
    button.disabled = false;
    button.textContent = editingTask ? t("saveChanges") : t("saveSchedule");
  }
}

function taskInputFromForm(form: HTMLFormElement): TaskInput {
  const data = new FormData(form);
  return {
    name: String(data.get("name") ?? "").trim(),
    program: String(data.get("program") ?? "").trim(),
    entryPoint: String(data.get("entryPoint") ?? "").trim(),
    arguments: String(data.get("arguments") ?? "").trim(),
    workingDirectory: String(data.get("workingDirectory") ?? "").trim(),
    scheduleType: String(data.get("scheduleType")) as ScheduleType,
    scheduleDate: String(data.get("scheduleDate") ?? todayInput()),
    scheduleTime: String(data.get("scheduleTime") ?? "09:00"),
    days: data.getAll("days").map(String),
    monthDay: Number(data.get("monthDay") ?? 1),
  };
}

async function performAction(id: string, action: "run" | "toggle" | "delete" | "duplicate"): Promise<void> {
  const task = tasks.find((item) => item.id === id);
  if (!task) return;
  try {
    if (action === "delete") {
      if (!window.confirm(t("deleteConfirm", { name: task.name }))) return;
      await invoke("delete_task", { id });
      showToast(t("taskDeleted"));
    } else if (action === "duplicate") {
      await invoke("duplicate_task", { id });
      showToast(t("taskDuplicated", { name: task.name }));
    } else if (action === "run") {
      await invoke("run_task", { id });
      showToast(t("taskStarted", { name: task.name }));
    } else {
      await invoke("set_task_enabled", { id, enabled: !task.enabled });
      showToast(task.enabled ? t("taskDisabled") : t("taskEnabled"));
    }
    await loadTasks();
  } catch (error) { showToast(displayError(error), "error"); }
}

function displayError(error: unknown): string {
  const message = String(error);
  if (language === "id") return message;
  const translations: Record<string, string> = {
    "Nama task harus diisi.": "Enter a task name.",
    "Nama task maksimal 80 karakter.": "Task names can contain up to 80 characters.",
    "Nama task tersebut sudah digunakan.": "That task name is already in use.",
    "File program tidak ditemukan.": "The program file could not be found.",
    "Pilih file .exe, .bat, atau .dll.": "Choose an .exe, .bat, or .dll file.",
    "DLL memerlukan nama entry point. Hindari koma dan tanda kutip.": "DLL tasks need an entry point name without commas or quotation marks.",
    "Pilih tanggal jadwal yang valid.": "Choose a valid schedule date.",
    "Pilih waktu jadwal yang valid.": "Choose a valid schedule time.",
    "Format waktu harus HH:MM.": "Time must use the HH:MM format.",
    "Jenis jadwal tidak dikenal.": "The schedule type is not supported.",
    "Tanggal bulanan harus antara 1 dan 31.": "The day of the month must be between 1 and 31.",
    "Pilihan hari tidak valid.": "One or more selected weekdays are invalid.",
    "Pilih minimal satu hari untuk jadwal mingguan.": "Select at least one day for a weekly schedule.",
    "Pilih setidaknya satu hari untuk jadwal mingguan.": "Select at least one day for a weekly schedule.",
    "Task ini bukan milik aplikasi.": "This task was not created by Tempo Scheduler.",
    "Task tidak ditemukan.": "Task not found.",
  };
  if (translations[message]) return translations[message];
  const separator = message.indexOf(": ");
  if (separator >= 0) {
    const reason = message.slice(separator + 2);
    return `${message.slice(0, separator)}: ${translations[reason] ?? reason}`;
  }
  return message;
}

function showToast(message: string, kind: "success" | "error" = "success"): void {
  const host = document.querySelector<HTMLDivElement>("#toast-host")!;
  host.innerHTML = `<div class="toast ${kind}"><span>${kind === "success" ? "✓" : "!"}</span>${escapeHtml(message)}</div>`;
  window.setTimeout(() => { host.innerHTML = ""; }, 3600);
}

async function loadTasks(): Promise<void> {
  try {
    tasks = await invoke<Task[]>("list_tasks");
    render();
  } catch (error) {
    root.innerHTML = `<div class="load-error"><strong>${t("loadError")}</strong><span>${escapeHtml(displayError(error))}</span><button id="retry-load" class="secondary-button">${t("retry")}</button></div>`;
    document.querySelector("#retry-load")?.addEventListener("click", () => void loadTasks());
  }
}

void loadTasks();
