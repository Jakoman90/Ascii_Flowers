import type { FlowerModule } from "../../core/types.ts";
import { snapdragonGenerator } from "./generator.ts";
import { snapdragon3DBuilder } from "./scene3d.ts";

export * from "./geometry.ts";
export * from "./generator.ts";
export * from "./scene3d.ts";

export const snapdragonModule: FlowerModule = {
  type: "snapdragon",
  label: "Bocca di leone",
  allowedRoles: ["secondary"],
  generator: snapdragonGenerator,
  scene3d: snapdragon3DBuilder,
  previewCamera: {
    distance: 10.6,
    elevation: 0.34,
    targetY: 0.85,
  },
};
