export class SeededRandom {
  private state: number;

  constructor(seed: number) {
    this.state = seed >>> 0;
  }

  next(): number {
    this.state = (this.state * 1664525 + 1013904223) >>> 0;
    return this.state / 0x100000000;
  }

  range(min: number, max: number): number {
    return min + (max - min) * this.next();
  }

  integer(min: number, maxExclusive: number): number {
    return Math.floor(this.range(min, maxExclusive));
  }

  choice<T>(values: readonly T[]): T {
    return values[this.integer(0, values.length)];
  }

  weightedChoice<T extends { weight: number }>(values: readonly T[]): T {
    if (
      values.length === 0 ||
      values.some((value) => !Number.isFinite(value.weight) || value.weight <= 0)
    ) {
      throw new Error("Weighted choices require at least one positive finite weight.");
    }

    const totalWeight = values.reduce((total, value) => total + value.weight, 0);
    if (!Number.isFinite(totalWeight) || totalWeight <= 0) {
      throw new Error("Weighted choices must have a positive finite total weight.");
    }

    const selection = this.range(0, totalWeight);
    let accumulatedWeight = 0;
    for (const value of values) {
      accumulatedWeight += value.weight;
      if (selection < accumulatedWeight) {
        return value;
      }
    }
    throw new Error("Unable to select a weighted choice.");
  }
}
