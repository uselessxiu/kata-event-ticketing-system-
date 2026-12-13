// Not implemented yet: see src/tests/account-recovery.test.ts.
export interface Mail {
  to: string;
  subject: string;
  text: string;
}
export const sendMail = async (_mail: Mail): Promise<void> => {};
