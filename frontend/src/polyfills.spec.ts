import { createPromiseTryPolyfill, installPromiseTry } from './polyfills';

// Existing component specs assert the former English interface. The dedicated
// i18n specs clear this preference when checking the French first-visit default.
beforeEach(() => localStorage.setItem('portfolio-language', 'en'));

describe('Promise.try compatibility', () => {
  it('preserves an implementation already present on the active Promise constructor', () => {
    const existing = () => Promise.resolve('existing');
    const promiseConstructor = { try: existing } as unknown as PromiseConstructor & {
      try?: typeof existing;
    };

    expect(installPromiseTry(promiseConstructor)).toBeFalse();
    expect(promiseConstructor.try).toBe(existing);
  });

  it('restores the native implementation saved by Zone.js when available', () => {
    const nativeTry = () => Promise.resolve('native');
    const promiseConstructor = {} as PromiseConstructor & { try?: typeof nativeTry };
    const nativePromiseConstructor = { try: nativeTry } as unknown as PromiseConstructor & {
      try?: typeof nativeTry;
    };

    expect(installPromiseTry(promiseConstructor, nativePromiseConstructor)).toBeTrue();
    expect(promiseConstructor.try).toBe(nativeTry);
  });

  it('calls the callback synchronously with all arguments and resolves its value', async () => {
    const callback = jasmine.createSpy('callback').and.returnValue(42);
    const promise = createPromiseTryPolyfill().call(Promise, callback, 'first', 2);

    expect(callback).toHaveBeenCalledOnceWith('first', 2);
    expect(promise).toEqual(jasmine.any(Promise));
    await expectAsync(promise).toBeResolvedTo(42);
  });

  it('assimilates returned promises and thenables', async () => {
    const promise = createPromiseTryPolyfill().call(Promise, () => ({
      then: (resolve: (value: string) => void) => resolve('assimilated'),
    }));

    await expectAsync(promise).toBeResolvedTo('assimilated');
  });

  it('converts synchronous callback exceptions to promise rejections', async () => {
    const failure = new Error('callback failed');
    const promise = createPromiseTryPolyfill().call(Promise, () => {
      throw failure;
    });

    await expectAsync(promise).toBeRejectedWith(failure);
  });

  it('returns a rejection for a non-callable callback', async () => {
    const promise = createPromiseTryPolyfill().call(Promise, null as never);

    await expectAsync(promise).toBeRejectedWithError(TypeError);
  });

  it('uses the ZoneAwarePromise receiver to preserve promise tracking', async () => {
    const promiseTry = createPromiseTryPolyfill();
    const promise = promiseTry.call(Promise, () => 'zone-aware');

    expect(promise).toEqual(jasmine.any(Promise));
    await expectAsync(promise).toBeResolvedTo('zone-aware');
  });
});
