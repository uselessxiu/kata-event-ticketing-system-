/** SQL has NULL where the models leave a field out; drop those so API responses don't change. */
export const withoutNulls = <T>(row: object): T =>
  Object.fromEntries(Object.entries(row).filter(([, value]) => value !== null)) as T;
