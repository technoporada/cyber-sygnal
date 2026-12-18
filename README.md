# Cyber Sygnał

![Python](https://img.shields.io/badge/python-3.10%2B-3776AB?logo=python&logoColor=white)
![Dependencies](https://img.shields.io/badge/dependencies-stdlib%20only-2ea44f)
![Local](https://img.shields.io/badge/runs-locally-1f6feb)

**Cyber Sygnał** to lekki, lokalny dashboard do śledzenia wiadomości o cyberbezpieczeństwie.
Łączy publiczne kanały RSS w jednym miejscu, porządkuje wpisy, pozwala je filtrować, tłumaczyć i odsłuchiwać.

> Lokalnie. Bez kont. Bez kluczy API. Bez telemetrii.

---

## Co potrafi

| Funkcja | Opis |
|---|---|
| **Agregacja RSS** | Niebezpiecznik, CERT.PL, CISA Advisories, The Hacker News, BleepingComputer, Krebs, Schneier, SecurityWeek, Dark Reading, The Record, SANS ISC |
| **Kategoryzacja** | Phishing, Wycieki, Podatności, Ataki, Inne (heurystyka słów kluczowych) |
| **CVE** | Automatyczne wykrywanie identyfikatorów CVE we wpisach |
| **Wyszukiwanie i filtry** | Filtrowanie po tytule/opisie/źródle, kategorii, widoku (aktualne/archiwum) i wyciszanych słowach |
| **Przeczytane** | Oznaczanie wpisów jako przeczytane + opcja ukrywania przeczytanych (lokalnie) |
| **Czytanie na głos** | Web SpeechSynthesis w przeglądarce, wybór głosu PL/EN |
| **Tłumaczenie** | Tłumaczenie wpisu (przycisk przy wpisie) przez lokalny endpoint `/api/translate` |
| **Eksport / lokalna baza** | JSON export + lokalny zapis `data/items.json` |

## Szybki start

Wymagany Python 3.10+. Bez zewnętrznych zależności z PyPI.

```bash
git clone https://github.com/technoporada/cyber-sygnal.git
cd cyber-sygnal
python3 app.py
```

Otwórz: <http://127.0.0.1:8777>

Zatrzymanie: `Ctrl+C`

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

## Źródła RSS

Źródła są w `data/sources.json` (prosty plik JSON). Możesz dopisać własne wpisy w formacie:

```json
[
  { "name": "Nazwa", "url": "https://example.com/feed.xml", "host": "example.com" }
]
```

Po zmianie zrestartuj `python3 app.py`.

## Struktura projektu

```text
.
├── app.py              # serwer + RSS + API + logika
├── static/             # frontend (HTML/CSS/JS)
├── data/items.json     # lokalny snapshot wpisów
├── data/sources.json   # lista źródeł RSS (można edytować)
└── tests/              # testy
```

## Wersje

Historyczne tagi/release: <https://github.com/technoporada/cyber-sygnal/releases>
