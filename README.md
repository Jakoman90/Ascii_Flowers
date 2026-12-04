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

La pagina mostra il bouquet misto. La composizione può essere modificata in
`src/flowers/registry.ts`; il parametro `seed` rende riproducibile una variante:

```text
/?seed=48291
```

La bozza standalone del tulipano, non ancora inserita nel bouquet, è disponibile
con `flower=tulip`:

```text
/?flower=tulip&seed=48291
```

Il bouquet usa girasoli come fiori principali e papaveri come fiori di
riempimento. Le specie forniscono la propria geometria procedurale, dimensione
misurata della corolla, ruolo di composizione e profilo di scala.
La palette dei papaveri è definita in `src/flowers/flower-presets.json`, con
cinque colori esterni e il cremisi `#8B0000` sfumato verso la base dei petali.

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
- `src/flowers/tulip.ts`: prima bozza procedurale del tulipano;
- `src/flowers/bouquet.ts`: planner size-aware per bouquet omogenei e misti;
- `src/rendering/threeBouquetScene.ts`: costruzione della scena e delle mesh
  procedurali;
- `src/rendering/threeBouquetRenderer.ts`: renderer WebGL, camera, controlli
  e acquisizione del buffer;
- `src/rendering/asciiRenderer.ts`: conversione del buffer WebGL in ASCII;
- `src/styles/`: stile dell’interfaccia.

I fiori sono disposti in strati circolari adattivi basati sulle dimensioni
misurate delle corolle. Il rendering ASCII usa una griglia di 260 colonne per
155 righe, con una scala di caratteri da `.` a `@`.
