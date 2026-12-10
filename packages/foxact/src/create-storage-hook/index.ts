import 'client-only';
import { useSyncExternalStore, useCallback, useMemo } from 'react';
import { noop } from '../noop';
import { useEffect } from '../use-abortable-effect';
import { useLayoutEffect } from '../use-isomorphic-layout-effect';
import { noSSRError } from '../no-ssr';
import { useStableHandler } from '../use-stable-handler-only-when-you-know-what-you-are-doing-or-you-will-be-fired';

import { identity } from 'foxts/identity';
import { isFunction } from 'foxts/is-function';

export type StorageType = 'localStorage' | 'sessionStorage';
export type NotUndefined<T> = T extends undefined ? never : T;

export type StateHookTuple<T> = readonly [T, React.Dispatch<React.SetStateAction<T | null>>];

// StorageEvent is deliberately not fired on the same document, we do not want to change that
type CustomStorageEvent = CustomEvent<string>;
declare global {
  interface WindowEventMap {
    'foxact-use-local-storage': CustomStorageEvent,
    'foxact-use-session-storage': CustomStorageEvent
  }
}

export type Serializer<T> = (value: T) => string;
export type Deserializer<T> = (value: string) => T;

export interface UseStorageRawOption {
  raw: true
}

export interface UseStorageParserOption<T> {
  raw?: false,
  serializer: Serializer<T>,
  deserializer: Deserializer<T>
}

export interface UseStorageChangeOptions {
  /**
   * When `true`, only invoke the callback for changes originating from
   * another document/tab (`StorageEvent`), ignoring writes made by the
   * current tab.
   *
   * @default false
   */
  externalOnly?: boolean
}

export type StorageChangeHandler<T> = (
  nextValue: T,
  prevValue: T,
  isExternal: boolean
) => void;

function getStorageEventKey(type: StorageType) {
  return type === 'localStorage' ? 'foxact-use-local-storage' : 'foxact-use-session-storage';
}

function getFoxactHookName(type: StorageType) {
  return type === 'localStorage' ? 'foxact/use-local-storage' : 'foxact/use-session-storage';
}

function readStorageItem(type: StorageType, foxactHookName: string, key: string) {
  if (typeof window === 'undefined') {
    return null;
  }
  try {
    return window[type].getItem(key);
  } catch {
    console.warn(`[${foxactHookName}] Failed to get value from ${type}, it might be blocked`);
    return null;
  }
}

