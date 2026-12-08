---
name: threejs-advanced-spatial-math
description: "Matematica spaziale Three.js e spaziatura effettiva del bouquet Ascii Flowers"
---

# Three.js Advanced Spatial Math & Bouquet Spacing

## Ruolo
Applica la matematica spaziale di Three.js e documenta il sistema di spaziatura effettivamente usato da Ascii Flowers. Il codice in `src/flowers/` è la fonte di verità: questa skill deve essere aggiornata quando il codice cambia, non viceversa.

## Spaziatura del bouquet: comportamento effettivo

Il posizionamento avviene prima di creare le mesh, nel piano 2D delle coordinate del bouquet. Non usa `THREE.Sphere` o `THREE.Box3` per scegliere i centri dei fiori.

Per ogni fiore generato:

1. `buildGeneratedFlower` applica la scala del profilo della specie e, per i filler derivati da altre specie, la scala del tier filler.
2. Calcola il raggio della corolla dalle dimensioni dei petali già scalati:
   - Tulipani: `calculateTulipCrownRadius` campiona la superficie parametrica dei tepali su una griglia assiale `24` × trasversale `12`, applica `TULIP_PETAL_RADIAL_SCALE` (`0.72`) e converte le unità di mondo in pixel di layout.
   - Altre specie: `computeCrownRadius` prende la massima portata orizzontale dei petali visibili, considerando chiusura e curvatura.
3. Calcola il raggio usato dal packing:

   `packingRadius = crownRadius × spacingMultiplier × PACKING_TIGHTNESS`

La distanza minima tra i centri di due fiori è:

`minPairDistance = packingRadiusA + packingRadiusB + CROWN_GAP`

Le distanze sono in pixel di layout. I valori correnti in `bouquetConfig.ts` sono `PACKING_TIGHTNESS = 0.70` e `CROWN_GAP = 0`. I profili specie correnti definiscono `spacingMultiplier`: girasole `1.1`, papavero `0.95`, tulipano `1.125`. Leggere sempre i valori dal codice prima di modificarli.

## Scelta delle posizioni

- Gli hero vengono piazzati per primi. Con due hero, i centri vengono separati della loro `minPairDistance` e distribuiti ai lati del centro con i fattori `0.48` e `0.52`.
- Gli altri fiori vengono ordinati per ruolo: secondari, poi filler. `findBestTangentPosition` genera candidati dalle intersezioni dei cerchi di tangenza e da 24 direzioni per ogni fiore già piazzato. Elimina ogni candidato che viola la distanza minima rispetto a un fiore già presente e sceglie quello valido più vicino al centro del bouquet.
- Un elemento con `count` non definito è adattivo: viene aggiunto finché il suo bordo esterno supera `targetRadius` oppure raggiunge `MAX_ADAPTIVE_FLOWERS_PER_ENTRY` (attualmente `24`). Il raggio target predefinito è `455` px. I filler adattivi possono usare i tier di scala definiti in `bouquetConfig.ts`.
- Se non esiste alcuna posizione valida, il codice genera un errore esplicito; non introdurre fallback silenziosi.
- `distanceMultiplier` viene applicato alle coordinate finali dopo il packing. Tutti i preset correnti usano `1`; un valore diverso può alterare le distanze verificate dal packing e richiede una verifica specifica.

Il preset selezionato è attualmente `conservative`: chiusura `0.62`, variazione `0`, `distanceMultiplier = 1` e gear meshing attivo. I valori attivi e il preset selezionato sono definiti in `bouquetConfig.ts`.

## Correzione delle sovrapposizioni dopo il packing

`adaptPetalsToCollisions` è un post-processing distinto dal posizionamento:

- usa i `boundingRadius` dei fiori per saltare coppie chiaramente distanti;
- valuta poi i bounds 2D dei singoli petali e il loro rapporto di sovrapposizione; rapporti fino a `0.16` non attivano l'adattamento;
- può modificare cupping, curl o tuck dei petali non dominanti;
- non sposta i centri e non esegue nuovamente il circle packing.

Questi bounds 2D sono calcolati dalle funzioni del progetto; non sostituirli con `THREE.Box3` senza cambiare e verificare esplicitamente l'implementazione.

## API spaziali Three.js

- Per convertire un punto locale in coordinate mondo di una mesh già istanziata, aggiorna prima le matrici con `mesh.updateMatrixWorld(true)` e usa `localPoint.applyMatrix4(mesh.matrixWorld)`.
- Per collisioni o culling di mesh istanziate, usa bounding volume adeguati (`THREE.Box3`, `THREE.Sphere`) e aggiorna i bounds dopo aver modificato la geometria.
- Non eseguire controlli vertice-per-vertice O(n²); usa bounds o campionamento parametrico mirato.
- Per il punto finale di una curva `THREE.Curve`, usa `getPoint(1)` quando è disponibile.

## Fonti nel progetto

- `src/flowers/bouquet.ts`: raggi, distanza minima, candidati, ordine di posizionamento e post-processing.
- `src/flowers/geometry.ts`: portata orizzontale, raggio della corolla e bounds dei petali.
- `src/flowers/bouquetConfig.ts`: tightness, gap, raggio target e preset.
- `src/flowers/tulip.ts`, `src/flowers/poppy.ts`, `src/flowers/sunflower.ts`: profili di scala e spaziatura delle specie.
