# ProduktScout

ProduktScout ist eine lokale Expo-App zur Sammlung und Bewertung von Produktideen.

## Funktionen

- Produkte lokal speichern
- Produktbilder hinzufügen
- Gruppen erstellen
- Labels vergeben
- Produkte filtern
- Produkte bearbeiten
- CSV-Export

## Voraussetzungen

- Node.js
- Expo
- iOS Simulator oder Expo Go App

## Installation

```bash
npm install
```

Falls nötig:

```bash
npx expo install expo-sqlite expo-image-picker expo-file-system expo-sharing
```

## Lokal starten

```bash
npx expo start
```

Für iOS Simulator:

```bash
i
```

Oder QR-Code mit Expo Go scannen.

## Lokaler Modus

Die App läuft aktuell vollständig lokal.

Gespeichert wird lokal über SQLite:

```text
produktscout.db
```

Es gibt aktuell noch keine Cloud-Synchronisierung und keine echten Online-Gruppen. Gruppen und Produkte existieren nur auf dem jeweiligen Gerät oder Simulator.

## Cache neu starten

Wenn etwas nicht aktualisiert wird:

```bash
npx expo start -c
```

## Projektstruktur

```text
app/(tabs)/index.tsx      Hauptscreen der App
types/product.ts          Produkttypen und Statusdefinitionen
```

## Hinweis

Der aktuelle Stand ist ein lokaler MVP. Für echte Gruppen mit mehreren Nutzern wird später ein Backend benötigt, z. B. Supabase oder Firebase.