import { describe, it } from 'mocha';
import { expect } from 'earl';

import { Component, useTransition } from 'react';
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { extractErrorMessage } from 'foxts/extract-error-message';
import { useAsyncStatus } from '.';

function createDeferred<T>() {
  let resolveDeferred!: (value: T | PromiseLike<T>) => void;
  let rejectDeferred!: (reason?: unknown) => void;
  const promise = new Promise<T>((resolve, reject) => {
    resolveDeferred = resolve;
    rejectDeferred = reject;
  });
  return { promise, resolve: resolveDeferred, reject: rejectDeferred };
}

class ErrorBoundary extends Component<
  { children: React.ReactNode, onError: (error: unknown) => void },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError(this: void) {
    return { hasError: true };
  }

  componentDidCatch(error: unknown) {
    this.props.onError(error);
  }

  render() {
    return this.state.hasError ? <span>boundary-fallback</span> : this.props.children;
  }
}

function useMutationWrapper() {
  const status = useAsyncStatus<string>();
  return {
    trigger: status.track,
    reset: status.reset,
    get data() {
      return status.data;
    },
    get error() {
      return status.error;
    },
    get isMutating() {
      return status.isPending;
    }
  } as const;
}

function ServerProbe() {
  const { isPending, data, error } = useAsyncStatus<string>();
  return (
    <span>
      {String(isPending)}|{String(data)}|{error === undefined ? 'undefined' : extractErrorMessage(error)}
    </span>
  );
}

