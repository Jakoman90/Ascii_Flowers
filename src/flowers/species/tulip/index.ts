import type { FlowerModule } from "../../core/types.ts";
import { tulipGenerator } from "./generator.ts";
import { tulip3DBuilder } from "./scene3d.ts";

export * from "./geometry.ts";
export * from "./generator.ts";
export * from "./scene3d.ts";

export const tulipModule: FlowerModule = {
  type: "tulip",
  label: "Tulipano",
  allowedRoles: ["secondary", "filler"],
  generator: tulipGenerator,
  scene3d: tulip3DBuilder,
  previewCamera: {
    distance: 8.4,
    elevation: 0.52,
    targetY: 0.05,
  },
};
