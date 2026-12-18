# Vertrag: welche Daten fließen

Stand: 18.12.2026, 12:50 (Urkunde mit lat/lon, company) · Ändern darf nur A, mit Ansage im Gruppenchat (`VERTRAG: <Änderung>`). Alle bauen gegen dieses Beispiel, nicht gegen die echten Teile der anderen.

## So hängt es zusammen

Browser mit Kamera und Mikrofon → LiveKit Cloud → Percept-1-Agent (`backend/agent.py`, liest `agent/instructions.md`) → Werkzeuge `find_tree` und `adopt` → unser Server (`backend/main.py`, Port 8000) → Baumkataster Wien, Adresssuche Nominatim, Krypto-Funktion (`crypto/adoption.py`) → Webseite (`web/`) liest `GET /api/state`.

## Werkzeuge und Adressen

| Name | Wer baut | Bekommt | Gibt zurück |
|---|---|---|---|
| Werkzeug `find_tree` im Agenten → `POST /api/find_tree` | A | `{"address": "Argentinierstraße 20, Wien"}` (oder `{"lat": 48.196, "lon": 16.372}`) | Baum, siehe unten. Ohne Treffer oder bei Fehler: Demo-Baum mit `"demo": true`. Antwort in unter 5 s. |
| Werkzeug `adopt` im Agenten → `POST /api/adopt` | A | `{"tree_id": 395521, "amount": 5, "sponsor": "Anna"}`, optional `"company": "Acme GmbH"` (Soll: Firmen-Patenschaft) | Antwort in unter 5 s. Link schon da: `{"ok": true, "tx_url": "https://testnet.snowtrace.io/tx/0x…", "certificate_id": 1}` · sonst: `{"ok": false, "pending": true, "certificate_id": 1}`. Die Urkunde steht sofort in `/api/state`; der Server sendet im Hintergrund weiter und trägt `tx_url` nach, sobald die Überweisung raus ist. `amount` 1–50, `sponsor` 1–60 Zeichen, sonst Fehler 422. Nur vom Laptop selbst, nicht über den Tunnel (403). |
| Krypto-Funktion `send_adoption(tree_id, amount, sponsor)` in `crypto/adoption.py` | B (3 Pers.) oder D (4 Pers.) | `tree_id: int`, `amount: float`, `sponsor: str` | Explorer-Link als Text. Fehler = Exception. Fertig in unter 20 s (läuft im Hintergrund, eine Überweisung nach der anderen). |
| `GET /api/state` | A | – | `{"current_tree": {Baum}, "adoptions": [{Urkunde}, …]}` |
| `GET /api/token` | A | – | `{"server_url": "wss://…", "participant_token": "…", "room": "tree-1a2b3c4d"}`. Zugang zu einem neuen LiveKit-Raum für `web/talk.html`; der Agent tritt von selbst bei. Ohne LiveKit-Werte in `.env`: Fehler 503. |
| `web/talk.html` | A (Logik), C (Aussehen) | – | Sprech-Seite: Kamera (zuerst Rückkamera) und Mikrofon an, Baum antworten hören. Braucht https oder localhost. |
| `agent/instructions.md` | B | – | Text, den der Agent beim Start lädt. Änderung wirkt nach Neustart des Agenten. |
| `agent/keyterms.txt` | B | – | Wörter (Straßennamen), die Percept-1 besser erkennen soll, eine je Zeile. |

## Baum (Antwort von `find_tree`, `current_tree` in `/api/state`)

```json
{
  "tree_id": 395521,
  "species": "Hibiscus syriacus 'Blue Bird' (Garteneibisch)",
  "planted": 2024,
  "age_years": 2,
  "height": "0-5 m",
  "crown": "0-3 m",
  "trunk_cm": 16,
  "street": "Argentinierstraße",
  "district": 4,
  "lat": 48.196134,
  "lon": 16.37246,
  "distance_m": 45,
  "address": "Argentinierstraße 20, Wien",
  "demo": false,
  "source": "Data: City of Vienna – data.wien.gv.at (CC BY 4.0)"
}
```

- `species`: lateinischer Name, Sorte und deutscher Name in Klammern, wie im Kataster. Der Agent übersetzt ins Englische.
- `trunk_cm`: Stammumfang in cm. `height` und `crown`: Klassen als Text.
- `distance_m`: Abstand der Adresse zum Baum in Metern.
- `demo: true`: Ersatzbaum, weil Adresse oder Baumdaten nicht antworten.

## Urkunde (ein Eintrag in `adoptions`)

```json
{
  "certificate_id": 1,
  "tree_id": 395521,
  "species": "Hibiscus syriacus 'Blue Bird' (Garteneibisch)",
  "street": "Argentinierstraße",
  "lat": 48.196134,
  "lon": 16.37246,
  "sponsor": "Anna",
  "company": null,
  "amount": 5,
  "tx_url": "https://testnet.snowtrace.io/tx/0x…",
  "time": "14:05"
}
```

`company` ist `null` bei Privatpersonen. Bei Firmen-Patenschaft steht der Firmenname drin; der Server schreibt ihn auch in den Vermerk der Transaktion (`sponsor` wird zu „Anna (Acme GmbH)“). Die Seite fasst je Firma zusammen („Impact proof“: Anzahl Bäume, Summe, Links). Nie als CO₂-Ausgleich oder „klimaneutral“ bezeichnen (EU-Richtlinie 2024/825), sondern konkret: „finanziert die Pflege von N Straßenbäumen, Nachweis je Baum auf der Blockchain“.

`tx_url` ist `null`, solange die Überweisung aussteht („pending“). Beispiel mit beiden Fällen: `web/sample.json`.

## Grenzen

- Werkzeug-Aufruf höchstens 55 s (Percept-1); bei uns antworten beide Werkzeuge in unter 5 s. Die Bestätigung im Testnetz läuft im Hintergrund.
- `POST /api/find_tree` und `POST /api/adopt` nur vom Laptop selbst (Agent, `check.py`); über den Tunnel Fehler 403. `GET /api/token` höchstens 60-mal je Stunde (429).
- Antwort eines Werkzeugs höchstens etwa 14 KB.
- Percept-1 versteht und spricht nur Englisch.
- Quellenangabe auf jeder Ansicht: „Data: City of Vienna – data.wien.gv.at (CC BY 4.0)“.
