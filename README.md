# Cyber Sygnał

[![CI](https://github.com/technoporada/cyber-sygnal/actions/workflows/ci.yml/badge.svg)](https://github.com/technoporada/cyber-sygnal/actions/workflows/ci.yml)

Lekki, lokalny przegląd wiadomości o cyberbezpieczeństwie. Pobiera publiczne kanały RSS, filtruje wpisy, pozwala czytać je głosem w przeglądarce i tłumaczyć pojedyncze wpisy lub własny tekst.

Serwer działa lokalnie na `127.0.0.1` - bez kont, kluczy API i telemetrii.

## Uruchomienie

Wymagany Python 3.10+. Bez zewnętrznych zależności z PyPI.

```bash
git clone https://github.com/technoporada/cyber-sygnal.git
cd cyber-sygnal
python3 app.py
```

Otwórz <http://127.0.0.1:8777>. Zatrzymanie: `Ctrl+C`.

## Co działa

| Funkcja | Opis |
|---------|------|
| Kanały RSS | m.in. Niebezpiecznik, Sekurak, CERT.PL, CISA Advisories, The Hacker News, BleepingComputer, Krebs, Schneier, SecurityWeek, Dark Reading, The Record, SANS ISC |
| Kategoryzacja | Phishing, Wycieki, Podatności, Ataki, Inne (słowa kluczowe) |
| Wyszukiwanie i filtry | Filtr po tytule/opisie/źródle, kategoria, wyciszanie słów kluczowych |
| Czytanie na głos | TTS w przeglądarce (SpeechSynthesis), wybór głosu PL/EN, dobór wg języka wpisu |
| TTS przez hub (opcjonalnie) | Przycisk „Czytaj (hub)” wysyła wpis do lokalnego `RSS--do-cybertts` (`127.0.0.1:8000`) i odtwarza audio Edge TTS |
| Tłumaczenie | Przycisk „Przetłumacz” przy wpisie oraz zakładka „Tłumacz”; tłumaczenie idzie przez lokalny endpoint `/api/translate` do publicznego API MyMemory |
| Eksport | `/api/export` - pobranie JSON ze snapshotem |
| Lokalne dane | Wpisy scalane i zapisywane lokalnie w `data/items.json`, endpoint `/api/leaks` |

## Endpointy

- `GET /` - interfejs
- `GET /api/items` - snapshot wpisów
- `POST /api/refresh` - wymusza odświeżenie RSS
- `POST /api/translate` - tłumaczenie tekstu (`{text, from, to}`)
- `GET /api/export` - eksport JSON
- `GET /api/leaks` - wpisy z kategorii Wycieki

## Prywatność i ograniczenia

- Serwer nasłuchuje tylko na `127.0.0.1`.
- Nie ma kont, kluczy API, telemetrii ani zewnętrznej bazy danych.
- RSS pobierane są po starcie/odświeżeniu; serwer odrzuca przekierowania poza dozwolony host źródła.
- TTS działa lokalnie w przeglądarce.
- **Tłumaczenie nie jest offline**: tekst wysyłany do tłumaczenia przechodzi przez lokalny backend do publicznego API MyMemory. Jeśli tego nie chcesz, nie używaj funkcji tłumaczenia.
- Kategoryzacja jest heurystyczna (słowa kluczowe) i może się mylić.

## Wersje

Historyczne tagi/release są na GitHubie: <https://github.com/technoporada/cyber-sygnal/releases>
