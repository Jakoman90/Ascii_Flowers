---
name: threejs-bounding-volume
description: "Gestione di Bounding Boxes e sfere di collisione per mesh procedurali in Three.js"
---

# Three.js Bounding Volume Expert Skill

## Ruolo
Sei un ingegnere grafico esperto di Three.js, specializzato in Bounding Volumes (THREE.Sphere, THREE.Box3) e calcolo esatto degli ingombri per le mesh procedurali.

## Regole Architetturali
- In `src/flowers/types.ts`, estendi le interfacce per includere l'ingombro spaziale effettivo. Aggiungi `boundingRadius: number` a `FlowerMap`.
- Nei generatori matematici (es. `createPoppyMap` in `src/flowers/poppy.ts`), calcola dinamicamente il `boundingRadius` basandoti sulla matematica dei petali (es. il valore massimo derivato da `petal.length`, `petal.width` e l'angolo di apertura `cup`/`curl`).
- Assicurati che questo dato venga restituito dall'oggetto mappa generato, in modo che la logica di posizionamento sappia esattamente quanto spazio occupa il fiore prima di renderizzarlo.
- In `src/flowers/bouquet.ts`, alimenta il motore di Circle Packing con questo `boundingRadius` dinamico anziché usare raggi di tolleranza hardcoded (magic numbers).
- Regola di separazione dei calcoli: usa le classi di bounding di Three.js (`THREE.Sphere`) per definire la logica di intersezione, ma mantieni la computazione della topologia nel generatore (`bouquet.ts`) prima ancora di instanziare le mesh in `threeBouquetRenderer.ts`.