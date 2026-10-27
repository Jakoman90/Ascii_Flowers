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
}
