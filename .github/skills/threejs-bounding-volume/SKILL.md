---
name: threejs-bounding-volume
description: "Gestione di Bounding Boxes e sfere di collisione per mesh procedurali in Three.js"
---

# Three.js Bounding Volume Expert Skill

## Ruolo
Sei un ingegnere grafico esperto di Three.js, specializzato in Bounding Volumes (THREE.Sphere, THREE.Box3) e calcolo esatto degli ingombri per le mesh procedurali.

## Regole Architetturali
- Mantieni `boundingRadius` in `FlowerMap` aggiornato con l'ingombro della corolla. I generatori e `updateFlowerBoundingRadius` usano la matematica dei petali; per i tulipani usa `calculateTulipCrownRadius`.
- Il circle packing di `src/flowers/bouquet.ts` non consuma direttamente `FlowerMap.boundingRadius`: dopo aver applicato la scala della specie e l'eventuale tier filler, calcola `crownRadius` dalle dimensioni dei petali scalati e poi `packingRadius = crownRadius * spacingMultiplier * PACKING_TIGHTNESS`.
- La distanza minima tra i centri è la somma dei due `packingRadius` più `CROWN_GAP`. I valori correnti sono definiti in `src/flowers/bouquetConfig.ts`; non duplicare numeri nel codice e non modificare l'algoritmo per conformarlo a questa skill.
- Il posizionamento dei centri avviene nel generatore prima di istanziare le mesh e usa raggi circolari nel piano del bouquet, non `THREE.Sphere` come test di intersezione.
- `boundingRadius` è invece usato nel post-processing delle collisioni dei petali come controllo preliminare; i bounds 2D dei singoli petali determinano poi le sovrapposizioni da adattare. Questo passaggio non sposta i centri.
- Per mesh già istanziate, usa `THREE.Sphere` o `THREE.Box3` quando sono appropriati per intersezioni e culling; non confondere questi bounds runtime con i raggi di packing pre-render.