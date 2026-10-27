# Ascii Flowers

Generatore procedurale di fiori ASCII colorati per il browser, costruito con
TypeScript, Vite e PixiJS.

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
FlowerGenerator → ImageData → ASCII → PixiJS texture
```

- `src/flowers/types.ts`: contratti comuni per mappe e generatori;
- `src/flowers/poppy.ts`: geometria e shading del papavero;
- `src/flowers/daisy.ts`: geometria della margherita;
- `src/flowers/registry.ts`: registro dei generatori disponibili;
- `src/flowers/flower-presets.json`: palette e parametri dei fiori;
- `src/asciiRenderer.ts`: conversione da pixel buffer ad ASCII colorata;
- `src/main.ts`: inizializzazione PixiJS, layout e interazione;
- `src/style.css`: stile della pagina e della canvas.

Il generatore del papavero produce un bouquet di cinque fiori con corolle
disposte a ventaglio e steli lunghi che convergono verso una base stretta.
Le corolle sono leggermente ridotte per restare visibili senza perdere la
sovrapposizione. Le istanze hanno un ordine di profondità esplicito: quelle
posteriori vengono disegnate per prime, così petali e steli anteriori coprono
correttamente gli elementi dietro e le ombre ne modificano l'illuminazione.
Ogni fiore sceglie in modo deterministico, a partire dal seed, una tonalità tra
arancione, giallo, rosso, rosa, bianco e viola.
