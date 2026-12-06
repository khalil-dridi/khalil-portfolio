type PromiseTryCallback = (...args: unknown[]) => unknown;

type PromiseConstructorWithTry = PromiseConstructor & {
  try?: (callback: PromiseTryCallback, ...args: unknown[]) => Promise<unknown>;
};

/** A Promise.try fallback that keeps the receiver constructor (including ZoneAwarePromise). */
export function createPromiseTryPolyfill(): NonNullable<PromiseConstructorWithTry['try']> {
  return function promiseTry(
    this: PromiseConstructor,
    callback: PromiseTryCallback,
    ...args: unknown[]
  ): Promise<unknown> {
    let result: unknown;

    try {
      result = Reflect.apply(callback, undefined, args);
    } catch (error) {
      return this.reject(error);
    }

    return this.resolve(result);
  };
}

/** Installs only when absent, preferring the native method Zone.js saved before patching Promise. */
export function installPromiseTry(
  promiseConstructor: PromiseConstructorWithTry,
  nativePromiseConstructor?: PromiseConstructorWithTry,
): boolean {
  if (typeof promiseConstructor.try === 'function') {
    return false;
  }

  const implementation = nativePromiseConstructor?.try ?? createPromiseTryPolyfill();
  Object.defineProperty(promiseConstructor, 'try', {
    configurable: true,
    enumerable: false,
    writable: true,
    value: implementation,
  });

  return true;
}

const zone = (globalThis as typeof globalThis & {
  Zone?: { __symbol__(name: string): string };
}).Zone;
const nativePromiseSymbol = zone?.__symbol__('Promise');
const nativePromise = nativePromiseSymbol
  ? (globalThis as typeof globalThis & Record<string, unknown>)[nativePromiseSymbol]
  : undefined;

installPromiseTry(
  globalThis.Promise as PromiseConstructorWithTry,
  nativePromise as PromiseConstructorWithTry | undefined,
);
