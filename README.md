# TEAL Capital – webbplats

Ny webbplats för TEAL Capital AB (privat kredit för nordiska fastigheter).

- **Demo:** https://maxtheccn.github.io/teal-capital/
- **Redigeringsläge för kunden:** https://maxtheccn.github.io/teal-capital/?redigera

Demon är en förhandsversion: den indexeras inte av Google och har redigeringsläget påslaget.

## Redigeringsläget
Öppna redigeringslänken, klicka på en text för att ändra den eller lägg en kommentar. Allt sparas i den egna webbläsaren tills det exporteras som en textfil. Exportfilen förs sedan in i källkoden (`content/en.mjs`) och publiceras med en push.

## Bygga
Kräver bara Node (inga paket att installera).

| Kommando | Resultat |
|---|---|
| `node build.mjs` | förhandsversion i `site/` (noindex, med redigeringsläge) |
| `node build.mjs --launch` | lanseringsversion (indexerbar, utan redigeringsläge) |
| `node build.mjs --base=/teal-capital` | förhandsversion för en undermapp, som på GitHub Pages |
| `node serve.mjs` | visar `site/` på http://localhost:4321 |

## Publicering
- **Demo:** varje push till `main` bygger och publicerar sajten via GitHub Actions (`.github/workflows/pages.yml`).
- **Lansering:** `node build.mjs --launch` och ladda upp `site/` till Netlify. `_redirects` (gamla Wix-adresser) och `_headers` (säkerhetsrubriker) gäller bara där.
- Kontaktformuläret skickas via Netlify Forms. Det fungerar på Netlify men inte på GitHub Pages.

## Struktur
- `content/en.mjs`: all text
- `build.mjs`: sidmallar och bygget
- `src/css`, `src/js`: stil, rörelse och redigeringsverktyget (`src/js/edit.js`)
- `static/`: bilder, typsnitt, logotyp och ikoner
