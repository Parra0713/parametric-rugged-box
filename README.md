# Rugged Box

**English** · [Español](README.es.md) · [Русский](README.ru.md)

**Parametric generator for 3D-printable rugged boxes (FDM).**
Set the inside dimensions and get, in real time, a complete box with hinges,
self-locking latches, a watertight gasket and compartments, ready to print
**with no supports and no hardware**.

**[Open the generator in your browser](https://parra0713.github.io/parametric-rugged-box/)** · [Download the latest release](https://github.com/Parra0713/parametric-rugged-box/releases/latest)

[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Version](https://img.shields.io/github/v/release/Parra0713/parametric-rugged-box?label=version)](https://github.com/Parra0713/parametric-rugged-box/releases/latest)
![No install](https://img.shields.io/badge/install-none-brightgreen.svg)
![Works offline](https://img.shields.io/badge/works-offline-brightgreen.svg)
![English · Español · Русский](https://img.shields.io/badge/languages-English%20·%20Español%20·%20Русский-blue.svg)

![Animation: the box turns, unlatches and opens its lid and compartments, then closes again](docs/img/presentation.webp)

## Contents

- [Gallery](#gallery)
- [Features](#features)
- [Getting started](#getting-started)
- [How to use it](#how-to-use-it)
- [Printing](#printing)
- [Development](#development)
- [How it works](#how-it-works)
- [Contributing](#contributing)
- [License and credits](#license-and-credits)

## Gallery

Every image below comes straight out of the generator: same app, different settings.

![Exploded view of the box](docs/img/exploded.webp)

**Everything is printed.** Base, lid, self-locking latches, pins (printed or plain filament) and a TPU gasket. No screws, no supports.

![Four boxes stacked from L at the bottom to XS on top, at real scale](docs/img/sizes.webp)

**Four size classes, each with its own mechanics.** XS and S (under 90 mm outside) get one hinge and one latch, with plain filament pins and clip caps. M gets two of each with printed pins. L gets Ø5 pins, wider latches, more hinges on long boxes and a gasket in segments when it doesn't fit the bed.

| | |
|---|---|
| <img src="docs/img/patterns.webp" alt="Six boxes with different lid patterns"><br>**Six lid designs.** Plain, hexagon, stripes, cross-braced and two sci-fi patterns, engraved or embossed, plus your own SVG logo. | <img src="docs/img/colors.webp" alt="The same box in three color schemes"><br>**Your colors.** Pick a filament color for each part. The plates can be grouped by color, and the README lists them. |
| <img src="docs/img/shapes.webp" alt="A tiny box, an octagonal box and a large box"><br>**From 20 to 380 mm.** Rounded or octagonal corners. Hinges and latches scale with the box, and big boxes get more of them. | <img src="docs/img/stack.webp" alt="Two stacked boxes"><br>**Stackable.** Ribs on the lid lock into grooves under the box above, straight or following the lid pattern. |
| <img src="docs/img/compartments.webp" alt="Compartments in the base and in the lid, with their lids open"><br>**Compartments.** In the base, the lid or both, with hinged lids and snap-fit or magnetic latches. | <img src="docs/img/pockets.webp" alt="Insert with cutouts for a screwdriver, two wrenches and a tape measure"><br>**Custom cutouts.** Trace each item as a 1:1 SVG. They get packed into the smallest box, with finger cutouts. |
| <img src="docs/img/gridfinity.webp" alt="A box with a Gridfinity baseplate inside and two boxes stacking on Gridfinity feet"><br>**Gridfinity.** Baseplate inside for standard bins, feet underneath, and a separate grid on the lid so boxes stack on each other. | <img src="docs/img/plates.webp" alt="Base and lid printed tilted on a small bed with support fins"><br>**Fits your printer.** Too big for the bed? It prints diagonal or tilted, with support fins built into the STL. |

Sharing the project? There's a ready-made image in [English](docs/img/social-en.jpg), [Spanish](docs/img/social-es.jpg) and [Russian](docs/img/social-ru.jpg) (1280 × 640).

## Features

**The box**

- **Inside** dimensions as input, with separate depths for the base and the lid.
- Knuckle hinges and **self-locking hook latches**, scaled automatically to
  the box size (20 to 380 mm).
- Seal options: **printed TPU gasket**, **1.75 mm TPU filament cord**
  (nothing to print), double labyrinth or simple tongue and groove.
- Rounded or **octagonal** corners, corner ribs, **stackable** (straight
  ribs or the lid pattern itself as the stacking ribs) and **Gridfinity**
  compatible: baseplate inside, feet underneath or both, with the height
  sized for bins of N units and the size set in **columns and rows** of
  cells (the box follows). With feet, the whole box (hinges and latches
  included) fits in its cells and never pushes into the ones next to it.
  Stackable with Gridfinity feet: a separate 42 mm grid locks onto the lid and
  the box above, or any Gridfinity bin, sits on it. On a single row or column
  the grid comes in pieces, each held by two pegs.
- Plain, hexagon, stripes, cross-braced or two sci-fi lid patterns (circuit
  and radial), engraved or embossed, plus **your own SVG logo**.
- **Material saver**: minimum walls, or a ribbed wall (light or as stiff as
  the normal box).

**The contents**

- Base and lid each hold, independently: nothing, a **blank insert**, an
  **insert with custom cutouts** for your items, or **compartments** with
  their own lids. Any combination.
- Custom cutouts from an **SVG tracing** of each item (1:1 scale). Several
  items get packed in the smallest space automatically, with finger cutouts.
- Compartment lids with pivot hinges, a finger well and a **snap-fit** or
  **magnetic** latch (press-fit disc magnets in the size you pick, with a
  suggested count or your own).

**Printing**

- Every part comes out **oriented and support-free**: teardrop holes,
  overhangs ≤ 45° and bridges ≤ 10 mm.
- If a part doesn't fit flat, it goes **diagonal** with easy-to-snap-off
  mouse ears, or **tilted** with a contact bevel, support fins and supports
  built into the STL.
- **Tolerance test**: test pieces that reproduce each joint in its real
  print orientation; the result is saved as a profile for your printer.
- A shadow groove hides the shrink line between floor and walls.

**The app**

- A single `.html` file: no install, works offline.
- 3D view assembled, exploded or as print plates, with an animated opening,
  a cross-section and a "Show" menu to hide the ground or any part.
- Save the box configuration (settings, items and logo) to a file and open
  it later, or copy a link to it.
- Illustrated, animated help for the trickiest settings (the "?" next to
  them).
- A macOS-style interface: settings search (Ctrl/⌘ K), a mark and reset for
  each changed setting, undo that says what it undoes, "My boxes", full
  screen, resizable panels and 23 printers, each with its own icon.
- English, Spanish and Russian (more languages are easy to add), undo and redo,
  light and dark mode, full keyboard support.
- **A color for each part** (common filament colors or your own), and print
  plates arranged your way: fewest plates, by color, by material, evenly
  spread or one part per plate.
- Exports STL per part or per plate plus a `README.txt` with slicer
  settings, assembly steps and everything you need to buy or cut.

Screenshots of the app:

| | |
|---|---|
| ![Recessed latches](docs/captura-cierres.png) | ![Tilted print with support fins](docs/impresion-inclinada.png) |
| ![Compartments with magnets](docs/compartimentos-imanes.png) | ![Octagon box on plates](docs/octogono-placas.png) |

## Getting started

### In the browser

Open **https://parra0713.github.io/parametric-rugged-box/**. Nothing is sent
to any server: the box is computed in your browser and your settings are
only stored there. The language follows your browser; you can change it
in the "More" menu or with `?lang=en` / `?lang=es` / `?lang=ru`.

### Offline

1. Download `rugged-box-vX.Y.Z.html` from the
   [latest release](https://github.com/Parra0713/parametric-rugged-box/releases/latest).
2. Double-click it to open it in Chrome, Edge or Firefox.

The whole program, geometry engine included, lives in that one file.

### From source

Requires [Node.js](https://nodejs.org/) 20 or newer.

```bash
git clone https://github.com/Parra0713/parametric-rugged-box.git
cd parametric-rugged-box
npm install
npm run dev      # http://localhost:5173 with live reload
npm run build    # builds dist/rugged-box.html
```

## How to use it

1. **Box**: enter the inside space you need and the shape.
2. **Contents**: choose what goes in the base and in the lid. For custom
   cutouts, add an SVG tracing of each item.
3. **Lid**: pattern and logo.
4. **Mechanics**: seal type and size class (auto by default).
5. **Printing**: your bed and, once per printer and filament, the tolerance
   test.
6. **Export…**: check the files and open the plates in your slicer.

The card on the right sums up the box. Right under the sizes you see, at a
glance, any warnings and suggestions (for example, how to make it fit flat)
and what you need besides the printed parts (magnets, cord, filament for
pins); click one to open its explanation. Below, one tile per detail
section: sizes for designing inserts, bed, mechanics, finish, parts and log.

## Printing

| Part | Material | Recommended |
|---|---|---|
| Base and lid | PETG, ASA or PLA | 0.2 mm layers, 4–6 walls, 15–25% gyroid. Lid with the decorated face on the bed. |
| Latches | PETG | Lying down, as exported; 5+ walls. |
| Pins | PETG or PLA | Lying on the flat face, 100% infill. |
| Printed gasket | TPU 95A | Slow, 100% infill. With "cord" there's nothing to print: you cut filament. |
| Compartment lids | PETG or PLA | Outer face on the bed, 3+ walls. |
| Inserts | PLA | 2 walls, 0% infill. |

Every export includes a `README.txt` with the settings and assembly steps
for that specific box.

## Development

```bash
npm test               # geometry, bed, assembly, performance, memory, UI and translations
npm run test:sweep     # sweep from 20 to 380 mm (results in logs/)
npm run test:org       # compartments: close, open 0–95°, no supports
npm run test:ui        # UI in a real browser (needs Playwright)
npm run i18n           # translation check
npm run renders        # README images (docs/img), see scripts/renders.mjs
```

```
index.html, src/main.js, src/viewer.js   UI and 3D view (three.js)
src/i18n/                                languages: es.js (source), en.js, ru.js
src/worker.js, src/engineClient.js       geometry threads
src/engine/params.js                     parameters, UI schema and limits
src/engine/engine.js                     part orchestration and print helpers
src/engine/*.js                          hinges, latches, seal, lid, inserts,
                                         compartments, calibration, tilting
src/packer.js, src/content.js            item packing and SVG tracing import
tests/                                   Node and browser tests
docs/                                    design notes and UI guide (Spanish)
```

## How it works

Geometry is built with [manifold-3d](https://github.com/elalish/manifold)
(the CSG engine OpenSCAD also uses) compiled to WebAssembly, in worker
threads so the UI never freezes. Each change first shows a quick preview
(~0.1 s) and then the full model when you let go of the control.

Every design decision (hinge geometry, self-locking latch, gasket sizing,
tilted printing, material saver, calibration, compartments and latches) is
explained in **[docs/DISENO.md](docs/DISENO.md)** (Spanish).

## Contributing

Issues and pull requests are welcome. Before opening one:

- Run `npm test` and, if you touch `src/engine/`, also `npm run test:sweep`.
- If you change the UI, follow the [UI guide](docs/GUIA-INTERFAZ.md) and
  run `npm run test:ui`.
- A new feature adds its case to `tests/budget.test.mjs` (performance budget).
- Every new UI text goes in `src/i18n/locales/es.js` and `en.js`.

### Adding a language

1. `npm run i18n:new -- fr` creates `src/i18n/locales/fr.js` with every key,
   starting from the English text.
2. Translate it using the words makers use in that language (what the
   slicers and forums say: walls, infill, brim, overhang…). Keys you leave
   out fall back to English.
3. Add one line to `LOCALES` in `src/i18n/index.js`.
4. `npm run i18n` and `npm test` must pass.

### Releases

Bump `version` in `package.json` and `VERSION` in `src/engine/params.js`,
build (`npm run build`), write the notes in `docs/releases/vX.Y.Z.md` and
push to `main`. The tag, the release and the site are created automatically.

## License and credits

[MIT](LICENSE).

Ideas and references from the community: Whity's
[Rugged Storage Box](https://printables.com/model/637028-rugged-storage-box-parametric-and-customizable),
the [Gridfinity Rugged Storage Box](https://www.printables.com/model/757297-gridfinity-rugged-storage-box-parametric-and-custo),
the [Parametric Tough Box](https://www.printables.com/model/731210-parametric-tough-box),
Zack Freedman's [Gridfinity](https://gridfinity.xyz/) and
[gridfinity-rebuilt-openscad](https://github.com/kennetek/gridfinity-rebuilt-openscad),
M. Trahan's [support fins](https://github.com/gittrahan/support-fins/wiki)
and Apple's
[Human Interface Guidelines](https://developer.apple.com/design/human-interface-guidelines/).
Full list in [docs/DISENO.md](docs/DISENO.md#fuentes).