export function createStorage(type: StorageType) {
  const FOXACT_LOCAL_STORAGE_EVENT_KEY = getStorageEventKey(type);

  const foxactHookName = getFoxactHookName(type);

  function getServerSnapshotWithoutServerValue(): never {
    throw noSSRError(`[${foxactHookName}] cannot be used on the server without a serverValue`);
  }

  const dispatchStorageEvent = typeof window === 'undefined'
    ? noop
    : (key: string) => {
      window.dispatchEvent(new CustomEvent<string>(FOXACT_LOCAL_STORAGE_EVENT_KEY, { detail: key }));
    };

  const setStorageItem = typeof window === 'undefined'
    ? noop
    : (key: string, value: string) => {
      try {
        window[type].setItem(key, value);
      } catch {
        console.warn(`[${foxactHookName}] Failed to set value to ${type}, it might be blocked`);
      } finally {
        dispatchStorageEvent(key);
      }
    };

  const removeStorageItem = typeof window === 'undefined'
    ? noop
    : (key: string) => {
      try {
        window[type].removeItem(key);
      } catch {
        console.warn(`[${foxactHookName}] Failed to remove value from ${type}, it might be blocked`);
      } finally {
        dispatchStorageEvent(key);
      }
    };

  const getStorageItem = (key: string) => readStorageItem(type, foxactHookName, key);

  const useSetStorage = <T>(
    key: string,
    // eslint-disable-next-line sukka/unicorn/no-object-as-default-parameter -- two different shape of options
    options: UseStorageRawOption | UseStorageParserOption<T> = {
      raw: false,
      serializer: JSON.stringify,
      deserializer: JSON.parse
    }
  ) => {
    const serializer: Serializer<T> = options.raw ? identity : options.serializer;
    const deserializer: Deserializer<T> = options.raw ? identity : options.deserializer;

    return useCallback(
      (v: React.SetStateAction<T | null>) => {
        try {
          let nextState: T | null;
          if (isFunction(v)) {
            const currentRaw = getStorageItem(key);
            const currentState = currentRaw === null ? null : deserializer(currentRaw);
            nextState = v(currentState);
          } else {
            nextState = v;
          }

          if (nextState === null) {
            removeStorageItem(key);
          } else {
            setStorageItem(key, serializer(nextState));
          }
        } catch (e) {
          console.warn(e);
        }
      },
      [key, serializer, deserializer]
    );
  };

  // ssr compatible
  function useStorageValue<T>(
    key: string,
    serverValue: NotUndefined<T>,
    options?: UseStorageRawOption | UseStorageParserOption<T>
  ): T;
  // client-render only
  function useStorageValue<T>(
    key: string,
    serverValue?: undefined,
    options?: UseStorageRawOption | UseStorageParserOption<T>
  ): T | null;
  function useStorageValue<T>(
    key: string,
    serverValue?: NotUndefined<T>,
    // eslint-disable-next-line sukka/unicorn/no-object-as-default-parameter -- two different shape of options
    options: UseStorageRawOption | UseStorageParserOption<T> = {
      raw: false,
      serializer: JSON.stringify,
      deserializer: JSON.parse
    }
  ): T | null {
    const subscribeToSpecificKeyOfLocalStorage = useCallback((callback: () => void) => {
      if (typeof window === 'undefined') {
        return noop;
      }

      const handleStorageEvent = (e: StorageEvent) => {
        if (
          (!('key' in e)) // Some browsers' strange quirk where StorageEvent is missing key
          || e.key === key
        ) {
          callback();
        }
      };
      const handleCustomStorageEvent = (e: CustomStorageEvent) => {
        if (e.detail === key) {
          callback();
        }
      };

      window.addEventListener('storage', handleStorageEvent);
      window.addEventListener(FOXACT_LOCAL_STORAGE_EVENT_KEY, handleCustomStorageEvent);
      return () => {
        window.removeEventListener('storage', handleStorageEvent);
        window.removeEventListener(FOXACT_LOCAL_STORAGE_EVENT_KEY, handleCustomStorageEvent);
      };
    }, [key]);

    const serializer: Serializer<T> = options.raw ? identity : options.serializer;
    const deserializer: Deserializer<T> = options.raw ? identity : options.deserializer;

    const getClientSnapshot = () => getStorageItem(key);

    // If the serverValue is provided, we pass it to useSES' getServerSnapshot, which will be used during SSR
    // If the serverValue is not provided, we don't pass it to useSES, which will cause useSES to opt-in client-side rendering
    const getServerSnapshot = serverValue === undefined
      ? getServerSnapshotWithoutServerValue
      : () => serializer(serverValue);

    const store = useSyncExternalStore(
      subscribeToSpecificKeyOfLocalStorage,
      getClientSnapshot,
      getServerSnapshot
    );

    const deserialized = useMemo(() => (store === null ? null : deserializer(store)), [store, deserializer]);

    useLayoutEffect(() => {
      if (
        serverValue !== undefined
        && getStorageItem(key) === null
      ) {
        setStorageItem(key, serializer(serverValue));
      }
    }, [key, serializer, serverValue]);

    return deserialized === null
      // storage doesn't have value
      ? (serverValue === undefined
        // no default value provided
        ? null
        : serverValue satisfies NotUndefined<T>)
      // storage has value
      : deserialized satisfies T;
  }

  // ssr compatible
  function useStorage<T>(
    key: string,
    serverValue: NotUndefined<T>,
    options?: UseStorageRawOption | UseStorageParserOption<T>
  ): StateHookTuple<T>;
  // client-render only
  function useStorage<T>(
    key: string,
    serverValue?: undefined,
    options?: UseStorageRawOption | UseStorageParserOption<T>
  ): StateHookTuple<T | null>;
  function useStorage<T>(
    key: string,
    serverValue?: NotUndefined<T>,
    // eslint-disable-next-line sukka/unicorn/no-object-as-default-parameter -- two different shape of options
    options: UseStorageRawOption | UseStorageParserOption<T> = {
      raw: false,
      serializer: JSON.stringify,
      deserializer: JSON.parse
    }
  ): StateHookTuple<T> | StateHookTuple<T | null> {
    const value: T | null = useStorageValue<T>(key, serverValue!, options);
    const setState = useSetStorage<T>(key, options);

    return [value, setState] as const;
  }

  return {
    useStorageValue,
    useSetStorage,
    useStorage
  };
}

