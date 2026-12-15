import type { FlowerModule } from "../../core/types.ts";
import { poppyGenerator } from "./generator.ts";
import { poppy3DBuilder } from "./scene3d.ts";

export * from "./geometry.ts";
export * from "./generator.ts";
export * from "./scene3d.ts";

export const poppyModule: FlowerModule = {
  type: "poppy",
  label: "Papavero",
  allowedRoles: ["secondary", "filler"],
  generator: poppyGenerator,
  scene3d: poppy3DBuilder,
  previewCamera: {
    distance: 8.4,
    elevation: 0.68,
    targetY: 0.05,
  },
};
