"use strict";

const elements = {
  refresh: document.querySelector("#refresh"),
  exportJson: document.querySelector("#export-json"),
  stopSpeech: document.querySelector("#stop-speech"),
  query: document.querySelector("#query"),
  category: document.querySelector("#category"),
  mute: document.querySelector("#mute"),
  status: document.querySelector("#status"),
  count: document.querySelector("#count"),
  errors: document.querySelector("#errors"),
  items: document.querySelector("#items"),
};

let allItems = [];
let updatedAt = null;
let currentSpeechBtn = null;

function makeElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
}

function formatDate(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("pl-PL", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function renderErrors(errors) {
  elements.errors.replaceChildren();
  for (const error of errors) {
    elements.errors.append(
      makeElement("p", "error", `${error.source}: ${error.message}`),
    );
  }
}

function stopSpeaking() {
  if ("speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
  if (currentSpeechBtn) { currentSpeechBtn.textContent = "Czytaj"; currentSpeechBtn = null; }
}

function speak(item, btn) {
  if (!("speechSynthesis" in window)) {
    elements.status.textContent = "Ta przeglądarka nie obsługuje czytania na głos.";
    return;
  }
  if (currentSpeechBtn === btn && window.speechSynthesis.speaking) {
    stopSpeaking();
    return;
  }
  window.speechSynthesis.cancel();
  if (currentSpeechBtn) { currentSpeechBtn.textContent = "Czytaj"; }
  const text = [item.title, item.summary, item.source].filter(Boolean).join(". ");
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = (item.source && /Hacker News|BleepingComputer|Krebs|Schneier/i.test(item.source)) ? "en-US" : "pl-PL";
  const voices = window.speechSynthesis.getVoices();
  const preferred = voices.find((voice) => voice.lang.toLowerCase().startsWith(utterance.lang.toLowerCase().split("-")[0]));
  if (preferred) utterance.voice = preferred;
  utterance.onend = () => { if (currentSpeechBtn === btn) { btn.textContent = "Czytaj"; currentSpeechBtn = null; } };
  utterance.onerror = () => { if (currentSpeechBtn === btn) { btn.textContent = "Czytaj"; currentSpeechBtn = null; } };
  currentSpeechBtn = btn;
  btn.textContent = "Zatrzymaj";
  window.speechSynthesis.speak(utterance);
}

function muteKeywords() {
  return (elements.mute?.value || "")
    .split(",")
    .map((s) => s.trim().toLocaleLowerCase("pl"))
    .filter(Boolean);
}

function renderItems() {
  const query = elements.query.value.trim().toLocaleLowerCase("pl");
  const category = elements.category.value;
  const muted = muteKeywords();
  const filtered = allItems.filter((item) => {
    const text = `${item.title} ${item.summary} ${item.source}`
      .toLocaleLowerCase("pl");
    if (query && !text.includes(query)) return false;
    if (category && item.category !== category) return false;
    if (muted.some((k) => text.includes(k))) return false;
    return true;
  });

  elements.count.textContent = `${filtered.length} z ${allItems.length} wpisów`;
  elements.items.replaceChildren();
  if (!filtered.length) {
    elements.items.append(
      makeElement("p", "empty", allItems.length
        ? "Nic nie pasuje do tych filtrów."
        : "Nie ma jeszcze wpisów. Kliknij „Odśwież RSS”."),
    );
    return;
  }

  for (const item of filtered) {
    const card = makeElement("article", "card");
    const meta = makeElement("div", "card-meta");
    meta.append(
      makeElement("span", "source", item.source),
      makeElement("span", "category", item.category),
      makeElement("time", "date", formatDate(item.published)),
    );

    const title = makeElement("h2");
    const link = makeElement("a", "", item.title);
    link.href = item.link;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    title.append(link);
    card.append(meta, title);

    if (Array.isArray(item.cves) && item.cves.length) {
      const cves = makeElement("div", "card-meta");
      item.cves.slice(0, 8).forEach((cve) => cves.append(makeElement("span", "category", cve)));
      card.append(cves);
    }

    if (item.summary) card.append(makeElement("p", "summary", item.summary));

    const actions = makeElement("div", "card-actions");
    const readButton = makeElement("button", "button button-quiet", "Czytaj");
    readButton.type = "button";
    readButton.addEventListener("click", () => speak(item, readButton));
    actions.append(readButton);
    card.append(actions);
    elements.items.append(card);
  }
}

function showSnapshot(snapshot) {
  allItems = snapshot.items || [];
  updatedAt = snapshot.updated_at;
  renderErrors(snapshot.errors || []);
  renderItems();
  elements.status.textContent = updatedAt
    ? `Ostatnie odświeżenie: ${formatDate(updatedAt)}`
    : "Jeszcze nie pobrano kanałów RSS.";
}

async function loadItems() {
  const response = await fetch("/api/items");
  if (!response.ok) throw new Error("Nie udało się pobrać wpisów.");
  showSnapshot(await response.json());
}

async function refresh() {
  elements.refresh.disabled = true;
  elements.status.textContent = "Pobieram kanały RSS…";
  elements.errors.replaceChildren();
  try {
    const response = await fetch("/api/refresh", { method: "POST" });
    if (!response.ok) throw new Error("Nie udało się odświeżyć kanałów.");
    showSnapshot(await response.json());
  } catch (error) {
    elements.status.textContent = error.message || "Nie udało się odświeżyć.";
  } finally {
    elements.refresh.disabled = false;
  }
}

if (elements.mute) {
  const storedMute = localStorage.getItem("cyber-sygnal-mute");
  elements.mute.value = (storedMute !== null) ? storedMute : "szkolenie,webinar,kurs,akademia";
  elements.mute.addEventListener("input", () => {
    localStorage.setItem("cyber-sygnal-mute", elements.mute.value);
    renderItems();
  });
}
elements.refresh.addEventListener("click", refresh);
if (elements.exportJson) elements.exportJson.addEventListener("click", () => { window.location.href = "/api/export"; });
if (elements.stopSpeech) elements.stopSpeech.addEventListener("click", stopSpeaking);
elements.query.addEventListener("input", renderItems);
elements.category.addEventListener("change", renderItems);
refresh().catch((error) => {
  elements.status.textContent = error.message || "Nie udało się załadować strony.";
});
