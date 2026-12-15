import type { FlowerModule } from "../../core/types.ts";
import { craspediaGenerator } from "./generator.ts";
import { craspedia3DBuilder } from "./scene3d.ts";

export * from "./geometry.ts";
export * from "./generator.ts";
export * from "./scene3d.ts";

export const craspediaModule: FlowerModule = {
  type: "craspedia",
  label: "Craspedia",
  allowedRoles: ["filler"],
  generator: craspediaGenerator,
  scene3d: craspedia3DBuilder,
  previewCamera: {
    distance: 7.4,
    elevation: 0.35,
    targetY: 0.1,
  },
};
