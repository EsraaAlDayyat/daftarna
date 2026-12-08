// The only runtime API core uses beyond plain JavaScript. Browsers and Node 22 have it built in;
// the Expo app installs it at startup (mobile/src/polyfills.ts) because Hermes does not.
declare const crypto: {
  getRandomValues<T extends Uint8Array>(array: T): T;
};
