import json
import os
import tempfile
import unittest
from pathlib import Path

from app import (
    NoRedirect,
    _date_order,
    _load_stored_items,
    _save_stored_items,
    classify,
    parse_feed,
    translate_text,
)


class FeedParsingTests(unittest.TestCase):
    def test_parses_rss_and_classifies_phishing(self):
        xml = """<?xml version="1.0"?>
        <rss version="2.0"><channel><item>
          <title>Nowy phishing podszywa się pod bank</title>
          <link>https://news.example.test/phishing</link>
          <description><![CDATA[<p>Uważaj na fałszywe wiadomości.</p>]]></description>
          <pubDate>Tue, 10 Nov 2026 10:00:00 GMT</pubDate>
          <guid>phishing-1</guid>
        </item></channel></rss>""".encode("utf-8")

        items = parse_feed(xml, "Test")

        self.assertEqual(len(items), 1)
        self.assertEqual(items[0]["category"], "Phishing")
        self.assertEqual(items[0]["summary"], "Uważaj na fałszywe wiadomości.")
        self.assertEqual(items[0]["link"], "https://news.example.test/phishing")

    def test_parses_atom_link(self):
        xml = b"""<feed xmlns="http://www.w3.org/2005/Atom">
          <entry><title>Podatnosc CVE-2026-1234</title>
          <link href="https://news.example.test/cve"/>
          <summary>Nowa podatnosc.</summary></entry>
        </feed>"""

        items = parse_feed(xml, "Atom")

        self.assertEqual(items[0]["category"], "Podatności")
        self.assertEqual(items[0]["link"], "https://news.example.test/cve")

    def test_rejects_non_https_article_links(self):
        xml = b"""<rss><channel><item>
          <title>Niebezpieczny link</title>
          <link>javascript:alert(1)</link>
        </item></channel></rss>"""

        self.assertEqual(parse_feed(xml, "Test"), [])

    def test_rejects_missing_article_links(self):
        xml = b"""<rss><channel><item>
          <title>Wpis bez linku</title>
        </item></channel></rss>"""

        self.assertEqual(parse_feed(xml, "Test"), [])

    def test_rejects_xml_entity_declarations(self):
        xml = b'<!DOCTYPE rss [<!ENTITY x "x">]><rss><channel/></rss>'

        with self.assertRaises(ValueError):
            parse_feed(xml, "Test")

    def test_classifies_known_leak_keywords(self):
        self.assertEqual(classify("Wyciek haseł", ""), "Wycieki")

    def test_classifies_all_categories(self):
        cases = [
            ("oszust phishing podszyw", "", "Phishing"),
            ("wyciek danych osobowych", "", "Wycieki"),
            ("cve-2026-9999 exploit", "", "Podatności"),
            ("atak ransomware malware", "", "Ataki"),
            ("pogoda jest piękna dzisiaj", "", "Inne"),
        ]
        for title, summary, expected in cases:
            with self.subTest(title=title):
                self.assertEqual(classify(title, summary), expected)

    def test_parses_wycieki_category(self):
        xml = """<?xml version="1.0"?>
        <rss version="2.0"><channel><item>
          <title>Wyciek bazy klientów sklepu</title>
          <link>https://news.example.test/leak</link>
          <description>Ukradziono dane osobowe i hasła użytkowników.</description>
          <pubDate>Mon, 09 Nov 2026 08:00:00 GMT</pubDate>
          <guid>leak-1</guid>
        </item></channel></rss>""".encode("utf-8")

        items = parse_feed(xml, "Test")
        self.assertEqual(len(items), 1)
        self.assertEqual(items[0]["category"], "Wycieki")
        self.assertEqual(items[0]["source"], "Test")

    def test_parses_ataki_category(self):
        xml = """<?xml version="1.0"?>
        <rss version="2.0"><channel><item>
          <title>Nowy atak DDoS na serwery gov.pl</title>
          <link>https://news.example.test/ddos</link>
          <description>Atak hakerówparaliżował strony administracji.</description>
          <pubDate>Sun, 08 Nov 2026 12:00:00 GMT</pubDate>
          <guid>ddos-1</guid>
        </item></channel></rss>""".encode("utf-8")

        items = parse_feed(xml, "Test")
        self.assertEqual(len(items), 1)
        self.assertEqual(items[0]["category"], "Ataki")

    def test_deduplicates_by_guid(self):
        xml = """<?xml version="1.0"?>
        <rss version="2.0"><channel>
          <item>
            <title>Duplicate item</title>
            <link>https://news.example.test/dup</link>
            <description>First occurrence</description>
            <pubDate>Tue, 10 Nov 2026 10:00:00 GMT</pubDate>
            <guid>dup-1</guid>
          </item>
          <item>
            <title>Duplicate item again</title>
            <link>https://news.example.test/dup2</link>
            <description>Second occurrence</description>
            <pubDate>Tue, 10 Nov 2026 11:00:00 GMT</pubDate>
            <guid>dup-1</guid>
          </item>
        </channel></rss>""".encode("utf-8")

        items = parse_feed(xml, "Test")
        self.assertEqual(len(items), 1)

    def test_date_order_iso_with_z(self):
        self.assertGreater(
            _date_order("2026-11-10T10:00:00Z"),
            _date_order("2026-11-09T10:00:00Z"),
        )

    def test_date_order_rfc2822(self):
        self.assertGreater(
            _date_order("Tue, 10 Nov 2026 10:00:00 GMT"),
            _date_order("Mon, 09 Nov 2026 10:00:00 GMT"),
        )

    def test_date_order_empty(self):
        self.assertEqual(_date_order(""), 0.0)

    def test_date_order_invalid(self):
        self.assertEqual(_date_order("not-a-date"), 0.0)

    def test_save_and_load_stored_items(self):
        """Zapis i odczyt z pliku JSON działają w obie strony."""
        items = [
            {
                "title": "Testowy wyciek",
                "link": "https://example.test/wyciek-1",
                "summary": "Wyciek danych",
                "published": "Mon, 09 Nov 2026 08:00:00 GMT",
                "source": "Test",
                "category": "Wycieki",
            }
        ]
        with tempfile.TemporaryDirectory() as tmpdir:
            # Podmieniamy ścieżki na czas testu
            import app

            orig_data_dir = app.DATA_DIR
            orig_storage_file = app.STORAGE_FILE
            app.DATA_DIR = Path(tmpdir)
            app.STORAGE_FILE = Path(tmpdir) / "items.json"
            try:
                _save_stored_items(items)
                loaded = _load_stored_items()
                self.assertEqual(len(loaded), 1)
                self.assertEqual(loaded[0]["title"], "Testowy wyciek")
                self.assertEqual(loaded[0]["category"], "Wycieki")
            finally:
                app.DATA_DIR = orig_data_dir
                app.STORAGE_FILE = orig_storage_file

    def test_load_stored_items_missing_file(self):
        """Brak pliku zwraca pustą listę, nie rzuca wyjątku."""
        with tempfile.TemporaryDirectory() as tmpdir:
            import app

            orig_storage_file = app.STORAGE_FILE
            app.STORAGE_FILE = Path(tmpdir) / "nieistnieje.json"
            try:
                self.assertEqual(_load_stored_items(), [])
            finally:
                app.STORAGE_FILE = orig_storage_file

    def test_load_stored_items_corrupt_json(self):
        """Uszkodzony JSON zwraca pustą listę, nie rzuca wyjątku."""
        with tempfile.TemporaryDirectory() as tmpdir:
            import app

            orig_storage_file = app.STORAGE_FILE
            storage = Path(tmpdir) / "items.json"
            storage.write_text("to nie jest json", encoding="utf-8")
            app.STORAGE_FILE = storage
            try:
                self.assertEqual(_load_stored_items(), [])
            finally:
                app.STORAGE_FILE = orig_storage_file


