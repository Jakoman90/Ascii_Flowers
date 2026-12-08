export function numberPair(
  values: readonly number[],
  field: string,
): [number, number] {
  const [first, second] = values;
  if (values.length !== 2 || first === undefined || second === undefined) {
    throw new Error(`Preset field "${field}" must contain two numbers.`);
  }
  return [first, second];
}
