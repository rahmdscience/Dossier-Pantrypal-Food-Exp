// ============================================================
//  DOSSIER: PANTRYPAL — Application Script
// ============================================================

// --- SETUP ---
dayjs.extend(dayjs_plugin_relativeTime);
dayjs.extend(dayjs_plugin_utc);
dayjs.extend(dayjs_plugin_timezone);

const DB_NAME = "pantry-db";
const DB_VERSION = 1;
const ITEMS_STORE_NAME = "items";
const HISTORY_STORE_NAME = "history";

let db;
let currentView = "dashboard";
let currentCalendarDate = dayjs();
let isSoundMuted = false;

// --- SOUND MANAGER ---
const soundManager = {
  sounds: {},
  lastNavigateTime: 0,
  init() {
    this.sounds.save = new Tone.Synth({
      oscillator: { type: "sine" },
      envelope: { attack: 0.01, decay: 0.2, sustain: 0.1, release: 0.2 },
    }).toDestination();
    this.sounds.delete = new Tone.NoiseSynth({
      noise: { type: "white" },
      envelope: { attack: 0.01, decay: 0.1, sustain: 0, release: 0.1 },
    }).toDestination();
    this.sounds.consume = new Tone.MembraneSynth({
      pitchDecay: 0.01,
      octaves: 2,
      envelope: { attack: 0.001, decay: 0.2, sustain: 0.01, release: 0.1 },
    }).toDestination();
    this.sounds.navigate = new Tone.Synth({
      oscillator: { type: "sine" },
      envelope: { attack: 0.001, decay: 0.05, sustain: 0, release: 0.1 },
    }).toDestination();
    this.sounds.openModal = new Tone.Synth({
      oscillator: { type: "triangle" },
      envelope: { attack: 0.01, decay: 0.1, sustain: 0.05, release: 0.1 },
    }).toDestination();
    this.sounds.alert = new Tone.Synth({
      oscillator: { type: "square" },
      envelope: { attack: 0.01, decay: 0.3, sustain: 0, release: 0.1 },
    }).toDestination();
    this.sounds.error = new Tone.Synth({
      oscillator: { type: "sawtooth" },
      envelope: { attack: 0.01, decay: 0.5, sustain: 0, release: 0.2 },
    }).toDestination();
  },
  play(soundName) {
    if (isSoundMuted || !this.sounds[soundName]) return;
    if (Tone.context.state !== "running") Tone.start();
    switch (soundName) {
      case "save":
        this.sounds.save.triggerAttackRelease("C5", "8n");
        break;
      case "delete":
        this.sounds.delete.triggerAttackRelease("8n");
        break;
      case "consume":
        this.sounds.consume.triggerAttackRelease("C2", "8n");
        break;
      case "navigate":
        const now = Tone.now();
        if (now - this.lastNavigateTime < 0.1) return;
        this.lastNavigateTime = now;
        this.sounds.navigate.triggerAttackRelease("A5", "32n");
        break;
      case "openModal":
        this.sounds.openModal.triggerAttackRelease("E4", "8n");
        break;
      case "alert":
        this.sounds.alert.triggerAttackRelease("G4", "8n");
        break;
      case "error":
        this.sounds.error.triggerAttackRelease("C3", "4n");
        break;
    }
  },
};

// --- DATABASE ---
async function initDB() {
  db = await idb.openDB(DB_NAME, DB_VERSION, {
    upgrade(db) {
      if (!db.objectStoreNames.contains(ITEMS_STORE_NAME)) {
        db.createObjectStore(ITEMS_STORE_NAME, {
          keyPath: "itemId",
          autoIncrement: false,
        });
      }
      if (!db.objectStoreNames.contains(HISTORY_STORE_NAME)) {
        db.createObjectStore(HISTORY_STORE_NAME, {
          keyPath: "historyId",
          autoIncrement: true,
        });
      }
    },
  });
}

