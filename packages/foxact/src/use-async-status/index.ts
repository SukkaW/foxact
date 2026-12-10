/* eslint-disable antfu/top-level-function -- bundle size trick */
import 'client-only';

import { useSyncExternalStore, useDebugValue as condUseDebugValue } from 'react';
import { useSingleton } from '../use-singleton';

export interface TrackAsync<T> {
  <R extends T>(fn: () => PromiseLike<R> | R): Promise<R>,
  <R extends T>(promise: PromiseLike<R>): Promise<R>
}

export interface AsyncStatus<T> {
  readonly track: TrackAsync<T>,
  readonly reset: () => void,
  readonly isPending: boolean,
  readonly data: T | undefined,
  readonly error: unknown
}

type DebugValueGetter<T> = () => {
  state: {
    isPending: boolean,
    data: T | undefined,
    error: unknown
  },
  tracked: {
    isPending: boolean,
    data: boolean,
    error: boolean
  }
};

type Store<T> = [
  subscribe: (listener: () => void) => () => void,
  getSnapshot: () => AsyncStatus<T>,
  getDebugValue?: DebugValueGetter<T>
];

const isPromiseLike = <T>(value: unknown): value is PromiseLike<T> => (
  value != null
  && (typeof value === 'object' || typeof value === 'function')
  && 'then' in value
  && typeof value.then === 'function'
);

const createStore = <T>(): Store<T> => {
  // state variables for the async status
  let isPending = false;
  let data: T | undefined;
  let error: unknown;

  // tracking of whether each property has been accessed for dependency tracking
  let trackPending: boolean | undefined;
  let trackData: boolean | undefined;
  let trackError: boolean | undefined;

  // race condition ticket to identify the latest async operation
  let latestTicket = 0;

  let notify: (() => void) | null | undefined;

  const track: TrackAsync<T> = async <R extends T>(
    fnOrPromise: PromiseLike<R> | (() => PromiseLike<R> | R)
  ): Promise<R> => {
    const ticket = ++latestTicket;

    try {
      let value = isPromiseLike<R>(fnOrPromise) ? fnOrPromise : fnOrPromise();
      if (isPromiseLike<R>(value)) {
        setStatusState(ticket, true, data, error);
        value = await value;
      }
      setStatusState(ticket, false, value);
      return value;
    } catch (err) {
      setStatusState(ticket, false, data, err);
      throw err;
    }
  };

  const reset = () => setStatusState(++latestTicket, false);

  const createBrandNewSnapshot = (): AsyncStatus<T> => ({
    track,
    reset,
    get isPending() {
      trackPending = true;
      return isPending;
    },
    get data() {
      trackData = true;
      return data;
    },
    get error() {
      trackError = true;
      return error;
    }
  });

  let snapshot = createBrandNewSnapshot();

  function setStatusState(
    ticket: number,
    nextPending: boolean,
    nextData?: T,
    nextError?: unknown
  ) {
    if (ticket === latestTicket) {
      let shouldNotify: boolean | undefined;

      if (isPending !== nextPending) {
        isPending = nextPending;
        shouldNotify = trackPending;
      }
      if (!Object.is(data, nextData)) {
        data = nextData;
        shouldNotify ||= trackData;
      }
      if (!Object.is(error, nextError)) {
        error = nextError;
        shouldNotify ||= trackError;
      }

      if (shouldNotify) {
        snapshot = createBrandNewSnapshot();
        if (notify) notify();
      }
    }
  }

  const store: Store<T> = [
    // Such single slot subscriber is only safe BECAUSE our store is private and per hook.
    // Use such optimization wisely and understand the implications!
    //
    // This is only safe because useAsyncStatus creates a private store per hook instance,
    // so each store WILL only be subscribed to by a single listener via local useSES at
    // any given time.
    (listener: () => void) => {
      notify = listener;
      return () => {
        if (notify === listener) notify = null;
      };
    },
    () => snapshot
  ];

  if (process.env.NODE_ENV !== 'production') {
    store[2] = () => ({
      state: { isPending, data, error },
      tracked: {
        isPending: Boolean(trackPending),
        data: Boolean(trackData),
        error: Boolean(trackError)
      }
    });
  }

  return store;
};

/** @see https://foxact.skk.moe/use-async-status */
export const useAsyncStatus = <T = unknown>(): AsyncStatus<T> => {
  const store = useSingleton(createStore<T>).current;

  const status = useSyncExternalStore(
    store[0],
    store[1],
    store[1]
  );

  if (process.env.NODE_ENV !== 'production') {
    condUseDebugValue(store[2], (fn) => fn?.());
  }

  return status;
};
