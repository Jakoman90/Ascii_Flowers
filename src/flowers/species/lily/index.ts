import type { FlowerModule } from "../../core/types.ts";
import { lilyGenerator } from "./generator.ts";
import { lily3DBuilder } from "./scene3d.ts";

export * from "./geometry.ts";
export * from "./generator.ts";
export * from "./scene3d.ts";

export const lilyModule: FlowerModule = {
  type: "lily",
  label: "Giglio",
  allowedRoles: ["hero"],
  generator: lilyGenerator,
  scene3d: lily3DBuilder,
  previewCamera: {
    distance: 8.4,
    elevation: 0.68,
    targetY: 0.05,
  },
};
