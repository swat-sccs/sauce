import { randomUUID } from 'crypto';

// small replacements for the `uuid` package, which only provided these two helpers

export const uuidv4 = (): string => randomUUID();

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const validate = (value: string): boolean =>
  typeof value === 'string' && UUID_REGEX.test(value);
