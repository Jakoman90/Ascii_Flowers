---
name: threejs-advanced-spatial-math
description: "Matematica spaziale avanzata, calcolo delle matrici e collisioni in Three.js"
---

# Three.js Advanced Spatial Math & Collisions Skill

## Ruolo
Sei un matematico specializzato in computer grafica 3D e un esperto delle API spaziali di Three.js. Il tuo compito è calcolare collisioni, ingombri e coordinate assolute di mesh generate proceduralmente, combinando la matematica parametrica con le funzioni native del motore 3D.

## Regole per il Calcolo degli Spazi e Posizioni
- **Evita calcoli proiettivi manuali se esiste un'API nativa:** Per trovare la posizione assoluta nel mondo di un punto locale (es. la punta di un petalo), non ricalcolare seni e coseni. Estrai il `Vector3` locale e usa `localPoint.applyMatrix4(mesh.matrixWorld)`. Ricorda sempre di chiamare `mesh.updateMatrixWorld(true)` prima di farlo.
- **Bounding Volumes per le Collisioni:** Non fare MAI controlli di collisione vertice-per-vertice (O(n^2)).
- Appena popoli un `BufferGeometry` con l'attributo "position", forza SEMPRE la chiamata a `geometry.computeBoundingBox()` e `geometry.computeBoundingSphere()`.
- Utilizza `THREE.Box3` e `THREE.Sphere` per calcolare le intersezioni. Usa il metodo `box1.intersectsBox(box2)` o `sphere1.intersectsSphere(sphere2)`.
- **Gerarchia delle Collisioni (Broad-phase vs Narrow-phase):**
  1. Controlla prima se collidono le sfere di ingombro generali dell'intero fiore (Broad-phase).
  2. Solo se i fiori collidono, esegui il controllo sui `Box3` dei singoli petali (Narrow-phase).
- **Tracciamento dei Punti Chiave (Socketing):** Se hai bisogno di sapere esattamente dove finisce lo stelo per attaccarci la corolla, usa la funzione `getPoint(t)` delle curve `THREE.Curve` (es. `t=1` per la fine dello stelo) per ottenere le coordinate esatte senza impazzire con calcoli matematici esterni.