// --- UI ELEMENTS ---
const views = {
  dashboard: document.getElementById("dashboard-view"),
  list: document.getElementById("list-view"),
  fridge: document.getElementById("fridge-view"),
  calendar: document.getElementById("calendar-view"),
  report: document.getElementById("report-view"),
};
const navButtons = document.querySelectorAll(".nav-btn");
const itemModal = document.getElementById("item-modal");
const itemForm = document.getElementById("item-form");
const modalTitle = document.getElementById("modal-title");
const deleteBtn = document.getElementById("delete-item-btn");
const scannerModal = document.getElementById("scanner-modal");
const scannerVideo = document.getElementById("scanner-video");
const alertModal = document.getElementById("alert-modal");
const alertContent = document.getElementById("alert-content");
const confirmModal = document.getElementById("confirm-modal");
const confirmTitle = document.getElementById("confirm-title");
const confirmText = document.getElementById("confirm-text");
const confirmOkBtn = document.getElementById("confirm-ok-btn");
const confirmCancelBtn = document.getElementById("confirm-cancel-btn");

// --- CORE LOGIC ---
function generateUUID() {
  return ([1e7] + -1e3 + -4e3 + -8e3 + -1e11).replace(/[018]/g, (c) =>
    (
      c ^
      (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))
    ).toString(16),
  );
}

function showConfirmDialog(title, text) {
  return new Promise((resolve) => {
    confirmTitle.textContent = title;
    confirmText.textContent = text;
    const handleOk = () => close(true);
    const handleCancel = () => close(false);
    const close = (result) => {
      confirmModal.classList.remove("active");
      confirmOkBtn.removeEventListener("click", handleOk);
      confirmCancelBtn.removeEventListener("click", handleCancel);
      resolve(result);
    };
    confirmOkBtn.addEventListener("click", handleOk, { once: true });
    confirmCancelBtn.addEventListener("click", handleCancel, { once: true });
    soundManager.play("alert");
    confirmModal.classList.add("active");
  });
}

async function saveItem(item) {
  const tx = db.transaction(ITEMS_STORE_NAME, "readwrite");
  await tx.store.put(item);
  await tx.done;
  showCustomAlert(`> UPDATE: ${item.name} TERSIMPAN.`);
  soundManager.play("save");
  await refreshAllViews();
  checkExpiries();
}

async function archiveItem(itemId, status) {
  const item = await db.get(ITEMS_STORE_NAME, itemId);
  if (!item) return;
  const historyRecord = {
    ...item,
    status: status,
    finishedAt: new Date().toISOString(),
  };
  delete historyRecord.itemId;
  const tx = db.transaction(
    [ITEMS_STORE_NAME, HISTORY_STORE_NAME],
    "readwrite",
  );
  await tx.objectStore(HISTORY_STORE_NAME).add(historyRecord);
  await tx.objectStore(ITEMS_STORE_NAME).delete(itemId);
  await tx.done;
  itemModal.classList.remove("active");
  await refreshAllViews();
}

async function disposeItem(itemId) {
  const confirmed = await showConfirmDialog(
    "[ PERINGATAN ]",
    "Setujui pembuangan arsip ini secara permanen?",
  );
  if (confirmed) {
    await archiveItem(itemId, "disposed");
    showCustomAlert("> STATUS: DIBUANG.");
    soundManager.play("delete");
  }
}

async function consumeItem(item) {
  await archiveItem(item.itemId, "consumed");
  showCustomAlert(`> STATUS: ${item.name} TELAH DIKONSUMSI.`);
  soundManager.play("consume");
}

async function getAllItems() {
  return await db.getAll(ITEMS_STORE_NAME);
}

// --- VIEWS & RENDERING ---
function switchView(viewName) {
  currentView = viewName;
  Object.values(views).forEach((v) => v.classList.add("hidden"));
  views[viewName].classList.remove("hidden");
  navButtons.forEach((btn) => {
    const isActive = btn.dataset.view === viewName;
    btn.classList.toggle("active", isActive);
    btn.classList.toggle("text-ink", !isActive);
  });
  soundManager.play("navigate");
}

async function refreshAllViews() {
  const items = await getAllItems();
  renderDashboard(items);
  renderListView(items);
  renderFridgeView(items);
  renderCalendarView(items);
  renderReportView();
}

