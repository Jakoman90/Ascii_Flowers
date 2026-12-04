import { createMixedBouquetGenerator } from "./bouquet.ts";
import { TARGET_BOUQUET_RADIUS } from "./bouquetConfig.ts";
import { poppyGenerator } from "./poppy.ts";
import { sunflowerGenerator } from "./sunflower.ts";
import { tulipGenerator } from "./tulip.ts";

export const bouquetGenerator = createMixedBouquetGenerator(
  [
    { generator: sunflowerGenerator, count: 2, role: "hero" },
    { generator: tulipGenerator, count: 5, role: "secondary" },
    { generator: poppyGenerator, role: "secondary" },
    { generator: poppyGenerator, role: "filler" },
  ],
  { targetRadius: TARGET_BOUQUET_RADIUS },
);
