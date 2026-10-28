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
FlowerGenerator → Three.js/WebGL → ImageData → ASCII
```

- `src/flowers/types.ts`: contratti comuni per mappe e generatori;
- `src/flowers/poppy.ts`: geometria e shading del papavero;
- `src/flowers/daisy.ts`: geometria della margherita;
- `src/flowers/registry.ts`: registro dei generatori disponibili;
- `src/flowers/flower-presets.json`: palette e parametri dei fiori;
- `src/asciiRenderer.ts`: conversione da pixel buffer ad ASCII colorata;
- `src/threeBouquetRenderer.ts`: scena Three.js con corolla realmente
  orizzontale nel piano XZ, petali con base comune al centro e apertura
  radiale attorno all'asse verticale, superfici parametriche a coppa con
  altezza conica e bordi rialzati, corolle inclinate, centri rialzati e
  proporzionati, stami, steli, luci e rotazione verticale;
- `src/main.ts`: animazione WebGL, conversione ASCII, layout e interazione;
- `src/style.css`: stile della pagina e della canvas.

Il renderer ASCII usa una griglia di 220 colonne per 165 righe, con celle
compatte da 7x11 pixel e avanzamento verticale di 9 pixel. Questa densità
mantiene leggibili i fiori piccoli e riduce i vuoti neri nelle aree chiare
usando una scala di caratteri che va da `.` a `@`.

Il generatore del papavero produce un bouquet di diciotto fiori organizzati in
un anello ellittico con un secondo livello interno. Le corolle mantengono la
scala del singolo fiore e sono sfalsate in profondità per riempire il centro
limitando la sovrapposizione diretta dei petali. Gli steli convergono comunque
verso una base stretta. La geometria del singolo fiore mantiene petali a
coppa, inclinazione e illuminazione 3D. Il colore viene scelto in modo
deterministico tramite `SeededRandom` tra arancione, giallo, rosso, rosa,
bianco e viola; cambiando il seed cambia anche la variante cromatica.
Senza il parametro `seed`, il browser genera un seed casuale a ogni avvio; per
riprodurre una variante si può usare, ad esempio, `/?flower=poppy&seed=48291`.
Ogni fiore sceglie in modo deterministico, a partire dal seed, una tonalità tra
arancione, giallo, rosso, rosa, bianco e viola.