function getExpiryStatus(expiryDate) {
  const now = dayjs();
  const expiry = dayjs(expiryDate);
  const daysLeft = expiry.diff(now, "day");
  if (daysLeft < 0)
    return {
      text: `TENGGAT: ${dayjs(expiryDate).fromNow()}`,
      color: "rose",
      days: daysLeft,
    };
  if (daysLeft <= 7)
    return {
      text: `SISA WAKTU: ${daysLeft + 1} HARI`,
      color: "amber",
      days: daysLeft,
    };
  return {
    text: `SISA WAKTU: ${daysLeft + 1} HARI`,
    color: "teal",
    days: daysLeft,
  };
}

function renderDashboard(items) {
  let expiringSoonCount = 0;
  let expiredCount = 0;
  const expiringThisWeek = [];

  items.forEach((item) => {
    const status = getExpiryStatus(item.expiry);
    if (status.color === "rose") expiredCount++;
    if (status.color === "amber") {
      expiringSoonCount++;
      if (status.days <= 7) expiringThisWeek.push(item);
    }
  });

  document.getElementById("total-items").textContent = items.length;
  document.getElementById("expiring-soon-items").textContent =
    expiringSoonCount;
  document.getElementById("expired-items").textContent = expiredCount;

  const listEl = document.getElementById("dashboard-expiring-list");
  listEl.innerHTML = "";
  if (expiringThisWeek.length > 0) {
    expiringThisWeek
      .sort((a, b) => new Date(a.expiry) - new Date(b.expiry))
      .forEach((item) => listEl.appendChild(createItemCard(item)));
  } else {
    listEl.innerHTML =
      '<p class="ui-text text-ink font-bold border-2 border-dashed border-ink p-4 text-center">TIDAK ADA DATA KRITIS MINGGU INI.</p>';
  }
}

function createItemCard(item, view = "list") {
  const status = getExpiryStatus(item.expiry);
  const card = document.createElement("div");
  card.className = `neo-box bg-white p-4 flex flex-col md:flex-row justify-between items-start md:items-center cursor-pointer hover:bg-paper transition-colors duration-0 border-l-8 border-${status.color}-500`;
  card.dataset.itemId = item.itemId;

  card.innerHTML = `
    <div class="mb-4 md:mb-0">
      <p class="font-serif font-bold text-2xl uppercase">${item.name} ${item.brand ? `<span class="ui-text text-sm font-normal text-ink bg-paperDark px-1 border border-ink">(${item.brand})</span>` : ""}</p>
      <p class="ui-text text-sm font-bold bg-ink text-paper inline-block px-2 py-1 mt-2 mb-2 shadow-[2px_2px_0px_#b87333]">>> ${status.text}</p>
      <p class="ui-text text-xs font-bold text-ink mt-1">
        [ LOKASI: ${item.location.replace("-", " ").toUpperCase()} ] &nbsp;&nbsp; [ JML: ${item.quantity} ${item.unit || ""} ]
      </p>
    </div>
    <div class="text-right flex space-x-2 w-full md:w-auto">
      <button data-action="consume" class="neo-btn bg-moss text-paper px-3 py-2 flex-1 md:flex-none" title="Konsumsi">[ OK ]</button>
      <button data-action="dispose" class="neo-btn bg-stamp text-paper px-3 py-2 flex-1 md:flex-none" title="Buang">[ X ]</button>
    </div>
  `;

  card.addEventListener("click", (e) => {
    if (e.target.closest("button")) return;
    openItemModal(item.itemId);
  });

  card
    .querySelector('[data-action="consume"]')
    .addEventListener("click", async (e) => {
      e.stopPropagation();
      item.quantity--;
      if (item.quantity > 0) {
        await saveItem(item);
        soundManager.play("consume");
      } else {
        await consumeItem(item);
      }
    });

  card
    .querySelector('[data-action="dispose"]')
    .addEventListener("click", async (e) => {
      e.stopPropagation();
      await disposeItem(item.itemId);
    });

  return card;
}

