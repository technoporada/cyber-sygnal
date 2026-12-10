# Cyber Sygnał

[![CI](https://github.com/technoporada/cyber-sygnal/actions/workflows/ci.yml/badge.svg)](https://github.com/technoporada/cyber-sygnal/actions/workflows/ci.yml)

**Cyber Sygnał** to lekki, lokalny dashboard do śledzenia wiadomości o cyberbezpieczeństwie.  
Łączy publiczne kanały RSS w jednym miejscu, porządkuje wpisy, pozwala je filtrować, tłumaczyć i odsłuchiwać.

> Lokalnie. Bez kont. Bez kluczy API. Bez telemetrii.

---

## Co potrafi

| Funkcja | Opis |
|---|---|
| **Agregacja RSS** | Niebezpiecznik, Sekurak, CERT.PL, CISA Advisories, The Hacker News, BleepingComputer, Krebs, Schneier, SecurityWeek, Dark Reading, The Record, SANS ISC |
| **Kategoryzacja** | Phishing, Wycieki, Podatności, Ataki, Inne (heurystyka słów kluczowych) |
| **CVE** | Automatyczne wykrywanie identyfikatorów CVE we wpisach |
| **Wyszukiwanie i filtry** | Filtrowanie po tytule/opisie/źródle, kategorii i wyciszanych słowach |
| **Czytanie na głos (browser)** | Web SpeechSynthesis, wybór głosu PL/EN |
| **Czytanie na głos (hub TTS)** | Opcjonalny przycisk **„Czytaj (hub)”** — audio przez lokalny [RSS-do-cybertts](https://github.com/technoporada/RSS-do-cybertts) (Edge TTS) |
| **Tłumaczenie** | Tłumaczenie wpisu lub własnego tekstu przez lokalny endpoint `/api/translate` |
| **Eksport / lokalna baza** | JSON export + lokalny zapis `data/items.json` |

## Jak to działa razem (Cyber Sygnał + RSS-do-cybertts)

```text
┌──────────────────────────────┐      RSS/JSON      ┌──────────────────────────────┐
│        Cyber Sygnał          │ ────────────────▶  │       RSS-do-cybertts        │
│  127.0.0.1:8777              │                    │  127.0.0.1:8000              │
│                              │ ◀────────────────  │                              │
│  • agreguje RSS              │    audio MP3       │  • TTS (Edge TTS)            │
│  • kategoryzuje / CVE        │                    │  • briefing audio            │
│  • UI + filtry               │                    │  • /cyber-signal/briefing    │
│  • przycisk "Czytaj (hub)"   │                    │  • OSINT helper endpoints    │
└──────────────────────────────┘                    └──────────────────────────────┘
```

- **Cyber Sygnał** odpowiada za zbieranie i prezentację newsów.
- **RSS-do-cybertts** odpowiada za głos/briefingi (opcjonalnie).

## Szybki start

Wymagany Python 3.10+. Bez zewnętrznych zależności z PyPI.

```bash
git clone https://github.com/technoporada/cyber-sygnal.git
cd cyber-sygnal
python3 app.py
```

Otwórz: <http://127.0.0.1:8777>

Zatrzymanie: `Ctrl+C`

## Integracja z RSS-do-cybertts (opcjonalna)

1. Uruchom hub TTS:

```bash
# w osobnym katalogu
git clone https://github.com/technoporada/RSS-do-cybertts.git
cd RSS-do-cybertts
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python main.py
```

2. Uruchom Cyber Sygnał (`python3 app.py`).
3. W UI użyj przycisku **„Czytaj (hub)”** przy wpisie.

Domyślny adres huba: `http://127.0.0.1:8000`  
Niestandardowy adres (w konsoli przeglądarki):

```js
localStorage.setItem("cyber-sygnal-tts-hub", "http://127.0.0.1:8000");
```

## Endpointy

- `GET /` — interfejs web
- `GET /api/items` — snapshot wpisów
- `POST /api/refresh` — wymusza odświeżenie RSS
- `POST /api/translate` — tłumaczenie tekstu (`{text, from, to}`)
- `GET /api/export` — eksport JSON
- `GET /api/leaks` — wpisy z kategorii „Wycieki”

## Prywatność i ograniczenia

- Serwer nasłuchuje tylko na `127.0.0.1`.
- Brak kont, kluczy API, telemetrii i zewnętrznej bazy danych.
- RSS są pobierane po starcie/odświeżeniu; przekierowania poza dozwolony host źródła są odrzucane.
- TTS w przeglądarce działa lokalnie.
- **Tłumaczenie nie jest offline**: tekst trafia przez lokalny backend do publicznego API MyMemory (używaj świadomie).
- Kategoryzacja jest heurystyczna (słowa kluczowe) — może się mylić.

## Struktura projektu

```text
.
├── app.py              # serwer + RSS + API + logika
├── static/             # frontend (HTML/CSS/JS)
├── data/items.json     # lokalny snapshot wpisów
└── tests/              # testy
```

## Wersje

Historyczne tagi/release: <https://github.com/technoporada/cyber-sygnal/releases>
