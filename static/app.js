"use strict";

const elements = {
  refresh: document.querySelector("#refresh"),
  exportJson: document.querySelector("#export-json"),
  query: document.querySelector("#query"),
  category: document.querySelector("#category"),
  viewMode: document.querySelector("#view-mode"),
  hideRead: document.querySelector("#hide-read"),
  mute: document.querySelector("#mute"),
  voicePl: document.querySelector("#voice-pl"),
  voiceEn: document.querySelector("#voice-en"),
  status: document.querySelector("#status"),
  count: document.querySelector("#count"),
  sourcesList: document.querySelector("#sources-list"),
  errors: document.querySelector("#errors"),
  items: document.querySelector("#items"),
};

let allItems = [];
let updatedAt = null;
let currentSpeechBtn = null;
const VOICE_KEY_PL = "cyber-sygnal-voice-pl";
const VOICE_KEY_EN = "cyber-sygnal-voice-en";
const READ_KEY = "cyber-sygnal-read";

function loadReadSet() {
  try {
    const raw = JSON.parse(localStorage.getItem(READ_KEY) || "[]");
    return new Set(Array.isArray(raw) ? raw : []);
  } catch {
    return new Set();
  }
}

let readSet = loadReadSet();

function saveReadSet() {
  localStorage.setItem(READ_KEY, JSON.stringify([...readSet].slice(-5000)));
}

function itemId(item) {
  return item.link || item.id || item.title;
}

function isRead(item) {
  return readSet.has(itemId(item));
}

function toggleRead(item) {
  const id = itemId(item);
  if (readSet.has(id)) readSet.delete(id); else readSet.add(id);
  saveReadSet();
}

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

function getVoices() {
  return ("speechSynthesis" in window) ? window.speechSynthesis.getVoices() : [];
}

function populateVoiceSelect(select, langPrefix, storageKey) {
  if (!select) return;
  const voices = getVoices();
  const current = localStorage.getItem(storageKey) || "";
  const wanted = langPrefix.toLowerCase();
  const matching = voices.filter((v) => (v.lang || "").toLowerCase().startsWith(wanted));
  const others = voices.filter((v) => !(v.lang || "").toLowerCase().startsWith(wanted));
  const label = wanted === "pl" ? "Głos PL: auto (wg języka wpisu)" : "Głos EN: auto (wg języka wpisu)";
  select.replaceChildren(new Option(label, ""));
  const addGroup = (name, list) => {
    if (!list.length) return;
    const group = document.createElement("optgroup");
    group.label = name;
    list.forEach((v) => group.append(new Option(`${v.name} (${v.lang})${v.default ? " • domyślny" : ""}`, v.name)));
    select.append(group);
  };
  addGroup(wanted === "pl" ? "Polskie" : "Angielskie", matching);
  addGroup("Inne głosy", others.slice(0, 40));
  if (current && voices.some((v) => v.name === current)) select.value = current;
}

function refreshVoiceSelects() {
  populateVoiceSelect(elements.voicePl, "pl", VOICE_KEY_PL);
  populateVoiceSelect(elements.voiceEn, "en", VOICE_KEY_EN);
}

function pickVoice(lang) {
  const voices = getVoices();
  const isPl = (lang || "").toLowerCase().startsWith("pl");
  const stored = localStorage.getItem(isPl ? VOICE_KEY_PL : VOICE_KEY_EN) || "";
  if (stored) {
    const exact = voices.find((v) => v.name === stored);
    if (exact) return exact;
  }
  const prefix = isPl ? "pl" : "en";
  return voices.find((v) => (v.lang || "").toLowerCase().startsWith(prefix))
    || voices.find((v) => v.default)
    || voices[0]
    || null;
}

