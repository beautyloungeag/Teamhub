# HANDOFF — Beautylounge TeamHub

### 2026-12-07 (abends) — Supabase-Datenverkehr 266 % des Pro-Kontingents: Ursache behoben

- **Anlass:** Banner in der Org „beautyloungeag's Org“ (einziges Projekt: Teamhub `vdekbelklbctqwucibzn`): Egress im Zyklus 19.11.–19.12. **664 GB von 250 GB**, schon im Vorzyklus überschritten, Kulanzfrist bis **10.12.2026**, danach Fair Use (402 auf alle Anfragen), solange über Kontingent.
- **Ursache (Logs, neue Logs-API `GET /v1/projects/{ref}/analytics/endpoints/logs`, ClickHouse-SQL `from logs where source='edge_logs'`, Feld `log_attributes['response.headers.content_length']`):** ~28 GB/Tag aus Storage, davon 23 GB Wiki-Bilder, 2,5 GB Profilfotos, 1,7 GB News-Bilder. REST ist klein (141k Aufrufe/Tag, aber winzige Tabellen). Zwei Fehler zusammen: (1) `reload()` im Store läuft alle 2 Min. und bei jedem Zurückwechseln und signierte dabei **alle** Bilder neu → neues Token → neue Adresse → Gerät lädt jedes sichtbare Bild erneut (≈230 Downloads je Wiki-Titelbild am Tag). (2) Bilder lagen in Kameraauflösung (bis 6336×9504, 9,5 MB).
- **Code (Commit `eb4ad9a`, live):** `src/lib/signedUrls.ts` — signierte Adressen 24 h gültig, Wiederverwendung bis 3 h vor Ablauf, je angemeldeter Person in localStorage (`th-signed-urls-v1`), gleichzeitige Anfragen gebündelt; Client wird übergeben (Tests stubben `./lib/supabase`). Alle `createSignedUrl(s)` in Store, Chats, Artikelansicht, BenniChat, Backoffice-Wiki/News darüber (nur `admin/Tasks.tsx` Nachweisfoto nicht, selten). `shrinkImage()` in `lib/files.ts` vor jedem Upload (1600 px, Profilfotos 640 px, JPEG 0,8, PNG mit Transparenz bleibt PNG), `cacheControl` eine Woche (`UPLOAD_CACHE`) für neue Dateien mit eindeutigem Pfad. Test `tests/signed-urls.test.ts`, Suite 105/105.
- **Daten:** 283 Bilder in `media` + `profile-photos` serverseitig verkleinert (gleicher Pfad, `sips` 1600/640 px, JPEG 80, Cache-Control 604800), ~720 MB → ~75 MB; HEIC liegen jetzt als JPEG-Inhalt unter dem alten Pfad. 5 Videos mit ffmpeg auf 720p (CRF 26) halbiert; die drei Massage-Videos und die GIFs blieben (wurden nicht kleiner). Originale lokal auf der enneo-MacBook unter `~/Desktop/Projects/teamhub-media-backup-2026-12-07/` (kein Git). ⚠️ **Für 23 Bilder fehlt das Original**: ein zweiter Lauf hat deren Sicherung mit der schon verkleinerten Fassung überschrieben (Liste im Session-Protokoll, u. a. `IMG_6336.JPG`, `00_titel_lernende.jpg`, `03_hose_schuhe.jpg`, zwei News-Bilder). In der App sichtbar ist kein Unterschied (1600 px).
- **Nachanalyse am selben Abend (zweiter Commit):** (1) Die App hatte **keinen Update-Mechanismus**: eine installierte App im Hintergrund oder ein dauerhaft offener Tab blieb auf der alten Fassung. Zwei dauerhaft offene Geräte (User-Agent «Macintosh», also Mac oder iPad) machten allein 11 GB/Tag und hätten den Fix nie geladen. (2) Supabase beantwortet signierte Adressen privater Buckets immer mit `cache-control: private, no-cache` (auch bei `max-age` am Objekt), also bestenfalls 304 bei gleicher Adresse, voller Download bei neuem Token. Deshalb: **Bildspeicher im Service Worker** (`public/sw.js`, Cache `teamhub-media-v1`): `<img>`-Abrufe auf `*.supabase.co/storage/v1/object/sign/…` werden nach Pfad ohne Token gespeichert (höchstens 400 Bilder, 8 MB je Bild, 30 Tage), Fehlerantworten nie, Videos/Range/eigene fetch-Aufrufe unberührt; geleert bei Abmeldung (`media-clear` aus `main.tsx`) und Personenwechsel. Wirkt auch für alte Fassungen, sobald deren Browser den neuen Worker holt (spätestens nach 24 h). Im Browser belegt: Bild lädt beim zweiten Mal mit absichtlich kaputtem Token (direkter Abruf: 400). **Nicht auf iPhone/Safari geprüft.** (3) `src/lib/app-update.ts`: prüft beim Zurückkommen und alle 15 Min. die Startdatei in `index.html`, lädt nur in ruhigem Moment neu (≥5 Min. weg, oder Dauerbildschirm 1 h alt und 5 Min. unbedient; nie mit Ungespeichertem oder angefangenem Text). Tests `tests/sw-media.test.ts`, `tests/app-update.test.ts`, Suite 113/113. (4) Gemessen und **nicht** angefasst: Datenabfragen ~0,3 GB/Tag (größte: Wiki-Liste 36 KB gz × 674, `quiz_attempts` 40 KB gz × 762, eine Edge Function holt 154×/Tag `wiki_articles?select=id,i18n,…` mit 383 KB gz), Videos 0,66 GB/Tag (Range-Abrufe, nicht im Worker gespeichert).
- **Offen:** Der laufende Zyklus ist mit 664 GB nicht mehr unter 250 GB zu bringen. Ohne „Disable spend cap“ greift ab 10.12. bis zum Zyklusbeginn 19.12. die Sperre (402). Überverbrauch kostet 0,09 $/GB (≈414 GB ≈ 37 $ bis jetzt). Entscheidung liegt bei Aleksa/Beautylounge. KI-Bilder aus `newsdraft`/`assistant` werden serverseitig noch unverkleinert (PNG ~1,5 MB) abgelegt.

### 2026-12-07 — Renées Mail vom 02.12. («Termin und Info Ella»): elf Wünsche zum TeamHub

