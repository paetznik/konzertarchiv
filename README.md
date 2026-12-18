# Konzertarchiv

Meine Konzert-Mitschnitte und Fotos, sortiert nach Künstler → Tour → Konzert.

- **Daten pflegen:** alles steht in `data.js` (Anleitung oben in der Datei).
  Pro Konzert: Datum, Stadt, Location, YouTube-Links und der Link zum geteilten iCloud-Album.
- **Fotos & Videos aus iCloud:** holt `icloud-fotos.mjs` automatisch.
  Das Album muss in der Fotos-App als „Öffentliche Website“ freigegeben sein.
- **Veröffentlichen:** passiert automatisch über GitHub Actions
  (`.github/workflows/seite.yml`) bei jeder Änderung und jede Nacht.
  Neu laden auf Knopfdruck: *Actions → Seite bauen → Run workflow*.

## Lokal ansehen

```
node icloud-fotos.mjs      # optional: iCloud-Fotos/-Videos holen (Node 18+)
python3 -m http.server     # dann http://localhost:8000 öffnen
```
