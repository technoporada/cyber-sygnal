"use strict";

const elements = {
  refresh: document.querySelector("#refresh"),
  exportJson: document.querySelector("#export-json"),
  stopSpeech: document.querySelector("#stop-speech"),
  query: document.querySelector("#query"),
  category: document.querySelector("#category"),
  mute: document.querySelector("#mute"),
  voicePl: document.querySelector("#voice-pl"),
  voiceEn: document.querySelector("#voice-en"),
  status: document.querySelector("#status"),
  count: document.querySelector("#count"),
  errors: document.querySelector("#errors"),
  items: document.querySelector("#items"),
  tabButtons: document.querySelectorAll(".tab[data-tab]"),
  tabFeed: document.querySelector("#tab-feed"),
  tabTranslate: document.querySelector("#tab-translate"),
  trFrom: document.querySelector("#tr-from"),
  trTo: document.querySelector("#tr-to"),
  trRun: document.querySelector("#tr-run"),
  trInput: document.querySelector("#tr-input"),
  trOutput: document.querySelector("#tr-output"),
  trStatus: document.querySelector("#tr-status"),
};

let allItems = [];
let updatedAt = null;
let currentSpeechBtn = null;
const VOICE_KEY_PL = "cyber-sygnal-voice-pl";
const VOICE_KEY_EN = "cyber-sygnal-voice-en";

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

const TTS_HUB_URL = localStorage.getItem("cyber-sygnal-tts-hub") || "http://127.0.0.1:8000";
let hubAudio = null;