function stopSpeaking() {
  if ("speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
  if (currentSpeechBtn) { currentSpeechBtn.textContent = "Czytaj"; currentSpeechBtn = null; }
}

function speak(item, btn, opts = {}) {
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
  const text = opts.text || [item.title, item.summary, item.source].filter(Boolean).join(". ");
  const utterance = new SpeechSynthesisUtterance(text);
  const isEnglish = item.source && /Hacker News|BleepingComputer|Krebs|Schneier|The Hacker News|Dark Reading/i.test(item.source);
  const lang = opts.lang || (isEnglish ? "en-US" : "pl-PL");
  utterance.lang = lang;
  const voice = pickVoice(lang);
  if (voice) {
    utterance.voice = voice;
    if (voice.lang) utterance.lang = voice.lang;
  }
  utterance.rate = 1;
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

function isRecent(item, days) {
  if (!item.published) return true;
  const t = Date.parse(item.published);
  if (Number.isNaN(t)) return true;
  return (Date.now() - t) <= days * 24 * 60 * 60 * 1000;
}

function renderItems() {
  const query = elements.query.value.trim().toLocaleLowerCase("pl");
  const category = elements.category.value;
  const viewMode = elements.viewMode?.value || "current";
  const hideRead = !!elements.hideRead?.checked;
  const muted = muteKeywords();
  const filtered = allItems.filter((item) => {
    const text = `${item.title} ${item.summary} ${item.source}`
      .toLocaleLowerCase("pl");
    if (query && !text.includes(query)) return false;
    if (category && item.category !== category) return false;
    if (viewMode === "current" && !isRecent(item, 14)) return false;
    if (viewMode === "archive" && isRecent(item, 14)) return false;
    if (hideRead && isRead(item)) return false;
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
    const card = makeElement("article", "card" + (isRead(item) ? " is-read" : ""));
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
    const trButton = makeElement("button", "button button-quiet", "Przetłumacz");
    trButton.type = "button";
    const markButton = makeElement("button", "button button-quiet", isRead(item) ? "Przeczytane ✓" : "Oznacz przeczytane");
    markButton.type = "button";
    const trBox = makeElement("div", "item-translation");
    trBox.hidden = true;
    readButton.addEventListener("click", () => {
      if (!trBox.hidden && trBox.dataset.done === "1" && trBox.textContent) {
        const lang = trBox.dataset.lang === "en" ? "en-US" : "pl-PL";
        speak(item, readButton, { text: trBox.textContent, lang });
      } else {
        speak(item, readButton);
      }
    });
    trButton.addEventListener("click", async () => {
      if (!trBox.hidden && trBox.dataset.done === "1") { trBox.hidden = true; trButton.textContent = "Przetłumacz"; return; }
      if (trBox.dataset.done === "1") { trBox.hidden = false; trButton.textContent = "Ukryj tłumaczenie"; return; }
      const isEnglish = item.source && /Hacker News|BleepingComputer|Krebs|Schneier|The Hacker News|Dark Reading|SANS ISC|CISA Advisories|SecurityWeek|The Record/i.test(item.source);
      const from = isEnglish ? "en" : "pl";
      const to = isEnglish ? "pl" : "en";
      const text = [item.title, item.summary].filter(Boolean).join(". ");
      trButton.disabled = true;
      trButton.textContent = "Tłumaczę…";
      try {
        const translated = await fetchTranslation(text, from, to);
        trBox.textContent = translated;
        trBox.dataset.done = "1";
        trBox.dataset.lang = to;
        trBox.hidden = false;
        trButton.textContent = "Ukryj tłumaczenie";
      } catch (err) {
        trBox.textContent = "Nie udało się przetłumaczyć: " + (err.message || "błąd");
        trBox.hidden = false;
        trButton.textContent = "Przetłumacz";
      } finally {
        trButton.disabled = false;
      }
    });
    markButton.addEventListener("click", () => {
      toggleRead(item);
      renderItems();
    });
    actions.append(readButton, trButton, markButton);
    card.append(actions, trBox);
    elements.items.append(card);
  }
}

function showSnapshot(snapshot) {
  allItems = snapshot.items || [];
  updatedAt = snapshot.updated_at;
  if (elements.sourcesList) {
    const names = snapshot.sources || [];
    elements.sourcesList.textContent = names.length ? names.join(", ") : "Brak zdefiniowanych źródeł.";
  }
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

async function fetchTranslation(text, from, to) {
  const res = await fetch("/api/translate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text: text.slice(0, 500), from, to }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  const translated = data.translatedText;
  if (!translated) throw new Error("Brak tłumaczenia w odpowiedzi.");
  return translated;
}

if (elements.mute) {
  const defaultMute = "szkolenie,webinar,kurs,akademia,webinary,konferencja,szkolenia,reklama,bootcamp,warsztat,warsztaty,szkoleniowy,promocja,zapraszamy";
  const oldDefaultMute = "szkolenie,webinar,kurs,akademia,webinary,konferencja,szkolenia,reklama";
  const storedMute = localStorage.getItem("cyber-sygnal-mute");
  const useDefault = storedMute === null || storedMute === oldDefaultMute;
  elements.mute.value = useDefault ? defaultMute : storedMute;
  elements.mute.addEventListener("input", () => {
    localStorage.setItem("cyber-sygnal-mute", elements.mute.value);
    renderItems();
  });
}
if (elements.voicePl) elements.voicePl.addEventListener("change", () => localStorage.setItem(VOICE_KEY_PL, elements.voicePl.value));
if (elements.voiceEn) elements.voiceEn.addEventListener("change", () => localStorage.setItem(VOICE_KEY_EN, elements.voiceEn.value));
if ("speechSynthesis" in window) {
  refreshVoiceSelects();
  window.speechSynthesis.addEventListener("voiceschanged", refreshVoiceSelects);
}
elements.refresh.addEventListener("click", refresh);
if (elements.exportJson) elements.exportJson.addEventListener("click", () => { window.location.href = "/api/export"; });
elements.query.addEventListener("input", renderItems);
elements.category.addEventListener("change", renderItems);
if (elements.viewMode) elements.viewMode.addEventListener("change", renderItems);
if (elements.hideRead) elements.hideRead.addEventListener("change", renderItems);
refresh().catch((error) => {
  elements.status.textContent = error.message || "Nie udało się załadować strony.";
});
