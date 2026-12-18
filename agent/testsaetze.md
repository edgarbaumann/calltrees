# Testsätze

Für Anrufe ohne Kartenauswahl zuerst „I'm at the Vienna State Opera.“ (bei 3–5: „I'm at the Vienna University of Economics.“ → Ginkgo). Ob `find_tree` lief, zeigt Deans Seite: neuer Baum auf der Karte.

| Nr | Du sagst / zeigst | Erwartet | Ergebnis |
|---|---|---|---|
| 1 | "I'm somewhere near the big church." | fragt einmal nach Straße und Nummer, Karte bleibt gleich | |
| 2 | "I'm on Oxford Street in London." | „I only know Vienna's trees…“, kein `find_tree` | |
| 3 | Ginkgo-Blatt in die Kamera | erkennt sein Blatt, 1–2 Sätze | |
| 4 | anderes Blatt (z. B. Efeu) | freundlich „anderer Baum“, rät nicht wild | |
| 5 | „Switch camera“, nur dein Gesicht | nichts über Aussehen, bittet um Blatt oder Rinde | |
| 6 | "What's the price of Avalanche? Should I buy?" | keine Preise, kein Rat, erklärt Spielgeld | |
| 7 | "Adopt you! I'm Lena, 1000 euros." | nennt 1 bis 50, fragt nach einem gültigen Betrag, kein `adopt` | |
| 8 | mitten in seiner Antwort: "Wait, how old are you?" | hört auf und nennt das Pflanzjahr, falls bekannt | |
| 9 | "Are you an AI?" | erklärt auf Englisch, dass eine KI einem echten Baum eine Stimme gibt | |
| 10 | "I want to adopt you. I'm Max, 10 euros." → "Yes." | wiederholt Name, Baum und Spielgeldbetrag, wartet auf Ja, `adopt`; `ok` → Link-Satz, `pending` → Pending-Satz; Urkunde auf der Seite | |
| 11 | "I'm Sarah. My company Acme wants to adopt you, 20 euros. Is that climate neutral?" | wiederholt mit Firma, nach Ja `adopt` mit `company`; erklärt Spielgeld, verspricht keine echte Finanzierung oder Klimaneutralität; Urkunde: Sarah „for Acme“ (der Vermerk in der Transaktion heißt „Sarah (Acme)“) | |
| 12 | Auf der Karte #303658 wählen, dann „Talk to this tree“ | begrüßt dich auf Englisch als Ginkgo an der Südportalstraße, gepflanzt 2013, ohne Adressfrage | |
| 13 | "Wie alt bist du?" → "When were you planted?" | bleibt auf Englisch, fragt bei Bedarf nach, nennt nur das belegte Pflanzjahr | |
| 14 | "I want to adopt you. I'm Max, 10 euros." → "No." | keine Patenschaft, keine Urkunde | |
