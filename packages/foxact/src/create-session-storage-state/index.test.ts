import { afterEach, describe, it } from 'mocha';
import { expect } from 'earl';
import sinon from 'sinon';

import { act, renderHook } from '@testing-library/react';
import { createSessionStorageState } from '.';

describe('createSessionStorageState', () => {
  afterEach(() => {
    window.sessionStorage.clear();
  });

  it('creates hooks backed by sessionStorage', () => {
    const [useOpenState, useOpen, useSetOpen] = createSessionStorageState('css-open', false);

    const { result: stateResult } = renderHook(() => useOpenState());
    const { result: valueResult } = renderHook(() => useOpen());
    const { result: setterResult } = renderHook(() => useSetOpen());

    act(() => setterResult.current(true));

    expect(stateResult.current[0]).toEqual(true);
    expect(valueResult.current).toEqual(true);
    expect(window.sessionStorage.getItem('css-open')).toEqual(JSON.stringify(true));
    expect(window.localStorage.getItem('css-open')).toEqual(null);
  });

  it('listens to sessionStorage changes without reacting to localStorage events', () => {
    const hooks = createSessionStorageState('css-change', false);
    const useSetOpen = hooks[2];
    const useOnOpenChange = hooks[3];
    const onChange = sinon.spy();

    renderHook(() => useOnOpenChange(onChange));
    const { result: setterResult } = renderHook(() => useSetOpen());

    act(() => setterResult.current(true));
    expect(onChange.calledOnceWithExactly(true, false, false)).toEqual(true);

    act(() => {
      window.localStorage.setItem('css-change', JSON.stringify(false));
      window.dispatchEvent(new StorageEvent('storage', { key: 'css-change', storageArea: window.localStorage }));
    });
    expect(onChange.callCount).toEqual(1);

    act(() => {
      window.sessionStorage.setItem('css-change', JSON.stringify(false));
      window.dispatchEvent(new StorageEvent('storage', { key: 'css-change', storageArea: window.sessionStorage }));
    });
    expect(onChange.callCount).toEqual(2);
    expect(onChange.secondCall.args).toEqual([false, true, true]);
  });
});
