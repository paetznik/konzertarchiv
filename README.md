# Konzertarchiv

Meine Konzert-Mitschnitte, sortiert nach Künstler → Tour → Konzert.

- **Daten pflegen:** alles steht in `data.js` (Anleitung oben in der Datei).
  Pro Konzert: Datum, Stadt, Location, YouTube-Links und der Link zum geteilten iCloud-Album.
- **Videos aus iCloud:** holt `icloud-videos.mjs` automatisch aus dem Album jedes Konzerts.
  Nur Videos, Fotos werden nicht übernommen. Das Album muss in der Fotos-App als
  „Öffentliche Website“ freigegeben sein.
- **Veröffentlichen:** passiert automatisch über GitHub Actions
  (`.github/workflows/seite.yml`) bei jeder Änderung und jede Nacht.
  Neu laden auf Knopfdruck: *Actions → Seite bauen → Run workflow*.

## Lokal ansehen

```
node icloud-videos.mjs     # optional: Videos aus iCloud holen (Node 18+)
python3 -m http.server     # dann http://localhost:8000 öffnen
```
