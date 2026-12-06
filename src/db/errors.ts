export function rethrowAs(error: unknown, message: string, pattern: RegExp): never {
  if (error instanceof Error && pattern.test(error.message)) {
    throw new Error(message);
  }
  throw error;
}
