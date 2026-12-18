/*
  ============================================================
  KONZERTARCHIV – deine Daten
  ============================================================
  Hier pflegst du alles ein. Aufbau:  Künstler → Tour → Konzert

  Pro Konzert:
    id        eindeutiger Kurzname (nur a-z, 0-9, Bindestrich)
    datum     "JJJJ-MM-TT"
    stadt, ort (Location)
    icloud    Link zum geteilten iCloud-Album (in der Fotos-App:
              Album → Personen-Symbol → "Öffentliche Website" an → Link teilen)
    videos    Liste deiner YouTube-Mitschnitte:
                titel   Songtitel
                youtube YouTube-ID oder kompletter Link
                        (z. B. "dQw4w9WgXcQ" oder "https://youtu.be/...")
    fotos     entweder eine Zahl (= Beispielbilder) oder eine Liste
              eigener Bilddateien, z. B. ["fotos/berlin-01.jpg", ...]

  Alles unten sind ERFUNDENE BEISPIELDATEN zum Ausprobieren.
  ============================================================
*/
window.ARCHIV = {
  titel: "Konzertarchiv",
  kuenstler: [
    {
      id: "nordlicht-kollektiv",
      name: "Nordlicht Kollektiv",
      genre: "Indie-Rock",
      farbe: 200,
      touren: [
        {
          id: "nordlicht-polarnacht-2025",
          name: "Polarnacht Tour",
          jahr: 2025,
          konzerte: [
            {
              id: "nordlicht-2025-11-08-hamburg",
              datum: "2025-11-08", stadt: "Hamburg", ort: "Docks",
              icloud: "https://www.icloud.com/sharedalbum/",
              notiz: "Zweite Reihe, Zugabe mit Streichern.",
              fotos: 14,
              videos: [
                { titel: "Eisbrecher", youtube: "", dauer: "4:31" },
                { titel: "Stille Wasser", youtube: "", dauer: "5:02" },
                { titel: "Polarnacht (Zugabe)", youtube: "", dauer: "6:47" }
              ]
            },
            {
              id: "nordlicht-2025-11-15-koeln",
              datum: "2025-11-15", stadt: "Köln", ort: "Palladium",
              icloud: "https://www.icloud.com/sharedalbum/",
              fotos: 9,
              videos: [
                { titel: "Eisbrecher", youtube: "", dauer: "4:28" },
                { titel: "Funkenflug", youtube: "", dauer: "3:55" }
              ]
            }
          ]
        },
        {
          id: "nordlicht-kuestenlinie-2023",
          name: "Küstenlinie Tour",
          jahr: 2023,
          konzerte: [
            {
              id: "nordlicht-2023-05-20-berlin",
              datum: "2023-05-20", stadt: "Berlin", ort: "Columbiahalle",
              icloud: "https://www.icloud.com/sharedalbum/",
              fotos: 11,
              videos: [
                { titel: "Küstenlinie", youtube: "", dauer: "4:10" },
                { titel: "Leuchtturm", youtube: "", dauer: "5:21" }
              ]
            }
          ]
        }
      ]
    },
    {
      id: "mara-vey",
      name: "Mara Vey",
      genre: "Pop / Soul",
      farbe: 340,
      touren: [
        {
          id: "mara-vey-goldene-stunde-2026",
          name: "Goldene Stunde Tour",
          jahr: 2026,
          konzerte: [
            {
              id: "maravey-2026-09-12-muenchen",
              datum: "2026-09-12", stadt: "München", ort: "Olympiahalle",
              icloud: "https://www.icloud.com/sharedalbum/",
              notiz: "Ganzes Konzert vom Innenraum aus gefilmt.",
              fotos: 18,
              videos: [
                { titel: "Goldene Stunde", youtube: "", dauer: "3:48" },
                { titel: "Nachtfalter", youtube: "", dauer: "4:05" },
                { titel: "Bis zum Morgen", youtube: "", dauer: "4:40" },
                { titel: "Medley (Akustik)", youtube: "", dauer: "8:12" }
              ]
            },
            {
              id: "maravey-2026-09-20-frankfurt",
              datum: "2026-09-20", stadt: "Frankfurt", ort: "Festhalle",
              icloud: "https://www.icloud.com/sharedalbum/",
              fotos: 7,
              videos: [
                { titel: "Goldene Stunde", youtube: "", dauer: "3:51" }
              ]
            }
          ]
        }
      ]
    },
    {
      id: "the-paper-harbours",
      name: "The Paper Harbours",
      genre: "Folk",
      farbe: 28,
      touren: [
        {
          id: "paper-harbours-low-tide-2024",
          name: "Low Tide Tour",
          jahr: 2024,
          konzerte: [
            {
              id: "harbours-2024-03-02-leipzig",
              datum: "2024-03-02", stadt: "Leipzig", ort: "Werk 2",
              icloud: "https://www.icloud.com/sharedalbum/",
              fotos: 8,
              videos: [
                { titel: "Low Tide", youtube: "", dauer: "4:44" },
                { titel: "Salt & Paper", youtube: "", dauer: "3:30" }
              ]
            }
          ]
        }
      ]
    }
  ]
};
