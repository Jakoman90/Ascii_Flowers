import type { FlowerModule } from "../../core/types.ts";
import { peonyGenerator } from "./generator.ts";
import { peony3DBuilder } from "./scene3d.ts";

export * from "./geometry.ts";
export * from "./generator.ts";
export * from "./scene3d.ts";

export const peonyModule: FlowerModule = {
  type: "peony",
  label: "Peonia",
  allowedRoles: ["hero"],
  generator: peonyGenerator,
  scene3d: peony3DBuilder,
  previewCamera: {
    distance: 7.8,
    elevation: 0.72,
    targetY: 0.08,
  },
};
