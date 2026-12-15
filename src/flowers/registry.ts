import { createMixedBouquetGenerator } from "./bouquet.ts";
import { TARGET_BOUQUET_RADIUS } from "./bouquetConfig.ts";
import { lilyGenerator } from "./lily.ts";
import { poppyGenerator } from "./poppy.ts";
import { sunflowerGenerator } from "./sunflower.ts";
import { tulipGenerator } from "./tulip.ts";

export const bouquetGenerator = createMixedBouquetGenerator(
  [
    { generator: lilyGenerator, count: 3, role: "hero" },
    //{ generator: lilyGenerator, role: "secondary" },
    { generator: lilyGenerator, role: "filler" },
    //{ generator: sunflowerGenerator, count: 1, role: "hero" },
    { generator: tulipGenerator, role: "secondary" },
    //{ generator: poppyGenerator, role: "secondary" },
    //{ generator: poppyGenerator, role: "filler" },
  ],
  { targetRadius: TARGET_BOUQUET_RADIUS },
);