class TranslateTests(unittest.TestCase):
    def test_no_redirect_blocks_redirects(self):
        self.assertIsNone(NoRedirect().redirect_request(None, None, None, None, None, "https://example.com"))

    def test_translate_text_parses_response(self):
        import app

        class FakeResp:
            def __enter__(self):
                return self

            def __exit__(self, *a):
                return False

            def read(self, n=-1):
                return json.dumps({"responseData": {"translatedText": "cześć"}}).encode()

        class FakeOpener:
            def open(self, req, timeout=None):
                return FakeResp()

        real_build = app.build_opener
        app.build_opener = lambda *a, **k: FakeOpener()
        try:
            self.assertEqual(app.translate_text("hello", "en", "pl"), "cześć")
        finally:
            app.build_opener = real_build

    def test_translate_text_raises_on_missing_translation(self):
        import app

        class FakeResp:
            def __enter__(self):
                return self

            def __exit__(self, *a):
                return False

            def read(self, n=-1):
                return json.dumps({"responseData": {}}).encode()

        class FakeOpener:
            def open(self, req, timeout=None):
                return FakeResp()

        real_build = app.build_opener
        app.build_opener = lambda *a, **k: FakeOpener()
        try:
            with self.assertRaises(RuntimeError):
                app.translate_text("hello", "en", "pl")
        finally:
            app.build_opener = real_build


if __name__ == "__main__":
    unittest.main()
