# Ascii Flowers

Generatore procedurale di fiori 3D colorati per il browser, costruito con
TypeScript, Vite e Three.js. La scena 3D viene renderizzata in WebGL e
convertita in ASCII come passaggio finale, così la geometria, la luce e le
occlusioni restano naturali prima della stilizzazione.

## Installazione

Dalla cartella del progetto:

```powershell
npm.cmd install
```

## Sviluppo

Avvia il server Vite:

```powershell
npm.cmd run dev
```

Il generatore può essere scelto tramite query string:

```text
/?flower=poppy
/?flower=daisy
/?flower=sunflower
/?flower=mixed
```

`mixed` composes one sunflower hero with sixteen secondary poppies and eight
poppy fillers. Species provide their own procedural geometry, measured crown
size, placement role, and scale profile.

## Build

La build di produzione esegue prima il controllo TypeScript:

```powershell
npm.cmd run build
```

## Struttura

La pipeline condivisa è:

```text
FlowerGenerator → bouquet map → Three.js/WebGL → ImageData → ASCII
```

- `src/main.ts`: avvio dell’app, animazione e interazione;
- `src/flowers/`: tipi, preset, generazione dei fiori e composizione del
  bouquet. `bouquetConfig.ts` raccoglie i parametri e i preset;
- `src/flowers/sunflower.ts`: generatore procedurale del girasole;
- `src/flowers/bouquet.ts`: planner size-aware per bouquet omogenei e misti;
- `src/rendering/threeBouquetScene.ts`: costruzione della scena e delle mesh
  procedurali;
- `src/rendering/threeBouquetRenderer.ts`: renderer WebGL, camera, controlli
  e acquisizione del buffer;
- `src/rendering/asciiRenderer.ts`: conversione del buffer WebGL in ASCII;
- `src/styles/`: stile dell’interfaccia.

Il bouquet misto contiene 25 fiori; i bouquet di una sola specie ne contengono
17 per impostazione predefinita. I fiori sono disposti in strati circolari
adattivi basati sulle dimensioni misurate delle corolle. Il rendering ASCII usa
una griglia di 260 colonne per 155 righe, con una scala di caratteri da `.` a `@`.
Il parametro `seed` rende riproducibile una variante, ad esempio
`/?flower=poppy&seed=48291`.
