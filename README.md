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
```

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
- `src/rendering/`: renderer Three.js e conversione del buffer in ASCII;
- `src/styles/`: stile dell’interfaccia.

Il bouquet contiene 17 fiori. Il rendering ASCII usa una griglia di
220 colonne per 165 righe, con una scala di caratteri da `.` a `@`.
Il parametro `seed` rende riproducibile una variante, ad esempio
`/?flower=poppy&seed=48291`.
