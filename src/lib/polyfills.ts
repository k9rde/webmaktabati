// Compatibility polyfills for older mobile browsers (Android Chrome < 126 / Safari < 18)
// required by pdfjs-dist v6 so the app never fails on startup.

if (typeof Promise !== 'undefined' && typeof (Promise as unknown as { withResolvers?: unknown }).withResolvers !== 'function') {
  (Promise as unknown as { withResolvers: () => { promise: Promise<unknown>; resolve: (v?: unknown) => void; reject: (e?: unknown) => void } }).withResolvers = function () {
    let resolve!: (v?: unknown) => void;
    let reject!: (e?: unknown) => void;
    const promise = new Promise((res, rej) => {
      resolve = res;
      reject = rej;
    });
    return { promise, resolve, reject };
  };
}

if (typeof URL !== 'undefined' && typeof (URL as unknown as { parse?: unknown }).parse !== 'function') {
  (URL as unknown as { parse: (url: string, base?: string | URL) => URL | null }).parse = function (
    url: string,
    base?: string | URL
  ) {
    try {
      return base !== undefined ? new URL(url, base) : new URL(url);
    } catch {
      return null;
    }
  };
}

export {};
