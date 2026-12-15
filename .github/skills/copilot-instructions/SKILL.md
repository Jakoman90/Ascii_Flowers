# Project Overview
Ascii Flowers is a procedural 3D flower generator for the browser, rendering WebGL to ASCII in real-time. The core focus is performant procedural geometry and pixel-buffer manipulation.

# Output Rules & Token Optimization
- **MUST** output ONLY the code that has been modified or explicitly requested. Do not print entire files for small changes.
- **MUST NOT** include conversational filler, apologies, or preambles (e.g., "Here is the code you requested").
- **MUST NOT** explain the code logic after the snippet unless explicitly prompted with "explain".
- **MUST NOT** hallucinate external files, libraries, or links.

# Coding Guidelines
- **MUST** use `SeededRandom` for all random generation. The use of `Math.random()` is forbidden to ensure deterministic generation via query strings (`?seed=123`).
- **MUST** write strict TypeScript. Use explicit return types and avoid `any`.
- **SHOULD** heavily optimize mathematical calculations within nested loops (especially in `asciiRenderer.ts`) to maintain 60fps. Avoid re-allocating memory in loops.
- **MUST NOT** use external 3D models. All geometry (stems, petals) MUST be procedurally generated using `BufferGeometry` and parametric math.

# Interaction with Custom Skills
- When generating complex layouts or avoiding object intersection, **MUST** refer to rules in `.agents/skills/spatial-placement-engine/SKILL.md`.
- When calculating petal or flower dimensions, **MUST** refer to `.agents/skills/threejs-bounding-volume/SKILL.md`.
- When structuring the bouquet composition, **MUST** refer to `.agents/skills/botanical-bouquet-architecture/SKILL.md`.
- When implementing spatial algorithms, placement, or procedural geometry, you **MUST** consult and strictly apply the directives found in the `.agents/skills/ directory.`