# 48H

Landningssida för tjänsten "landningssida på 48 timmar". Statisk sajt (HTML, CSS och JS) utan byggsteg, publicerad på Vercel. Varje push till `main` publiceras automatiskt.

**48H är ett arbetsnamn.** Byt `brand` i `status.json` och titlarna i `index.html` när namnet är bestämt.

## Allt som ändras styrs från `status.json`

Ändra filen direkt på GitHub (pennan uppe till höger), committa, så är sidan uppdaterad efter ungefär en minut.

| Fält | Vad det gör |
| --- | --- |
| `brand` | Namnet i menyn och sidfoten |
| `email` | Kontaktadress. Används för boknings- och påminnelseknappar om inga länkar är satta |
| `bookingUrl` | Länk till bokning eller betalning (till exempel en betallänk eller ett formulär). Tom = knapparna visar "Bokning öppnar snart" |
| `notifyUrl` | Länk till ett formulär för påminnelser om nya platser |
| `prices` | Priserna som visas, inklusive `deposit` (bokningsavgift) och `launch` (lanseringspaketet) |
| `intro` | Lanseringspris: `price`, `total` (antal platser) och `taken` (hur många som sålts). Öka `taken` vid varje bokning. När `taken` når `total` försvinner erbjudandet |
| `drop` | När nya platser släpps: `weekday` (0 = söndag, 1 = måndag …) och `time` |
| `slots` | Platserna. `status`: `ledig`, `bokad` eller `pågår`. Passerade platser döljs automatiskt. Beläggningen för de kommande fyra veckorna räknas ut härifrån |
| `activeBuild` | Bygget som pågår. `null` = sidan visar en tydligt märkt exempelvisning |
| `archive` | Levererade sidor |

### Starta ett bygge

```json
"activeBuild": {
  "name": "Hemlig startup #01",
  "secret": true,
  "start": "2026-12-07T09:00:00+01:00",
  "hours": 48,
  "step": "brief",
  "preview": "/previews/01.jpg",
  "waitingForMaterial": false,
  "paused": false,
  "pausedAt": null,
  "url": ""
}
```

- `step`: `brief`, `text`, `design` eller `live`. Byt när du går vidare.
- `secret: true` döljer förhandsbilden. Sätt `false` när kunden har godkänt att den visas.
- `preview`: lägg en skärmdump i mappen `previews/`. Den blir automatiskt skarpare i fyra steg under bygget.
- `waitingForMaterial: true` visar "Väntar på material från kund".
- `paused: true` och `pausedAt` (tidpunkt) fryser klockan. Vid fortsättning: flytta fram `start` lika mycket som pausen varade och sätt `paused: false`.
- När klockan når noll visas "Levererad" och `url`.

### Lägg till i arkivet

```json
"archive": [
  { "name": "Hemlig startup #01", "url": "https://...", "deliveredIn": "21 h 14 min" }
]
```