function renderListView(items) {
  const listEl = document.getElementById("item-list");
  listEl.innerHTML = "";
  const searchTerm = document
    .getElementById("search-input")
    .value.toLowerCase();
  const sortValue = document.getElementById("sort-select").value;

  const filteredItems = items.filter(
    (item) =>
      item.name.toLowerCase().includes(searchTerm) ||
      (item.brand && item.brand.toLowerCase().includes(searchTerm)),
  );

  filteredItems.sort((a, b) => {
    switch (sortValue) {
      case "expiry-asc":
        return new Date(a.expiry) - new Date(b.expiry);
      case "expiry-desc":
        return new Date(b.expiry) - new Date(a.expiry);
      case "name-asc":
        return a.name.localeCompare(b.name);
      case "added-desc":
        return new Date(b.addedAt) - new Date(a.addedAt);
      default:
        return 0;
    }
  });

  if (filteredItems.length > 0) {
    filteredItems.forEach((item) => listEl.appendChild(createItemCard(item)));
  } else {
    listEl.innerHTML =
      '<p class="ui-text text-ink font-bold text-center mt-8 p-4 border-2 border-dashed border-ink bg-paper">NIHIL. TIDAK DITEMUKAN ARSIP.</p>';
  }
}

function renderFridgeView(items) {
  const zones = {
    "fridge-door": document.getElementById("fridge-door"),
    "fridge-top": document.getElementById("fridge-top"),
    freezer: document.getElementById("freezer"),
    "pantry-shelf": document.getElementById("pantry-shelf"),
  };
  Object.values(zones).forEach((zone) => (zone.innerHTML = ""));
  items.forEach((item) => {
    const zone = zones[item.location];
    if (zone) zone.appendChild(createItemCard(item, "fridge"));
  });
}

function renderCalendarView(items) {
  const calendarGrid = document.getElementById("calendar-grid");
  calendarGrid.innerHTML = "";
  document.getElementById("calendar-month-year").textContent =
    `[ ${currentCalendarDate.format("MMMM YYYY").toUpperCase()} ]`;

  const startOfMonth = currentCalendarDate.startOf("month");
  const endOfMonth = currentCalendarDate.endOf("month");
  const startDay = startOfMonth.day();

  const dayNames = ["MIN", "SEN", "SEL", "RAB", "KAM", "JUM", "SAB"];
  dayNames.forEach((day) => {
    calendarGrid.innerHTML += `<div class="ui-text font-bold text-center text-paper bg-ink p-2 border-b-2 border-ink">${day}</div>`;
  });

  for (let i = 0; i < startDay; i++) {
    calendarGrid.innerHTML +=
      "<div class='bg-paperDark border border-ink opacity-50'></div>";
  }

  for (let day = 1; day <= endOfMonth.date(); day++) {
    const date = startOfMonth.date(day);
    const dayCell = document.createElement("div");
    dayCell.className = "calendar-day bg-white border border-ink p-1 relative";
    if (date.isSame(dayjs(), "day")) {
      dayCell.classList.add("bg-paper");
      dayCell.innerHTML = `<span class="ui-text font-bold bg-ink text-paper px-1">${day}</span>`;
    } else {
      dayCell.innerHTML = `<span class="ui-text font-bold text-ink">${day}</span>`;
    }

    const itemsOnThisDay = items.filter((item) =>
      dayjs(item.expiry).isSame(date, "day"),
    );
    if (itemsOnThisDay.length > 0) {
      const itemsContainer = document.createElement("div");
      itemsContainer.className = "mt-2 space-y-1 overflow-y-auto max-h-20";
      itemsOnThisDay.forEach((item) => {
        const status = getExpiryStatus(item.expiry);
        const itemEl = document.createElement("div");
        itemEl.className = `ui-text text-[10px] p-1 border-2 border-ink bg-${status.color}-500 text-paper truncate cursor-pointer font-bold`;
        itemEl.textContent = `> ${item.name.toUpperCase()}`;
        itemEl.title = `KADALUARSA: ${item.name}`;
        itemEl.addEventListener("click", () => openItemModal(item.itemId));
        itemsContainer.appendChild(itemEl);
      });
      dayCell.appendChild(itemsContainer);
    }
    calendarGrid.appendChild(dayCell);
  }
}

