function getRandomBytes(byteCount) {
  const bytes = new Uint8Array(byteCount);
  const cryptoApi = globalThis.crypto;
  if (cryptoApi == null || typeof cryptoApi.getRandomValues !== 'function') {
    throw new Error('crypto.getRandomValues is not available');
  }
  cryptoApi.getRandomValues(bytes);
  return bytes;
}

module.exports = { getRandomBytes };
