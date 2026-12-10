import { afterEach, describe, it } from 'mocha';
import { expect } from 'earl';
import sinon from 'sinon';

import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { act, renderHook } from '@testing-library/react';
import { noop } from '../noop';
import { createLocalStorageState } from '.';

describe('createLocalStorageState', () => {
  afterEach(() => {
    sinon.restore();
    window.localStorage.clear();
  });

  it('creates a state hook, a value hook and a setter hook sharing the same key', () => {
    const [useOpenState, useOpen, useSetOpen] = createLocalStorageState('cls-open', false);

    const { result: stateResult } = renderHook(() => useOpenState());
    const { result: valueResult } = renderHook(() => useOpen());
    const { result: setterResult } = renderHook(() => useSetOpen());

    expect(stateResult.current[0]).toEqual(false);
    expect(valueResult.current).toEqual(false);

    // setter hook updates every consumer, across hook instances
    act(() => setterResult.current(true));

    expect(stateResult.current[0]).toEqual(true);
    expect(valueResult.current).toEqual(true);
    expect(window.localStorage.getItem('cls-open')).toEqual(JSON.stringify(true));
  });

  it('also updates through the state hook tuple setter', () => {
    const [useOpenState, useOpen] = createLocalStorageState('cls-tuple', 0);

    const { result: stateResult } = renderHook(() => useOpenState());
    const { result: valueResult } = renderHook(() => useOpen());

    act(() => stateResult.current[1](42));

    expect(valueResult.current).toEqual(42);
  });

  describe('change listener hook (4th tuple item)', () => {
    it('fires on same-tab updates without re-rendering the listener component', () => {
      const hooks = createLocalStorageState('cls-change-same', false);
      const useSetOpen = hooks[2];
      const useOnOpenChange = hooks[3];
      const onChange = sinon.spy();
      let listenerRenders = 0;

      renderHook(() => {
        listenerRenders += 1;
        useOnOpenChange(onChange);
      });
      const { result: setterResult } = renderHook(() => useSetOpen());

      expect(onChange.callCount).toEqual(0);
      expect(listenerRenders).toEqual(1);

      act(() => setterResult.current(true));

      expect(onChange.callCount).toEqual(1);
      expect(onChange.firstCall.args).toEqual([true, false, false]);
      // Listener must not trigger a re-render on storage updates
      expect(listenerRenders).toEqual(1);
    });

    it('fires on cross-tab StorageEvent and localStorage.clear() (key === null)', () => {
      const useOnTokenChange = createLocalStorageState<string>('cls-change-cross')[3];
      const onChange = sinon.spy();

      renderHook(() => useOnTokenChange(onChange));

      act(() => {
        window.localStorage.setItem('cls-change-cross', JSON.stringify('abc'));
        window.dispatchEvent(new StorageEvent('storage', { key: 'cls-change-cross' }));
      });

      expect(onChange.callCount).toEqual(1);
      expect(onChange.firstCall.args).toEqual(['abc', null, true]);

      // Ignore StorageEvent for unrelated keys or another storageArea
      act(() => {
        window.localStorage.setItem('cls-change-cross', JSON.stringify('xyz'));
        window.dispatchEvent(new StorageEvent('storage', { key: 'other-key' }));
        window.dispatchEvent(new StorageEvent('storage', { key: 'cls-change-cross', storageArea: window.sessionStorage }));
      });
      expect(onChange.callCount).toEqual(1);

      // localStorage.clear() emits StorageEvent with key: null
      act(() => {
        window.localStorage.clear();
        window.dispatchEvent(new StorageEvent('storage', { key: null }));
      });

      expect(onChange.callCount).toEqual(2);
      expect(onChange.secondCall.args).toEqual([null, 'abc', true]);
    });

    it('supports externalOnly and tracks prevValue accurately across interleaved same-tab writes', () => {
      const hooks = createLocalStorageState('cls-change-ext', 'light');
      const useSetTheme = hooks[2];
      const useOnThemeChange = hooks[3];
      const onChange = sinon.spy();

      renderHook(() => useOnThemeChange(onChange, { externalOnly: true }));
      const { result: setterResult } = renderHook(() => useSetTheme());

      // Same-tab write should not fire callback, but must update tracked prevValue
      act(() => setterResult.current('dark'));
      expect(onChange.callCount).toEqual(0);

      // Another tab reverts back to 'light' — must fire with prevValue === 'dark'
      act(() => {
        window.localStorage.setItem('cls-change-ext', JSON.stringify('light'));
        window.dispatchEvent(new StorageEvent('storage', { key: 'cls-change-ext' }));
      });

      expect(onChange.callCount).toEqual(1);
      expect(onChange.firstCall.args).toEqual(['light', 'dark', true]);
    });

    it('does not fire on initial mount, serverValue seeding (even for objects), or identical writes', () => {
      const [usePrefsState, , useSetPrefs, useOnPrefsChange] = createLocalStorageState(
        'cls-change-seed',
        { dark: false }
      );
      const onChange = sinon.spy();

      // Mount listener BEFORE any state hook seeds serverValue into localStorage
      renderHook(() => useOnPrefsChange(onChange));
      expect(onChange.callCount).toEqual(0);

      // Mounting the state hook persists serverValue via useLayoutEffect
      renderHook(() => usePrefsState());
      expect(window.localStorage.getItem('cls-change-seed')).toEqual(JSON.stringify({ dark: false }));
      expect(onChange.callCount).toEqual(0);

      // Writing the exact same value again is a no-op
      const { result: setterResult } = renderHook(() => useSetPrefs());
      act(() => setterResult.current({ dark: false }));
      expect(onChange.callCount).toEqual(0);

      // Updating to a genuinely different value fires once
      act(() => setterResult.current({ dark: true }));
      expect(onChange.callCount).toEqual(1);
      expect(onChange.firstCall.args).toEqual([{ dark: true }, { dark: false }, false]);

      // Removing falls back to serverValue
      act(() => setterResult.current(null));
      expect(onChange.callCount).toEqual(2);
      expect(onChange.secondCall.args).toEqual([{ dark: false }, { dark: true }, false]);
    });

    it('works with raw and custom serializer/deserializer options', () => {
      const rawHooks = createLocalStorageState('cls-change-raw', 'a', { raw: true });
      const useSetRaw = rawHooks[2];
      const useOnRawChange = rawHooks[3];
      const onRaw = sinon.spy();
      renderHook(() => useOnRawChange(onRaw));
      const { result: rawSetter } = renderHook(() => useSetRaw());

      act(() => rawSetter.current('b'));
      expect(onRaw.calledOnceWithExactly('b', 'a', false)).toEqual(true);

      const hexHooks = createLocalStorageState('cls-change-hex', 10, {
        serializer: (v: number) => v.toString(16),
        deserializer: (v: string) => Number.parseInt(v, 16)
      });
      const useSetHex = hexHooks[2];
      const useOnHexChange = hexHooks[3];
      const onHex = sinon.spy();
      renderHook(() => useOnHexChange(onHex));
      const { result: hexSetter } = renderHook(() => useSetHex());

      act(() => hexSetter.current(255));
      expect(onHex.calledOnceWithExactly(255, 10, false)).toEqual(true);

      // Different raw representation that deserializes to the same value is skipped
      act(() => {
        window.localStorage.setItem('cls-change-hex', 'FF');
        window.dispatchEvent(new StorageEvent('storage', { key: 'cls-change-hex' }));
      });
      expect(onHex.callCount).toEqual(1);
    });

    it('always invokes the latest callback closure without re-subscribing', () => {
      const hooks = createLocalStorageState('cls-change-latest', 'a');
      const useSetVal = hooks[2];
      const useOnValChange = hooks[3];
      const first = sinon.spy();
      const second = sinon.spy();

      const { rerender } = renderHook(
        ({ cb }: { cb: (next: string, prev: string, isExternal: boolean) => void }) => useOnValChange(cb),
        { initialProps: { cb: first } }
      );
      const { result: setterResult } = renderHook(() => useSetVal());

      rerender({ cb: second });

      act(() => setterResult.current('b'));
      expect(first.callCount).toEqual(0);
      expect(second.calledOnceWithExactly('b', 'a', false)).toEqual(true);
    });

    it('warns and skips callback when stored value cannot be deserialized', () => {
      const warn = sinon.stub(console, 'warn');
      const useOnBrokenChange = createLocalStorageState<{ a: number }>('cls-change-corrupt')[3];
      const onChange = sinon.spy();

      renderHook(() => useOnBrokenChange(onChange));

      act(() => {
        window.localStorage.setItem('cls-change-corrupt', '{invalid-json');
        window.dispatchEvent(new StorageEvent('storage', { key: 'cls-change-corrupt' }));
      });

      expect(onChange.callCount).toEqual(0);
      expect(warn.callCount).toEqual(1);
    });

    it('is SSR-safe even without a serverValue', () => {
      const useOnSsrChange = createLocalStorageState<string>('cls-change-ssr')[3];
      function ServerProbe() {
        useOnSsrChange(noop);
        return createElement('span', null, 'ok');
      }

      expect(renderToString(createElement(ServerProbe))).toInclude('ok');
    });
  });
});