async function renderReportView() {
  const historyItems = await db.getAll(HISTORY_STORE_NAME);
  const usageChartEl = document.getElementById("usage-summary-chart");
  const wastedListEl = document.getElementById("most-wasted-list");

  usageChartEl.innerHTML = "";
  wastedListEl.innerHTML = "";

  if (historyItems.length === 0) {
    usageChartEl.innerHTML = '<p class="ui-text font-bold">BELUM ADA DATA.</p>';
    wastedListEl.innerHTML = '<p class="ui-text font-bold">BELUM ADA DATA.</p>';
    return;
  }

  const consumedCount = historyItems.filter(
    (i) => i.status === "consumed",
  ).length;
  const disposedCount = historyItems.filter(
    (i) => i.status === "disposed",
  ).length;
  const total = consumedCount + disposedCount;
  const consumedPercent =
    total > 0 ? ((consumedCount / total) * 100).toFixed(1) : 0;
  const disposedPercent =
    total > 0 ? ((disposedCount / total) * 100).toFixed(1) : 0;

  usageChartEl.innerHTML = `
    <div class="space-y-4">
      <div>
        <div class="flex justify-between mb-1 ui-text font-bold">
          <span class="text-moss">> STATUS AMAN (DIKONSUMSI)</span>
          <span class="text-moss">${consumedCount} ENTITAS [${consumedPercent}%]</span>
        </div>
        <div class="w-full bg-white neo-border h-6">
          <div class="bg-moss h-full chart-bar border-r-2 border-ink" style="width: ${consumedPercent}%"></div>
        </div>
      </div>
      <div>
        <div class="flex justify-between mb-1 ui-text font-bold">
          <span class="text-stamp">> STATUS GUGUR (DIBUANG)</span>
          <span class="text-stamp">${disposedCount} ENTITAS [${disposedPercent}%]</span>
        </div>
        <div class="w-full bg-white neo-border h-6">
          <div class="bg-stamp h-full chart-bar border-r-2 border-ink" style="width: ${disposedPercent}%"></div>
        </div>
      </div>
    </div>
  `;

  const wastedCounts = {};
  historyItems
    .filter((i) => i.status === "disposed")
    .forEach((item) => {
      wastedCounts[item.name] = (wastedCounts[item.name] || 0) + 1;
    });

  const sortedWasted = Object.entries(wastedCounts).sort(
    ([, a], [, b]) => b - a,
  );

  if (sortedWasted.length > 0) {
    sortedWasted.slice(0, 5).forEach(([name, count]) => {
      const itemEl = document.createElement("div");
      itemEl.className =
        "flex justify-between items-center p-3 bg-white neo-border";
      itemEl.innerHTML = `<span>> ${name.toUpperCase()}</span><span class="font-bold text-paper bg-stamp px-2 py-1">${count} KALI</span>`;
      wastedListEl.appendChild(itemEl);
    });
  } else {
    wastedListEl.innerHTML =
      '<p class="ui-text font-bold border-2 border-dashed border-ink p-4 bg-paper">NIHIL. TIDAK ADA LIMBAH TERCATAT.</p>';
  }
}

// --- MODAL & FORM HANDLING ---
async function openItemModal(itemId = null) {
  itemForm.reset();
  soundManager.play("openModal");
  document.getElementById("ocr-result").textContent = "";
  if (itemId) {
    const item = await db.get(ITEMS_STORE_NAME, itemId);
    modalTitle.textContent = "[ UBAH DATA ENTITAS ]";
    document.getElementById("itemId").value = item.itemId;
    document.getElementById("name").value = item.name;
    document.getElementById("brand").value = item.brand || "";
    document.getElementById("quantity").value = item.quantity;
    document.getElementById("unit").value = item.unit || "";
    document.getElementById("expiry").value = dayjs(item.expiry).format(
      "YYYY-MM-DD",
    );
    document.getElementById("location").value = item.location;
    document.getElementById("purchaseDate").value = item.purchaseDate
      ? dayjs(item.purchaseDate).format("YYYY-MM-DD")
      : "";
    document.getElementById("barcode").value = item.barcode || "";
    document.getElementById("notes").value = item.notes || "";
    deleteBtn.classList.remove("hidden");
    deleteBtn.onclick = () => disposeItem(itemId);
  } else {
    modalTitle.textContent = "[ FORMULIR ENTITAS BARU ]";
    document.getElementById("purchaseDate").value =
      dayjs().format("YYYY-MM-DD");
    deleteBtn.classList.add("hidden");
  }
  itemModal.classList.add("active");
}

itemForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const itemId = document.getElementById("itemId").value;
  const item = {
    itemId: itemId || generateUUID(),
    name: document.getElementById("name").value.trim(),
    brand: document.getElementById("brand").value.trim(),
    quantity: parseInt(document.getElementById("quantity").value),
    unit: document.getElementById("unit").value.trim(),
    location: document.getElementById("location").value,
    purchaseDate: document.getElementById("purchaseDate").value,
    expiry: dayjs(document.getElementById("expiry").value)
      .endOf("day")
      .toISOString(),
    tags: [],
    barcode: document.getElementById("barcode").value.trim(),
    notes: document.getElementById("notes").value.trim(),
    addedAt: itemId
      ? (await db.get(ITEMS_STORE_NAME, itemId)).addedAt
      : new Date().toISOString(),
    lastNotified: null,
  };
  await saveItem(item);
  itemModal.classList.remove("active");
});

// --- BARCODE SCANNING ---
const codeReader = new ZXing.BrowserMultiFormatReader();
let selectedDeviceId;

async function startScanner() {
  scannerModal.classList.add("active");
  soundManager.play("openModal");
  try {
    const videoInputDevices = await codeReader.listVideoInputDevices();
    if (videoInputDevices.length === 0) throw new Error("Kamera nihil.");
    selectedDeviceId = videoInputDevices[0].deviceId;
    document.getElementById("scanner-feedback").textContent =
      "> MENGAKSES KAMERA...";
    await codeReader.decodeFromVideoDevice(
      selectedDeviceId,
      "scanner-video",
      (result, err) => {
        if (result) {
          document.getElementById("barcode").value = result.text;
          stopScanner();
          showCustomAlert(`> KODE TERTANGKAP: ${result.text}`);
          soundManager.play("save");
        }
      },
    );
  } catch (err) {
    document.getElementById("scanner-feedback").textContent =
      "> AKSES KAMERA DITOLAK / GAGAL.";
    soundManager.play("error");
    setTimeout(stopScanner, 3000);
  }
}

function stopScanner() {
  codeReader.reset();
  scannerModal.classList.remove("active");
}

// --- OCR ---
document.getElementById("ocr-file").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  if (!file) return;

  document.getElementById("ocr-spinner").classList.remove("hidden");
  document.getElementById("ocr-result").textContent = "> MEMPROSES GAMBAR...";

  try {
    const {
      data: { text },
    } = await Tesseract.recognize(file, "eng");
    const parsedDate = parseDateFromText(text);
    if (parsedDate) {
      document.getElementById("expiry").value = parsedDate;
      document.getElementById("ocr-result").textContent =
        `> TANGGAL DETEKSI: ${parsedDate}`;
      showCustomAlert(`> OCR BERHASIL: ${parsedDate}`);
      soundManager.play("save");
    } else {
      document.getElementById("ocr-result").textContent =
        "> TANGGAL TIDAK DITEMUKAN.";
      soundManager.play("alert");
    }
  } catch (error) {
    document.getElementById("ocr-result").textContent = "> GAGAL MEMPROSES.";
    soundManager.play("error");
  } finally {
    document.getElementById("ocr-spinner").classList.add("hidden");
  }
});