describe('useAsyncStatus', () => {
  it('returns the initial state and stable track/reset functions across re-renders', () => {
    const { result, rerender } = renderHook(() => useAsyncStatus<string>());

    expect(result.current.isPending).toEqual(false);
    expect(result.current.data).toEqual(undefined);
    expect(result.current.error).toEqual(undefined);

    const initialResult = result.current;
    const { track, reset } = initialResult;
    rerender();

    expect(result.current).toExactlyEqual(initialResult);
    expect(result.current.track).toExactlyEqual(track);
    expect(result.current.reset).toExactlyEqual(reset);
  });

  it('tracks a promise through pending -> fulfilled and returns the resolved value', async () => {
    const deferred = createDeferred<string>();
    const { result } = renderHook(() => {
      const { isPending, data, error, track, reset } = useAsyncStatus<string>();
      return { isPending, data, error, track, reset };
    });

    let tracked!: Promise<string>;
    act(() => {
      tracked = result.current.track(deferred.promise);
    });

    expect(result.current.isPending).toEqual(true);
    expect(result.current.data).toEqual(undefined);
    expect(result.current.error).toEqual(undefined);

    let resolvedValue: string | undefined;
    await act(async () => {
      deferred.resolve('ok');
      resolvedValue = await tracked;
    });

    expect(resolvedValue).toEqual('ok');
    expect(result.current.isPending).toEqual(false);
    expect(result.current.data).toEqual('ok');
    expect(result.current.error).toEqual(undefined);
  });

  it('tracks rejection, preserves previous data, clears error on next success, and does not trigger an ErrorBoundary', async () => {
    let boundaryError: unknown;
    let caughtError: unknown;
    const successDeferred = createDeferred<string>();
    const failDeferred = createDeferred<string>();
    const recoveryDeferred = createDeferred<string>();

    function Probe() {
      const { isPending, data = 'none', error, track } = useAsyncStatus<string>();
      return (
        <div>
          <span data-testid="pending">{String(isPending)}</span>
          <span data-testid="data">{data}</span>
          <span data-testid="error">{error ? extractErrorMessage(error) : 'none'}</span>
          <button
            type="button"
            data-testid="succeed"
            onClick={() => {
              void track(successDeferred.promise);
            }}
          >
            succeed
          </button>
          <button
            type="button"
            data-testid="fail"
            onClick={() => {
              void track(failDeferred.promise).catch((err: unknown) => {
                caughtError = err;
              });
            }}
          >
            fail
          </button>
          <button
            type="button"
            data-testid="recover"
            onClick={() => {
              void track(recoveryDeferred.promise);
            }}
          >
            recover
          </button>
        </div>
      );
    }

    render(
      <ErrorBoundary onError={(err) => { boundaryError = err; }}>
        <Probe />
      </ErrorBoundary>
    );

    fireEvent.click(screen.getByTestId('succeed'));
    await act(async () => {
      successDeferred.resolve('good');
      await successDeferred.promise;
    });
    expect(screen.getByTestId('data').textContent).toEqual('good');
    expect(screen.getByTestId('error').textContent).toEqual('none');

    fireEvent.click(screen.getByTestId('fail'));
    await act(async () => {
      failDeferred.reject(new Error('boom'));
      try {
        await failDeferred.promise;
      } catch {
        // handled by click handler
      }
    });

    expect(boundaryError).toEqual(undefined);
    expect(caughtError).toBeA(Error);
    expect(extractErrorMessage(caughtError)).toEqual('Error: boom');
    expect(screen.getByTestId('pending').textContent).toEqual('false');
    // previous data is preserved on error (matching tayori useMutation)
    expect(screen.getByTestId('data').textContent).toEqual('good');
    expect(screen.getByTestId('error').textContent).toEqual('Error: boom');

    // next success clears error
    fireEvent.click(screen.getByTestId('recover'));
    await act(async () => {
      recoveryDeferred.resolve('recovered');
      await recoveryDeferred.promise;
    });
    expect(screen.getByTestId('error').textContent).toEqual('none');
  });

  it('supports callback form including sync returns and sync throws', async () => {
    let renderCount = 0;
    const { result } = renderHook(() => {
      renderCount++;
      const { isPending, data, error, track } = useAsyncStatus<number>();
      return { isPending, data, error, track };
    });

    expect(renderCount).toEqual(1);

    // sync return updates data without flashing isPending
    let syncResult: number | undefined;
    await act(async () => {
      syncResult = await result.current.track(() => 42);
    });
    expect(syncResult).toEqual(42);
    expect(result.current.isPending).toEqual(false);
    expect(result.current.data).toEqual(42);
    expect(result.current.error).toEqual(undefined);
    expect(renderCount).toEqual(2);

    // sync throw records error, leaves isPending false, and rejects returned promise
    const boom = new Error('sync boom');
    let caught: unknown;
    await act(async () => {
      try {
        await result.current.track(() => {
          throw boom;
        });
      } catch (err) {
        caught = err;
      }
    });
    expect(Object.is(caught, boom)).toEqual(true);
    expect(result.current.isPending).toEqual(false);
    expect(result.current.data).toEqual(42);
    expect(Object.is(result.current.error, boom)).toEqual(true);
    expect(renderCount).toEqual(3);

    // sync return after an error clears error and updates data
    await act(async () => {
      await result.current.track(() => 43);
    });
    expect(result.current.data).toEqual(43);
    expect(result.current.error).toEqual(undefined);
    expect(renderCount).toEqual(4);

    // async callback form
    const deferred = createDeferred<number>();
    let asyncPromise!: Promise<number>;
    act(() => {
      asyncPromise = result.current.track(() => deferred.promise);
    });
    expect(result.current.isPending).toEqual(true);

    let asyncResult: number | undefined;
    await act(async () => {
      deferred.resolve(99);
      asyncResult = await asyncPromise;
    });
    expect(asyncResult).toEqual(99);
    expect(result.current.isPending).toEqual(false);
    expect(result.current.data).toEqual(99);
    expect(result.current.error).toEqual(undefined);
  });

  it('tracks custom non-native PromiseLike thenables', async () => {
    const { result } = renderHook(() => {
      const { isPending, data, track } = useAsyncStatus<string>();
      return { isPending, data, track };
    });

    const inner = createDeferred<string>();
    const thenable: PromiseLike<string> = {
      // eslint-disable-next-line sukka/unicorn/no-thenable -- testing PromiseLike support
      then(onfulfilled, onrejected) {
        // eslint-disable-next-line promise/prefer-catch -- forwarding PromiseLike.then arguments
        return inner.promise.then(onfulfilled, onrejected);
      }
    };

    let tracked!: Promise<string>;
    act(() => {
      tracked = result.current.track(thenable);
    });
    expect(result.current.isPending).toEqual(true);

    let out: string | undefined;
    await act(async () => {
      inner.resolve('custom');
      out = await tracked;
    });

    expect(out).toEqual('custom');
    expect(result.current.isPending).toEqual(false);
    expect(result.current.data).toEqual('custom');
  });

  describe('lazy dependency tracking and atomic commits', () => {
    it('causes zero re-renders when no status fields are read during render', async () => {
      let renderCount = 0;
      const { result } = renderHook(() => {
        renderCount++;
        const { track, reset } = useAsyncStatus<string>();
        return { track, reset };
      });

      expect(renderCount).toEqual(1);

      const d1 = createDeferred<string>();
      let p1!: Promise<string>;
      act(() => {
        p1 = result.current.track(d1.promise);
      });
      await act(async () => {
        d1.resolve('hello');
        await p1;
      });
      act(() => {
        result.current.reset();
      });

      expect(renderCount).toEqual(1);
    });

    it('re-renders only on isPending transitions when only isPending is read', async () => {
      let renderCount = 0;
      const { result } = renderHook(() => {
        renderCount++;
        const { isPending, track } = useAsyncStatus<string>();
        return { isPending, track };
      });

      expect(renderCount).toEqual(1);

      const d1 = createDeferred<string>();
      const d2 = createDeferred<string>();
      let p1!: Promise<string>;
      let p2!: Promise<string>;

      act(() => {
        p1 = result.current.track(d1.promise);
      });
      expect(result.current.isPending).toEqual(true);
      expect(renderCount).toEqual(2);

      // overlapping start keeps isPending true -> no re-render
      act(() => {
        p2 = result.current.track(d2.promise);
      });
      expect(result.current.isPending).toEqual(true);
      expect(renderCount).toEqual(2);

      // latest call settling flips isPending false -> 1 re-render
      await act(async () => {
        d2.resolve('second');
        await p2;
      });
      expect(result.current.isPending).toEqual(false);
      expect(renderCount).toEqual(3);

      // superseded earlier call settling later is completely ignored -> no re-render
      await act(async () => {
        d1.resolve('first');
        await p1;
      });
      expect(result.current.isPending).toEqual(false);
      expect(renderCount).toEqual(3);
    });

    it('re-renders only when data changes (with Object.is) when only data is read', async () => {
      let renderCount = 0;
      const { result } = renderHook(() => {
        renderCount++;
        const { data, track } = useAsyncStatus<number>();
        return { data, track };
      });

      expect(renderCount).toEqual(1);

      const d1 = createDeferred<number>();
      let p1!: Promise<number>;
      act(() => {
        p1 = result.current.track(d1.promise);
      });
      // isPending became true, but isPending is untracked -> no re-render
      expect(renderCount).toEqual(1);

      await act(async () => {
        d1.resolve(Number.NaN);
        await p1;
      });
      expect(Number.isNaN(result.current.data)).toEqual(true);
      expect(renderCount).toEqual(2);

      // resolving with Object.is-equal NaN must not re-render
      const d2 = createDeferred<number>();
      let p2!: Promise<number>;
      act(() => {
        p2 = result.current.track(d2.promise);
      });
      await act(async () => {
        d2.resolve(Number.NaN);
        await p2;
      });
      expect(renderCount).toEqual(2);
    });

    it('commits isPending=false and data atomically in a single render', async () => {
      const snapshots: Array<{ isPending: boolean, data: string | undefined }> = [];
      const { result } = renderHook(() => {
        const { isPending, data, error, track } = useAsyncStatus<string>();
        snapshots.push({ isPending, data });
        return { isPending, data, error, track };
      });

      const deferred = createDeferred<string>();
      let p!: Promise<string>;
      act(() => {
        p = result.current.track(deferred.promise);
      });
      await act(async () => {
        deferred.resolve('payload');
        await p;
      });

      expect(snapshots).toEqual([
        { isPending: false, data: undefined },
        { isPending: true, data: undefined },
        { isPending: false, data: 'payload' }
      ]);
    });

    it('preserves lazy tracking when wrapped behind forwarding getters (tayori useMutation pattern)', async () => {
      let renderCount = 0;
      const { result } = renderHook(() => {
        renderCount++;
        const { data, trigger } = useMutationWrapper();
        return { data, trigger };
      });

      expect(renderCount).toEqual(1);

      const d = createDeferred<string>();
      let p!: Promise<string>;
      act(() => {
        p = result.current.trigger(d.promise);
      });
      // Consumer never accessed isMutating, so starting the mutation must not re-render
      expect(renderCount).toEqual(1);

      await act(async () => {
        d.resolve('mutated');
        await p;
      });
      expect(renderCount).toEqual(2);
      expect(result.current.data).toEqual('mutated');
    });
  });

  describe('overlapping calls and staleness', () => {
    it('tracks only the latest call and ignores superseded older calls', async () => {
      const { result } = renderHook(() => {
        const { isPending, data, error, track } = useAsyncStatus<string>();
        return { isPending, data, error, track };
      });

      const slow = createDeferred<string>();
      const fast = createDeferred<string>();
      let pSlow!: Promise<string>;
      let pFast!: Promise<string>;

      act(() => {
        pSlow = result.current.track(slow.promise);
        pFast = result.current.track(fast.promise);
      });

      expect(result.current.isPending).toEqual(true);

      let fastVal: string | undefined;
      await act(async () => {
        fast.resolve('newer');
        fastVal = await pFast;
      });

      expect(fastVal).toEqual('newer');
      // latest call settled, so isPending flips false immediately
      expect(result.current.isPending).toEqual(false);
      expect(result.current.data).toEqual('newer');
      expect(result.current.error).toEqual(undefined);

      // stale slow call resolves later: ignored for status, still resolves its own caller promise
      let slowVal: string | undefined;
      await act(async () => {
        slow.resolve('older');
        slowVal = await pSlow;
      });

      expect(slowVal).toEqual('older');
      expect(result.current.isPending).toEqual(false);
      expect(result.current.data).toEqual('newer');
      expect(result.current.error).toEqual(undefined);

      // sync call superseding an in-flight async call flips isPending false immediately
      const hung = createDeferred<string>();
      let pHung!: Promise<string>;
      act(() => {
        pHung = result.current.track(hung.promise);
      });
      expect(result.current.isPending).toEqual(true);

      await act(async () => {
        await result.current.track(() => 'sync-latest');
      });
      expect(result.current.isPending).toEqual(false);
      expect(result.current.data).toEqual('sync-latest');

      await act(async () => {
        hung.resolve('hung-stale');
        await pHung;
      });
      expect(result.current.isPending).toEqual(false);
      expect(result.current.data).toEqual('sync-latest');

      // stale slow rejection must not clobber newer success's error either
      const slowErr = createDeferred<string>();
      const fastOk = createDeferred<string>();
      let pSlowErr!: Promise<string>;
      let pFastOk!: Promise<string>;

      act(() => {
        pSlowErr = result.current.track(slowErr.promise);
        pFastOk = result.current.track(fastOk.promise);
      });

      await act(async () => {
        fastOk.resolve('latest');
        await pFastOk;
      });

      let slowCaught: unknown;
      await act(async () => {
        slowErr.reject(new Error('stale error'));
        try {
          await pSlowErr;
        } catch (err) {
          slowCaught = err;
        }
      });

      expect(extractErrorMessage(slowCaught)).toEqual('Error: stale error');
      expect(result.current.isPending).toEqual(false);
      expect(result.current.data).toEqual('latest');
      expect(result.current.error).toEqual(undefined);
    });
  });

  describe('reset', () => {
    it('clears data, error, and in-flight pending state, and ignores discarded settlements', async () => {
      let renderCount = 0;
      const { result } = renderHook(() => {
        renderCount++;
        const { isPending, data, error, track, reset } = useAsyncStatus<string>();
        return { isPending, data, error, track, reset };
      });

      // idle reset must not re-render
      act(() => {
        result.current.reset();
      });
      expect(renderCount).toEqual(1);

      const gen0 = createDeferred<string>();
      let pGen0!: Promise<string>;
      act(() => {
        pGen0 = result.current.track(gen0.promise);
      });
      expect(result.current.isPending).toEqual(true);

      // reset mid-flight immediately flips isPending false
      act(() => {
        result.current.reset();
      });
      expect(result.current.isPending).toEqual(false);
      expect(result.current.data).toEqual(undefined);
      expect(result.current.error).toEqual(undefined);

      // start a new generation call before gen0 settles
      const gen1 = createDeferred<string>();
      let pGen1!: Promise<string>;
      act(() => {
        pGen1 = result.current.track(gen1.promise);
      });
      expect(result.current.isPending).toEqual(true);

      // settling discarded gen0 must NOT flip gen1's isPending or overwrite data
      let gen0Val: string | undefined;
      await act(async () => {
        gen0.resolve('stale-gen0');
        gen0Val = await pGen0;
      });
      expect(gen0Val).toEqual('stale-gen0');
      expect(result.current.isPending).toEqual(true);
      expect(result.current.data).toEqual(undefined);

      // settling gen1 finishes cleanly
      let gen1Val: string | undefined;
      await act(async () => {
        gen1.resolve('fresh-gen1');
        gen1Val = await pGen1;
      });
      expect(gen1Val).toEqual('fresh-gen1');
      expect(result.current.isPending).toEqual(false);
      expect(result.current.data).toEqual('fresh-gen1');

      // reset after settled data + error clears both and notifies tracked fields
      await act(async () => {
        try {
          await result.current.track(Promise.reject(new Error('after-data')));
        } catch {
          // expected
        }
      });
      expect(result.current.data).toEqual('fresh-gen1');
      expect(result.current.error).toBeA(Error);

      act(() => {
        result.current.reset();
      });
      expect(result.current.isPending).toEqual(false);
      expect(result.current.data).toEqual(undefined);
      expect(result.current.error).toEqual(undefined);
    });

    it('handles re-entrant reset() called synchronously inside track(fn)', async () => {
      const { result } = renderHook(() => {
        const { isPending, data, track, reset } = useAsyncStatus<string>();
        return { isPending, data, track, reset };
      });

      const d = createDeferred<string>();
      let p!: Promise<string>;
      act(() => {
        p = result.current.track(() => {
          result.current.reset();
          return d.promise;
        });
      });

      // reset() invalidated this call before its promise was tracked
      expect(result.current.isPending).toEqual(false);

      let out: string | undefined;
      await act(async () => {
        d.resolve('done');
        out = await p;
      });

      expect(out).toEqual('done');
      expect(result.current.isPending).toEqual(false);
      expect(result.current.data).toEqual(undefined);
    });
  });

  describe('React 19 transitions and <form action>', () => {
    it('renders isPending=true immediately when track() is called inside <form action> (vercel/swr#4247)', async () => {
      const deferred = createDeferred<string>();

      function FormProbe() {
        const { isPending, data = 'idle', track } = useAsyncStatus<string>();

        async function formAction() {
          await track(deferred.promise);
        }

        return (
          <form action={formAction}>
            <button type="submit" disabled={isPending}>
              {isPending ? 'Saving...' : 'Update'}
            </button>
            <span data-testid="result">{data}</span>
          </form>
        );
      }

      render(<FormProbe />);

      const button = screen.getByRole<HTMLButtonElement>('button');
      expect(button.textContent).toEqual('Update');
      expect(button.disabled).toEqual(false);

      // Submit the form without awaiting deferred: button must immediately reflect pending state
      fireEvent.submit(button.form!);

      expect(button.textContent).toEqual('Saving...');
      expect(button.disabled).toEqual(true);

      await act(async () => {
        deferred.resolve('saved-value');
        await deferred.promise;
      });

      expect(button.textContent).toEqual('Update');
      expect(button.disabled).toEqual(false);
      expect(screen.getByTestId('result').textContent).toEqual('saved-value');
    });

    it('is NOT entangled with unrelated React 19 async transitions', async () => {
      const slowTransition = createDeferred<void>();
      const fastTracked = createDeferred<string>();

      function SlowComponent() {
        const [isPending, startTransition] = useTransition();
        return (
          <button
            type="button"
            data-testid="slow-btn"
            onClick={() => {
              startTransition(async () => {
                await slowTransition.promise;
              });
            }}
          >
            {isPending ? 'slow-pending' : 'slow-idle'}
          </button>
        );
      }

      function FastComponent() {
        const { isPending, data = 'none', track } = useAsyncStatus<string>();
        return (
          <div>
            <button
              type="button"
              data-testid="fast-btn"
              onClick={() => {
                void track(fastTracked.promise);
              }}
            >
              {isPending ? 'fast-pending' : 'fast-idle'}
            </button>
            <span data-testid="fast-data">{data}</span>
          </div>
        );
      }

      render(
        <>
          <SlowComponent />
          <FastComponent />
        </>
      );

      // Start the long-running React 19 async transition first
      fireEvent.click(screen.getByTestId('slow-btn'));
      expect(screen.getByTestId('slow-btn').textContent).toEqual('slow-pending');

      // Start and finish the fast tracked promise while slowTransition is STILL pending
      fireEvent.click(screen.getByTestId('fast-btn'));
      expect(screen.getByTestId('fast-btn').textContent).toEqual('fast-pending');

      await act(async () => {
        fastTracked.resolve('quick');
        await fastTracked.promise;
      });

      // FastComponent finishes immediately without being held open by SlowComponent
      expect(screen.getByTestId('fast-btn').textContent).toEqual('fast-idle');
      expect(screen.getByTestId('fast-data').textContent).toEqual('quick');
      expect(screen.getByTestId('slow-btn').textContent).toEqual('slow-pending');

      // Clean up the slow transition
      await act(async () => {
        slowTransition.resolve();
        await slowTransition.promise;
      });
      expect(screen.getByTestId('slow-btn').textContent).toEqual('slow-idle');
    });
  });

  it('handles settlement safely after unmount', async () => {
    const deferred = createDeferred<string>();
    const { result, unmount } = renderHook(() => {
      const { isPending, data, track } = useAsyncStatus<string>();
      return { isPending, data, track };
    });

    let p!: Promise<string>;
    act(() => {
      p = result.current.track(deferred.promise);
    });

    unmount();

    deferred.resolve('after-unmount');
    const out = await p;
    expect(out).toEqual('after-unmount');
  });

  it('renders cleanly during SSR', () => {
    const html = renderToString(<ServerProbe />);
    expect(html).toInclude('false');
    expect(html).toInclude('undefined');
  });
});
