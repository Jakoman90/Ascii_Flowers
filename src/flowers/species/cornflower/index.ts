import type { FlowerModule } from "../../core/types.ts";
import { cornflowerGenerator } from "./generator.ts";
import { cornflower3DBuilder } from "./scene3d.ts";

export * from "./geometry.ts";
export * from "./generator.ts";
export * from "./scene3d.ts";

export const cornflowerModule: FlowerModule = {
  type: "cornflower",
  label: "Fiordaliso",
  allowedRoles: ["filler", "secondary"],
  generator: cornflowerGenerator,
  scene3d: cornflower3DBuilder,
  previewCamera: {
    distance: 8.0,
    elevation: 0.68,
    targetY: 0.08,
  },
};
