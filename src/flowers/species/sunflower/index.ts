import type { FlowerModule } from "../../core/types.ts";
import { sunflowerGenerator } from "./generator.ts";
import { sunflower3DBuilder } from "./scene3d.ts";

export * from "./geometry.ts";
export * from "./generator.ts";
export * from "./scene3d.ts";

export const sunflowerModule: FlowerModule = {
  type: "sunflower",
  label: "Girasole",
  allowedRoles: ["hero"],
  generator: sunflowerGenerator,
  scene3d: sunflower3DBuilder,
  previewCamera: {
    distance: 8.4,
    elevation: 0.68,
    targetY: 0.05,
  },
};