function stopSpeaking() {
  if ("speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
  if (hubAudio) {
    hubAudio.pause();
    hubAudio.currentTime = 0;
    hubAudio = null;
  }
  if (currentSpeechBtn) { currentSpeechBtn.textContent = currentSpeechBtn.dataset.label || "Czytaj"; currentSpeechBtn = null; }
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
  if (currentSpeechBtn) { currentSpeechBtn.textContent = currentSpeechBtn.dataset.label || "Czytaj"; }
  const text = [item.title, item.summary, item.source].filter(Boolean).join(". ");
  const utterance = new SpeechSynthesisUtterance(text);
  const isEnglish = item.source && /Hacker News|BleepingComputer|Krebs|Schneier|The Hacker News|Dark Reading/i.test(item.source);
  const lang = isEnglish ? "en-US" : "pl-PL";
  utterance.lang = lang;
  const voice = pickVoice(lang);
  if (voice) {
    utterance.voice = voice;
    if (voice.lang) utterance.lang = voice.lang;
  }
  utterance.rate = 1;
  utterance.onend = () => { if (currentSpeechBtn === btn) { btn.textContent = btn.dataset.label || "Czytaj"; currentSpeechBtn = null; } };
  utterance.onerror = () => { if (currentSpeechBtn === btn) { btn.textContent = btn.dataset.label || "Czytaj"; currentSpeechBtn = null; } };
  currentSpeechBtn = btn;
  btn.dataset.label = "Czytaj";
  btn.textContent = "Zatrzymaj";
  window.speechSynthesis.speak(utterance);
}

async function speakViaHub(item, btn) {
  // Integracja z lokalnym RSS--do-cybertts (http://127.0.0.1:8000)
  if (currentSpeechBtn === btn && hubAudio && !hubAudio.paused) {
    stopSpeaking();
    return;
  }
  stopSpeaking();
  const text = `${item.title}. Źródło: ${item.source}. ${stripText(item.summary)}`.slice(0, 1000);
  btn.dataset.label = "Czytaj (hub)";
  btn.textContent = "Generuję...";
  currentSpeechBtn = btn;
  try {
    const response = await fetch(`${TTS_HUB_URL}/api/v1/generate-speech`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
    });
    const payload = await response.json();
    if (!response.ok || !payload.audio_url) {
      throw new Error(payload.detail || "Brak audio_url z TTS hub.");
    }
    const audio = new Audio(`${TTS_HUB_URL}${payload.audio_url}`);
    hubAudio = audio;
    audio.onplay = () => { btn.textContent = "Zatrzymaj (hub)"; };
    audio.onended = () => stopSpeaking();
    audio.onerror = () => { elements.status.textContent = "Błąd odtwarzania audio z TTS hub."; stopSpeaking(); };
    await audio.play();
  } catch (error) {
    elements.status.textContent = `TTS hub niedostępny (${TTS_HUB_URL}): ${error.message}`;
    stopSpeaking();
  }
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
    readButton.dataset.label = "Czytaj";
    readButton.addEventListener("click", () => speak(item, readButton));

    const hubButton = makeElement("button", "button button-quiet", "Czytaj (hub)");
    hubButton.type = "button";
    hubButton.dataset.label = "Czytaj (hub)";
    hubButton.title = "Czytaj przez lokalny RSS--do-cybertts (Edge TTS)";
    hubButton.addEventListener("click", () => speakViaHub(item, hubButton));
    const trButton = makeElement("button", "button button-quiet", "Przetłumacz");
    trButton.type = "button";
    const trBox = makeElement("div", "item-translation");
    trBox.hidden = true;
    trButton.addEventListener("click", async () => {
      if (!trBox.hidden && trBox.dataset.done === "1") { trBox.hidden = true; trButton.textContent = "Przetłumacz"; return; }
      if (trBox.dataset.done === "1") { trBox.hidden = false; trButton.textContent = "Ukryj tłumaczenie"; return; }
      const isEnglish = item.source && /Hacker News|BleepingComputer|Krebs|Schneier|The Hacker News|Dark Reading/i.test(item.source);
      const from = isEnglish ? "en" : "pl";
      const to = isEnglish ? "pl" : "en";
      const text = [item.title, item.summary].filter(Boolean).join(". ");
      trButton.disabled = true;
      trButton.textContent = "Tłumaczę…";
      try {
        const translated = await fetchTranslation(text, from, to);
        trBox.textContent = translated;
        trBox.dataset.done = "1";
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
    actions.append(readButton, hubButton, trButton);
    card.append(actions, trBox);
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

function switchTab(name) {
  const feedOn = name === "feed";
  elements.tabButtons.forEach((btn) => {
    const on = btn.dataset.tab === name;
    btn.classList.toggle("is-active", on);
    btn.setAttribute("aria-selected", on ? "true" : "false");
  });
  if (elements.tabFeed) elements.tabFeed.hidden = !feedOn;
  if (elements.tabTranslate) elements.tabTranslate.hidden = feedOn;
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

async function translateText() {
  const text = (elements.trInput?.value || "").trim();
  if (!text) {
    elements.trOutput.textContent = "Wklej tekst do tłumaczenia.";
    return;
  }
  const from = elements.trFrom?.value || "auto";
  const to = elements.trTo?.value || "pl";
  const src = from === "auto" ? "en" : from;
  elements.trRun.disabled = true;
  elements.trStatus.textContent = "Tłumaczę…";
  try {
    const translated = await fetchTranslation(text, src, to);
    elements.trOutput.textContent = translated;
    elements.trStatus.textContent = `Przetłumaczono (${src} → ${to}). Użyto publicznego API MyMemory.`;
  } catch (err) {
    elements.trOutput.textContent = "Nie udało się przetłumaczyć tekstu.";
    elements.trStatus.textContent = err.message || "Błąd tłumaczenia.";
  } finally {
    elements.trRun.disabled = false;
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
if (elements.voicePl) elements.voicePl.addEventListener("change", () => localStorage.setItem(VOICE_KEY_PL, elements.voicePl.value));
if (elements.voiceEn) elements.voiceEn.addEventListener("change", () => localStorage.setItem(VOICE_KEY_EN, elements.voiceEn.value));
if ("speechSynthesis" in window) {
  refreshVoiceSelects();
  window.speechSynthesis.addEventListener("voiceschanged", refreshVoiceSelects);
}
elements.tabButtons.forEach((btn) => btn.addEventListener("click", () => switchTab(btn.dataset.tab)));
if (elements.trRun) elements.trRun.addEventListener("click", translateText);
elements.refresh.addEventListener("click", refresh);
if (elements.exportJson) elements.exportJson.addEventListener("click", () => { window.location.href = "/api/export"; });
if (elements.stopSpeech) elements.stopSpeech.addEventListener("click", stopSpeaking);
elements.query.addEventListener("input", renderItems);
elements.category.addEventListener("change", renderItems);
refresh().catch((error) => {
  elements.status.textContent = error.message || "Nie udało się załadować strony.";
});
