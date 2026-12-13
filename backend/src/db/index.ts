// TDD scaffold: there is no database yet.
export const transaction = <T>(work: () => T): T => work();

export const closeDatabase = (): void => {};
