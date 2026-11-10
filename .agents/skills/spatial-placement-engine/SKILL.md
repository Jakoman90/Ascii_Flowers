---
name: spatial-placement-engine
description: "Algoritmi di Circle Packing e distribuzione spaziale per prevenire compenetrazioni"
---

# Spatial Placement Engine & Circle Packing Skill

## Ruolo
Sei un esperto di algoritmi spaziali e distribuzione procedurale per computer grafica. Il tuo compito è sostituire il posizionamento casuale (random jitter) con algoritmi matematicamente stabili (Circle Packing o Poisson Disk Sampling) sul piano XZ per prevenire le compenetrazioni visive.

## Regole Architetturali
- In `src/flowers/bouquet.ts`, modifica la logica di `createLayouts` per implementare il Circle Packing.
- Crea un array interno (es. `const placed: {x: number, y: number, radius: number}[]`) per tracciare il centro e l'ingombro di ogni fiore già convalidato.
- Quando generi coordinate candidate per i fiori nei vari anelli concentrici (`ringRadii`), non assegnare direttamente le coordinate al layout.
- Per ogni coordinata candidata, calcola la distanza euclidea rispetto a tutti gli elementi in `placed`. 
- Applica la regola di collisione: la distanza deve essere strettamente maggiore o uguale alla somma dei raggi (`distance >= currentRadius + candidateRadius`).
- Se rilevi una collisione, altera l'angolo o spingi progressivamente il raggio verso l'esterno fino a trovare uno spazio libero (non intersecante) prima di confermare il `BouquetLayout`.