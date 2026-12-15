import type { FlowerModule } from "../../core/types.ts";
import { daisyGenerator } from "./generator.ts";
import { daisy3DBuilder } from "./scene3d.ts";

export * from "./geometry.ts";
export * from "./generator.ts";
export * from "./scene3d.ts";

export const daisyModule: FlowerModule = {
  type: "daisy",
  label: "Margherita",
  allowedRoles: ["filler"],
  generator: daisyGenerator,
  scene3d: daisy3DBuilder,
  previewCamera: {
    distance: 8.4,
    elevation: 0.68,
    targetY: 0.05,
  },
};