function parseDateFromText(text) {
  const patterns = [
    /(?:\b(?:exp|best by|bb|use by)\b[:\s]*)?(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{2,4})/i,
    /(?:\b(?:exp|best by|bb|use by)\b[:\s]*)?(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/i,
    /(?:\b(?:exp|best by|bb|use by)\b[:\s]*)?(\d{1,2})\s(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\s(\d{2,4})/i,
  ];

  for (const pat of patterns) {
    const m = text.toLowerCase().match(pat);
    if (m) {
      try {
        let day, month, year;
        if (m[2] && isNaN(parseInt(m[2]))) {
          day = parseInt(m[1]);
          month =
            [
              "jan",
              "feb",
              "mar",
              "apr",
              "may",
              "jun",
              "jul",
              "aug",
              "sep",
              "oct",
              "nov",
              "dec",
            ].indexOf(m[2]) + 1;
          year = parseInt(m[3]);
        } else if (m[1].length === 4) {
          year = parseInt(m[1]);
          month = parseInt(m[2]);
          day = parseInt(m[3]);
        } else {
          day = parseInt(m[1]);
          month = parseInt(m[2]);
          year = parseInt(m[3]);
        }

        if (String(year).length === 2)
          year += year + 2000 <= dayjs().year() + 10 ? 2000 : 1900;
        const date = dayjs(`${year}-${month}-${day}`);
        if (date.isValid()) return date.format("YYYY-MM-DD");
      } catch (e) {}
    }
  }
  return null;
}

// --- NOTIFICATIONS ---
async function checkExpiries() {
  if ("Notification" in window && Notification.permission === "granted") {
    const items = await getAllItems();
    const now = dayjs();
    items.forEach((item) => {
      const status = getExpiryStatus(item.expiry);
      const lastNotified = item.lastNotified ? dayjs(item.lastNotified) : null;
      if (
        status.days <= 7 &&
        status.days >= 0 &&
        (!lastNotified || now.diff(lastNotified, "hour") > 23)
      ) {
        showLocalNotification(item, status);
        item.lastNotified = new Date().toISOString();
        saveItem(item);
      }
    });
  }
}

function showLocalNotification(item, status) {
  new Notification(`DOSSIER: ${item.name}`, {
    body: `> ${item.name.toUpperCase()} ${status.text}. SEGERA AMBIL TINDAKAN!`,
    icon: "./favicon.ico",
    tag: item.itemId,
  });
}

function showCustomAlert(message) {
  alertContent.textContent = message;
  alertModal.classList.add("active");
  setTimeout(() => alertModal.classList.remove("active"), 3000);
}

// --- DATA EXPORT/IMPORT ---
function downloadFile(filename, content, contentType) {
  const a = document.createElement("a");
  const file = new Blob([content], { type: contentType });
  a.href = URL.createObjectURL(file);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}

document
  .getElementById("export-json-btn")
  .addEventListener("click", async () => {
    const items = await getAllItems();
    downloadFile(
      `arsip_pantrypal_${dayjs().format("YYYY-MM-DD")}.json`,
      JSON.stringify(items, null, 2),
      "application/json",
    );
  });

document
  .getElementById("export-csv-btn")
  .addEventListener("click", async () => {
    const items = await getAllItems();
    if (items.length === 0) return showCustomAlert("> ERROR: TIDAK ADA DATA.");
    const headers = Object.keys(items[0]).join(",");
    const rows = items.map((item) =>
      Object.values(item)
        .map((val) => `"${String(val).replace(/"/g, '""')}"`)
        .join(","),
    );
    downloadFile(
      `arsip_pantrypal_${dayjs().format("YYYY-MM-DD")}.csv`,
      [headers, ...rows].join("\n"),
      "text/csv",
    );
  });

document
  .getElementById("export-ics-btn")
  .addEventListener("click", async () => {
    const items = await getAllItems();
    if (items.length === 0) return showCustomAlert("> ERROR: TIDAK ADA DATA.");
    let icsContent = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//PantryPal//Dossier Tracker//EN",
    ];
    items.forEach((item) => {
      const expiry = dayjs.utc(item.expiry);
      icsContent.push(
        "BEGIN:VEVENT",
        `UID:${item.itemId}@pantrypal`,
        `DTSTAMP:${dayjs.utc().format("YYYYMMDDTHHmmss")}Z`,
        `DTSTART;VALUE=DATE:${expiry.format("YYYYMMDD")}`,
        `SUMMARY:[DEADLINE] ${item.name}`,
        `DESCRIPTION:Entitas: ${item.name}\\nLokasi: ${item.location}\\nCatatan: ${item.notes || ""}`,
        "END:VEVENT",
      );
    });
    icsContent.push("END:VCALENDAR");
    downloadFile(
      `arsip_pantrypal_${dayjs().format("YYYY-MM-DD")}.ics`,
      icsContent.join("\r\n"),
      "text/calendar",
    );
  });

document.getElementById("import-json-input").addEventListener("change", (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async (event) => {
    try {
      const itemsToImport = JSON.parse(event.target.result);
      if (!Array.isArray(itemsToImport)) throw new Error("FORMAT INVALID.");
      const tx = db.transaction(ITEMS_STORE_NAME, "readwrite");
      for (const item of itemsToImport) {
        if (item.itemId && item.name && item.expiry) await tx.store.put(item);
      }
      await tx.done;
      showCustomAlert(`> IMPOR BERHASIL: ${itemsToImport.length} ENTITAS.`);
      soundManager.play("save");
      await refreshAllViews();
    } catch (error) {
      showCustomAlert(`> IMPOR GAGAL: ${error.message}`);
      soundManager.play("error");
    }
  };
  reader.readAsText(file);
});

// --- EVENT LISTENERS ---
navButtons.forEach((btn) =>
  btn.addEventListener("click", () => switchView(btn.dataset.view)),
);
document
  .getElementById("add-item-btn")
  .addEventListener("click", () => openItemModal());
document
  .getElementById("close-modal-btn")
  .addEventListener("click", () => itemModal.classList.remove("active"));
document
  .getElementById("scan-barcode-btn")
  .addEventListener("click", startScanner);
document
  .getElementById("close-scanner-btn")
  .addEventListener("click", stopScanner);
document
  .getElementById("search-input")
  .addEventListener("input", async () => renderListView(await getAllItems()));
document
  .getElementById("sort-select")
  .addEventListener("change", async () => renderListView(await getAllItems()));
document.getElementById("prev-month").addEventListener("click", () => {
  currentCalendarDate = currentCalendarDate.subtract(1, "month");
  refreshAllViews();
});
document.getElementById("next-month").addEventListener("click", () => {
  currentCalendarDate = currentCalendarDate.add(1, "month");
  refreshAllViews();
});

const menuBtn = document.getElementById("menu-btn");
const dropdownMenu = document.getElementById("dropdown-menu");
menuBtn.addEventListener("click", () =>
  dropdownMenu.classList.toggle("hidden"),
);
window.addEventListener("click", (e) => {
  if (!menuBtn.contains(e.target) && !dropdownMenu.contains(e.target))
    dropdownMenu.classList.add("hidden");
});

const soundToggleBtn = document.getElementById("sound-toggle-btn");
const soundIcon = document.getElementById("sound-icon");
soundToggleBtn.addEventListener("click", () => {
  isSoundMuted = !isSoundMuted;
  soundIcon.className = isSoundMuted
    ? "fas fa-volume-mute"
    : "fas fa-volume-up";
});

// --- INITIALIZATION ---
window.addEventListener("load", async () => {
  await initDB();
  soundManager.init();
  await refreshAllViews();
  switchView("dashboard");

  if ("Notification" in window && Notification.permission !== "denied") {
    Notification.requestPermission().then((permission) => {
      if (permission === "granted") checkExpiries();
    });
  }
  setInterval(checkExpiries, 6 * 60 * 60 * 1000);

  // Mobile Nav Scroll Behavior
  let lastScrollY = window.scrollY;
  const mobileNav = document.getElementById("mobile-nav");
  window.addEventListener("scroll", () => {
    if (window.innerWidth < 768) {
      if (lastScrollY < window.scrollY) mobileNav.classList.add("nav-hidden");
      else mobileNav.classList.remove("nav-hidden");
      lastScrollY = window.scrollY;
    }
  });
});
