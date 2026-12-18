# Bühnenskript (ca. 90 s)

Lukas spricht mit dem Baum, Nils bedient, Dean zeigt die Seite.

| Zeit | Wer | Sagt / tut |
|---|---|---|
| 0:00 | Dean | zeigt die Seite: "Vienna has over 230,000 city trees, all in the city's open data. Let's call one." |
| 0:06 | Nils | tippt „Start talking“ |
| 0:08 | Baum | Begrüßung |
| 0:14 | Lukas | "Hi! I'm at the Vienna University of Economics." |
| 0:17 | Baum | Wartesatz, dann etwa "I'm a ginkgo, planted in 2013, just around the corner on Südportalstraße…" |
| 0:35 | Dean | zeigt die Karte: "That's the real tree, live from the city's tree register." |
| 0:40 | Lukas | Ginkgo-Blatt vor die Kamera: "Is this one of yours?" |
| 0:43 | Baum | reagiert auf das Blatt |
| 0:55 | Lukas | "I'd like to adopt you. I'm Lukas, ten euros." |
| 0:59 | Baum | wiederholt, fragt nach. Lukas: "Yes!" |
| 1:04 | Baum | Wartesatz, dann Dank |
| 1:18 | Dean | zeigt die Urkunde: "Here's the certificate, with a public transaction on the Avalanche test network. Play money today, fully transparent." |
| 1:25 | Lukas | "Thanks, tree. Stay strong next summer!" |
| 1:28 | Dean | "Call a Tree. Vienna's trees can talk now." |

Bei `pending` sagt Dean um 1:18: "The test network is slow right now, so the link is pending, but the certificate is already here." Redet der Baum zu lang: "Sorry, tree, quick question…"

Kann (nur nach bestandenem Kern-Check): ab 0:55 Lukas: "I'm the CSR manager at Acme. We want to support 20 trees." Der Baum adoptiert sich mit `company` und verweist auf die Nachbarn; Dean zeigt den „Impact proof“ der Firma.

# Jury-Joker

1. Lukas zur Jurorin: "Pick any street in Vienna, with a house number if you know one."
2. Lukas sagt langsam ins Mikrofon: "I'm at <street> <number>, in Vienna." Nennt die Jury ein bekanntes Gebäude, lieber dessen englischen Namen sagen (wird besser erkannt). (`talk.html` hat kein Textfeld.)
3. Der Baum spricht als neuer Baum, Dean zeigt ihn auf der Karte, Lukas gibt der Jurorin das Blatt.

| Wenn … | dann … |
|---|---|
| Lukas versteht die Straße nicht | buchstabieren lassen, aufschreiben; unsicher → "Let's take a famous one nearby" → Ersatz-Straße |
| Baum versteht Lukas falsch | einmal langsam wiederholen, Nummer auf Englisch, "Vienna" dazu; dann Ersatz-Straße 1 |
| Ersatzbaum kommt (Wurzel-Satz) | "That's our honest fallback. Let's try a street full of old trees." → Ersatz-Straße |
| 15 s Stille | "Tree, please look up the tree at <Ersatz-Straße>." Weitere 15 s: Nils verbindet neu. 2. Abbruch: Dean startet das Video. |

| Ersatz-Straße | Warum | Ergebnis `find_tree` |
|---|---|---|
| Universitätsring 1 (Hauptgebäude Uni Wien) ⚠️ | Allee an der Ringstraße | Nils postet, du trägst ein |
| Rathausplatz 1 (Wiener Rathaus) ⚠️ | Rathauspark daneben | Nils postet, du trägst ein |
| Karlsplatz 13 (TU Wien) ⚠️ | Resselpark daneben | Nils postet, du trägst ein |
| Reserve: Welthandelsplatz 1 / Argentinierstraße 20 ✅ | heute geprüft, aber jung | Ginkgo 2013 / Hibiscus 2024 |