- **Anlass:** Renées Liste vor dem Termin am 07.12. (11 Punkte). Alles umgesetzt, Migration `20261207100000_renee_wuensche.sql` live, Functions `notify`, `phorest`, `newsdraft`, `assistant` neu ausgerollt.
- **1/2 Jarvis schreibt Artikel statt zu kopieren, liest lange Texte ganz:** Nachricht war bei 4'000 Zeichen abgeschnitten (`assistant/index.ts`), jetzt Leitung/Büro 60'000, Mitarbeiterinnen 8'000; `read_article` 60'000 und Werkzeugergebnis dafür 64'000 statt 14'000; Verlauf im Rückfall 12'000. Neue Redaktionsregeln im `SYSTEM_NOTE` (gliedern, Folie = «## », Kernsatz für den Balken, ~60 Wörter je Folie, verdichten, Bildorte vorschlagen, nur Fakten der Vorlage). Getestet mit 8'800 Zeichen und Prüfwort im letzten Satz: Karte mit 5 Abschnitten, Prüfwort drin (Testchat danach per ID gelöscht). Achtung: ohne `chat_id` legt Jarvis keine Karte an (`nur_im_chat`), in der App gibt es immer einen Chat.
- **3 Mitteilungen ein/aus + Pause:** Profil → Mitteilungen ist jetzt ein Schalter (aus = Abo löschen, wie vorher «Ausschalten», nur sichtbar). Neu: Pausieren bis Datum (Morgen, 1/2 Wochen, freies Datum, höchstens 120 Tage), `employees.push_paused_until`, RPC `update_my_push_pause`; `notify` (`send`) und `chat-push.ts` stellen dann nichts zu. Nicht auf echtem Handy geprüft (im Browser zeigt die Karte «zuerst über den Home-Bildschirm öffnen»).
- **4 Mitarbeiterinnen sehen nur das eigene Studio:** Team-Liste in der App (eigene Studios + Büro), Kundentermine (`Calendar.tsx` + Server `phorest` branch_day), Schichten von Kolleginnen (`staff_week`) nur bei gemeinsamem Studio, Ideen/Learning nur eigenes Studio oder «alle Studios» (`tickets_read`). Bewusst nicht eingeschränkt: Namen in Chats/Kommentaren (`employees_read`), firmenweite News und Schulungen, Aushilfe-Anfragen. Kehrt Aleksas Entscheidung vom 20.10. («Kundentermine aller Studios für alle») auf Renées Wunsch um.
- **5 «Als News»:** Knopf im Wissen-Editor und auf der Schulungsseite; `newsdraft` Aktion `from` (article_id | event_id, liest mit den Rechten der Person, Titelbild wird nach `media/news/` kopiert, bei Artikeln nur Sichtbarkeit «Alle»). News speichern `news.article_id` / `news.event_id`, die App zeigt «Zum Artikel» / «Zur Schulung». `Compose` aus `admin/News.tsx` ist exportiert (`seed`).
- **6 Kommentare überall:** Tabelle `content_comments` (news | wiki | event), Lesen/Schreiben nur wer den Inhalt sieht (`can_see_content`, security invoker), Name/Zeit/Person setzt der Trigger, löschen Verfasserin oder Büro. Komponente `src/ContentComments.tsx` unter News und am Artikelende (nicht in der Vorschau). Mitteilung an Verfasserin des Inhalts + Mitschreibende (`notify`). Termine haben die Tabelle schon, die Oberfläche noch nicht.
- **7/9 Zuweisen in der App, Zugewiesenes auf der Startseite + Alert:** `tickets.assignee_id` (Trigger setzt ihn aus dem Namen, nur bei eindeutigem aktiven Namen; Bestand nachgezogen 4/4). Zuständige Person sieht die Meldung auch aus fremdem Studio und darf nur den Stand ändern (`tickets_update_assignee` + Wächter `guard_ticket_assignee_write`). App: `TicketManage` in der Meldung (Büro alles, Leitung eigenes Studio), «Dir zugewiesen» auf Heute; Backoffice: «Mir zugewiesen» unter den Kacheln, Zuweisen an alle Personen. `notify` schickt bei Zuweisung «Dir zugewiesen» (nicht bei Selbstzuweisung). `assign`/`setStatus` im Store werfen jetzt bei Fehlern.
- **8 Pflicht mit Lesebestätigung als Standard:** News-Editor startet mit Pflicht an, Jarvis `vorschlag_news` ebenso (`pflicht !== false`). Lektionen waren schon immer Pflicht; Schulungstermine haben Anmeldung statt Lesebestätigung.
- **10 Geburtstags-News:** `employees.birthday` (Jahr immer 2000, nur Tag/Monat), selbst in der App (Profil, RPC `update_my_birthday`) oder durch Büro/Leitung (Team → Person). `notify` legt ab 7 Uhr Zürich «Happy Birthday, …!» für alle an (Profilfoto nach `media/news/` kopiert, `news.birthday_of`, Unique-Index `news_birthday_once`), darunter «Gratulieren» = Kommentare. Nur wer einen Geburtstag eingetragen hat; aktuell niemand.
- **11 Team-Listen:** `team_lists` + `team_list_entries`, Stempel (Person, Datum, Uhrzeit, erledigt von) setzt der Trigger `team_list_stamp`, Rechte über `in_team_branch` (Studio, Vertretung, Büro). App: Aufgaben → dritter Reiter «Team-Listen»; Backoffice: Aufgaben → «Team-Listen». Komponente `src/TeamLists.tsx`.
- **Geprüft:** Rechte in zurückgerollten Transaktionen als echte Mitarbeiterin aus Basel 1 (Ideen nur Basel 1, Kommentar auf unsichtbare News abgelehnt, gefälschter Autor wird überschrieben, Liste in fremdem Studio abgelehnt, Stempel vom Server, fremde Idee nicht änderbar, als Zuständige Stand ja / Titel nein, Geburtstag + Pause per RPC). Oberfläche lokal gegen die echte Datenbank als Büro (Kommentare unter News, Team-Listen anlegen/eintragen/abhaken, Profil mit Geburtstag, drei Reiter, Zuweisen-Feld in der Meldung), «Als News» aus Artikel und Schulung per Function. Alle Testdaten per ID gelöscht. `npm test` 101/101, Build grün.
- **Nach dem Termin 07.12. 10:00 zugesagt (offen):** (1) Supabase-Meldung der Org «beautyloungeag» prüfen und Matteo per Mail antworten (Pro-Plan ist gebucht, Matteo bekommt trotzdem Überschreitungs-Mails, «letzter Abrechnungszeitraum drüber»; Ursache nicht untersucht, früherer Verdacht: Polling im Frontend, ~50'000 REST-Abfragen/Tag); (2) TeamHub-Plugin (MCP) für Claude und ChatGPT bis Ende der Woche, Matteo schreibt Wissensartikel lieber in Claude als mit Jarvis (Jarvis machte Folien mit Fotos ohne Text, übernahm nur die Hälfte); (3) Update-Mail an Matteo/Renée zu allen umgesetzten Punkten.
- **Nicht geprüft:** echte Push-Mitteilungen (Zuweisung, Kommentar, Geburtstag, Pause) auf einem Handy; Ansicht als Mitarbeiterin in der Oberfläche (Testkonten Mitarbeiterin/Filialleitung gibt es nicht mehr, nur Datenbank-Rechte geprüft); Kommentar wirklich abgeschickt (hätte nachts eine Mitteilung an die Verfasserin ausgelöst).

### 2026-11-25 — Paket nach dem Go-Live: Kommentare mit Anhängen, News auf «Heute», Büro-Gruppen, Jarvis

- **Anlass:** Wünsche des Büros vom 19.–24.11. nach dem Start in allen Filialen. Befund vorab: nur 10 von 52 Konten hatten Mitteilungen eingeschaltet, das erklärt die meisten «Alert»-Wünsche.
- **Meldungen & Ideen:** Kommentare tragen bis sechs Anhänge (Foto, Video, PDF, beliebige Datei, je 50 MB; `ticket_comments.attachments`, Dateien in `ticket-photos/<eigene id>/c-<kommentar>-<n>.<endung>`). HEIC wird im Browser zu JPEG, wo er es lesen kann, sonst bleibt die Datei und erscheint als Datei zum Öffnen (`src/lib/files.ts`). Ein Kommentar löst jetzt eine Mitteilung aus: an meldende, zuständige und mitschreibende Personen, nie an die Schreiberin (`notify`, `ticket_comments.notified_at`). Der Wächter `guard_comment_attachments` lässt nur Pfade aus dem eigenen Ordner mit der ID des Kommentars zu, sonst liesse sich über einen Kommentar Leserecht auf fremde Dateien holen.
- **App «Heute»:** ungelesene News stehen direkt unter dem Begrüssungsbild (Pflicht zuerst, höchstens zwei, Rest über «Alle n ungelesenen News»). «Gelesen» nimmt eine News von der Startseite (`open_news`), Pflicht-News nur über Öffnen und Bestätigen. Der Streifen «Neu für dich» zeigt nur noch Wissen und Schulungen. Neue Karte «Mitteilungen einschalten», solange Push auf dem Gerät möglich, aber aus ist («Später» = 7 Tage).
- **Wissen:** Thema einem Bereich zuordnen schlug fehl, sobald das Thema noch kein eigenes Emoji hatte (Upsert ohne Pflichtspalte `emoji`, Postgres 23502). Behoben; der Assistent kann es jetzt auch (`vorschlag_thema` mit `aktion: bereich`, nur ungeschützte Bereiche). «Duplizieren» legt eine Kopie als Entwurf an, jede Datei wird kopiert (sonst stören sich Original und Kopie beim Verschieben). «Erzeugen» beim Titelbild: `newsdraft` Aktion `cover` (Bildidee aus Titel, Kurzfassung, Textanfang; Ablage `wiki/<sichtbarkeit>/`). Dateien lassen sich überall auf den Artikel ziehen, nicht nur in den Text (ausserhalb landen sie am Textende; aufs Titelbild-Feld gezogen werden sie Titelbild).
- **Team:** Büro setzt oder entfernt das Profilbild einer Person (Team → Person → Kamera am Bild). Datei liegt im Ordner der hochladenden Person, Verweis am Profil.
- **Aushilfe:** Skill-Filter mit Mehrfachauswahl, gezeigt wird, wer alle gewählten Skills hat.
- **Chats:** Büro legt benannte Gruppen an («Neue Gruppe», ganze Studios per Chip), verwaltet Name und Mitglieder und löscht sie (`chat_rooms.office`, `start_chat` erweitert, `update_office_group`, `delete_office_group`). Einzelchats und eigene Gruppen der Mitarbeiterinnen bleiben am Schalter `chat_private` (aus).
- **Jarvis:** Im Backoffice heisst der Assistent Jarvis (Navigation, Chat, Knöpfe im Wissen und bei News; Server: `surface: 'backoffice'`), in der App bleibt er Marc.
- **Geprüft (lokale Vorschau gegen die echte Datenbank, als Büro und als Test-Mitarbeiterin):** Kommentar mit PNG, PDF und HEIC gesendet und als meldende Person gelesen; Thema «Organisation» dem Bereich zugeordnet (bleibt so, war der gemeldete Fall); Artikel dupliziert, Titelbild erzeugt, Bild per Drop eingefügt; Gruppe angelegt, Nachricht gesendet, als Mitglied gesehen; Profilbild gesetzt; Skill-Filter. Alle Testdaten per ID gelöscht. 101 Tests grün.
- **Nicht geprüft:** Ankunft der Mitteilung auf einem echten Handy (der Lauf setzt `notified_at`, das Testkonto hat kein Abo auf diesem Gerät), HEIC-Umwandlung in Safari, Upload grosser Videos über Mobilfunk.
- **Functions:** `notify` v17, `assistant` v54, `newsdraft` v6. Migrationen `20261125100000_kommentar_anhaenge.sql`, `20261125110000_buero_gruppen.sql` sind live. Hinweis: Die Supabase-CLI verlangt für Deploys auf Produktion inzwischen `--yes`.
- **Supabase «Disk IO Budget» (Warnung 23.11.):** `cron.job_run_details` wurde nie aufgeräumt (rund 156'000 Zeilen seit 28.09., 80 von 105 MB der Datenbank; zwei Jobs laufen jede Minute). Neuer Job `teamhub-cron-log-cleanup` (täglich 03:45, löscht alles über drei Tage), Altbestand einmalig gelöscht (`20261125120000_cron_protokoll_aufraeumen.sql`). Dass dies die Ursache der Warnung war, ist nicht belegt; in der Auswertung der Datenbank war es der grösste Schreiber. Der Platz wird wiederverwendet, die Datei schrumpft erst mit `VACUUM FULL`.
- **Lernen → Lektionen:** Das Büro ordnet Lektionen mit Pfeilen nach oben/unten (tauscht die `sort`-Werte der Nachbarn). Nachgezogen bei der Gegenprüfung, weil die Reihenfolge fürs Onboarding gewünscht war und sich nicht ändern liess.
- **Gegenprüfung über die Schnittstelle mit Testkonten:** Mitarbeiterin kann keine Gruppe anlegen, ändern oder löschen, sieht eine Gruppe nach dem Entfernen nicht mehr, kann keinen Kommentar mit fremdem Dateipfad oder ohne Inhalt speichern und keine Lektion ändern. Assistent nennt sich im Backoffice Jarvis, in der App Marc; `vorschlag_thema` mit `aktion: bereich` liefert die Karte, geschützte Bereiche lehnt er ab. Performance liefert echte Zahlen für Studio und Person, Mitarbeiterinnen bekommen für ein Studio 403.
- **Anleitung für Mitarbeiterinnen:** Wissensartikel «TeamHub einrichten: App aufs Handy und Mitteilungen einschalten» liegt als Entwurf im Thema Organisation. Veröffentlichen entscheidet das Büro.
- **Offen:** Videoanleitung für Mitarbeiterinnen, Claude-Plugin (MCP) und Architekturübersicht zur Abnahme.

### 2026-11-19 — Marc erzeugt Bilder für Wissensartikel

- **Anlass:** Renée (13.11.) braucht je Artikel 10–15 Bilder; zugesagt bis Ende Woche.
- **Gebaut:** Werkzeug `bild_erzeugen` im Backoffice-Copiloten (`assistant/actions.ts`, nur Büro, höchstens 12 je Antwort). OpenAI `images/generations` mit Beautylounges `OPENAI_API_KEY`, Modell `IMAGE_MODEL` (Standard `gpt-image-2.5-sunburst`), JPEG, Qualität medium (~140 KB je Bild, wegen Egress). Das Bild landet sofort in `media/wiki/alle/…-ki-….jpg` und zählt wie ein angehängtes Foto (`[[foto N]]`, `bild_nr`). Die Vorschlagskarte zeigt Vorschaubilder (`previews`, `ActionPreviews` in `BenniChat.tsx`, Tipp vergrössert). Beim Ausführen wird das Bild nur in den Ordner der Sichtbarkeit verschoben, nicht neu hochgeladen.
- **Geprüft:** Function v53 live; echter Lauf als info@aleksa.ai (Büro): zwei Bilder + Artikelentwurf-Karte in 24 s (Modell Schnell). Testkarte verworfen, Chat und Bilder per ID gelöscht.
- **Grenzen:** Verworfene Karten lassen ihre erzeugten Bilder in `media/wiki/alle` liegen (kein Aufräumlauf). Free-Plan = 150 s Laufzeit je Antwort; viele Bilder plus „Gründlich“ kann daran stossen.

### 2026-11-09 — Wissen-Editor: Folienwechsel sprang zurück, Fehlalarm „Ungespeicherte Änderungen“

- **Anlass:** Matteos Mail vom 02.11. (wegen Zustellproblem cyon → M365 erst am 04.11. über renbaum5@gmail.com nachgeschickt) mit Video `Folienwechsel_Wissen-Editor_2026-11-02.mp4`: Klick auf eine Folie, der Text gleitet zur Stelle und springt sofort zurück.
- **Ursache 1 (belegt per Scroll-Protokoll im Browser):** `installMobileViewport` misst nach jedem Fokuswechsel bei 0/250/700 ms nach (`settle`, seit `e5e0282` vom 02.11.) und holt dabei das fokussierte Feld per `scrollInPane` in Sicht. Beim Wissen-Editor ist das Feld der ganze Editor, also scrollte `main` zurück an dessen Anfang und brach das weiche Scrollen von `revealSlide` ab. **Behoben:** am Computer (`DESKTOP_MEDIA`) wird gar nicht mehr nachgescrollt (keine Bildschirmtastatur), und bei `contenteditable` zählt die Cursor-Zeile statt des ganzen Felds (`caretRect`). Test in `tests/mobile-viewport.test.ts`.
- **Ursache 2:** Ein Klick in den Text setzte „Ungespeicherte Änderungen“, weil der Editor eine Checkliste als `{t, items, check}` zurückgibt, gespeichert ist `{t, check, items}`; `sigOf` verglich den JSON-Text. Jetzt mit sortierten Schlüsseln.
- **Geprüft** lokal als Büro (info@aleksa.ai) am Artikel „Lashlifting – Schritt für Schritt“: Folie nach unten und nach oben, Scrollweg ohne einen Schritt in Gegenrichtung, Ziel bleibt stehen; Öffnen und Klick in den Text lassen „Gespeichert“ stehen; Tippen eines Zeichens meldet weiter „Ungespeicherte Änderungen“ (danach rückgängig, nichts gespeichert). `npm test` 96/96.
- **Sonst aus der Woche 02.–08.11.:** Timebutler-Firmenschlüssel ist eingetragen (02.11.), Abgleich läuft, 50 von 97 Timebutler-Nutzern zugeordnet. Google-Freigabe der Business Profile API für Beautylounges Projekt `320359015615` kam am 30.10.; Matteo will Aleksa ins Cloud-Projekt „Beautylounge Bewertungen“ einladen und fragt, mit welchem Google-Konto. Renée testet ab KW 46 (neue Filiale hatte Vorrang). Telefonbots: von Aleksa am 28.10. bewusst entfernt, kommen später auf Feleo.
- **Antworten verschickt:** laut Gesendet-Ordner von info@ (geprüft 10.11.) an Matteo „Re: Update zu deinen Mails …“ und an Renée zwei Fassungen („Aktueller Stand“ + „Re: Aktueller Stand“) — nicht erneut senden. Zugesagt: Google-Bewertungen über Ella diese Woche (Bau in `aleksa-ai-app`, siehe dortiges HANDOFF 2026-11-09). Matteo wurde um Einladung von `info@aleksa.ai` ins Projekt „Beautylounge Bewertungen“, das verwaltende Google-Konto, die Studios und den Umgang mit kritischen Bewertungen gebeten.

### 2026-11-02 — Matteos Mails vom 29./30.10. komplett umgesetzt und durchgeklickt

- **Anlass:** Matteo schickte am 29. und 30.10. mehrere Mails mit Bildschirmfotos (Wissen-Editor, Quiz, Folien, Timebutler, Google-Bewertungen über Ella). Commits `e5e0282`, `66dd668`, `22c9968`, Migration `20261102100000_matteo_paket_2.sql` (live), Functions `quiz`, `assistant`, `timebutler` neu ausgerollt.
- **Wissen-Editor in Folien-Ansicht:** links die Folien so, wie die App sie baut (Titel, Satz im Balken, Foto, Inhalt als Kürzel; verschieben, löschen mit Bestätigung in der Karte, „Neue Folie“), rechts die Handy-Vorschau (`/?vorschau=1` im iframe), die zur angeklickten bzw. bearbeiteten Folie springt. Code `src/admin/SlideOutline.tsx`, Folien gemeinsam über `slidesOf()` in `src/lib/wiki-slides.ts`. Überschriften im Editor tragen „Neue Folie“.
- **Titelbild als eigenes Feld** (`wiki_articles.cover_path`): Titelfolie, Startseite „Neu für dich“ und Listen lesen dasselbe Feld. Altes „Foto ganz oben“ wird beim Öffnen ins Feld übernommen.
- **Quiz mit Fragenpool:** `quizzes.draw_count` („Pro Durchgang: n von N zufällig“, mindestens 3, höchstens 10 je Durchgang). Die Function `quiz` zieht je Durchgang (`action: draw`, Tabelle `quiz_draws`, nur service_role), mischt Fragen und Antworten, gewertet werden nur die gezogenen Fragen, eine Ziehung gilt für genau einen Versuch (sonst `draw_invalid`). Lösungen verlassen den Server nie. Im Backoffice unter Lernen › Quiz lässt sich jede Zeile aufklappen (letzter Versuch, Frage für Frage richtig/falsch). Knopf „Quiz anlegen/bearbeiten“ direkt im Artikel.
- **Weitere Punkte:** Themen behalten Gross-/Kleinschreibung (`wiki_categories.name`), Umbenennen mit Bestätigung in der Seite statt Browser-Dialog, Link und YouTube-Link im Editor als Eingabefeld, Liste als „Checkliste“ (`ul` mit `check: true`, in der App mit Häkchen), Folien rasten beim Wischen sicher ein, „Zum Anfang“ neben dem Zähler, untere Leiste bleibt unten (`mobile-viewport.ts`).
- **Zeit & Ferien:** „Krank melden“ neben „Ferien beantragen“, geht als Abwesenheit mit der Krankheits-Art aus Timebutler direkt dorthin (heute vorbelegt, Halbtage wenn erlaubt, Hinweis bei Arztzeugnis-Pflicht). Bietet Timebutler der Person keine Krankheits-Art an, sagt die App das und verweist an die Filialleitung. **Stundensaldo:** die API v2 (persönliche Konten, die wir nutzen) hat keinen Saldo-Endpunkt, aber die **API v1 mit Firmen-Token** hat ihn: `POST https://app.timebutler.com/api/v1/worktimeaccountbalance` (`auth`, `date`, optional `minutes=true`) liefert für alle Nutzer das „Überstundenguthaben zum Stichtag“ als CSV, höchstens 12 Abrufe je Kalendertag; dazu `worktimeaccountinperiod` und `overtimeaccountbalance`. Doku öffentlich unter `https://app.timebutler.com/do?ha=api&ac=10&lang=de`. Braucht den v1-Token „für die anderen Endpunkte“ (nicht Personalakte/Gehalt), den ein Timebutler-Admin unter Einstellungen › Mein Konto › API-Tokens › Legacy-Token (API v1) einschaltet.
  - **Gebaut 02.11., wartet nur auf den Token:** Function `timebutler` Aktion `balance_sync` (nur mit `x-notify-secret`), Cron `teamhub-timebutler-saldo` um 05/11/17 UTC, Tabelle `timebutler_balances` (Migration `20261102140000`, nur service_role), Lesen der CSV in `supabase/functions/timebutler/balance.ts` (Tests `tests/timebutler-balance.test.ts`). Zuordnung über die E-Mail (TeamHub-Mail oder die beim Verbinden benutzte) → `users` → userid. Die App zeigt den eigenen Saldo unter „Diese Woche“ (`overview` liefert `balance`). Höchstens 10 Abrufe je Tag (`app_settings.timebutler_balance_sync` zählt mit, Timebutler erlaubt 12).
  - **Schlüssel trägt das Büro selbst ein (seit 02.11. abends):** Einstellungen → Allgemein → „Timebutler: Stundensaldo“. Die Function (`company_set`, nur Büro) prüft ihn gegen `users` (kostet keinen der 12 Saldo-Abrufe), legt ihn verschlüsselt in `timebutler_company` ab (Migration `20261102160000`) und holt sofort den ersten Saldo. Ein `tb_…`-Schlüssel bekommt den Hinweis, dass das der v2-Token ist. Dazu „Jetzt abgleichen“ und „Entfernen“ (löscht auch alle Salden). Das Secret `TIMEBUTLER_V1_TOKEN` gilt nur noch als Rückfall. Getestet mit zwei erfundenen Schlüsseln (beide Fehlermeldungen); der Erfolgsfall ist ungetestet, weil der echte v1-Schlüssel fehlt. Nach dem ersten echten Abgleich in `app_settings.timebutler_balance_sync` die Spaltennamen (`header`) und `matched` ansehen. Der am 02.11. von Aleksa geschickte Schlüssel war der vorhandene v2-Token (`TIMEBUTLER_API_KEY`), v1 antwortet darauf 401. Die Saldo-Spalte wird über den Namen „Überstundenguthaben zum …“/„Overtime balance as of …“ gefunden, sonst die letzte Spalte; mit dem echten Kopf einmal gegenprüfen.
- **Beim Durchklicken gefunden und behoben:** (1) Ein Klick auf eine Folie oder in den Text setzte „Ungespeicherte Änderungen“, weil der Editor beim ersten Klick eine leere Schlusszeile anhängt — jetzt zählt nur echter Inhalt (`sigOf`). (2) Der Text sprang nicht zur Folie, weil der Fokus des Editors danach an den Textanfang scrollte — Absatz wird jetzt nach dem Fokus in die Mitte geholt. (3) Beim Verschieben blieb die Markierung an der alten Position und eine leere Zeile wanderte mit. (4) Ein Quiz an einem Entwurf oder Filialleitungs-Artikel zählte im Lernfortschritt bei allen mit („0 von 2“ statt „0 von 1“), jetzt nur, wenn die Person den Artikel sieht. (5) „Krank melden“ und „+ Ferien“ brachen im Kopf von „Meine Anträge“ am iPhone um.
- **Getestet** mit info@aleksa.ai (Editor, Quiz-Ziehung über die Function) und info+mitarbeiterin@aleksa.ai (echtes Quiz „Haut, Lymphe und Gewebe“ in der App, Wischen, Zum Anfang, Titelbild auf der Startseite). Krank-melden-Formular im lokalen Beispielmodus (`th-demo`), weil kein Testkonto mit Timebutler verbunden ist und fremde Tokens tabu sind. Testartikel, Testquiz, Versuche, Ziehungen und der Gelesen-Eintrag danach per ID gelöscht.
- **Offen:**
  - Update-Mail an Matteo (Renée in CC) liegt bei Aleksa zum Versand. Sie bittet Matteo, den Legacy-Token (API v1) selbst unter Einstellungen › Allgemein einzutragen. Danach einmal `app_settings.timebutler_balance_sync` (`header`, `matched`) prüfen.
  - Google-Bewertungen über Ella (OpenPenguin-Plattform) warten auf Googles Freigabe der Business Profile API für Beautylounges Cloud-Projekt (beantragt um den 29.10., laut Google 7–10 Werktage). Danach lädt Beautylounge Aleksa ins Projekt ein, der Kanal wird gebaut, sie klicken die Einwilligung. Regeln und zehn Testbewertungen: Matteos Mail vom 29.10. 11:00. Aufwand/Preis hat Aleksa noch nicht beantwortet.
  - Sarahs Zugangsmail versendet Aleksa noch.

### 2026-10-28 spät — Matteos Liste nochmal live geprüft, Handy und Computer

- **Anlass:** Aleksa wollte vor der Antwort an Matteo sicher sein, dass jeder seiner Punkte live auf Handy und Computer greift. Sein PDF zeigt nur die Mitarbeiter-App am Handy.
- **Geprüft auf teamhub.beautylounge.ch mit echten Klicks:**
  - Mitarbeiterin bei 375 und 1280 px: Startseite (Frag Marc, kein Chat-Teil), Wissen (Aufbau nach Entwurf, Suche „Pediküre“ findet 8 Pedicure-Artikel, letzte Folie mit „Ende“ und abgesetztem „Alles gelesen?“), Chats (Kacheln, Kürzel, Foto-Knopf), Aufgaben (Erinnerung, Weitergeben, Reaktion beim Erledigen mit eigenem Test-To-do, danach per ID gelöscht), Melden & Ideen (Verlauf je Art).
  - Büro bei 1280 px: Chats im Menü, Wissen (Tabelle, Mehrfachauswahl, Bereiche anlegen, Bereich Filialleitung), Meldungen (Suche, Filter, Sortierung, Offen seit, Vertraulich), Aufgabe zuweisen (Studios, Personen, Rollen), Performance (Alle Studios, Zeitraum), Team (Lehrling/Praktikantin, Stellvertretung).
- **Behoben:**
  - Folien: Wer schneller als etwa einmal pro Sekunde auf den Pfeil tippte, verlor Tipps. `onScroll` setzte die Folie während des Gleitens auf die Zwischenposition zurück (19 Tipps = 3 Folien). Jetzt merkt sich `go()` das Ziel (`aim`, 900 ms), Wischen per Finger, Maus oder Rad hebt es auf.
  - Wissen-Kopf: „Wissen teilen“ rutschte bei 375 px unter den Titel (`.mobile-page-title` Basis 180 → 140 px, nur Wissen hat dort einen Knopf).
  - Chats: „Dein Assistent“ in der Marc-Kachel war abgeschnitten, bricht jetzt um.

### 2026-10-28 abends — Backoffice auf jedem Gerät (Aleksa: „Büro und Filialleitung sollen überall dieselben Funktionen haben“)

- **Vorher:** Das Backoffice gab es nur auf Geräten mit Maus und mindestens 768 px Breite. Am Handy und auf dem iPad bekamen Büro und Filialleitung nur die Mitarbeiter-App. Ihre Rechte hatten sie dort zwar (RLS, Marc-Werkzeuge hängen an der Rolle), verwalten konnten sie aber nur über Marc.
- **Start (`App.tsx`):** Computer und Tablet (`TABLET_MEDIA` = mindestens 700 px breit und 600 px hoch, ein gedrehtes Handy bleibt draussen) starten im Backoffice, das Handy in der App. Im App-Menü steht für Büro und Filialleitung ganz oben „Verwaltung“, dazu in der Desktop-Seitenleiste. Am Handy wird das Backoffice erst beim ersten Öffnen geladen (`OfficeMount`, spart Phorest-Abfragen beim App-Start).
- **Rahmen unter 900 px (`Backoffice.tsx`, `lib/compact.ts`):**
  - Kopfzeile mit Menüknopf, Seitentitel und „App“. Die Seitenleiste klappt als Menü auf (`SideNav drawer`).
  - Weniger Rand. Jede Seite beginnt oben.
  - Fenster (`Modal`) stehen über der Tastatur (`.office-modal` nutzt `--app-height`/`--app-top`).
- **Tabellen als Listen:** Unter 900 px wird jede `table.tbl` zu Karten. Der erste Wert steht voll, die übrigen zweispaltig mit Spaltennamen darüber. `labelTables` schreibt die Spaltenköpfe per MutationObserver als `data-label` in die Zellen. Tabellen mit Datum vorne tragen `tbl-lead`: das Datum steht links, der Rest daneben (Termine, Aushilfe-Anfragen).
- **Seiten angepasst:**
  - Übersicht: Kacheln zweispaltig, ohne Ring.
  - Meldungen: Status oben, Filter in Zweierreihen.
  - Team: Filter, Personenkopf mit Name ändern, Performance-Block.
  - Termine, News (Bildzeile).
  - Schalter (`Seg`) scrollen seitlich statt aus der Seite zu laufen. Abschnittsköpfe brechen um.
- **Am Handy vorerst Computer-Seiten:** Wissen, Performance und Einstellungen zeigen zuerst einen Hinweis (`OnComputer` in `kit.tsx`) mit „Trotzdem öffnen“, bei Wissen dazu „Frag Marc“.
- **Geprüft:**
  - Mit echten Tipps am Handy (375 px) als Büro: Übersicht, Menü, Meldungen samt Status ändern und zurück an der Testmeldung, Aufgaben samt Zuweisen-Fenster (nur geöffnet), Team mit Personenseite und Stellvertretung, News samt Neu-Fenster (nur geöffnet), Termine, Aushilfe, Chats samt Raum (nichts gesendet), Wissen-Hinweis und „Trotzdem öffnen“.
  - Als Test-Filialleitung am Handy: Menü ohne Wissen, Team nur Basel 1.
  - Tablet 768 startet im Backoffice. Desktop 1280 ist unverändert.
  - `npm test` 89/89.
  - Echtes iPad und iPhone mit Tastatur sind noch nicht getestet.

### 2026-10-28 — Renées Mail „Div“ (27.10.) und Matteos „TeamHub Updates“ (28.10.) komplett umgesetzt

- **Anlass:** Renée (27.10. 08:47) wollte eine Startseite zum Wischen, keinen Chat-Balken auf der Startseite und das Onboarding im Menü. Matteo (28.10., Renée in CC, sie hat alles freigegeben) schickte eine Liste mit 8 Punkten und einem PDF-Entwurf für Wissen und Chats. Umgesetzt ist alles, ausser der Antwort an Matteo, die Aleksa selbst schickt.
- **Datenbank:** Migration `20261028120000_matteo_paket.sql`, live angewendet. Sie bringt `employees.staff_kind` (lehrling/praktikantin), `employees.deputy_id` und `employee_absences` mit `my_covered()`/`covered_branches()`. Die Aufgaben-Regeln lassen jetzt Ersatzpersonen zu. Dazu kommen `todos.group_id/remind_at/reminded_at/handed_from_name`, die RPC `todo_handover`, `wiki_areas` (Bereiche, mit `access_level`), `wiki_categories.area_key`, `wiki_articles.review_due`, `events.image_path` und der Bucket `chat-photos` mit Rechten je Raum.
- **Functions deployt:**
  - `notify`: Erinnerungen zu Aufgaben, Mitteilung an die Ersatzperson zu Beginn einer Abwesenheit, Hinweise zu überfälligen Checklisten auch an die Vertretung, „weitergegeben von“.
  - `privacy-retention`: räumt auch Chat-Fotos auf.
  - `phorest`: `performance` mit `branch: 'all'`. Das Büro sieht alle Studios, eine Filialleitung ihre eigenen, Mitarbeiterinnen bekommen 403. Die Antwort enthält `studios` je Studio, und Personen werden über Studios hinweg zusammengezählt. Gemessen 4,5 s für 6 Studios.
  - `assistant`: siehe „Marc“ unten.
- **Startseite (App):** Neuigkeiten zum Wischen: ungelesene News, Wissensartikel der letzten 30 Tage und neue Schulungen mit Bild. Was gelesen ist, verschwindet in seinen Bereich. Den Chat-Teil ersetzt eine Kachel „Frag Marc“. Das Onboarding steht im Menü, sobald es samt Fragen erledigt ist.
- **Wissen in der App** (nach Matteos PDF):
  - „Dein Fortschritt“ steht oben, darunter drei aufklappbare Kacheln: Neu im Wissen, Hauptbereiche (je Bereich mit Beschreibung, Themen, Lesestand und „Alle Artikel öffnen“) und Meistgelesen. „Onboarding für Neue“ steht unten, „Von Kolleginnen geteilt“ ist entfernt.
  - Die Suche findet andere Schreibweisen (`fold()`/`fuzzyIncludes()` in `lib/wiki.ts`, Pediküre = Pedicure, Tippfehler bis 1 Zeichen).
  - Kein Haken mehr je Folie. Die letzte Folie zeigt „Ende“, darunter steht eine eigene Karte „Alles gelesen?“, die erst nach 1,2 s tippbar wird, damit niemand sie statt „Weiter“ erwischt.
- **Wissen im Backoffice:**
  - Reiter „Alle Artikel“ mit Filter, Sortierung, Prüfdatum und Mehrfachauswahl. Eine feste Leiste unten bietet Sichtbar, Entwurf, Thema ändern und Löschen (mit Dateien).
  - Unter „Bereiche & Themen“ legt das Büro Bereiche (Symbol, Farbe, Sichtbarkeit) und Kacheln selbst an.
  - Der Bereich **Filialleitung** ist nur für Leitung und Büro sichtbar. Artikel darin werden beim Speichern, Verschieben und Bereichswechsel mindestens auf „Leitung und Büro“ gehoben, die Dateien ziehen mit (`enforceAreaLevel`).
- **Chats:**
  - Marc und „Melden & Ideen“ stehen als halbe Kacheln oben, mit offener Anzahl.
  - „Team-Chats“: Ganzes Team mit Gruppensymbol, Studios mit Kürzel (B1, B2, OB, PR, RE, RI), sortiert nach der neuesten Nachricht.
  - In Studio-Chats lassen sich Fotos senden (`chat-photos/<raum>/<id>`).
  - Chats gibt es auch im Backoffice.
  - Kanalnamen sind eindeutig, sonst stürzte das Backoffice ab, wenn App und Backoffice gleichzeitig zählten.
- **Aufgaben:**
  - Stellvertretung im Profil (Team → Person → rechts „Stellvertretung“): Ersatzperson und Abwesenheiten. Büro und Filialleitung können sie setzen. Während einer Abwesenheit sieht die Ersatzperson die Aufgaben und Checklisten und bekommt die Mitteilungen.
  - Aufgaben lassen sich weitergeben.
  - Eine Aufgabe kann an mehrere Studios und Personen gehen, mit Rollenfilter. Jede Person bekommt eine eigene Zeile mit `group_id`.
  - Erinnerungen: „1 Std. vor der Frist“, „Morgens um 8 Uhr“ oder eine eigene Zeit.
  - Beim Erledigen gibt es eine kleine Animation (`lib/celebrate.ts`, mit Rücksicht auf „weniger Bewegung“).
- **Meldungen im Backoffice** (`admin/Tickets.tsx`):
  - Suche (mit anderen Schreibweisen), Filter nach Art und Studio, Sortierung (Neueste, Am längsten offen, Meiste Unterstützung, Nach Studio), Spalte „Offen seit“ (rot ab 7 Tagen im Status Neu).
  - Vertrauliche Anliegen stehen getrennt im Reiter „Vertraulich“, den nur das Büro sieht.
- **App „Melden & Ideen“:** Der Verlauf zeigt genau die gewählte Art. Vorher standen unter „Idee“ die Meldungen.
- **Performance:** Studio-Auswahl mit „Alle Studios“ (Summe, Tabelle je Studio mit Vergleich, Personen über alle Studios) und freiem Zeitraum (Von–Bis, höchstens 92 Tage, Vergleich mit gleich langem Zeitraum davor). Die Ziele bleiben je Studio.
- **Rollen:** Lehrling und Praktikantin mit denselben Rechten wie Mitarbeiterin (`staff_kind`), im Team filterbar und beim Zuweisen wählbar. Eine Filialleitung darf nur zwischen diesen drei wechseln.
- **Marc (`assistant`):**
  - Vorschläge für Wissensartikel halten die Sichtbarkeit des Bereichs ein (`areaFloor`/`atLeast` in `actions.ts`). Vorher hätte Marc einen Artikel im Bereich Filialleitung für alle anlegen können.
  - Marc bekommt den Inhalt der Karte zurück (`inhalt_der_karte`), damit sein Begleitsatz nicht der Karte widerspricht.
  - Beides ist mit echtem Chat getestet und danach gelöscht.
- **Geprüft:**
  - Durchgeklickt mit echten Klicks und Tastatur: Büro-Testkonto bei 1280 px, Mitarbeiterin bei 375 px.
  - Rechte per API mit den Testkonten: Fotos nur im eigenen Studio, Filialleitungs-Bereich, Vertretung, `todo_handover` von Fremden „forbidden“, Performance je Rolle.
  - `npm test` 89/89, Typprüfung und Build grün.
  - Beim Durchklicken gefunden und behoben: Absturz beim Tippen in der Meldungssuche (Hilfsfunktion vor ihrer Definition benutzt), Studio-Kennung statt Name, abgeschnittene Kopfzeilen, „1 Kommentare“, umbrechende Kopfzeile der App-Meldungen.
- **Testdaten gelöscht** (per ID): Artikel, Thema, zwei Aufgaben, Abwesenheit, Ersatzperson des Testkontos, Marc-Testchat.
- **Name ändern (Nachtrag 28.10.):** Das Büro kann auf der Personenseite im Backoffice Vor- und Nachnamen ändern, auch beim eigenen Profil („Name ändern“ neben dem Namen, `PersonName` in `admin/Team.tsx`). Gespeichert wird nur, wenn der Name seit dem Öffnen gleich geblieben ist. Der Vorname darf nicht leer sein. Anlass: Sarah (admin@) steht ohne Nachnamen als „Sarah Büro“ drin und soll ihn selbst ergänzen. Geprüft: per Oberfläche am Testkonto Filialleitung, per API Büro selbst ja, Mitarbeiterin nein (Schreibschutz `guard_employee_write`).
- **Offen:**
  - Antwort an Matteo, ein Entwurf liegt bei Aleksa.
  - Renées und Matteos Reaktion auf den neuen Stand abwarten.
  - Die fünf eigenen Wissensartikel der Inhaberin: Löschen der alten Artikel geht jetzt über die Mehrfachauswahl. Das machen sie selbst.

### 2026-10-26 nachts — Durchgeklickt wie Renée: Wissen-Editor, Vorschau, Folienregel, News-Foto, Eingaben schützen

- **Anlass:** Aleksa wollte sicher sein, dass Renées Kritik („benutzerunfreundlich“) nicht wiederkommt. Die Prüfungen am Tag liefen zum Teil über Skripte. Deshalb wurde das Backoffice diesmal mit echten Klicks und Tastatur bedient (Büro-Testkonto, 1280 und 1024 px), ebenso die App mit 375 px. Gefunden und behoben:
- **Wissen-Editor (`ArticleBody.tsx`, `Wiki.tsx`):**
  - Feste Leiste oben mit „In der App ansehen“, „Mit Marc neu fassen“ und Speichern (⌘S speichert). Vorher lag Speichern rechts in einer Spalte und war tief im Artikel weg.
  - Enter bzw. Tab springt vom Titel zur Kurzfassung und weiter in den Text. Vorher tat Enter nichts, und Tab landete auf der Werkzeugleiste.
  - Werkzeugleiste mit festen Beschriftungen (Text, Überschrift, Liste, Hinweis, Foto, Video), passt bei 1280 px in eine Zeile. Vorher wechselte „Bild“ zu „Bild zum Punkt“, die Leiste brach um und der Text sprang beim Klick in eine Liste. YouTube steckt jetzt im Video-Menü.
  - „+ Foto“ erscheint am Aufzählungspunkt, wenn man darüberfährt. In einer Liste mit Bildern zeigt jeder Punkt ohne Bild einen gestrichelten Platzhalter, weil er in der App eine eigene Folie wird.
  - Bilder, Videos und Dateien im Text haben ein sichtbares ×. Vorher liessen sie sich nur durch Markieren und die Rücktaste entfernen.
  - Ein Klick in die freie Fläche unter dem Text setzt den Cursor ans Ende.
  - Hinweise sind im Editor beschriftet („in der App rot als wichtige Regel“).
  - Der Status steht in Worten oben („Entwurf: in der App noch nicht sichtbar …“), unter 1280 px stehen die Einstellungen über dem Text.
- **Vorschau „In der App ansehen“:** Die echte App-Ansicht (`WikiDetail` mit `preview`) läuft in einem Handy-Rahmen als `/?vorschau=1` (`WikiPreviewFrame`, Daten über `localStorage` `th-wiki-preview`). Sie zeigt den ungespeicherten Stand, schreibt keine Lesemarke und bestätigt nichts. Ein iframe ist nötig, weil `md:`-Klassen an der Fensterbreite hängen.
- **Folienregel (`wiki-slides.ts`):**
  - Text oder ein Hinweis nach einer Liste mit Bildern hängt nicht mehr am letzten Punkt. Er beginnt eine eigene Folie (Hinweis mit „Wichtig“, erster Satz im Balken). Das war die Ursache für „Hinweise erscheinen random“.
  - Punkt-Folien tragen „Punkt 2 von 3“, ohne Bild steht die Nummer gross im Banner statt eines leeren Symbols.
  - Test angepasst, 89/89.
- **News (`News.tsx`):**
  - „Eigenes Foto“ neben „Bild erzeugen“. Vorher ging nur das KI-Bild.
  - Migration `20261027090000_news_own_photo.sql` (live angewendet): Filialleitung darf nach `media/news/` hochladen, aber weiterhin nicht nach `wiki/` (beides per API geprüft).
- **Eingaben schützen (`lib/unsaved.ts`, `Modal` in `kit.tsx`, `Backoffice.tsx`):**
  - Jedes Fenster, in dem getippt wurde, fragt beim Klick daneben, bei Esc und bei × nach. Vorher war eine halb geschriebene News mit einem Fehlklick weg.
  - Menüwechsel und das Schliessen des Tabs fragen nach, wenn im Wissen-Editor etwas ungespeichert ist.
- Testartikel „Test UX Kasse am Morgen“ und vier Testdateien danach per ID bzw. Pfad gelöscht (Zählung 0).

### 2026-10-26 spätabends — Marc kann jetzt alles, was die Person im Backoffice darf (Renées Mail „Benni im Backend“)

- **Anlass:** Renée (16:12) fand Marc im Backoffice nicht und konnte keine Artikel mit der KI erstellen oder austauschen. Ursache: Der Copilot vom Nachmittag deckte nur 9 von rund 70 Schreibstellen der Oberfläche ab, und die Startseite von „Frag Marc“ zeigte im Backoffice nur Mitarbeiter-Vorschläge. Diesmal wurde vorher jede Schreibstelle in App und Backoffice mit Feldern, Rollenregeln und Folgeschritten erfasst (Katalog unten), dann alles gebaut.
- **Neu in `supabase/functions/assistant/`:**
  - `records.ts`: alle übrigen Bereiche mit derselben Logik wie die Oberfläche.
  - `wiki-md.ts`: Marcs Markdown → Bausteine, mit Platzhaltern `[[foto N]]` (angehängt), `[[bild K]]` (vorhandenes Bild aus `wiki_outline`) und `[[video URL]]`. Ein Platzhalter am Ende eines Aufzählungspunkts gehört zum Punkt.
  - `util.ts`: gemeinsame Helfer.
  - `READ_TOOLS` in `actions.ts` steuert, welche Werkzeuge ohne Karte laufen.
- **Werkzeuge:**
  - Wissen (nur Büro): `wissen_liste`; `vorschlag_wissen_artikel` (neu oder ersetzen, mehrere Fotos aus dem Chat); `vorschlag_wissen_einstellungen` (Dateien ziehen beim Sichtbarkeitswechsel mit); `vorschlag_wissen_loeschen`. `read_article` liest fürs Büro auch Entwürfe, ganz.
  - `daten_liste`: Suche mit ids für News, Termine, Aufgaben, Checklisten, Lektionen, Quiz, Umfragen, Aushilfe, Ziele, Skills, Mitteilungen, dazu Studios und Einstellungen nur fürs Büro.
  - News und Termine: `vorschlag_news_aendern`, `vorschlag_termin_aendern`, `vorschlag_termin_phorest`, `vorschlag_teilnahme`.
  - Aufgaben und Lernen: `vorschlag_aufgabe_aendern`, `vorschlag_checkliste` (anlegen, ändern, ein- und ausschalten), `vorschlag_lektion`, `vorschlag_quiz` (neu/News/Artikel, 3–10 Fragen), `vorschlag_umfrage`, `vorschlag_umfrage_erinnerung`.
  - Team und Leitung: `vorschlag_aushilfe_aendern`, `vorschlag_person_aendern` (Funktion, Skills, Studio, Rolle, aktiv), `vorschlag_ziel`, `vorschlag_kommentar`, `vorschlag_mitteilungen`, `vorschlag_loeschen` (13 Bereiche).
  - Nur Büro: `vorschlag_skill`, `vorschlag_studio`, `vorschlag_einstellung`, `vorschlag_vorschlaege_freigeben`, `vorschlag_thema`.
  - `vorschlag_news` kann zusätzlich ein KI-Titelbild (`newsdraft image`) und ein Wissens-Thema setzen. `vorschlag_event` kann zusätzlich den Phorest-Eintrag setzen.
  - **Bewusst nicht:** Timebutler/Postfach verbinden (Passwörter) und Chats schreiben.
- **Rechte:**
  - Filialleitung wie in der Oberfläche: nur eigene News und Termine, eigene Studios, keine Gruppe „Büro“, Quiz nur an eigenen News, Personen nur im eigenen Studio ohne Rolle oder Studio, kein Wissen und keine Einstellungen.
  - Geprüft in `recordPropose`, zusätzlich RLS beim Ausführen mit dem Login der Person. Eine erzwungene Löschkarte für eine Büro-News lieferte `keine_berechtigung`.
- **Änderungskarten zeigen nur, was sich wirklich ändert** (Arrays und Zeiten werden verglichen). Anlass: Beim Testen schickte Marc unveränderte Zielgruppen, Termine oder ein neues Erscheinungsdatum mit.
  - Neufassen eines Wissensartikels ändert Sichtbarkeit und Status **nie**. Im Test hätte ein „Ausführen“ einen Büro-Entwurf sonst für alle veröffentlicht; die Karte wurde verworfen.
  - Eine schon erschienene News wird nicht still neu datiert.
- **Oberfläche:**
  - „Frag Marc“ im Backoffice hat eine eigene Startseite für Büro und Filialleitung (Text und Vorschläge je Rolle, `BenniChat backoffice`).
  - Wissen: „Mit Marc schreiben“ in der Übersicht und in jedem Thema, „Mit Marc neu fassen“ im Editor (`openBenniDraft`: öffnet Marc mit vorbereitetem Text, Cursor am Ende).
- **Getestet über die echte Funktion** (Testkonten info@aleksa.ai Büro, info+filialleitung@ Filialleitung, Zielgruppe nur Test-Mitarbeiterin):
  - Wissen schreiben mit Foto am Punkt, neu fassen, umbenennen, Sichtbarkeit (Foto zog nach `wiki/alle/`), löschen.
  - News anlegen, ändern, Umfrage, Quiz, Erinnerung.
  - Termin anlegen, verschieben, eigene Zusage.
  - Aufgabe anlegen und abhaken.
  - Checkliste anlegen (ausgeschaltet) und Punkt ergänzen, Lektion, Person ändern und zurück, Ziel, Skill.
  - Einstellung 2→3→2 (laut Protokoll vorher 2), Studio anlegen und löschen (Büro-Sortierung danach von Hand auf 7), Aushilfe anfragen und absagen, Mitteilungen.
  - Alles wieder gelöscht, Test-Chats und Kontextdateien per ID entfernt, `notify_prefs` von info@ auf `{}` zurück.
  - Im Browser: Startseite, „Mit Marc schreiben“, Karte „Ausführen“, Artikel im Editor, „Mit Marc neu fassen“.
  - Stand: 89 Tests, Build, Function v-aktuell.
- **Katalog aller Schreibstellen** (Stand 26.10., für künftige Erweiterungen; jede neue Schreibstelle im Backoffice braucht ein Gegenstück bei Marc):
  - News (+Umfrage/Erinnerung/KI-Entwurf), Termine (+Erinnerung, Phorest-Abgleich), Einzelaufgaben, Studio-Checklisten (+Vorschläge freigeben), Lektionen und Lern-Einstellungen, Quiz.
  - Wissen (Artikel, Themen, Symbole, Dateien), Team (anlegen, Skills, Profil, aktiv, löschen, Rolle, Skill-Katalog), Studios, Einstellungen (`app_settings`, Mitteilungen), Aushilfe, Meldungen (zuweisen, Status, löschen, Kommentar), Ziele.
  - Persönlich: Zusage, Lesebestätigung, Abhaken, Meldung, Stimme, Aushilfe-Tage und -Antworten, Profil, Chats.

### 2026-10-26 abends — Renées vierte Mail (15:14 „Aufzählungszeichen und Folien“) + Büro-Zugänge

- **Bild/Video je Aufzählungspunkt:** neues Feld `WikiBlock.media` (parallel zu `items`, `ItemMedia = {t:'img'|'video', src?|url?, name?}`). Im Editor eigenes `ListItem` mit Attributen `m/src/url/name/show` (`show` = signierte Anzeigeadresse, wird nie gespeichert) und Vorschau rechts am Punkt mit ×. Steht der Cursor in einem Punkt, heissen die Knöpfe „Bild zum Punkt“, „Video zum Punkt hochladen“, „YouTube-Link zum Punkt“; Einfügen/Hineinziehen in einen Punkt hängt das Foto ebenfalls an. Enter erzeugt einen Punkt ohne Bild (`keepOnSplit: false`). `docToBlocks` nimmt das Attribut oder das erste Bild im Punkt; ein Hinweis oder zweites Bild im Punkt teilt die Liste. Speichern verschiebt auch diese Dateien bei Sichtbarkeitswechsel (`pathsOf` in `admin/Wiki.tsx`).
- **App:** Hat eine Liste Bilder/Videos, wird **jeder** Punkt eine eigene Folie (`expandList` in `lib/wiki-slides.ts`, Punkte ohne Bild mit Symbol), sonst bleibt die Liste wie bisher. Nummerierte Listen mit Bildern sind Schritte mit Foto. Videos (Block, Punkt oder altes Artikelvideo) sitzen im **Banner** mit Standbild und Abspielknopf, Antippen spielt im Vollbild (`SlideVideo`, Overlay; YouTube mit autoplay). Video ohne Bildunterschrift bekommt die letzte Überschrift als Titel, nicht den Text eines Aufzählungspunkts.
- **Grössere Fotos:** ab einem Drittel Folien mit Bild/Video Format 4:5 bis 74 % Bildschirmhöhe (Desktop 4:3 bis 640 px), Balken mit Titel max. 2 Zeilen und Unterzeile max. 2 Zeilen.
- **„Hinweise erscheinen random“ — zwei Ursachen, beide behoben:** (1) der erste Hinweis aus dem Editor wurde aus dem Artikel genommen und als „Wichtig“ auf der Titelfolie gezeigt, die übrigen klein und gelb auf der jeweiligen Folie → jetzt steht jeder Hinweis rot und oben auf seiner Folie (Titel-„Wichtig“ nur noch für importierte „Wichtig“-Abschnitte); (2) die Unterzeile im grauen Balken erschien nur, wenn der erste Satz ≤ 140 Zeichen hatte → längere Sätze kommen gekürzt mit … in den Balken, der ganze Text bleibt darunter.
- Anlass sichtbar in Renées Artikel „Wie sieht so ein Umbau überhaupt aus?“ (15:06 bearbeitet: drei Hinweise, ein Video, zwei Bilder, Aufzählung ohne Bilder).
- **Büro-Zugänge ohne Einladungsmail:** Sarah `admin@beautylounge.ch` neu (Nachname unbekannt, steht als „Büro“), Matteos und Deborahs bestehende Büro-Profile (nie angemeldet) von matteo@/deborah@ auf `marketing@`/`office@` umgestellt (auth.users + employees). Anmeldung per Code an diese Adressen.
- Geprüft im Browser als Büro (info@aleksa.ai, echte Code-Anmeldung): Testartikel mit Aufzählung, Bild per Knopf und per Einfügen am Punkt, Enter ohne Bild, YouTube am Punkt, Hinweis, YouTube-Block, „Nur Büro“, speichern, neu laden, × entfernen + Cmd+Z; Dateien nach `wiki/buero/` gewandert. Als Mitarbeiterin am Handy: Renées Umbau-Artikel (3 Folien, Hinweise oben auf der Schrittfolie, Video im Banner spielt), Testartikel (6 Folien), Velashape (20 Folien, Videos im Banner). 88 Tests, Build.

### 2026-10-26 abends — Renées drei Mails (14:14–14:44): Editor, Sortierung, Startseite

- **Artikel-Editor neu (Backoffice → Wissen):** statt Bausteinen mit Plus beim Darüberfahren ein Dokument-Editor wie Word (`src/admin/ArticleBody.tsx`, Tiptap 3.31.3) mit fester Werkzeugleiste: Text, Überschrift, kleine Überschrift, fett, kursiv, Link, Aufzählung, Nummerierung, Hinweis, Bild, Video, YouTube, Datei. Einfügen aus Word/Mail behält Listen (Klartext mit •/-/1. wird zu echten Listen, Word-`MsoListParagraph` über den Klartext), Fotos per Knopf, Einfügen (Bildschirmfoto) oder Hineinziehen; Bilder im Editor höchstens 340 px hoch, darunter viel Platz zum Weiterscrollen. Gespeichert wird **weiter im Bausteine-Format** (`src/lib/wiki-doc.ts`: `blocksToHtml`, `docToBlocks`, `textToHtml`, Tests `tests/wiki-doc.test.ts`), also laufen App-Folien, Übersetzung und Marc unverändert.
- **Beim eigenen Durchklicken gefundene Fehler, behoben:** (1) nach dem Einfügen war das Foto markiert, das nächste Tippen ersetzte es → danach immer eine leere Zeile mit Cursor; (2) Foto in einem Listenpunkt wäre beim Speichern verloren gegangen → Liste wird dort geteilt; (3) nach dem ersten Speichern eines neuen Artikels war der Editor leer (Wiederladen mit id), weiteres Tippen hätte den Inhalt überschrieben → kein Neuladen nach eigenem Anlegen; (4) Bilder zogen beim Wechsel der Sichtbarkeit nie um (keine Update-Regel im Bucket `media`) → Migration `20261026160000_media_office_move.sql` (Update + Delete nur Büro), angewendet.
- **Sortierung:** Wissen überall neueste zuerst (`WikiArticle.at` = `updated_at`), „Neu im Wissen“ oben auf der Wissen-Seite, „Neu“ bei Artikeln der letzten 14 Tage, Weiterlernen auf der Startseite = neuester ungelesener Artikel; Backoffice: Themenliste nach Datum, „Zuletzt erstellt oder geändert“ oben.
- **Startseite:** „Neueste News“ direkt nach „Bitte lesen“, immer sichtbar (ohne News eine Zeile statt Leere — es gibt bisher nur die Test-Pflicht-News, Beispiel-News sind seit Pilotstart aus). Karte „TeamHub als App einrichten“ verschwindet, sobald die App einmal auf einem Handy installiert war (`employees.app_installed_at`); „Später“ hält 14 Tage statt bis zum Neuladen.
- **Folien:** kurze nummerierte Listen ohne Zusatztext (≤ 90 Zeichen je Punkt) sind eine Folie mit Liste statt einer Folie je Zeile; Schritte werden fortlaufend gezählt.
- **Phorest Academy:** LearnUpon-Portal `phorestacademydach.learnupon.com`; API nur mit Admin-API-Zugang des Portals (bei Phorest, nicht bei Beautylounge). Bisher Kurslinks, kein Video-/Fortschrittsimport.
- Geprüft im Browser: Büro (Artikel anlegen mit Überschrift, Liste einfügen, Foto einfügen, speichern, Sichtbarkeit „Nur Büro“, erneut öffnen, ergänzen, speichern; Foto nach `wiki/buero/` gewandert) und Mitarbeiterin am Handyformat (Startseite, Wissen, Renées Umbau-Artikel als Folien). Testartikel und drei Testbilder danach per Name/ID gelöscht. 85 Tests, Build, i18n.

### Was wurde in dieser Session gemacht (2026-10-26, nachmittags)

Renées Feedback (Mail 9:48) als Wischgalerie umgesetzt und nach Aleksas Durchsicht entschlackt, Fotos je Folie durch das Büro möglich, Marc als Backoffice-Copilot gebaut und mit Testkonten geprüft (Abschnitte darunter). **Offen:** Aleksas Antwortmail an Renée (Galerie + Rollenfrage für Sarah/Matteo/Deborah, admin@/marketing@/office@ — noch kein Profil, erst nach Renées Antwort anlegen). Pilotteam aus den Studios (sechs Profile stehen, nie eingeladen) erst nach Renées grünem Licht. Lokal laufen alle Tests erst nach `npm install --no-save jsdom@26.1.0`.

### 2026-10-26 — Marc als Backoffice-Copilot (Aleksa)

Filialleitung und Büro können Marc Backoffice-Arbeit geben: News (sofort oder eingeplant, Zielgruppe Studios/Gruppen/Skills/Personen, Büro mit angehängtem Foto), Schulung/Meeting/Team-Event, Erinnerung an einen Termin, Aufgabe zuweisen (Person, Studio, alle Studios, auch eigene), Aushilfe anfragen, Person anlegen, Status einer Meldung/Idee; nur Büro zusätzlich Foto/Absatz/Hinweis in einen Wissensartikel (nach Überschrift oder Schritt, `wiki_outline`). Dazu Lesewerkzeuge `team_list`, `events_overview` (Zu-/Absagen, Warteliste, ohne Antwort), `tickets_list`. Mitarbeiterinnen bekommen nichts davon.

**Nichts ohne Bestätigung:** Marc ruft nur `vorschlag_*`-Werkzeuge auf (`supabase/functions/assistant/actions.ts`). Der Vorschlag wird geprüft (Studios, Personen-ids, Datum) und als Karte in `benni_messages.data.actions` gespeichert; ausgeführt wird erst über `{action: 'decide', message_id, action_id, run}` aus der Karte (`ActionCard` in `BenniChat.tsx`). Die Karte wird vor dem Ausführen per bedingtem Update beansprucht (`data->actions->i->>status`), ein Doppeltipp legt nichts doppelt an; nach 24 Stunden verfällt sie. Für Filialleitung und Büro läuft auch das eigene To-do über eine Karte (`add_todo` nur noch für Mitarbeiterinnen).

**Nur mit den Rechten der Person:** ausgeführt wird mit dem Client der Person (ihr JWT, RLS) und über dieselben Wege wie im Backoffice (`news`/`events`/`todos`/`standby_requests`/`tickets`/`wiki_articles` direkt, Personen über `admin-employee`, danach `notify` und `translate` wie im Backoffice). Fotos aus dem Chat liegen bis zur Bestätigung als JSON im eigenen Ordner von `assistant-context` (Bucket nimmt nur JSON) und werden danach gelöscht. Uhrzeiten werden als Zürcher Zeit gerechnet (`zIso`).

Geprüft am 26.10. mit den Testkonten (Function `assistant` v38): Filialleitung — News für fremdes Studio abgelehnt, Aufgabe erst nach „Ausführen“ angelegt (12:00 Zürich korrekt), zweiter Tipp „already“, gefälschte Karte für fremdes Studio scheitert an RLS („Dafür fehlen dir die Rechte“); Büro — News nur an die zwei Testkonten veröffentlicht, Schulungs-Karte verworfen, Foto per Karte ans Ende eines Wissensartikels gesetzt. Alle Testdaten danach per ID entfernt, Artikel exakt wiederhergestellt. Karte im Browser (375 px) inkl. Verwerfen angesehen. Antworttexte nach dem Ausführen sind deutsch (wie das Backoffice), die Kartentitel übersetzt.

### 2026-10-26 — Fotos je Folie ergänzen

Fotos ergänzt das **Büro** im Backoffice unter Wissen (Plus zwischen den Bausteinen → Bild): direkt unter eine Überschrift oder hinter einen Schritt gesetzt, wird das Bild das Foto dieser Folie. Bisher brach ein Bild zwischen zwei Schritt-Absätzen die Schritterkennung; jetzt läuft die Schrittfolge über Bilder hinweg weiter (`planArticle` in `src/lib/wiki-slides.ts`, aus `WikiDetail` ausgelagert, Test dazu). Bei nummerierten Listen geht ein Bild nur zwischen zwei Listen. Die Filialleitung kann Wissen weiterhin **nicht** bearbeiten (RLS `wiki_write` und Speicher-Policy `files_write_media` nur `is_buero()`, Backoffice-Menü ohne Wissen) — bewusst so seit dem Aufbau; Freischalten wäre eine Rechteentscheidung der Inhaberin.

### 2026-10-26 — Artikelansicht entschlackt (Aleksa)

Keine feste Knopfleiste mehr am unteren Rand und nichts doppelt: Am Ende jeder Folie steht genau eine Zeile (Zurück/Zum Anfang und Weiter/Zu Schritt n/Zum Test; auf der letzten Folie „Gelesen & bestätigen“ bzw. „Bestätigt“, auf der Testfolie nur der Test). „Frage an Marc“ ist ein Symbol im Kopf neben dem Home-Knopf (nur bei Wissensartikeln). Der dunkle „Wichtig“-Block erscheint nur noch mit echtem Inhalt, der Hinweis zum Test steht im Balken der Testfolie, der Wisch-Hinweis ist weg.

### 2026-10-26 — Wissen als Wischgalerie (Feedback der Inhaberin, Mail 9:48)

Wissensartikel in der Mitarbeiter-App sind jetzt Folien nach ihren vier Vorlagebildern: oben eine Galerie zum Wischen (Pfeile auf dem Foto, Punkte bzw. Fortschrittsbalken ab 13 Folien, Zähler), die wichtigste Info jeder Folie steht im grauen Balken auf dem Foto, darunter Text, Checklisten und Video der Folie, unten Zurück/Weiter sowie wie bisher „Gelesen & bestätigen“ und „Frage an Marc“. Die Folien entstehen automatisch aus den vorhandenen Bausteinen (`src/lib/wiki-slides.ts`, Tests `tests/wiki-slides.test.ts`): Titelfolie mit Thema, Titel, Kurzfassung und „Wichtig“-Banner; jede Überschrift, jeder Schritt und jede Materialliste mit Überschrift ist eine Folie; das erste Bild danach wird das Folienfoto, jedes weitere eine eigene Folie („Bild 2 von 3“), ein kurzer Satz direkt davor wird zur Bildunterschrift; der erste kurze Satz einer Folie wandert in den Balken. Querformat und Bildschirmfotos werden ganz über unscharfem Grund gezeigt, Tippen öffnet das Bild im Vollbild. Folien ohne Foto zeigen Schrittnummer bzw. Bereichszeichen; hat weniger als die Hälfte der Folien ein Foto, ist die Galerie flacher. Der Test eines Artikels ist die letzte Folie. Das Backoffice-Wissen erklärt in einer Zeile, wie daraus Folien werden. Keine Datenbankänderung. Geprüft mit dem Mitarbeiter-Testkonto am Dev-Server (375 px und Desktop) am Artikel „Spa Pedicure Farblack 60 Min“ (21 Folien), 80/80 Tests, Build, i18n vollständig.

### 2026-10-26 — Controlled pilot ready; reviewer access prepared

Runtime source `076bccd` is on main and live; public JS/CSS matched the tested build exactly. Five authorization/progress migrations applied and quiz v6 ACTIVE. 75 automated tests and 189 rollback-only checks against the deployed schema passed. Account/session isolation, role/skill concurrency, chat snapshot/read races, comments, audience exports and live progress are corrected. Technical contract: `docs/PILOT-AUTHORIZATION.md`.

Owner iPhone screenshots confirm usable Marc/comment fields with the keyboard open. A real office-assigned test task produced an Apple push; owner confirmed receipt/opening. The exact test task was removed and the device subscription retained. This supports a controlled pilot, not universal device/provider acceptance. Separate physical login/landscape/camera/microphone checks and personal mailbox/Timebutler onboarding remain outside this acceptance.

Five real checklists and twelve onboarding steps are active. A customer reviewer now has three distinct roles (employee mobile, studio lead desktop, office desktop), with five labelled test records. Their specific IDs/addresses and scoped email routing are in the private team workspace, never this public repo. Fixture Facility/event email flags are already marked; Phorest sync is off. Owner confirms sending the access/instructions email. Do not resend it or invite the remaining pilot team without a new instruction. Plan: reviewer first, then a two-week team pilot before wider rollout. No automatic start/end date or cleanup has been scheduled.

Local synthetic QA services were removed without touching other projects. A local PostgreSQL 17.6 aarch64 SET ROLE/expected-denial crash limits the direct local SQL batch; do not call that batch passed. Remote 189-check rollback evidence and 13 stable local HTTP-denial checks are separate.

### 2026-10-24 — Employee mobile usability review

Owner requests a whole-app review after an installed iPhone assistant/keyboard failure. Shared pan+height viewport handling, pane-only transcript scrolling, shrinking flex chain, bounded composers/model menu, conversation-bound in-memory drafts, common accessible body-portalled sheets, fixed dialog close controls, wrapping/dismissible errors, login error reveal, mobile headers/report controls/search and flex calendar corrected. Primary employee flows inspected at narrow/short/landscape sizes plus a desktop regression; one synthetic real assistant response, disposable form fixtures with provider writes blocked, QA chat cleaned. 31 tests/build/translations pass; existing lint warnings remain. **Physical iPhone keyboard/camera/mic/push acceptance is still not evidenced.** No pilot invitations, customer messages, provider/config/role changes. Full scope and limits: `MOBILE-USABILITY.md`.

### 2026-10-23 — Browser favicon refresh

Owner still sees the old lightning icon in the browser. Production `/favicon.svg` already matches the Beautylounge B, but the unchanged URL can retain an old browser favicon. HTML now uses a new B SVG URL plus a 32px PNG fallback, and `/favicon.ico` contains the same existing B at 16/32/48px for conventional discovery. Existing app/Home Screen icons and logo geometry are unchanged. Build and published asset checks verify the release; previously open tabs may need to be closed and reopened.

### 2026-10-23 — iPhone keyboard login correction

Owner's physical PWA screenshot exposed a regression in the earlier frame lock: the login form disappeared when the keyboard opened. The signed-out login now uses normal document scrolling instead of the fixed authenticated app canvas or keyboard-derived app height. Compact mobile branding/language row and form start near the top; no mobile hero or bottom-pinned form. Both mail and code steps use 16px fields, long email text wraps, and submitting/changing steps dismisses the keyboard. Desktop card and authenticated app frame remain intact. Build and real Chrome layout/focus/scroll checks passed at 320×300, 393×760 with a 360px visible crop, 430×760 and desktop 1000×760, including a simulated 59px top safe area, code entry and local validation. These are keyboard geometry simulations, not an iPhone keyboard test; owner must fully reopen the installed app and retest. No accounts/invitations/backend changes.

### 2026-10-23 — Mobile frame correction after owner device feedback

Owner confirms Home Screen installation but reports lateral viewport movement. Fixed/bounded mobile html/body/root and app frame, independent vertical panes, contained horizontal scroll areas, shrinking flex/page widths, narrow quick-action cards and 16px inputs; pinch zoom no longer resizes the app height. Login keeps its own scroll pane for the keyboard. 320/375/430px browser measurements show zero document/page lateral overflow; vertical scroll and fixed navigation checked, signed-out login bounded. See `MOBILE-PUSH.md`. Physical iPhone retest still required; no backend/account/invitation changes.


### 2026-10-23 — Home Screen app and chat push

Owner requested an iPhone-oriented employee app with OS notifications, especially group chats. Added a three-step DE/EN/FR setup, stable manifest identity, safe-area/keyboard handling, account-bound service-worker display, badges and chat deep links. New durable per-device chat delivery, immediate Vault-authenticated wake-up plus minute retry, membership/read checks, expired-device cleanup and multi-device readiness. Existing private-chat setting and confidential concerns remain unchanged. Tests/SQL/375px browser/actual empty-worker transport verified; **physical iPhone installation/locked-screen receipt/tap acceptance is still pending**. Do not claim real iOS delivery has been tested. See `MOBILE-PUSH.md`. No new users or invitations.


### 2026-10-23 — Missing pilot features completed

All trainings visible independently of registration; individual audience assignment, employee list view, confidential author/office-only concerns including files/audit, and a separate Phorest internal-calendar writer. Owner explicitly authorized event writes; the general Phorest reader stays read-only. Event-level opt-in, confirmed participants only, durable intent/outbox, collision/manual-edit protection and minute scheduler. Real Phorest create/retry/time-update/cancel and automatic transport passed; QA removed. No users created/invited. Full verification, controls and limits: `PILOT-FEATURES.md`.


### 2026-10-23 — Confirmed customer settings applied; users deferred

Facility-only forwarding enabled to the customer-confirmed central recipient; reports stay in the dashboard. Mailer v8 adds independent Facility/event scopes; event invitations and reminders remain off. Live preview/empty queue and rollback-based RLS visibility checks passed, no test mail sent. Five existing wiki checklist drafts are individually reviewable, not automatically approved. Academy course overviews verified with shared access and linked by audience; own learner login required, no video/progress import. Leadership guide RLS checked. No users created or invited. Ten tests, Deno check, build and browser checks passed. Implementation and limitations: `FACILITY-ACADEMY.md`.

### 2026-10-23 — Frontend published, invitations explicitly withheld

Owner authorized production publication after customer confirmation of the Netlify upgrade. Personal plan and available credits verified read-only, auto recharge disabled. Privacy/pilot branch fast-forwarded into main; production source `20ce4ee`, Netlify deployment `6adb5d317990bb9d8a78ffcd` published successfully. Public `https://teamhub.beautylounge.ch` serves JS `index-BQ228ITC.js` and CSS `index-BAwSR3V_.css`, byte-identical to the tested build. Eight tests/build passed and public sign-in page checked. No invitations, login-code emails or customer messages sent, no new backend/configuration changes in this release. Pilot people and Facility recipient were supplied in customer correspondence; keep personal details outside this public repo. Academy account access still needs inspection; customer wants to review checklist templates. The Railway token issue is separate from this frontend release. Detailed release receipt is in the private team workspace Beauty assets.

### 2026-10-23 — Pilot preparation implemented, frontend not published

Demo mode off, copied demo identities neutralized/unmapped and then deactivated. Three article quizzes linked and tested through the real backend; browser confirmed pass→read. Fixed old read markers counting after a new quiz and shared progress cache. Assistant v35 enforces the requested contact policy and uses a new public Phorest help source; Academy access still pending. Borrowed mailbox passed real connect/list/encryption/disconnect and SMTP auth with full temporary cleanup, no send/read-state mutation. Timebutler's seven read routes verified with owner-provided token; v7 fixes successful 204 stop handling, no actual work/leave records changed. Eight automated tests, build and Deno checks pass; lint has warnings. Five sample checklists are hidden, real start lists needed. Scope, evidence and remaining personal-login verification: `PILOT-PREP.md`. Customer handles Netlify upgrade; no frontend deploy or main merge here.

### 2026-10-23 — Scope and branch backup

Owner clarified this engagement is one-time setup and handover on customer-owned accounts, with no hosting or ongoing support included. Planned TeamHub processing agreement must be limited to that work; Ella/Feleo platform agreement is separate. The native customer-app investigation remains a separate task. Close backs up this privacy branch only; no main merge or frontend release. The backend privacy release below is already live. Latest schema and rollout notes: `ARCHITECTURE.md`, `ROADMAP.md`, `PRIVACY.md`.

### 2026-10-22 — Privacy changes published

On the owner's explicit approval, twelve-month assistant/team-chat retention is active hourly, with holds and physical file cleanup. `assistant` v34 now uses OpenAI `store:false` and private local context instead of provider-held response chains; `privacy-retention` v1 and two additive migrations are live. Real attachment-follow-up/RLS/deletion and scheduler-transport checks passed and disposable data was removed. Details and limits: `PRIVACY.md`. Source is on `codex/teamhub-privacy-20261022` in `teamhub-privacy`; no GitHub push or frontend deployment. Retell was explicitly excluded. The native customer app/HTTPS review is deferred by the owner to 23 October.

Interne Mitarbeiter-App (PWA + Desktop-Backoffice) der Beautylounge AG. Kundin: Renée Baumann. PM-Projekt: `projekt.aleksa.ai`, Key **BLTH** (`d4ee5d5c-4553-436c-bba7-137a03a2b704`). ⚠️ Das Repo `beautyloungeag/Teamhub` ist **öffentlich** — nie Personendaten committen.

### Was wurde in dieser Session gemacht (2026-10-22, abends) — Backoffice an die Mitarbeiter-App angeglichen

Das Backoffice hatte nur das Design System vom 19.10., nicht die Richtung B der App (Töne, Hauptbereiche, Bilder). Jetzt:
- **Kit** (`src/admin/kit.tsx`): `ToneTile` (Kennzahl als farbige Kachel wie die Startseiten-Kacheln der App, mit Ring in der Tonfarbe), `IconBox`, `Tag`, `ToneBar`, `TONE_HEX`. `Status` in App-Farben (erledigt grün, überfällig rot, wartet Messing), `Bar` dicker in Grün/Messing, `Panel` 20 px rund. Der Canvas bleibt weiss (bewusst: Design System 19.10. für den Desktop), die Sprache ist die der App.
- **Übersicht:** vier Kennzahlen als Kacheln (Checklisten grün, Pflicht-News rot, Meldungen Messing, Behandlungen blau). Meldungs-Ring in denselben Tönen.
- **Wissen:** Themen-Kacheln gegliedert nach den fünf Hauptbereichen der App (Kopf mit Bereichs-Zeichen, Beschreibung, Artikelzahl). Ein Thema steht in dem Bereich, in den die meisten seiner Artikel fallen. Artikelzeilen mit Bereichs-Zeichen statt Buch, Etiketten „mit Test“ und „Video“.
- **News:** Bild-Vorschau (gleiches Bild wie in der App, `newsPhoto`) und farbige Kategorie (Wichtig/Schulung/Team/Salon) je Zeile und auf der News-Seite; Lesestand als Balken rot/grün.
- **Meldungen & Ideen:** Art mit Zeichen und Farbe wie in der App (Meldung rot, Idee Messing, Learning blau), neuer Filter **Learning** (vorher waren Learning-Beiträge nur unter „Alle“).
- **Lernen:** Kennzahlen als Kacheln, Balken in Tonfarben.
- Aus `Mobile.tsx` exportiert: `AREA_LOOK`, `newsCat`, `newsPhoto`.
- Geprüft mit dem Büro-Konto info@aleksa.ai im Dev-Server (Übersicht, News, Wissen, Wissen · Thema, Lernen, Meldungen). Noch im alten Stil, weil ohne App-Gegenstück: Aufgaben, Aushilfe, Team, Einstellungen (nur über Kit-Status/-Balken angeglichen).

### Was wurde in dieser Session gemacht (2026-10-22) — dritte Feedback-Runde der Inhaberin

Umgesetzt (lokal + Repo, Datenbank und Functions schon live; Oberfläche live erst nach dem nächsten Netlify-Deploy):
- **Wissen · Bereich (Bild 08):** oben „Noch offen“, darunter „Gelesen und bestätigt“, Gelesenes rutscht also nach unten. Suchfeld im Bereich plus Knopf „Marc“ (öffnet einen neuen Marc-Chat mit dem Suchbegriff). Suche (auch auf der Übersicht) zeigt erst Titel-Treffer, dann **alle Artikel des passenden Themas oder Bereichs**, dann Treffer im Text (`wikiHits`).
- **Artikel-Zeichen:** statt Buch das Zeichen des Hauptbereichs (`articleIcon` → `AREA_LOOK`), auch im Artikelkopf.
- **Artikelkopf nach Renées Vorlage:** Thema + „aktualisiert“, Titel, Kurzfassung, Chip „{n} Min. Lesedauer“ (+ „mit Test“/„Test bestanden“, „mit Video“), dann dunkles **„Wichtig“-Banner**. Inhalt (`wichtig()` in Mobile.tsx): erster Hinweis-Baustein, sonst der Abschnitt „Wichtige Facts …“ der importierten Protokolle (Überschrift, die mit „Wichtig“ beginnt, + bis zu 6 Absätze), sonst ein Absatz „**Wichtig** …“. Was ins Banner wandert, fehlt unten. Keine importierten Artikel haben Hinweis-Bausteine; 42 von 178 haben einen Wichtig-Abschnitt/-Absatz.
- **Gelesen erst nach bestandenem Test:** Trigger `wiki_read_needs_quiz` (Migration `0032`) sperrt „gelesen“ ohne bestandenen Test; die Function `quiz` (v5) trägt „gelesen“ beim Bestehen selbst ein. In der App heißt der Knopf dann „Zum Test“. ⚠️ Stand 22.10. hängt an **keinem** Wissensartikel ein Test (`quizzes.article_id` überall leer) — die Regel greift, sobald das Büro Tests anlegt. Ein voller Durchgang zählt nur bei Artikeln ohne Test als gelesen.
- **Tests 3 bis 10 Fragen:** Quiz-Editor startet mit 3 leeren Fragen, speichert nur 3–10, „Frage hinzufügen“ endet bei 10. Marcs Kontrollfragen je Lektion 3–10 (Backoffice → Lernen; Function `assistant` v33 klemmt auf 3–10).
- **Studio-Checklisten (Bild 12):** Erledigtes rutscht in der Liste nach unten, ganz erledigte Listen ans Ende.
- **Anleitung je Checklistenpunkt:** Backoffice → Aufgaben → Checkliste: Ketten-Knopf je Punkt, dort Artikel aus dem Wissen suchen oder Link einfügen (z. B. Sonos-Video). Spalte `task_items.link_url` (neu) bzw. `article_id`. In der App steht unter dem Punkt „So geht es“ oder „Video ansehen“. Links im Artikeltext lösen in Checklisten kein Abhaken mehr aus.
- **Chats zum Start nur feste Gruppen:** Studio-Raum + „Ganzes Team“. „Neuer Chat“ und „Nachricht schreiben“ im Profil sind weg; `start_chat` und `chat_can` sperren Einzel- und eigene Gruppenchats serverseitig. Einschalten bei Bedarf: `app_settings.chat_private = true` (kein Knopf im Backoffice).
- Geprüft im Dev-Server mit dem Testkonto (Bilder Bereich, Artikel, Aufgaben mit kurzzeitigem Test-Link, Chats, Profil); Test-Lesemarke und Test-Link danach per ID entfernt. **Nicht** im Browser geprüft: der neue Link-Editor im Backoffice (nur Typprüfung).

### Was wurde in dieser Session gemacht (2026-10-21, Abschluss nachts)

- Renées Antwort „Re: App Optik“ (zweite Runde + Ergänzung Zeit/Ferien/Mail) ist komplett umgesetzt, Details in den drei Nachträgen darunter. PDF `~/Downloads/TeamHub-Mitarbeiter-App-neuer-Stand.pdf` (32 Ansichten, 6 Seiten) und Antwortmail liegen bei Aleksa zum Versand.
- **Offen:**
  - Erster echter Test von Timebutler-Verbinden und Postfach-Verbinden mit dem Konto einer Mitarbeiterin
  - Auf der Timebutler-Verbinden-Seite fehlen noch der Link „Passwort vergessen?“ (Timebutler `/do?ha=pwd&ac=3`) und ein Hinweis für Konten, die sich nur „Mit Microsoft anmelden“ (dann erst in Timebutler ein Passwort setzen). Angeboten, nicht gebaut.
  - Push bei neuen Chat-Nachrichten
  - Medien im Chat
  - Live schalten, sobald Netlify wieder läuft
- Mitarbeiterinnen brauchen **keinen eigenen API-Schlüssel**, sie melden sich mit ihrem normalen Timebutler-Zugang an.

### Nachtrag 2026-10-21 nachts — Zeit & Ferien und Posteingang in der App

Die Inhaberin ergänzt: Zeit-/Ferienerfassung und Mail fehlen noch, sie sollen sinnvoll und ansprechend in der App stehen. Bisher waren beides nur Links.

- **Function `timebutler`: seit 21.10. spät auf API v2** (`https://app.timebutler.com/api/v2`). v1 mit Firmen-Schlüssel ist verworfen.
  - Der hinterlegte Schlüssel `TIMEBUTLER_API_KEY` ist ein persönlicher v2-Token (`tb_…`). v1 antwortet darauf 401.
  - v2 arbeitet **immer für die angemeldete Person** (eigene Stempeluhr, eigene Anträge). Deshalb verbindet jede Mitarbeiterin ihr eigenes Konto einmal: `POST /oauth2/token` mit `grant_type=password` und `client_id=public`, bei 2FA zweiter Schritt `mfa_totp`.
  - Gespeichert wird nur der rotierende Refresh-Token plus Zugriffstoken, verschlüsselt mit `MAILBOX_KEY`, in `timebutler_accounts` (Migration `0031`). Ist der Refresh-Token einmal verbraucht, wird der Datensatz neu geladen, falls eine parallele Anfrage schon erneuert hat. Sonst gilt `reconnect`.
  - Aktionen:
    - `status`: Büro sieht dazu die Abdeckung, am 21.10.: 47 von 50 Personen haben unter ihrer Firmen-Mail ein Timebutler-Konto, Timebutler kennt 49 aktive
    - `connect`, `disconnect`, `overview`
    - `clock`: `/time-clock/start|pause|resume|stop`, beachtet `*OnlyOnTerminal`
    - `request`: `POST /absence-requests`, also **Ferien direkt in der App beantragen**
    - `withdraw`: `DELETE /absence-requests/{id}`
  - Der Admin-Token dient nur dem Abgleich `GET /employees` (Firmen-Mail vorhanden?).
  - ⚠️ **Noch nicht mit einem echten Mitarbeiterinnen-Konto getestet.** Getestet: Endpunkte und Antwortaufbau mit dem Admin-Token, Fehlanmeldung `invalid_grant`. Erster echter Test: eine Person verbindet sich in der App. **Nie mit fremden Tokens stempeln.**
  - Spezifikation: `https://app.timebutler.com/api/v2/openapi.json`
- **Function `mailbox`** (neu, deployt):
  - eigenes Firmenpostfach bei Cyon, IMAP `s065.cyon.net:993`, das ist der Server hinter `mail.beautylounge.ch` (Dovecot); SMTP `:465`, weil Supabase 587 sperrt
  - schlanker IMAP-Client in der Function, MIME über `npm:postal-mime`
  - Aktionen `status|connect|disconnect|list|message|send` (Senden legt eine Kopie in „Gesendet“ ab und markiert die Ausgangsmail als beantwortet)
  - Passwort je Person in `mail_accounts` (Migration `0030`, RLS ohne Policies), AES-GCM mit Secret `MAILBOX_KEY` (gesetzt 21.10.)
  - Getestet: Verbindung und Fehlanmeldung ab Supabase, Literal-/Umlaut-Parsing lokal
  - ⚠️ **Noch nicht mit einem echten Postfach getestet** (keines hier hinterlegt). Erster Test: eine Person verbindet ihr eigenes Postfach in der App.
- **App:**
  - `src/Time.tsx`: Verbinden (mit 2FA-Schritt), Stempeluhr mit Tagessoll, Ferienring + genehmigt/beantragt/krank, Wochenbalken, eigene Anträge mit Zurückziehen/Stornieren, Ferienantrag als Formular. `DateField` zeigt das Datum selbst formatiert, darüber liegt unsichtbar der Datumswähler des Geräts.
  - `src/Mail.tsx`: Verbinden-Karte, Posteingang mit Ungelesen, Mail lesen (HTML im abgeschotteten iframe), Antworten, Weiterleiten, Neu
  - Menü-Einträge und zwei Knöpfe auf „Heute“
  - `ExternalTool` entfernt
  - Lokale Beispieldaten nur im Dev-Server mit `localStorage th-demo=1` (für die Ansichts-PDF)

### Was wurde in dieser Session gemacht (2026-10-21 spät) — zweite Feedback-Runde der Inhaberin („Re: App Optik“)

Ihre Antwort: Fokus auf sauberes Wissen, News, Tages-/Wochen-/Monatslisten, Chat und Lernen untereinander; Termine und Performance „sind ja nichts Neues“, das haben die Mitarbeiterinnen in der Phorest-App. Ihre Vorlagen-Screenshots (BeautyHub/GlowTools-Mockups) liegen nicht im Repo.

- **Migration `0029_fokus_wissen_news_chats.sql`** (eingespielt):
  - News-Kategorien Wichtig/Schulung/Team/Salon (alte Studio/Marketing → Salon, Pflicht/Hygiene → Wichtig)
  - RPC `news_progress()`: „8 von 12 bestätigt“ je Pflicht-News, Zielgruppe wie `news_for_me`, ohne Büro
  - `wiki_runs` (gelesen einmal je Person, Durchgänge beliebig oft) + Leserecht auf eigene `wiki_views`
  - `employees.about` + RPC `update_my_about`
  - Team-Chats `chat_rooms`/`chat_members`/`chat_messages`: Studio-Räume je Filiale, Raum „Ganzes Team“, Direkt- und Gruppenchats per RPC `start_chat`, Zugriff über `chat_can`, Realtime auf `chat_messages`
  - Ticket-Art `Learning`: für alle Studios lesbar, Trigger `learning_quiet` verhindert Facility-Mail und Leitungs-Push, Storage-Policy `learning_media_read` für deren Fotos/Videos
- **App:**
  - News als grosse Bildkarten mit Zeit-Badge und Bestätigungsbalken; ohne eigenes Bild ein Studiofoto
  - Wissen in fünf Hauptbereichen (`AREAS`/`areaOf` in `src/lib/wiki.ts`, Treatment-/Hygiene-Titel per Regex, sonst Thema → Bereich) mit persönlichem Prozentbalken, Bereichsseite mit Themen-Chips und Häkchen
  - Artikel im Schritt-Modus: `ol`, Absätze mit fettem Anfang (Import-Protokolle „**1. Nagelhaut entfernen**-…“) und Zwischentitel werden Schritte zum Abhaken, kurze Zeilenläufe/`ul` werden Checklisten, Hinweise zur roten Regel; voller Durchgang = Eintrag in `wiki_runs` („2× durchgemacht“); unten fest „Gelesen & bestätigen“ + „Frage an Marc“
  - Profil mit grossem Foto, „Persönliches“ (selbst gepflegt), „Nachricht schreiben“
  - Reiter **Chats** statt Marc (Marc oben angeheftet, öffnet seinen Chat mit Zurück-Knopf, `BenniChat` hat dafür `onBack`); `src/Chats.tsx` mit Hub, Raum (Realtime), Personenauswahl, Punkt für ungelesene in der Navigation
  - Melden & Ideen mit drittem Knopf **Learning** (Feed mit Video/Foto, „Hilfreich“, Kommentare), „Wissen teilen“ im Wissen
  - Startseite ohne „Gleich dran“, Marc-Kundenkarte und „Heute im Studio“, dafür Pflicht-News gross, Lernstand-Kachel, Chats, Weiterlernen, Geteiltes; Kundentermine/Kundenhistorie/Performance im Menü unter „Aus Phorest“
  - Backoffice News: Kategorien wie in der App
- **Begründung gegenüber der Inhaberin:** Termine/Schichten („Mein Tag“) stehen im Projektplan als Kernmodul, Kundenhistorie + Marc zur Kundin waren ihr Wunsch vom 20.10., Performance ihr Wunsch vom 25.09. Deshalb bleiben sie erreichbar, nur nicht mehr vorne.
- **Offen:** Push bei neuer Chat-Nachricht fehlt noch (`notify` kennt Chats nicht). Fotos/Videos im Chat fehlen. Bereichszuordnung ist fest im Code, nicht im Backoffice einstellbar. Artikel mit reinem Fliesstext bleiben Fliesstext, bis jemand sie in Schritte gliedert.
- PDF für die Inhaberin neu: `~/Downloads/TeamHub-Mitarbeiter-App-neuer-Stand.pdf`. Die Beispiel-Einträge für die Aufnahmen (Direktchat, Learning, Lesefortschritt, Profiltext) sind per ID wieder gelöscht.
- Weiter nur lokal, weil Netlify pausiert ist.

### Was wurde in dieser Session gemacht (2026-10-21, Abschluss)

- **Anmeldung am Handy neu** (Commit `6aeb883`): oben das Empfangsfoto (`public/hero-empfang.jpg`, unten abgerundet), Sprachwahl als weisse Pille auf dem Foto, darunter Logo, „TeamHub“, Zeile „Melde dich mit deiner E-Mail-Adresse an.“ und das Formular, alles zentriert. Am Desktop bleibt das Bild links (`login-studio.webp`), rechts jetzt ebenfalls zentriert. Anlass: Aleksa fand die Seite ohne Bild und linksbündig verloren.
- **PDF „neuer Stand“ für die Inhaberin** gebaut (`~/Downloads/TeamHub-Mitarbeiter-App-neuer-Stand.pdf`, 24 Ansichten, Stand 21.10.), Aleksa schickt sie. Skripte in claude-team `ai-team/assets/beautylounge-teamhub/app-ansichten/`.
- **Herkunft „Meine Performance“:** Wunsch der Inhaberin aus dem Update-Meeting 25.09. (Phorest-Performancetool per Schnittstelle, zusammen mit der Umfragefunktion), **nicht** im Projektplan/Vertrag. Beides gebaut 20.10. nachts — bei einer Abrechnung von Zusätzen gehören die zwei dazu.
- **Offen aus dem Feedback (aktueller Stand):** Phorest-Hilfe als Wissen für Marc, Kundentermine in Phorest-Farben, „Learning“ (Videos teilen) in Melden & Ideen, Ziele im Phorest-Stil, Chats zwischen Mitarbeiterinnen, Antwort zur Aushilfe (geht schon: Mitarbeiterinnen tragen ihre Tage ein, die Leitung fragt über den Einsatzplan an). Erledigt: Wissen auf 6 Themen + Beliebtheit, Farben, Schrift, Gesicht, Home-Knopf, Kontaktdaten, Ziele nur Leitung.
- ⚠️ Weiter nur lokal: Netlify pausiert, live ist der Stand vom 19.10.

### Nachtrag 2026-10-21 abends — Assistent heisst Marc

- Benni heisst jetzt **Marc** (voller Name Marc Beau), wie Beautylounge ihn intern nennt. Geändert in App, Backoffice, Übersetzungen und den Functions `assistant` (Anweisung: früher Benni, wer ihn so nennt, meint ihn), `newsdraft`, `phorest`, `transcribe`, alle neu deployt. Code-Namen (`BenniChat`, `benni_chats`, `public/benni.jpg`) bleiben bewusst.

### Nachtrag 2026-10-21 nachmittags — Mitarbeiter-App im Stil B (Aleksas Wahl)

- **Farben nach Wichtigkeit:** Tokens `duty` (Pflicht), `note` (Wichtig/Aktion), `learn` (Learning), `studio`, `done`, `plum` in `src/index.css`, Zuordnung in `src/tones.ts` (`toneOf` nach Tag/Name, `tileTone` für Kacheln). Schrift in der App etwa 1,5 px grösser (Mobile, Todos, Quiz, Umfrage, Benni-Chat).
- **Benni hat ein Gesicht:** `public/benni.jpg` (3D-Entwurf) ersetzt die Kugel in `BMark`/`BenniAvatar`, beim Arbeiten pulsierender Ring.
- **Heute:** Foto-Kopf mit Begrüssung und Schicht, drei Kacheln (Checkliste, Pflicht offen, Für dich), „Gleich dran“ mit Terminfarbe, Benni-Karte zur nächsten Kundin (Zusatzverkauf), Pflicht-News als Karten.
- **Wissen:** Foto-Karte „Meistgelesen“, farbige Themen-Kacheln (6 sichtbar, Rest aufklappbar), „Beliebt“. Beliebtheit zählt `wiki_views` (Migration `0028`, je Person und Tag einmal) über RPC `popular_articles`. Artikel: Etiketten, Hinweise als rote Karten, nummerierte Listen als Schritt-Karten.
- **News:** Foto-Karten mit farbigem Etikett, Filter in Farbe, eigener Lesestatus.
- **Home-Knopf** oben rechts auf jeder Unterseite. Fotos `public/hero-empfang.jpg`, `public/hero-studio.jpg` aus den eigenen Studios.

### Was wurde in dieser Session gemacht (2026-10-21) — Feedback der Inhaberin zur App

- **Umgesetzt:** Kontaktdaten von Kundinnen (Telefon, E-Mail, Adresse, Geburtstag) liefert die Function `phorest` nur noch an Leitung und Büro (`seesContact`); Mitarbeiterinnen sehen unscharfe Platzhalter (`src/ContactLock.tsx`), Suche per Telefon/E-Mail ist für sie gesperrt (`contact_search_forbidden`), Benni nennt keine Kontaktdaten. Ziele legt nur die Leitung an (Migration `0027`, Knopf in „Meine Performance“ nur für Leitung). Performance und persönliche Ziele anderer sehen Mitarbeiterinnen schon vorher nicht (RLS `goals_read`, `performance` nur eigene).
- **Design:** zwei Richtungen als Canvas (Artifact „TeamHub App · Design-Richtungen“): Farben nach Wichtigkeit (Pflicht/Wichtig/Learning/Studio/Erledigt), Schrift 17 px, Benni mit Gesicht (zwei Entwürfe), Home-Knopf oben auf Unterseiten. Aleksa hat Richtung B gewählt (siehe Nachtrag nachmittags).
- **Offen aus dem Feedback:** Phorest-Hilfe als Wissen für Benni (Phorest Learning), Wissen auf ~6 Themen reduzieren + nach Beliebtheit sortieren (braucht Lesezählung), Kundentermine in Phorest-Farben, Melden & Ideen um „Learning“ (Videos teilen) erweitern, Ziele im Phorest-Stil, Chats zwischen Mitarbeiterinnen, Antwort zur Aushilfe-Logik.

### Was wurde in dieser Session gemacht (2026-10-20)

- **Demo mit der Inhaberin 20.10. 12:00 (Google Meet), lokal gezeigt:** grundsätzlich zufrieden. **Offen: Design der Mitarbeiter-App** — Sie schickt Verbesserungsvorschläge anhand eines PDFs mit 24 nummerierten Ansichten (claude-team `ai-team/assets/beautylounge-teamhub/app-ansichten/`, dort auch die Skripte zum Neu-Aufnehmen; Bilder/PDF bewusst nicht im Repo).
- **Vorgeschlagen (Ablauf-PDF, claude-team `…/vorstellung-2026-10-20/`):** Fr 23.10. Schulung Pilotteam → Pilot bis Fr 30.10. → Go-Live Mo 02.11. Von Beautylounge bis Freitag: Pilotteam, Netlify-Abo (9 USD), Timebutler-API-Token, Facility-E-Mail. Zum Go-Live Supabase Pro empfohlen (tägliche Sicherung).
- ⚠️ **Live ist noch der Stand vom 19.10.** (Netlify-Deploys pausiert). Alles aus den Nachträgen unten läuft nur lokal; nach dem Netlify-Upgrade einmal pushen/deployen und `teamhub.beautylounge.ch` prüfen.
- **Supabase Auth:** `rate_limit_email_sent` war 2/Stunde → 1000, `smtp_max_frequency` 60 → 5 s (gilt live).
- **Noch zu tun:** Testkonten nach der Demo zurücksetzen (Abschnitt „Testkonten für die Demo“), der Inhaberin ein Büro-Konto anlegen (Adresse fehlt), Design-Runde nach ihrem Feedback.
- Code dieser Session: Nachträge „vormittags“ bis „mittags (4)“ unten, Migrationen `0022`–`0026`.

### Nachtrag 2026-10-20 mittags (4) — Favicon, Meldungen löschen

- Favicon und App-Symbole (`public/favicon.svg`, `icon-192.png`, `icon-512.png`) zeigen das B aus dem Logo, weiss auf Olive. Vorher Vite-Blitz bzw. Platzhalter „bl“.
- Meldungen und Ideen löschen (Migration `0026`): Büro alle, Filialleitung die ihres Studios, im Backoffice auf der Meldungsseite. Zuerst Foto/Video aus `ticket-photos`, dann die Zeile (Kommentare, Stimmen, Verlauf per CASCADE). Das Protokoll hält das Löschen fest.

### Nachtrag 2026-10-20 mittags (3) — Direktlinks

- `src/lib/start.ts` liest die Startadresse, bevor die App sie aufräumt. `?open=<ziel>` öffnet die Mitarbeiterin-App an einer Stelle (home, tasks, todos, ai/benni, wiki, menu, book, clients, perf, tickets, events, onboarding, me, team, install, news-list, conn, time, news:<id>, ticket:<id>), auch für Leitung und Büro am Desktop. `?bo=<seite>` öffnet das Backoffice auf einer Seite (overview, book, news, tasks, tickets, events, standby, learn, team, performance, wiki, settings, benni, me); nicht erlaubte Seiten fallen auf die Übersicht zurück. Genutzt im Ablauf-PDF der Vorstellung (claude-team `ai-team/assets/beautylounge-teamhub/vorstellung-2026-10-20/`).

### Nachtrag 2026-10-20 mittags (2) — Wissen neu im Backoffice, Lernziel für Freitext-Quiz

- **Wissen (`src/admin/Wiki.tsx`, nur Büro):** gleiche Ansicht wie in der App. Themen als Kacheln mit Emoji → Artikel eines Themas → Artikel im Aussehen der App, direkt bearbeitbar. Inhalt sind die Bausteine in `wiki_articles.blocks` (Text, Überschrift, Aufzählung, Nummerierung, Hinweis, Bild, Video hochgeladen oder YouTube, Datei). Plus zwischen den Bausteinen fügt ein, der Griff links ändert Typ, Reihenfolge, entfernt. Enter teilt einen Absatz, markierter Text bekommt fett/kursiv/Link (gespeichert als `**`, `*`, `[Text](Link)` wie beim Import). Vorher waren die 180 importierten Artikel inhaltlich gar nicht bearbeitbar. Beim Speichern wird `body` (Klartext für Suche und Benni) und die Lesezeit aus den Bausteinen erzeugt; ein altes Einzelmedium (`media_url`) wird zum ersten Baustein. Dateien liegen unter `media/wiki/<Sichtbarkeit>/…` und ziehen beim Speichern mit, wenn sich die Sichtbarkeit ändert. Die Übersetzung erneuert sich von selbst (Hash über body + blocks).
- **Themen (Migration `0025`):** Tabelle `wiki_categories` (key = Name klein, emoji), Standard-Emojis in `src/lib/wiki.ts`. Umbenennen per RPC `rename_wiki_category` zieht Artikel, News-Zuordnung und Emoji mit.
- **„Prüfung fällig“ entfernt:** Datum und Filter waren unverständlich. `review_due` bleibt in der Datenbank, „Verantwortlich“ bleibt am Artikel.
- **Onboarding-Vorschlag aus dem alten Wiki** steht jetzt unter Lernen → Lektionen (12 Lektionen, Übernehmen ersetzt die 5 Beispiel-Lektionen), nicht mehr im Wissen.
- **Freitext-Quiz:** Feld „Lernziel für Benni“ mit Erklärung, dazu „Ausprobieren“: Probeantwort, Benni bewertet sofort (Function `quiz` Aktion `try`, nur Leitung/Büro, nichts gespeichert). Bewertungsanweisung geschärft: richtig, wenn der Kern verstanden ist, falsch, wenn ein im Lernziel als wichtig genannter Punkt fehlt.
- ⚠️ **Typprüfung:** `npx tsc --noEmit -p .` prüft nichts (Root-tsconfig mit `files: []`). Richtig ist `npx tsc --noEmit -p tsconfig.app.json`.

### Nachtrag 2026-10-20 mittags — Anmeldung ohne Sperre, Studios wechseln, Rollen, Studio-Aufgaben

- **Anmeldesperre aufgehoben:** Supabase Auth erlaubte nur 2 Anmelde-Mails pro Stunde (`rate_limit_email_sent`) und eine je Adresse pro 60 s. Per Management API gesetzt: `rate_limit_email_sent` 1000, `smtp_max_frequency` 5, `rate_limit_otp`/`rate_limit_verify` 300, `rate_limit_token_refresh` 600. Versand läuft über Resend (eigenes SMTP), deshalb sind die hohen Werte erlaubt.
- **Kundentermine:** alle Studios wählbar, das eigene ist voreingestellt und markiert (Function `phorest` `branch_day` für alle Angemeldeten offen, `team_today` bleibt bei der Leitung). Phorest-Knopf mit Logo (`public/phorest.png`): Computer → `app.phorest.com` (PhorestDesktop im Browser), Android → App `com.phorest.go`, iPhone → App Store `id1584319502`. „Kundin“ in der Oberfläche durch „Kunden“ ersetzt (Aleksas Wunsch, es gibt auch Männer als Kunden).
- **Studio-Aufgaben (Migration `0023`):** eine Aufgabe fürs Studio ist eine Zeile; wer zuerst abhakt, gilt, ein zweites Abhaken wirft `already_done` statt den Namen zu überschreiben. Dialog und App erklären „eine Person reicht“. Büro und Filialleitung mit mehreren Studios können „Alle Studios“ wählen, dann bekommt jedes Studio die Aufgabe einmal.
- **Rollen:** Einstellungen → Rollen zeigt, was Mitarbeiterin, Filialleitung und Büro dürfen und wer welche Rolle hat. Das Büro ändert Rollen dort oder auf der Personenseite (Function `admin-employee` Aktion `set_role`, nie die eigene, wird protokolliert). Stand 20.10.: 5 Büro-Konten, 10 Filialleitungen; **Die Inhaberin hat noch kein Konto.**
- **Meldungen für alle Studios (Migration `0024`):** `tickets.all_studios`; `branch_id` bleibt das Studio der meldenden Person (Zuständigkeit, Rechte), sichtbar ist die Meldung für alle.
- **Profil im Backoffice:** Klick auf den eigenen Namen unten links öffnet „Mein Profil“ (Profilbild, Kontakt, Sprache). Kommentare zeigen das Profilbild der Person.

### Nachtrag 2026-10-20 vormittags — Backoffice neu gestaltet nach den Regeln des feleo-Designsystems

Aleksas Rückmeldung: zu generisch, zu viel Text, Kästen in Kästen, rechte Spalten, nichts sieht klickbar aus, keine Diagramme, Kundendaten wirken wie Fliesstext. Übernommen wurden die bei feleo abgenommenen Regeln (Datenzeilen, flache Listen, Detailseiten mit Zurück, Status als Icon plus Wort, Statistik mit Verläufen, Dialog mit Unschärfe).

- **Bausteine** `admin/kit.tsx`: `Seg` mit gleitender Markierung, `Back`, `Section` (Titel + Zähler + Aktion), `Empty` (ein Satz), `Status` (Icon + Wort), `DataRow` (Bezeichnung links, Wert rechts, Kopieren beim Darüberfahren), `RecordHead` (Link-Icon + Quelle), `ReadOnly` (Schloss + Grund), `RowLink`; Dialog-Hintergrund mit `backdrop-blur`. **Diagramme** ohne Bibliothek in `admin/charts.tsx`: `Donut`, `DonutParts`, `LineChart` (Linie + gestrichelter Vergleich, Hover), `Columns`, `BarList`.
- **Übersicht** `admin/Overview.tsx`: Kennzahlen ohne Kacheln, jede klickbar (Checklisten heute, Pflicht-News, Meldungen, Behandlungen 7 Tage), Termine je Tag aus Phorest mit Vorwoche, Checklisten der letzten 14 Tage als Säulen, Meldungen als Ring, Heute im Studio, Als Nächstes, Startbereitschaft. Büro mit Studio-Umschalter. `phorest` → `performance` liefert dafür `series`/`prev_series` je Tag.
- **Aufgaben** neu (`admin/Tasks.tsx`): Heute je Studio als Tabelle je Checkliste („für alle in Basel 1“, Fälligkeit, wer wann abgehakt hat, Foto) plus Einzelaufgaben mit Frist; Einzelaufgaben anklickbar und bearbeitbar (Frist, für wen, wieder öffnen, löschen); Checklisten als **eigene Seite** mit Punkten zum direkten Bearbeiten, Büro-Listen für die Filialleitung nur lesend mit Begründung.
- **Schulungen & Events**: Liste ohne Seitenspalte, Klick öffnet die Seite des Termins (Datenzeilen, Ring Kommen/Warteliste/Absagen/offen, Teilnehmende filterbar, **Erinnern je Person** und für alle, CSV). `notify` → `remind_event` nimmt `employee_ids`.
- **Aushilfe**: „Wer kann wann“ als Einsatzplan (Personen × 14 Tage, Punkt = kann, Klick fragt an); Anfragen als Liste mit Detailseite (Können/Können nicht, Einteilen, Telefon). Testkonten erscheinen, wenn sie Tage eingetragen haben (markiert).
- **Lernen**: Fortschritt mit drei Ringen; **Lektionen** (vorher Onboarding) mit Studio-Bezug — Migration `0022_lektionen_je_studio.sql`: `onboarding_steps.branch_ids`, Lesen über `in_audience`, Filialleitung schreibt fürs eigene Studio; **Quiz** mit Detailseite (Ergebnisse je Person) und Editor als Seite. „Neues Quiz“ hat die Filialleitung jetzt immer: Lernstoff neu schreiben (wird Pflicht-News mit Quiz) oder an eine eigene News hängen. Fehler behoben: gewählte Zahl bei den Kontrollfragen wurde beim Darüberfahren weiss auf weiss.
- **News** und **Meldungen & Ideen** (`admin/Tickets.tsx`): Liste, Klick öffnet Detailseite (Lesebestätigung je Person bzw. Status/Zuständig/Verlauf). Zuweisen und Status bleiben in der Liste änderbar.
- **Benni** im Backoffice als Vollbild-Chat mit Chatliste (wie in der App), die Seitenleiste ist weg.
- **Kundendaten** im Termin (`Calendar.tsx` `AppointmentSheet`, App und Backoffice): Datensatz mit Link-Icon, Datenzeilen mit Kopieren (Telefon, E-Mail), „Mehr anzeigen“, Historie mit Zähler; Zusatzleistungen („- ohne Achseln“) hängen an der Hauptbehandlung desselben Tages.
- **Personenseite**, **Wissen** (Bearbeiten im Dialog) ohne Kästen.
- Getestet 20.10. im Browser als Filialleitung (alle Seiten oben). Testdaten (Aushilfe-Tage, Lektion) per ID gelöscht.

### Nachtrag 2026-10-20 nachts — Audit gegen Projektplan und Gespräche: Protokoll, Einstellungen, Umfragen, Performance

Abgleich mit Projektplan/Roadmap (18.08.), Vertrag, Gesprächen 25./26.08., Abnahmeprüfung 28.09. und Renées zwei Mails nach dem Update-Meeting 25.09. (Performance-Tool aus Phorest, Umfragefunktion). Beides war bis heute nicht gebaut.

- **Migration `0021_protokoll_umfragen_ziele.sql`** (eingespielt):
  - **Protokoll** `audit_log` per Trigger `audit_row()` auf News, Termine, Anmeldungen, Checklisten, Aufgaben, Meldungen, Personen, Aushilfe, Quiz, Umfragen, Ziele, Wissen, Onboarding, Studios, Skills, Einstellungen; Haken zurücknehmen (Abhaken selbst steht bei den Aufgaben). Speichert wer, wann, was, Studios und geänderte Felder (lange Texte gekürzt, technische Felder wie `i18n`/`notified_at` zählen nicht). Büro sieht alles, Filialleitung ihre Studios und eigene Aktionen. Personen anlegen/sperren/löschen trägt `admin-employee` selbst ein (läuft mit Dienstrechten). Aufbewahrung `app_settings.audit_days` (Standard 365), Cron `teamhub-audit-cleanup` 03:30.
  - **Mitteilungen für Leitung** `employees.notify_prefs` + RPC `set_notify_prefs`. `notify` Schritte 7–11: neue Meldung/Idee im Studio, Zusage auf Aushilfe-Anfrage, Zusammenfassung zum Anmeldeschluss (an die Person, die den Termin angelegt hat), nachgerückt von der Warteliste, Checkliste 30 Min. nach letzter Fälligkeit noch offen (`lead_alerts`, einmal je Studio/Liste/Tag, 06–21 Uhr). Standards je Rolle in `notify` und `admin/Settings.tsx` gleich halten.
  - **Warteliste** `event_registrations.waitlist/promoted_at`: `register_event` gibt jetzt `'ok'|'waitlist'` zurück (statt Fehler „full“), Trigger rückt bei Absage/Abmeldung oder mehr Plätzen automatisch nach.
  - **Umfragen** `polls`, `poll_questions`, `poll_answers` (an News; Auswahl, Mehrfachauswahl, Skala 1–5, Freitext; anonym, Ergebnis für Teilnehmende, Ende). Ergebnisse nur über `poll_results()` (Leitung mit Namen ausser anonym). Übersetzung über `translate` (`poll_questions`). Erinnern: `notify` Aktion `remind_poll`.
  - **Ziele** `goals` (Person oder Team, Kennzahl, Ziel, Zeitraum ≤ 92 Tage).
  - **Fehlerprotokoll** `client_errors` (`src/lib/errors.ts` + `ErrorBoundary`, nur Büro liest, 90 Tage).
  - **Wissen** `wiki_articles.owner_id/review_due` (laut abgestimmtem Wiki-Format jährlich prüfen).
- **`phorest` → `performance`** {from, to, employee_id | branch, totals_only}: Behandlungen (Status PAID), DL-Umsatz laut Terminpreis, Ø je Besuch, Kundinnen, Wunschtermine (`staffRequest`), Online-Anteil (`source = ECOMM_WEB_APP`), Bewertungen (Phorest filtert Reviews weder nach Person noch Datum, deshalb seitenweise neueste zuerst). Vergleich zum gleich langen Vorzeitraum. **Verkaufsumsatz fehlt:** Phorest gibt Verkäufe nicht per GET heraus (`purchase` 500, nur CSV-Exportjob per POST).
- **Oberfläche:** App Menü → **Meine Performance** (`src/Performance.tsx`: Kennzahlen, Ziele, eigene Bewertungen). Backoffice neue Seite **Performance** (je Person, Teamziele, neueste Bewertungen, CSV) und Block auf der Personenseite. **Einstellungen** (`admin/Settings.tsx`) ersetzt den Reiter Studios: Mitteilungen (inkl. Push an diesem Gerät), Protokoll (`admin/Protocol.tsx`), Export (Aufgaben-Nachweis je Monat inkl. offener Aufgaben, Teilnehmende, Lesebestätigungen, Umfrage, Team, alles CSV für Excel mit `;` und BOM, `src/lib/csv.ts`); nur Büro: Allgemein (Beispielinhalte, Protokoll-Aufbewahrung, E-Mail-Versand), Studios (`admin/Studios.tsx`), System (Fehler, Zugriffe auf Kundendaten). **News** lassen sich jetzt bearbeiten und bekommen eine Umfrage (Fragen fest, sobald jemand geantwortet hat). **Schulungen & Events:** Warteliste (Tab in der Teilnehmerübersicht, App-Knopf „Auf die Warteliste“) und **Jahresplan**.
- Getestet 20.10. nachts: News mit Umfrage als Filialleitung an das Testkonto, Antwort als Mitarbeiterin in der App, Ergebnis in App und Backoffice; Ziel in der App; Warteliste per Skript (ok → waitlist → Absage → nachgerückt); Protokoll mit allen Schritten; Performance je Person und Studio mit echten Phorest-Zahlen; Rechte (Mitarbeiterin bekommt für ein Studio nur Summen, sonst 403); Fehlerprotokoll. Testdaten und ihre Protokollzeilen per ID gelöscht.

### Nachtrag 2026-10-20 vormittags — Backoffice für die Filialleitung neu (Audit)

- **Gemeinsamer Baukasten** `src/admin/kit.tsx`: eigenes Dropdown `Select` (Suche ab 8 Einträgen, Gruppen, öffnet per Portal und klappt nach oben, wenn unten kein Platz ist) statt nativer Auswahllisten, dazu `Modal`, `InfoTip` (Erklärtext als ⓘ neben dem Titel statt eigener Textspalte), `Seg`, `Chips`, `Dot`. Formulare laufen jetzt in Dialogen statt inline.
- **Module je Bereich** in `src/admin/`: `Team.tsx` (Liste mit Filter Funktion/Studio/Rolle, Klick öffnet eine ganze Personenseite mit Zurück und „1 von 8“ vor/zurück, Profilbild, Kontakt mit Kopieren/Anrufen wie in der App, Phorest-Schichten, Lernstand), `Tasks.tsx` (Heute je Studio anklickbar: welche Aufgabe offen/erledigt, von wem, wann, Foto; Vortage wählbar; Zugewiesen; Checklisten), `Events.tsx` (farbige Zusagen/Absagen/offen, Detail mit Teilnehmerliste, „Erinnern“ an alle ohne Antwort, Anlegen/Bearbeiten), `Standby.tsx` + `src/standby.ts` (Aushilfe anfragen und einteilen, „Wer kann wann“), `Learn.tsx` (Fortschritt je Person, Quiz, Onboarding, Einstellungen), `News.tsx` (Liste mit Lesestand, Verfassen mit Benni-Entwurf). `Backoffice.tsx` behält Übersicht, Meldungen, Studios, Wissen, Mail.
- **Migration `0020_filialleitung_rechte.sql`** (eingespielt): Filialleitung darf für **eigene Studios** News schreiben (`news_write_lead`, sieht eigene Entwürfe), Quiz zu eigenen News, Events anlegen (`events.created_by`), Studio-Checklisten anlegen/ändern. Prüfung über `my_studios_cover()` (nicht leer, kein Büro, nur eigene Studios). Onboarding-Schritte, globale Vorlagen und Quiz-Einstellungen bleiben beim Büro. Neue Tabellen `standby_requests` + `standby_responses`.
- **Aushilfe-Anfragen:** Filialleitung fragt für Tag/Zeit/Skill an (an alle oder nur an Leute mit eingetragenem Aushilfe-Tag). `notify` schickt Push (Schritt 5) und nach dem Einteilen an die eingeteilte Person (Schritt 6). In der App steht auf Heute „Aushilfe gesucht“ mit „Ich kann“ / „Leider nicht“, nach dem Einteilen „Du hilfst aus“.
- **`notify` → `remind_event`** (Büro oder Filialleitung): Push an alle der Zielgruppe ohne Antwort. **`newsdraft`** jetzt auch für die Filialleitung.
- **Sichtbarkeit:** Filialleitung sieht nur Personen ihrer Studios (Basel 1: 14). Die Rolle Büro sieht alle Studios, das ist der Super-Admin.
- **Sprache:** `store.tsx` übernimmt beim Anmelden die Browsersprache ins Profil, wenn dort DE steht. Wer Tests mit geleertem `localStorage` in einem englischen Browser fährt, stellt damit das Testkonto auf EN um (passiert am 20.10., zurückgesetzt).
- Getestet 20.10. lokal als Filialleitung (Team, Personenseite, Aufgaben Heute/Vortag, Zuweisen, Events, Aushilfe anfragen → zusagen → einteilen → Karte in der App, Lernen, News) und per Skript (RLS: eigenes Studio ja, fremdes Studio und „alle“ nein). Testdaten per ID gelöscht.

### Nachtrag 2026-10-20 früh — Seitenleiste zuklappbar, Abmelden, Diktat-Stopp, Kontrollfragen einstellbar

- **Seitenleiste** (`src/Nav.tsx`, `SideNav`) für App am Desktop und Backoffice: „Einklappen“ unten zeigt nur noch Symbole (oben das „B“ aus dem Logo, `LogoMark`), gilt auf allen Seiten und bleibt im Browser gespeichert (`th-nav-mini`). Unten Profil und **Abmelden**; Abmelden zusätzlich im eigenen Profil.
- **Diktat:** während der Aufnahme „Stopp“ (Text kommt zum Bearbeiten ins Feld) und der Pfeil (sofort senden), dazu Abbrechen.
- **Kontrollfragen einstellbar:** Backoffice → Lernen → „Lernen mit Benni“: Fragen je Lektion (1–5, Standard 3) und „Bestanden ab … richtigen“ (Standard 2). Ändern kann das Büro, die Filialleitung sieht die Werte. Gespeichert in `app_settings` (`learn_questions`, `learn_min_correct`), gelesen über `app_flags()` (Migration `0019`). Benni bewertet jede Antwort (`graded`), `mark_step_done` zählt die richtigen seit dem letzten Aufdecken im Chat und lehnt ab, wenn es zu wenige sind; dann „Nochmal versuchen“ mit neuer Zählung. Getestet: 0/3 und 1/3 nicht bestanden, 3/3 bestanden.

### Nachtrag 2026-10-20 nachts — Aufgaben mit Frist, Kundenhistorie, Wissen-Karten, Benni-Layout

- **Aufgaben, zwei Bereiche:** „Für mich“ (neu, Tabelle `todos`, Migration `0018`) und „Studio-Checklisten“ (die bisherigen Vorlagen, jetzt mit „bis“-Zeit je Liste). Einzelne Aufgaben: eigene To-dos (Frist Heute/Morgen/Datum, optional Uhrzeit) oder von Filialleitung/Büro im Backoffice unter Aufgaben → „Aufgabe zuweisen“ an eine Person oder ein ganzes Studio. Abhaken per RPC `todo_done` (zuständige Person, bei Studio-Aufgaben jede im Studio). RLS über `leads_todo()`. Push über `notify` (Schritt 4, nur wenn jemand anderes zuweist, öffnet `/?open=todos`). Auf „Heute“ steht „Für dich“, sobald etwas offen ist. Benni kennt die offenen Aufgaben und legt auf Wunsch eigene To-dos an (`add_todo`). Testkonten heissen in der Auswahl „(Testkonto)“, weil sie Namen echter Kolleginnen tragen.
- **Kundenhistorie:** Schnellwahl „Deine Kundinnen heute“ (aus `my_day`), Detail mit Kontakt (Mobil, Festnetz, E-Mail mit Kopieren/Anrufen), „Angaben aus Phorest“ (Geschlecht, Geburtstag, Adresse, bevorzugt, zuletzt da, erster Besuch, Treuepunkte, offener Betrag, Erinnerungen, Werbe-Einwilligung — nur was gefüllt ist), Kundennotiz (Phorest-Feld `notes`, geht auch in Bennis Zusammenfassung) und „Frag Benni zu …“ direkt unter der Zusammenfassung (ohne gespeicherten Chat). Phorest füllt laut Stichprobe Geschlecht fast immer, PLZ bei knapp der Hälfte, Geburtstag und Notiz selten.
- **Wissen:** Kategorien als Emoji-Karten statt Fotos (Zuordnung `CAT_EMOJI` in `Mobile.tsx`, Rückfall 📄). `wiki_category_covers()` bleibt in der Datenbank, wird aber nicht mehr genutzt.
- **Benni am Desktop:** Chatliste als eigene Spalte bündig an der Navigation (gruppiert Heute/Gestern/Letzte 7 Tage/Älter), Gespräch mittig (max. 760 px), neuer Chat zentriert mit Vorschlägen. Benni scrollt selbst, die Shell scrollt im Benni-Reiter nicht.
- **Aushilfe-Tage im Profil:** Monatskalender (heute bis drei Monate voraus), vergangene Tage grau.
- **Zeitumstellung:** Tage werden jetzt als Kalendertage gezählt (`addDays` in `store.tsx`, `zDay` in `assistant`, `staff_week` in `phorest`). Vorher stand der 25.10. (Ende Sommerzeit) in „Arbeitszeiten · nächste 7 Tage“ doppelt.

### Nachtrag 2026-10-19 kurz vor Mitternacht — Benni mit Chats, Dateien, Diktat, Kundenkarte und Lernmodus

- **Mehrere Chats** (wie ChatGPT): Tabellen `benni_chats` + `benni_messages` (Migration `0017`, nur eigene per RLS). Die Function `assistant` speichert Frage und Antwort selbst, damit eine Antwort auch ankommt, wenn man den Chat wechselt; Chats laufen parallel (Zustand ausserhalb der Komponenten in `src/BenniChat.tsx`). Titel vergibt `gpt-5.4-nano` beim ersten Satz (`TITLE_MODEL`). Löschen mit zweitem Tipp. Am Handy Liste als Schublade („Chats“), am Desktop Spalte links, im Backoffice als Panel (gleiche Komponente, `variant="panel"`).
- **Gesprächsstand:** Benni macht am gespeicherten Stand bei OpenAI weiter (`previous_response_id`, 25 Tage), kennt also Dateien und Werkzeugergebnisse der vorigen Fragen; bei Modellwechsel oder abgelaufenem Stand die letzten 16 Nachrichten als Text.
- **Eingabeleiste:** Dateien und Fotos (Büroklammer, Einfügen, Ziehen; Fotos auf 1600 px verkleinert; PDF, .docx, .xlsx, .pptx gehen direkt als Datei an OpenAI, CSV/TXT als Text; max. 4 Dateien, 10 MB), Modellwahl Schnell `gpt-5.4-mini` / Standard `gpt-5.6-sol` / Gründlich `gpt-6.1-sol` (merkt sich der Browser), Websuche-Schalter (`web_search`; verträgt sich nicht mit dem JSON-Modus, deshalb dann freies JSON aus dem Text), Diktat.
- **Diktat:** neue Function `transcribe`. Während der Aufnahme geht jede Sekunde der Stand an `gpt-4o-mini-transcribe` (Live-Text, nie zwei Anfragen gleichzeitig), beim Fertig-Haken einmal alles an `gpt-4o-transcribe` mit Studio-Wörtern als Hinweis. Pegelanzeige, Abbrechen, max. 3 Minuten. Kein Google-Dienst des Browsers.
- **Kundenkarte:** Benni darf dem Team Telefon und E-Mail von Kundinnen nennen (Aleksa 19.10.). `phorest` → `client_history` liefert dafür `email`/`phone`; setzt Benni `client_card`, zeigt die App Kontakt (Kopieren, Anrufen, Mail), nächste Termine, letzte Besuche, Notizen und „Ganze Historie“ (springt in die Kundenhistorie).
- **Lernmodus:** Lernkarten als eigene Karten, danach „Bereit für eine Kontrollfrage?“ mit Knöpfen „Ja, frag mich“ / „Erst weiterlernen“. Bei der Frage werden die Karten des Abschnitts weichgezeichnet (Funkeln), zwei Fragen je Schritt, danach `reveal` und Abhaken. Antwortmöglichkeiten mischt der Server. Einstieg „Mit Benni lernen“ öffnet einen neuen Chat.
- **Sprechblasen** mit Name, Uhrzeit und Bild (Benni als Standbild der Kugel, `BenniAvatar`, damit nicht jede Nachricht einen WebGL-Kontext braucht).
- `Avatar` und `ContactRow` liegen jetzt in `src/People.tsx`.

### Nachtrag 2026-10-19 nachts — Audit und Korrekturen (Glocke wieder raus, Kalender neu)

- **Glocke entfernt** (Aleksa: bringt nichts, zu viel). Pflicht-News stehen auf Heute als ruhiger Abschnitt „Bitte lesen“ (Messing-Überschrift, Punkt, Liste), ohne Puls und ohne Knopf.
- **Kalender (Menü → Kalender) neu:** Filter Alles / Meine Termine / Schulungen & Events, Punkte für eigene Phorest-Termine im ganzen Monat (neue Aktion `phorest` → `my_month`, ein Abruf je Monat mit `staff_id`-Filter), Schicht beim gewählten Tag, Liste „als Nächstes“ (springt zum Tag), vergangene Events ohne Knöpfe, „Ich komme nicht“ auch nach Anmeldeschluss.
- **Migration `0014_audit_fixes.sql`** (eingespielt): `leads_branch` und `employees_write_filiale` schliessen das Büro aus (Sicherheitslücke: Filialleitung mit Zusatzstudio „buero“ konnte Büro-Konten per REST ändern), `delete_skill()` entfernt einen Skill überall, `register_event` prüft Skill-Zielgruppe und vergangene Events, `report_device` setzt „Mitteilungen an“ aus `push_subscriptions` statt vom zuletzt geöffneten Gerät.
- **Datenschicht:** Skills und Sprache werden wirklich gespeichert (RPC lief vorher ohne `then` nie los), Sprache springt nicht mehr zurück, alle Seiten bei Tabellen über 1000 Zeilen, Neuladen alle 2 Min. und bei Fokus, Zusatzstudios (`extra_branch_ids`) in Zielgruppen/Berechtigungen, Events mit Skill-Zielgruppe nur für Passende, Beispiel-News nicht mehr im Wissen bei ausgeschaltetem Schalter, fehlgeschlagener Upload bricht ab, Zuweisen setzt den Status nicht mehr zurück, Monatsvorlagen am 29.–31. laufen am Monatsletzten.
- **App:** Push-Tipp öffnet News auch bei laufender App (lädt nach), Ticket-Push öffnet die Meldung, Zurück-Geste (Android) geht eine Ebene zurück, Unterseiten öffnen oben, Benni-Verlauf bleibt erhalten, Onboarding aktualisiert nach Benni, Büro sieht geplante News nicht vorab, fremde Haken nicht rückgängig, Wissen ohne Entwürfe, Kundenhistorie mit kommenden Terminen, Kundentermine „Nur ich / Ganzes Team“ mit klaren Leer-Texten, Netzfehler beim Start meldet nicht mehr ab („Erneut versuchen“), Abmelden meldet Push des Geräts ab.
- **Backoffice:** Filialleitung kommt nicht mehr über die Übersicht in Büro-Bereiche, Kennzahlen nur fürs eigene Studio, „ohne Zuweisung“ = ohne Person, Testkonten (`…@aleksa.ai`) zählen nirgends mit, Gruppe „Büro“ hat Reichweite, Vorlagen **bearbeiten** (auch Vorschläge) und **wieder einschalten**, Skill löschen mit Rückfrage, genaue Fehler beim Anlegen (halbe Person wird zurückgerollt), eigenes Konto nicht deaktivierbar, Benni-Chat mit Meldungs-Knopf, Rückfragen beim Beispiel-Schalter und beim Löschen von News.
- **Bewusst offen:** Quiz-Nachweis der Filialleitung für News-Quiz (braucht RPC), Wissens-Medien beim Wechsel der Sichtbarkeit, Personen bearbeiten (Rolle/Studio), Phorest-Zuordnung neu aufbauen (würde die Demo-Zuordnung löschen), Volltextsuche im Wissen, Kategorien EN/FR einheitlich, Aufgaben/Meldungen für Personen mit Zusatzstudio (Studio-Umschalter).

### Nachtrag 2026-10-19 spätabends — Benni deutlich klüger, Arbeitsschritte, Aufgaben, Glocke

- **Benni (`assistant`, neu geschrieben):** Responses-API mit Nachdenken (`reasoning.effort` Standard `low`, Secret `ASSISTANT_REASONING`), Rückfall auf chat/completions ohne Nachdenken, dann Wissensmodus. ⚠️ Die Responses-API verlangt das Wort „JSON“ in den Eingabe-Nachrichten (nicht nur in `instructions`), deshalb eine `developer`-Nachricht vorn. Im Prompt: wer fragt (Rolle, Studio, Skills), Datum/Uhrzeit Zürich, **Lagebild** (offene Pflicht-News, neueste News, Tagesaufgaben des Studios inkl. Nächstes, Events mit eigener Antwort, eigene Meldungen, Onboarding, Aushilfe-Tage), App-Leitfaden, Regeln (erst Werkzeug, dann antworten; nie „kann ich nicht sehen“ ohne Versuch; Kontaktdaten nie weitergeben).
- **Werkzeuge:** `my_day`, `my_week`, `studio_day` (wer arbeitet, freie Zeiten je Person, alle Termine; Mitarbeiterin nur eigenes Studio), `client_history` (jetzt mit kommenden Terminen), `services` (Katalog mit Dauer/Preis CHF/online), `phorest_read` (nur Filialleitung eigenes Studio ohne Umsätze, Büro alles; Nachschlagewerk der geprüften Endpunkte im Werkzeug), `search_knowledge`, `read_article`, `news`, `onboarding_status`, `mark_step_done`.
- **`phorest` neu:** `read {path}` (nur GET, Allowlist branch/client/voucher, Kundenzugriffe protokolliert), `services {q, branch}`, `branch_day` liefert `free` je Spalte, `client_history` liefert `upcoming`. Geprüft am 19.10.: branch, staff, worktimetable, appointment, service, service-category, package, course, product, room, machine, review, client, voucher.
- **Arbeitsschritte sichtbar:** `{stream: true}` liefert NDJSON `{step, detail}` und am Ende `{done: true, …}`. App/Backoffice nutzen `src/BenniChat.tsx` (`askBenni`, `BenniWorking` mit Schimmer-Text und erledigten Schritten, `BenniText` für Listen/fett).
- **Aufgaben-Seite neu:** Fortschritt oben, je Liste „Jeden Tag · 07:45–07:55“ (Regel der Vorlage + Zeitfenster), deutlicher „Erledigt“-Knopf (mit Kamera bei Fotopflicht), „fällig seit“ in Rot, Erklärung unten.
- **Heute:** Pflicht-News als Messing-Karte mit „Lesen“, **Glocke** oben rechts (Pflicht-News, überfällige Aufgaben, Event-Einladungen ohne Antwort, Status/Kommentare eigener Meldungen, neue News, Onboarding). Gesehen-Stand im Browser (`th-bell-v1`).
- Getestet 19.10. lokal (Handy + Desktop) und per Skript mit allen drei Rollen.

### Nachtrag 2026-10-19 nachts — Benni kennt Termine an jedem Tag

- **Vorher:** Den eigenen Tag bekam Benni nur, wenn die Frage bestimmte Stichwörter enthielt (`isShift`), und nur für heute. „Welchen Termin habe ich morgen um 14 Uhr?“ lief ins Leere.
- **Jetzt:** Werkzeuge `my_day {date}` (Schicht + Termine mit `client_id`, 60 Tage zurück/voraus), `my_week` (Arbeitszeiten 7 Tage), `team_day {date, branch}` (nur Filialleitung für das eigene Studio und Büro). Der Systemprompt nennt Datum und Uhrzeit in Zürich, Benni rechnet „morgen“, „Freitag“ selbst um. Anschlussfrage „Worauf muss ich bei ihr achten?“: Benni ruft `my_day` erneut auf und holt mit der `client_id` die Historie. `phorest` → `my_day` liefert dafür `client_id` mit (die App ignoriert das Feld). Ohne KI-Schlüssel bleibt der alte Weg (nur heute).
- Getestet 19.10. mit den Demo-Konten: Termin morgen 14 Uhr mit Kundin, Historie dazu, Arbeitswoche, „heute frei“, Team morgen in Basel 1.

### Nachtrag 2026-10-19 nachts — Testkonten für die Demo 20.10.

- ⚠️ **Beide Testkonten tragen bis nach der Demo Namen, Funktion und Phorest-Spalte zweier echter Kolleginnen aus Basel 1** (Mitarbeiterin = eine Kosmetikerin, Filialleitung = die Respo), damit die Demo aussieht wie im Betrieb. Die Login-Adressen bleiben die Testadressen. Folgen: Die beiden erscheinen in Team-Listen doppelt, und alles, was in der Demo angelegt wird, steht unter ihrem Namen, also nach der Demo löschen.
- **Rückweg nach der Demo:**
  ```sql
  begin;
  update employees set first_name='Test', last_name='Mitarbeiterin', job_title='Kosmetikerin' where email='info+mitarbeiterin@aleksa.ai';
  update employees set first_name='Test', last_name='Filialleitung', job_title='Respo' where email='info+filialleitung@aleksa.ai';
  delete from employee_phorest where employee_id in (select id from employees where email in ('info+mitarbeiterin@aleksa.ai','info+filialleitung@aleksa.ai'));
  commit;
  ```
  Vor dem Pilot die Testkonten ohnehin ganz löschen (Zeile in `employees` + Auth-Konto).

### Nachtrag 2026-10-19 spät nachts — Benni-Kugel, Netlify-Credits

- **Benni hat ein Profilbild:** schwebende Kugel wie die Feleo-Agenten, in Olivtönen (`src/BenniOrb.tsx`, CSS `.benni-orb` in `index.css`). `BMark` rendert sie überall; `working` lässt sie schneller laufen (Chat wartet, News-Entwurf). Commit `deb189e`. **Noch nicht live**, siehe nächster Punkt.
- ⚠️ **Netlify-Credits (Gratis-Plan des Teams „Beautylounge“):** 300 Credits im Monat, jeder Produktions-Deploy kostet 15, also 20 Deploys. Am 19.10. waren es 20 Commits auf main, danach hat Netlify die Produktions-Deploys pausiert. Die Seite bleibt online (Stand Übersetzung, `6b18994`). Weiter geht es erst nach einem Upgrade oder mit dem neuen Abrechnungszeitraum; dann einmal neu pushen oder in Netlify „Trigger deploy“.
- **Gegenmassnahmen:** `netlify.toml` → `ignore` baut nur, wenn sich `src`, `public`, `index.html`, `package*.json`, `vite.config.ts`, `tsconfig*` oder `netlify.toml` ändern. Doku (`*.md`), `supabase/` (Functions/Migrationen gehen per CLI) und `scripts/` lösen keinen Deploy mehr aus. **Pushes bündeln:** ein Push je fertigem Arbeitsblock, Doku im selben Commit wie der Code, keine Zwischenstände auf main.

### Nachtrag 2026-10-19 spät nachts — Inhalte automatisch auf EN/FR

- **Function `translate`:** `sync` übersetzt kurze Felder (News, Aufgaben-Vorlagen und -Punkte, Onboarding, Events, Quiz-Titel und -Fragen, im Wissen Titel/Kategorie/Kurzfassung) und legt sie je Zeile in `i18n = {h, EN, FR}` ab (Migration 0013). `h` ist der Hash der deutschen Felder: übersetzt wird nur, was neu oder geändert ist. Läuft per Cron `teamhub-translate` alle 10 Min. (Secret wie `teamhub-notify`) und sofort nach jedem Speichern im Backoffice (`retranslate()`). Quiz-Lösungen und `rubric` gehen nie an die Übersetzung.
- **Volltexte im Wissen:** `article {id, lang}` übersetzt erst beim ersten Öffnen auf EN/FR (~10 s), danach aus dem Cache `i18n.full_EN/full_FR` (~1 s). Ändert sich `RULES` in der Function, `RULES_V` hochzählen, dann werden alle Volltexte beim nächsten Öffnen neu übersetzt.
- **Regeln:** Team wird geduzt, Kundinnen in Skripten gesiezt (FR vous); Eigen-, Studio-, Produkt- und Behandlungsnamen bleiben.
- **App:** `tx()` im Store wählt die Sprache des Profils, Rückfall Deutsch. News und Wissen haben den Umschalter „Automatisch übersetzt · Original“ (im Original auch Titel und Kurzfassung deutsch). Getestet auf FR mit der Test-Mitarbeiterin (Heute, Aufgaben, Pflicht-News, Quiz, Wissen).

### Nachtrag 2026-10-19 nachts — KI-Funktionen (OpenAI-Schlüssel von Aleksa als Secret `OPENAI_API_KEY`)

- **Modell:** `gpt-5.6-sol` (Standard in `_shared/openai.ts`, überschreibbar mit Secret `AI_MODEL`/`ASSISTANT_MODEL`; Bilder `gpt-image-2.5-sunburst`, Secret `IMAGE_MODEL`). Liste der freigeschalteten Modelle: `assistant` mit `{action:"models"}` (nur Büro).
- **Benni (Function `assistant`) mit Werkzeugen:** `client_history` (Kundin suchen, bei mehreren Treffern nachfragen), `onboarding_status` + `read_article` + `mark_step_done` (Lernbegleiter: kurzes Häppchen, Kontrollfrage, bei richtiger Antwort Schritt erledigt; Schritte ohne Artikel bekommen den passendsten Wiki-Artikel). ⚠️ Werkzeuge gehen in `chat/completions` nur mit `reasoning_effort: 'none'`. Fällt die KI aus, antwortet Benni im Wissensmodus und gibt `reason` mit.
- **Quiz:** Function `quiz` wertet aus (ersetzt `submit_quiz` im Browser), Freitext-Fragen bewertet die KI gegen die Vorgabe (`rubric`) mit einem Satz Rückmeldung. Editor kann „Freitext“. Beispiel-Quiz hat jetzt eine Freitext-Frage.
- **News-Entwurf (Function `newsdraft`, nur Büro):** Stichworte → Titel, Kurzfassung, Text; Bild auf Wunsch (Storage `media/news/…`, Spalte `news.image_path`, Migration 0011). App zeigt das Bild in der News.
- **Kundenhistorie:** `phorest` Aktionen `client_search` und `client_history` (12 Monate, alle Studios, Termin-Notizen, Namen der Behandelnden aus Phorest, auf Wunsch KI-Zusammenfassung; Kontaktdaten gehen nicht ans Modell). Jeder Zugriff landet in `client_lookups` (Migration 0012, lesbar nur Büro). App: Menü → Kundenhistorie.
- **Behoben (0011):** Seit 0005 konnten Fotos zu Meldungen und Aufgaben-Nachweisen nur von der Absenderin geladen werden; `files_read` wieder vollständig, Meldungsfotos an die Ticket-Rechte gekoppelt.
- **Offen:** Wiki-Aufräumen (Liste von Renée), Timebutler (Firmen-Token von Beautylounge).

### Nachtrag 2026-10-19 spät — Quiz (E-Learning)

- **Migration `0010_quiz.sql`** (eingespielt): `quizzes` (je News ODER Wissensartikel, `pass_pct` Standard 80), `quiz_questions` (single/multi/text, Lösungen nur fürs Büro lesbar), `quiz_attempts` (Nachweis je Person). RPCs `quiz_for_me()` (Fragen ohne Lösung), `submit_quiz()` (wertet serverseitig aus; bestanden + News → `news_reads.confirmed_at`), `confirm_news()` verlangt bei News mit Quiz ein bestandenes Quiz (`quiz_first`), `open_news()` prüft jetzt `news_for_me()`.
- **App:** `src/QuizRunner.tsx` unter News und Artikeln — Fragen, Auswerten, Ergebnis je Frage richtig/falsch (Lösung wird nicht verraten), nochmal versuchen. Eine Pflicht-News mit Quiz bleibt auf „Heute“, bis das Quiz bestanden ist.
- **Backoffice „Lernen“** (Büro bearbeitet, Filialleitung sieht ihr Studio): Liste mit „x von y bestanden“, Editor (Eine/Mehrere richtig, Antworten markieren), Nachweis je Person mit Datum oder bestem Ergebnis.
- Beispiel-Quiz (3 Fragen) zur Beispiel-Pflicht-News „Neue Hygienerichtlinie“, verschwindet mit dem Beispiel-Schalter.
- **Freitext-Fragen mit KI-Bewertung fehlen noch** (Spalte `rubric` ist da, `submit_quiz` zählt `text` noch nicht): sobald der OpenAI-Schlüssel da ist.
- Getestet 19.10.: Lösungen per REST nicht lesbar, Bestätigen ohne Quiz abgelehnt, 67 % nicht bestanden, 100 % bestanden und bestätigt, Editor speichert. Testversuche gelöscht.

### Nachtrag 2026-10-19 abends — Ausbau nach Update-Meeting 25.09.

- **Migration `0009_ausbau_oktober.sql`** (eingespielt): `app_flags()` + `app_settings.demo_data`, `job_groups(title)` (Filialleitung, Kosmetikerinnen, Lernende, Büro aus `job_title`), News-Spalten `audience_groups/_skills/_people` + `news_for_me()` in der RLS, Ideen fürs ganze Team sichtbar (Meldungen weiter nur Meldende + Leitung), Filialleitung darf Meldungen ihres Studios bearbeiten, `tickets.media_kind` (Foto/Video), Tabellen `ticket_comments`, `ticket_votes` (nur Ideen), `standby_days` (Pikett), `event_registrations.coming` + RPC `decline_event`, `event_counts` zählt nur Zusagen.
- **Beispielinhalte-Schalter** im Backoffice unter Studios (gilt für alle, löscht nichts; Filter clientseitig über `is_sample`). Steht auf an.
- **News-Zielgruppe:** Studios, Gruppen, Skills (Schnittmenge) oder einzelne Personen (dann nur diese), Live-Zähler. `notify` nutzt dieselbe Regel.
- **Melden & Ideen:** Foto oder Video, Kommentare (Verlauf), Unterstützen bei Ideen, Filter offen/erledigt, Detailansicht in App und Backoffice (`src/TicketParts.tsx`).
- **Profil:** Arbeitszeiten der Woche aus Phorest (neue Aktion `staff_week`, sieben Tagesabfragen, weil Phorest bei Datumsbereich nur einen Eintrag liefert), Anrufen-Knopf, eigene Aushilfe-Tage (8 Wochen).
- **Backoffice „Aushilfe“** (Büro + Filialleitung): Tag wählen, Skills filtern, Telefonnummer, Rangliste eingetragener Tage (60 Tage).
- **Events:** „Ich komme“ / „Ich komme nicht“, Backoffice zeigt Zusagen, Absagen, noch keine Antwort; Erinnerungsmails nur an Zusagen.
- Alles am 19.10. lokal mit Test-Mitarbeiterin und Büro durchgeklickt, Rechte per REST geprüft (News an eine Person sieht nur sie). Testdaten wieder gelöscht.
- **Offen aus Teil 2:** Wiki-Aufräumen (Liste von Renée), Benni entwirft News, Kundenhistorie, Lernbegleiter (alle drei brauchen den OpenAI-Schlüssel bzw. Bennis Anbindung). Danach Quiz.
- **Timebutler (Recherche 19.10.):** API v1 mit Firmen-Token (Admin) liest Nutzer, Abwesenheiten, Resturlaub, Arbeitszeit und kann für jede Person stempeln; API v2 nur persönliche Tokens; keine Webhooks, kein OAuth-Plugin. Empfehlung: v1-Token als Supabase-Secret.

### Nachtrag 2026-10-19

- **Design System (Aleksas Wahl 19.10.):** Olive #495940 / Stein #F5F5F2 / Messing #B08A52 nur für „heute wichtig“, Jost (Titel, Rubriken gesperrt) + Albert Sans (Text), Titel nie fett. Handy Variante B (weisse Gruppen auf Stein, Schicht auf Olive 800), Seitenleisten dunkel Olive mit Logo (`src/Logo.tsx`), Benni als Monogramm statt Funkel-Icon, Status als Punkt + Wort, Kennzahlen ohne Kacheln, Menü als Liste. Tokens in `src/index.css` (alte `sage-*`-Namen zeigen auf die neuen Werte). Referenzseite mit Befund: claude-team `ai-team/assets/beautylounge-teamhub/design-system/index.html`. Backoffice-Unterseiten (News, Aufgaben, Meldungen, Schulungen, Team, Studios, Wissen, Benni-Seitenleiste) ebenfalls überarbeitet: flache Tabellen (`.tbl`), Formulare und Vorschläge als `Panel` auf Stein, Detailspalten als `Side` mit Linie, Rubriken `Sec`, Erklärsätze entfernt. Anmeldung am Desktop mit Studio-Foto `public/login-studio.webp` (Nagelplätze, von Aleksa am 19.10.; weitere Fotos in claude-team `ai-team/assets/beautylounge-teamhub/fotos/`).
- **Live:** `https://teamhub.beautylounge.ch` ist öffentlich, Login per Code dort getestet (Test-Filialleitung). Supabase-URL, Anon-Key und VAPID-Public-Key stehen seit `ad3fb25` als Standard im Code (alle öffentlich), Netlify-Variablen sind dafür nicht mehr nötig. **Kein Handyrahmen mehr** (`useDesktop` in `App.tsx`, Grenze 768 px): am Desktop Mitarbeiterin-App mit Seitenleiste und Inhalt in 760 px Breite, Büro/Filialleitung starten im Backoffice (vollflächig) und wechseln über die Seitenleiste; am Handy immer die App mit Leiste unten, kein Backoffice. Login am Desktop als Karte.
- **Testkonten für die Demo-Übung:** `info+mitarbeiterin@aleksa.ai` (Rolle Mitarbeiterin) und `info+filialleitung@aleksa.ai` (Rolle Filialleitung), beide Studio Basel 1, Name „Test …“. Codes landen per Plus-Adresse im Postfach info@aleksa.ai (geprüft). Test-Mitarbeiterin hängt in `employee_phorest` an der Spalte einer echten Kollegin in Basel 1, „Mein Tag“ zeigt damit echte Termine. ⚠️ Ein `sync_staff` löscht diese Zeile wieder. Test-Filialleitung ohne Phorest-Spalte. ⚠️ **Vor dem Pilot löschen** (Zeile in `employees` + Auth-Konto), sonst zählen sie in Listen und Startbereitschaft mit.

### Nachtrag 2026-10-09

- **Netlify verbunden (Matteo, 08.10.):** Projekt `beautyloungeteamhub`, Site-ID `832aed21-21a5-4615-a0c4-e21411bffe11`, erster Deploy von `main` auf `beautyloungeteamhub.netlify.app`, Zugriff noch „Private“ (401). Aleksa hat `teamhub.beautylounge.ch` in Netlify eingetragen, Status „Pending External DNS verification“.
- **DNS (am 09.10. geprüft):** `teamhub` hat bei Cyon noch A `149.126.4.74` + AAAA `2a01:ab20:0:4::74` (Shared Hosting, 404, selbst signiertes Zertifikat). Matteo soll beide löschen und CNAME `teamhub` → `beautyloungeteamhub.netlify.app` anlegen. Resend-Einträge (`resend._domainkey.teamhub`, `send.teamhub` MX/SPF) bleiben, sie sind davon nicht betroffen. Mail an Matteo als Entwurf bei Aleksa.
- **Noch offen fürs Hosting:** Netlify-Env `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_VAPID_PUBLIC_KEY`; „Private“ erst zum Start lösen; danach Supabase Auth Site-/Redirect-URL auf `https://teamhub.beautylounge.ch` und Login-Code an info@aleksa.ai testen.
- **Railway „Trial Plan Alert“ (08.10., von Matteo weitergeleitet):** Projekt „Teamhub Beautylounge“ seit 09.09. (Workspace „beautyloungeag's Projects“), darin `benni-agent`, `benni-quality`, `Teamhub`. Anhang nicht maschinell lesbar, Plan mit Projekt-Token nicht abfragbar. Empfehlung an Beautylounge: Hobby-Plan, sonst stoppt Benni.

### Nachtrag 2026-10-07

- **Mailversand** (BLTH-20/23/34): Function `mailer` (Resend) + Cron `teamhub-mailer` alle 5 Min (gleicher `x-notify-secret` wie notify). Facility-Meldungen (Art „Meldung“) an `branches.facility_email` oder `app_settings.facility_email`, Einladungen zu neuen Events an die Zielgruppe, Erinnerung `event_reminder_days` vorher an Angemeldete, je Sprache. **Doppelt gesperrt:** Secret `RESEND_API_KEY` fehlt noch UND `app_settings.mail_enabled` = false; Schalter im Backoffice unter Studios (nur mit Schlüssel aktiv). Beim Einschalten wird nichts Altes nachgeschickt (Meldungen > 24 h, Events > 48 h gelten als übersprungen). Protokoll `mail_log`, im Backoffice sichtbar. Migration `0008_mailversand.sql`. Optional `MAIL_FROM`, `APP_URL` als Secrets.
- **Resend live (07.10.):** Schlüssel aus dem PM-Tool (Account „resend_api“) als Secret `RESEND_API_KEY` + `MAIL_FROM`, Auth-SMTP auf `smtp.resend.com`, deutsche Code-Mail aktiv. Domain nach DKIM-Korrektur durch Matteo bestätigt. Testaktionen der Function `mailer` (nur Büro, gehen nur an die eigene Adresse, unabhängig vom Schalter): `test_facility` (jüngste eigene Meldung inkl. Foto-Link), `test_invite` (`event_id`), `test_error` (ungültige Adresse → Fehler im Protokoll). Am 07.10. alle drei an info@aleksa.ai getestet, Testdaten gelöscht.
- **Hosting (Stand 07.10. abends):** Aleksa ist im Beautylounge-Netlify eingeloggt (Login im PM-Tool „Netlify“), sieht dort aber die GitHub-Org `beautyloungeag` nicht: er ist nur externer Collaborator am Repo, kein Org-Mitglied, deshalb kann er die Netlify-GitHub-App weder installieren noch anfragen. Matteo (Org-Owner) wurde per Mail gebeten, die App unter github.com/apps/netlify/installations/new nur für `Teamhub` zu installieren oder Aleksa in die Org einzuladen. Danach: Site anlegen, Env `VITE_SUPABASE_URL/ANON_KEY/VAPID_PUBLIC_KEY`, Auth-Site-URL prüfen. Repo privat = PM-Aufgabe BLTH-57. Fallback ohne GitHub: Netlify Personal Access Token → Deploy per API.
- **PM-Stand 07.10.:** keine überfälligen Aufgaben mehr; BLTH-4/14/22/23 erledigt, Wochenstatus-Aufgaben 40–45 gelöscht (Aleksa schickt keinen). Was nur Renée entscheiden kann, ist auf die Demo 09.10. gelegt, Agenda in BLTH-29. ⚠️ Renée und Matteo sehen alle PM-Docs des Projekts — Entwürfe erst nach Aleksas Freigabe dort ablegen.
- **Code-Mail-Vorlage** `supabase/templates/anmeldecode.html`: Supabase lehnt eigene Vorlagen im Gratis-Tarif ohne eigenes SMTP ab → zusammen mit Resend-SMTP setzen (`PATCH /config/auth` `mailer_templates_magic_link_content`, Betreff „Dein TeamHub-Code: {{ .Token }}“).
- **Zeit & Ferien / Posteingang:** direkte Zugänge zu Timebutler (App/Browser) und Cyon-Webmail. Einbetten verbieten alle drei Dienste (Header geprüft), Details im PM-Doc „Anmeldung, Einbettung und Schnittstellen“.
- **PM-Docs neu:** Betrieb/Konten (§ 5.1), Wiki-Format (Vorschlag), Inhalte/Lücken/Terminfolgen (§ 2.3), Anmeldung/Einbettung. Renée und Matteo sehen die Projekt-Docs.

### Nachtrag 2026-10-05

- **Studios im Backoffice** (Reiter „Studios“, nur Büro): anlegen, umbenennen, Reihenfolge, Phorest-Filial-ID, löschen nur ohne Personen/Verweise. Büro bleibt unten. Rechte über die bestehende RLS `branches_write`.
- **Oberfläche DE/EN/FR** (BLTH-26, Teil Oberfläche): `src/lib/i18n/` — Schlüssel = deutscher Text, Werte `[EN, FR]`, Dateien je Bereich (`common`, `mobile`, `calendar`, `login`). `t()` aus `useApp()`, ausserhalb von Komponenten `tr()`. Gleiches Wort, andere Bedeutung: `'Anmelden|event'`. Platzhalter `{n}`. Prüfen: `node scripts/check_i18n.mjs`. Sprache vor dem Login = zuletzt gewählt bzw. Gerätesprache, danach Profil (`employees.lang`). Übersetzt: Mitarbeiterinnen-App, Login, Kalender, Push-Rahmentexte (Function `notify` bündelt je Sprache). **Bewusst Deutsch:** Backoffice (Büro/Filialleitung) und alle Inhalte aus der Datenbank (News, Wissen, Aufgaben, Skills) — die Inhaltsübersetzung ist der zweite Teil von BLTH-26.
- **Hosting vorbereitet:** `netlify.toml` (SPA-Weiterleitung, `sw.js` ohne Cache). Nicht deployt: Der Netlify-Connector dieser Maschine ist an ein fremdes Konto angemeldet. Beim Einrichten: Env `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_VAPID_PUBLIC_KEY`; in Supabase Auth die neue Adresse als Site-/Redirect-URL eintragen.

### Nachtrag 2026-09-29

- **Push-Mitteilungen (BLTH-27, Commit 160c889):** Function `notify` (News bei `publish_at`, neue Events an Zielgruppe, Meldungs-Status an Meldende; `notified_at` wird vor dem Senden gesetzt). Cron `teamhub-notify` alle 2 Min mit Header `x-notify-secret`; Backoffice ruft `notifyNow` direkt nach Veröffentlichen. Secrets `VAPID_PUBLIC_KEY/PRIVATE_KEY/SUBJECT`, `NOTIFY_SECRET`; `VITE_VAPID_PUBLIC_KEY` in `.env`. Tabelle `push_subscriptions`, `employees.app_installed_at/push_enabled/last_seen_at` (RPC `report_device`). App: Installationsanleitung im Onboarding + Screen `install`, Push-Schalter mit Probe im Profil, Startbereitschaft je Studio im Backoffice. Serverseitig verifiziert; **echtes Gerät erst mit https-Hosting** (iOS nur als Home-Bildschirm-App).
- **Abnahme (BLTH-28):** PM-Doc „Abnahmeprüfung MVP (28.09.2026)“ — 7 erfüllt / 5 teilweise / 3 offen, Blocker nach Schwere.

### Was wurde in dieser Session gemacht (2026-09-28)

- **Prototyp übernommen** (Renée am 25.09. sehr zufrieden) und auf echte Daten umgestellt. Frische Git-Historie nur mit Beispieldaten; der alte Stand mit echten Namen liegt **nur lokal** im Branch `prototyp-echtdaten` (nie pushen).
- **Login + Rollen (BLTH-14):** Supabase-OTP, Selbstregistrierung aus, 50 Mitarbeiterinnen aus der MA-Liste + `info@aleksa.ai` (Büro-Testkonto) importiert, Auth-Konten still angelegt (keine Mail an Mitarbeiterinnen verschickt — belegt). Rollen `mitarbeiterin` / `filialleitung` (Respo, Stv.R) / `buero`, RLS je Rolle getestet.
- **Module (BLTH-15/16/17/19/21/23/25):** Profile+Skills, News (Zielgruppe, Zeitplan, Bestätigen erst nach Öffnen, News→Wissen), Tagesaufgaben (Vorlagen, Nachweis Person/Zeit/Foto), Meldungen & Ideen (Verlauf automatisch), Schulungen (Frist, Kapazität), Mein Tag + Kundentermine live aus Phorest, KI-Reiter.
- **Bisheriges Wiki importiert:** `beautyloungeag/wiki.beautylounge.ch` (Statamic) → 180 Artikel, 363 Bilder, 58 PDFs, 80 YouTube, Zugriffsstufen übernommen. KI-Reiter mit IDF-Ranking: 7/7 Testfragen.
- **Vorschläge aus dem Wiki (warten auf Renée):** 5 Aufgaben-Vorlagen (Kassenabschluss, Wochenreinigung ×3, Putzdienstplan) + Onboarding mit 12 Artikeln — Freigabe im Backoffice. Glossar-Entwurf (49 Begriffe DE/EN/FR) als PM-Doc.
- PM-Tool: BLTH-7, 15, 16, 17, 19, 21, 25 erledigt; Stand/Offenes an den übrigen Aufgaben notiert.

## 2026-11-17 — Checklisten-Rhythmen + Phorest Academy

- **Neue Rhythmen (Renée 16.11.):** „An Wochentagen“ mit Mehrfachauswahl (z. B. Mo + Do = zweimal wöchentlich) und „Alle X Tage“ (2–14, ab Starttag). Eine Regel für alle: `src/lib/recurrence.ts` (`dueOn`, `weekdaysOf`), Kopie `supabase/functions/_shared/recurrence.ts` (Test `tests/recurrence.test.ts` prüft Gleichheit). Benutzt in `store.tsx` (`appliesOn`), Backoffice `admin/Tasks.tsx`, App-Label `Mobile.tsx`, Marc (`assistant/index.ts`, Werkzeug `vorschlag_checkliste` mit `wochentage`, `alle_tage`, `ab_datum`) und `notify`. Migration `20261117120000_aufgaben_rhythmus.sql` (Spalten `weekdays int[]`, `every_days`, `start_day`, `repeat` erlaubt `interval`; `weekday` bleibt = erster Tag, alte Wochenlisten unverändert) live angewendet. Im Backoffice gespeichert und per DB geprüft, Testliste per ID gelöscht.
- ⚠️ **Functions immer mit `--no-verify-jwt` deployen** (es gibt kein `config.toml`). Am 17.11. liefen `assistant` und `notify` kurz mit JWT-Prüfung, sofort korrigiert, Cron-Aufrufe blieben 200.
- **Phorest Academy:** Phorest-Support (Ticket 962322, 17.11.) gibt **keinen** API-Zugang und erlaubt **kein** Einbetten der Videos, nur Direktlinks je Kurs. Neuer Wissensartikel „Phorest Academy: alle Kurse“ (Kategorie `phorest` im Bereich Kundinnen & Kasse) mit allen 13 Kurslinks, Marc verweist darauf.

## Zugänge

- **Supabase** „Teamhub“ `vdekbelklbctqwucibzn` (eu-central-2, Beautylounge-Org, Free-Tier) — erreichbar mit `~/.supabase/access-token` (Aleksa ist Org-Owner). Anon-/Service-Key per Management API `…/api-keys`.
- **GitHub:** `beautyloungeag/Teamhub` und `beautyloungeag/wiki.beautylounge.ch` — **nur per SSH** (`git@github.com:…`). Der Keychain-PAT ist fine-grained und sieht die Kunden-Repos nicht (HTTPS 403, API „Not Found“).
- **Phorest:** Basic-Auth aus Ellas Tool-Secret (aleksa-ai-app, `chat_agent_tool_secrets` für `find_client`) → als Supabase-Secrets `PHOREST_AUTH`, `PHOREST_BUSINESS_ID` gesetzt.
- Lokal: `.env` mit `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` (gitignored), Preview `teamhub` (Port 5190) in claude-team `.claude/launch.json`.

## Architektur

- Vite + React + TS + Tailwind, `src/store.tsx` = Datenschicht (lädt alles je Rolle per RLS, Wissen nur als Liste; Artikelinhalt beim Öffnen).
- Migrationen `supabase/migrations/0001–0008` (Login/Rollen, Module, Beispielinhalte `is_sample`, Phorest-Mapping, Wiki-Import, Wiki-Vorschläge, Mitteilungen, Mailversand).
- Functions (alle `--no-verify-jwt`, prüfen selbst per `current_employee`): `phorest` (my_day, branch_day, team_today, sync_staff), `assistant` (KI-Reiter), `admin-employee` (Person anlegen/deaktivieren), `notify` (Push, Cron + Secret oder angemeldet; `action:test` = Probe an sich selbst).
- Wiki-Import: `scripts/import_wiki.py <wiki-klon>` — wiederholbar, `--no-media` / `--dry`. Medien in `media/wiki/<alle|filialleitung|buero>/…`, Storage-Policy je Stufe.

## Offen / Blocker

1. **Resend-API-Schlüssel** (Beautylounge-Resend, Domain `teamhub.beautylounge.ch`) → eigene SMTP in Supabase. Ohne: Supabase mailt nur an Org-Mitglieder, nur Link statt Code, und der Link wird vom Microsoft-Mailscanner vorab verbraucht. Blockiert Login für alle + Schulungs-Erinnerungen.
2. **Repo privat stellen** (Renée/Matteo, Admin-Recht).
3. **Hosting:** Netlify auf Beautylounge-Konto + Cyon-DNS `teamhub.beautylounge.ch`.
4. **Renée bestätigen:** Wiki-Stand (letzter Commit 29.09.2025), Stufen-Zuordnung (L1 alle / L2 FL+Büro / L3 Büro), Muster-Darstellung (BLTH-8/18), Vorschläge freigeben, Glossar, Name KI „Benni“ vs. Vertrag „Marc Beau“, neue Wünsche (Phorest-Performancetool, Umfragen).
5. **OpenAI-Key** (Beautylounge) für frei formulierende KI; bis dahin Wissensmodus.
6. Nicht gebaut: persönlicher Posteingang in TeamHub (BLTH-24, braucht Entscheidung: IMAP nur mit gespeichertem Postfach-Passwort), Übersetzung der Inhalte (BLTH-26 Teil 2). Facility-/Event-Mails gebaut, aber gesperrt bis Resend.
7. Termine: Vertrag sah Demo 28.09./Pilot 29.09. vor — neue Termine mit Renée schriftlich (§ 2.3).

## Testen ohne echte Konten

Admin-OTP: `POST /auth/v1/admin/generate_link {type:magiclink,email:info@aleksa.ai}` → `email_otp` in der App bei „Ich habe schon einen Code“ eingeben. Für die Mitarbeiterinnen-Sicht das Testkonto kurz auf `mitarbeiterin`/Filiale setzen und danach zurück auf `buero`/`buero`. Nie echte Konten imitieren; Testdaten danach löschen.
