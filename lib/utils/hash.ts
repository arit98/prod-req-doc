import { createHash } from 'node:crypto';

/** SHA-256 as lowercase hex — used for artifact checksums and session tokens. */
export function sha256Hex(input: string): string {
  return createHash('sha256').update(input).digest('hex');
}
