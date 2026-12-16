import type { FlowerModule } from "../../core/types.ts";
import { roseGenerator } from "./generator.ts";
import { rose3DBuilder } from "./scene3d.ts";

export * from "./geometry.ts";
export * from "./generator.ts";
export * from "./scene3d.ts";

export const roseModule: FlowerModule = {
  type: "rose",
  label: "Rosa da giardino",
  allowedRoles: ["hero"],
  generator: roseGenerator,
  scene3d: rose3DBuilder,
  previewCamera: {
    distance: 8.2,
    elevation: 0.76,
    targetY: 0.28,
  },
};
