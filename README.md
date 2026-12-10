# Collectionism

A dark academia living room that holds personal collections: a whisky cabinet, record crates, a library, a scratch-off atlas and a wardrobe of football shirts, with milestones, ledgers of statistics and a year in review.

`artifact/` is the version that runs as a Claude artifact. It is plain HTML, CSS and JavaScript with no build step.

## Run it locally

```bash
cd artifact
python3 -m http.server 8765
```

Then open http://localhost:8765.

## Inside claude.ai and on its own

| | Inside claude.ai | Served on its own (localhost or any https site) |
|---|---|---|
| Where the collection is saved | The artifact's database | This browser only |
| Photo identification, tracklists, ISBNs not in the catalogue | Asks Claude | Not available |
| Barcode scanner | Reads a photo: claude.ai does not let artifacts open the camera | Live camera feed with a guide box |

## Layout

- `artifact/index.html`, `artifact/styles.css`: the page and its styles
- `artifact/js/`: one file per part
  - `core.js`: store, routing and dialogs
  - `catalog.js`: the bundled catalogues
  - `art.js`: sprite artwork
  - `home.js`: the living room
  - `whiskey.js`, `vinyl.js`, `books.js`, `atlas.js`, `wardrobe.js`: the rooms
  - `scanner.js`: the barcode scanner
  - `add.js`: adding items
  - `milestones.js`, `ledgers.js`: progress and statistics
  - `extras.js`: finder, sound, sharing and the profile menu
  - `boot.js`: the sample collection and start-up
- `artifact/data/`: bundled catalogues and world data (countries, regions, 34,000 towns)
- `artifact/img/`: sprite sheets and room textures, **not in this repository** (see below)

## Images

The sprite sheets and room textures in `artifact/img/` are kept out of this repository because they include product photos, album covers, book covers and kits that are not ours to publish. The folder is ignored by git. The published artifact holds the full set: copy it into `artifact/img/` to run the app with its pictures.
