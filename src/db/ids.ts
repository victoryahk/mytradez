import { getRandomBytes } from 'expo-crypto';

export function createId(): string {
  return uuidVersion4(getRandomBytes(16));
}

function uuidVersion4(bytes: Uint8Array): string {
  if (bytes.length < 16) {
    throw new Error('Not enough random bytes for an id');
  }
  const value = new Uint8Array(16);
  value.set(bytes.subarray(0, 16));
  value[6] = (value[6] & 0x0f) | 0x40;
  value[8] = (value[8] & 0x3f) | 0x80;
  const hex = Array.from(value, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
