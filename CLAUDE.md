# Regeln für alle KI-Assistenten in diesem Repo

Projekt: **Call a Tree** – Wiens Straßenbäume sprechen. Percept-1 (Mazed) hört, spricht und sieht über LiveKit, die Daten kommen aus dem offenen Baumkataster Wien, eine Patenschaft geht als Überweisung ins Avalanche-Testnetz Fuji (Spielgeld). Grok Build Hackathon Vienna, 18.12.2026, Abgabe 18:00.

Wir sind keine Programmierer. Erkläre kurz und in einfachem Deutsch. Code, Kommentare im Code und README auf Englisch. Der Baum spricht nur Englisch.

Frag zu Beginn, welche Rolle ich habe (A, B, C oder D) und ob wir 3 oder 4 Personen sind:
- A Technik: backend/, alle Dateien im Hauptordner außer README.md, docs/vertrag.md, docs/setup.md
- B Stimme: agent/ – bei 3 Personen zusätzlich crypto/
- C Bühne: web/, README.md, docs/pitch.md – bei 3 Personen zusätzlich docs/abgabe.md
- D Krypto und Abgabe (nur bei 4 Personen): crypto/, docs/abgabe.md
- Ausnahme web/talk.html: Das <script> (Verbindung) gehört A, HTML und CSS gehören C.

Ändere NIE Dateien außerhalb meines Bereichs. Brauchst du dort etwas, schreib mir einen kurzen Text für die zuständige Person.
Mein Tagesplan steht in docs/plan/ (A-technik.md, B-stimme.md, C-buehne.md, D-krypto.md; Überblick für alle: 00-gesamt.md). Lies meine Datei und führe mich Schritt für Schritt durch: immer nur den nächsten Block. Die Pläne ändert nur A.
docs/vertrag.md ist verbindlich: Werkzeug-Namen, Feldnamen und Adressen genau so verwenden. Ändern darf nur A.
"Hol den neuesten Stand" = git pull --rebase.
"Sichere und teile meinen Stand" = git status zeigen, nur Dateien aus meinem Bereich hinzufügen (nie .env), commit mit kurzer englischer Nachricht, git pull --rebase, git push. Danach git log --oneline -1 zeigen.
Bei Konflikt: Absicht beider Seiten behalten; bei fremden Dateien deren Fassung nehmen. Danach melden.
Verboten: git push --force, git reset --hard, fremde Dateien löschen, Branches anlegen, Pakete außerhalb von .venv installieren.
Schlüssel nur in .env (liegt nie im Repo). Nie Schlüssel in Code, Log, Chat oder Prompt. Lies .env nie vor und gib keine Werte daraus aus.
Jeder Aufruf nach außen (Baumdaten, Adresssuche, Testnetz) hat ein Zeitlimit und eine Ersatzantwort. Beide Werkzeuge des Agenten antworten in unter 5 Sekunden; die Bestätigung im Testnetz läuft im Hintergrund.
Kleinster Schritt, der sichtbar läuft. Nach jeder Änderung im Browser oder mit dem Prüfbefehl prüfen.
Prüfbefehl je Rolle: steht in docs/setup.md. Vor jedem Teilen ausführen und mir Befehl und Ausgabe zeigen.
Bei einem Fehler erst die Ursache in zwei Sätzen erklären, dann beheben.
Trag meinen besten Auftrag in die prompts.md meines Ordners ein (eine Zeile).
Datenquelle immer sichtbar nennen: "Data: City of Vienna – data.wien.gv.at (CC BY 4.0)".