export function createStorageChange(type: StorageType) {
  const FOXACT_STORAGE_EVENT_KEY = getStorageEventKey(type);
  const foxactHookName = getFoxactHookName(type);

  function useStorageChange<T>(
    key: string,
    serverValue: NotUndefined<T>,
    options: UseStorageRawOption | UseStorageParserOption<T>,
    callback: StorageChangeHandler<T>,
    changeOptions?: UseStorageChangeOptions
  ): void;
  function useStorageChange<T>(
    key: string,
    serverValue: undefined,
    options: UseStorageRawOption | UseStorageParserOption<T>,
    callback: StorageChangeHandler<T | null>,
    changeOptions?: UseStorageChangeOptions
  ): void;
  function useStorageChange<T>(
    key: string,
    serverValue: NotUndefined<T> | undefined,
    options: UseStorageRawOption | UseStorageParserOption<T>,
    callback: StorageChangeHandler<T> | StorageChangeHandler<T | null>,
    changeOptions?: UseStorageChangeOptions
  ): void {
    const serializer: Serializer<T> = options.raw ? identity : options.serializer;
    const deserializer: Deserializer<T> = options.raw ? identity : options.deserializer;
    const externalOnly = changeOptions?.externalOnly ?? false;
    const stabilizedCallback = useStableHandler(callback);

    useEffect((signal) => {
      const defaultRaw = serverValue === undefined ? null : serializer(serverValue);
      const normalizeRaw = (raw: string | null) => raw ?? defaultRaw;
      const resolveValue = (raw: string | null): T | null => (
        raw === null
          ? (serverValue === undefined ? null : serverValue)
          : deserializer(raw)
      );

      let prevRaw = readStorageItem(type, foxactHookName, key);
      let prevNormalized = normalizeRaw(prevRaw);

      const handleChange = (isExternal: boolean) => {
        const nextRaw = readStorageItem(type, foxactHookName, key);
        const nextNormalized = normalizeRaw(nextRaw);
        if (nextNormalized === prevNormalized) {
          prevRaw = nextRaw;
          return;
        }

        const previousRaw = prevRaw;
        prevRaw = nextRaw;
        prevNormalized = nextNormalized;

        if (externalOnly && !isExternal) {
          return;
        }

        let nextValue: T | null;
        let prevValue: T | null;
        try {
          nextValue = resolveValue(nextRaw);
          prevValue = resolveValue(previousRaw);
        } catch (e) {
          console.warn(e);
          return;
        }

        if (Object.is(nextValue, prevValue)) {
          return;
        }

        (stabilizedCallback as StorageChangeHandler<T | null>)(nextValue, prevValue, isExternal);
      };

      const handleStorageEvent = (e: StorageEvent) => {
        if (e.storageArea && e.storageArea !== window[type]) {
          return;
        }
        if (
          !('key' in e)
          || e.key === null
          || e.key === key
        ) {
          handleChange(true);
        }
      };
      const handleCustomStorageEvent = (e: CustomStorageEvent) => {
        if (e.detail === key) {
          handleChange(false);
        }
      };

      window.addEventListener('storage', handleStorageEvent, { signal });
      window.addEventListener(FOXACT_STORAGE_EVENT_KEY, handleCustomStorageEvent, { signal });
    }, [key, serverValue, serializer, deserializer, externalOnly, stabilizedCallback]);
  }

  return useStorageChange;
}
