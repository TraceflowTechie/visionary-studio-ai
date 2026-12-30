const ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyz";

/** Random 20-character ID. Avoids crypto.randomUUID, which browsers only expose on HTTPS or localhost. */
export function createId(): string {
  let id = "";
  while (id.length < 20) {
    for (const byte of crypto.getRandomValues(new Uint8Array(32))) {
      // 252 is the largest multiple of 36 below 256; skipping the rest keeps the distribution even.
      if (byte < 252 && id.length < 20) id += ALPHABET[byte % 36];
    }
  }
  return id;
}
