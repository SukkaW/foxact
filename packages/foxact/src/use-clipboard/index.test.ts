/* eslint-disable vibe-proof/react-prefer-foxact-use-clipboard -- these tests intentionally exercise the underlying clipboard APIs */
import { afterEach, describe, it } from 'mocha';
import { expect } from 'earl';
import sinon from 'sinon';

import { act, renderHook, screen, waitFor } from '@testing-library/react';
import { useClipboard, UseClipboardError } from '.';

describe('useClipboard', () => {
  afterEach(() => {
    sinon.restore();
  });

  it('copies via navigator.clipboard and sets copied', async () => {
    const writeText = sinon.stub(navigator.clipboard, 'writeText').resolves();
    const onCopied = sinon.spy();

    const { result } = renderHook(() => useClipboard({ onCopied }));

    await act(() => result.current.copy('foxact'));

    expect(writeText.calledOnceWithExactly('foxact')).toEqual(true);
    expect(result.current.copied).toEqual(true);
    expect(result.current.error).toEqual(null);
    expect(onCopied.calledOnceWithExactly('foxact')).toEqual(true);
  });

  it('resets copied after the timeout', async () => {
    sinon.stub(navigator.clipboard, 'writeText').resolves();
    const onCopied = sinon.spy();

    const { result } = renderHook(() => useClipboard({ timeout: 50, onCopied }));

    await act(() => result.current.copy('foxact'));
    expect(result.current.copied).toEqual(true);

    await waitFor(() => {
      expect(result.current.copied).toEqual(false);
    });
    expect(onCopied.callCount).toEqual(1);
  });

  it('resets the state via reset()', async () => {
    sinon.stub(navigator.clipboard, 'writeText').resolves();
    const onCopied = sinon.spy();

    const { result } = renderHook(() => useClipboard({ onCopied }));

    await act(() => result.current.copy('foxact'));
    expect(result.current.copied).toEqual(true);

    act(() => result.current.reset());

    expect(result.current.copied).toEqual(false);
    expect(result.current.error).toEqual(null);
    expect(onCopied.callCount).toEqual(1);
  });

  it('reports an error when every enabled method fails', async () => {
    sinon.stub(navigator.clipboard, 'writeText').rejects(new Error('denied'));
    const onCopied = sinon.spy();
    const onCopyError = sinon.spy();

    const { result } = renderHook(() => useClipboard({
      useExecCommandAsFallback: false,
      onCopied,
      onCopyError
    }));

    await act(() => result.current.copy('foxact'));

    expect(result.current.copied).toEqual(false);
    expect(result.current.error).toBeA(UseClipboardError);
    expect(onCopied.callCount).toEqual(0);
    expect(onCopyError.calledOnceWithExactly(result.current.error!)).toEqual(true);
  });

  it('falls back to window.prompt when enabled, without setting an error', async () => {
    sinon.stub(navigator.clipboard, 'writeText').rejects(new Error('denied'));
    // Happy DOM has no window.prompt, sinon.define both creates and restores it
    const prompt = sinon.fake.returns(null);
    sinon.define(window, 'prompt', prompt);
    const onCopied = sinon.spy();

    const { result } = renderHook(() => useClipboard({
      useExecCommandAsFallback: false,
      usePromptAsFallback: true,
      promptFallbackText: 'copy this manually',
      onCopied
    }));

    await act(() => result.current.copy('foxact'));

    expect(prompt.calledOnceWithExactly('copy this manually', 'foxact')).toEqual(true);
    // prompt fallback is not a successful copy, but not an error either
    expect(result.current.copied).toEqual(false);
    expect(result.current.error).toEqual(null);
    expect(onCopied.callCount).toEqual(0);
  });

  it('keeps copy stable when onCopied changes and invokes the latest callback', async () => {
    sinon.stub(navigator.clipboard, 'writeText').resolves();
    const first = sinon.spy();
    const second = sinon.spy();

    const { result, rerender } = renderHook(
      ({ onCopied }: { onCopied: (value: string) => void }) => useClipboard({ onCopied }),
      { initialProps: { onCopied: first } }
    );
    const firstCopy = result.current.copy;

    rerender({ onCopied: second });
    expect(result.current.copy).toExactlyEqual(firstCopy);

    await act(() => result.current.copy('latest'));

    expect(first.callCount).toEqual(0);
    expect(second.calledOnceWithExactly('latest')).toEqual(true);
  });

  describe('execCommand fallback', () => {
    it('copies via document.execCommand when navigator.clipboard fails', async () => {
      sinon.stub(navigator.clipboard, 'writeText').rejects(new Error('denied'));
      const onCopied = sinon.spy();

      let selectionDuringExecCommand = '';
      const execCommand = sinon.fake((_commandId: string) => {
        // the text to copy is placed into a selected <span> at this point
        selectionDuringExecCommand = document.getSelection()!.toString();
        return true;
      });
      sinon.define(document, 'execCommand', execCommand);

      const { result } = renderHook(() => useClipboard({ onCopied }));

      await act(() => result.current.copy('foxact'));

      expect(execCommand.calledOnceWithExactly('copy')).toEqual(true);
      expect(selectionDuringExecCommand).toEqual('foxact');
      expect(result.current.copied).toEqual(true);
      expect(result.current.error).toEqual(null);
      expect(onCopied.calledOnceWithExactly('foxact')).toEqual(true);
      // the temporary <span> is cleaned up
      expect(screen.queryByText('foxact')).toEqual(null);
    });

    it('reports the navigator.clipboard error when execCommand also fails', async () => {
      sinon.stub(navigator.clipboard, 'writeText').rejects(new Error('denied'));
      sinon.define(document, 'execCommand', sinon.fake.returns(false));

      const { result } = renderHook(() => useClipboard());

      await act(() => result.current.copy('foxact'));

      expect(result.current.copied).toEqual(false);
      expect(result.current.error).toBeA(UseClipboardError);
    });
  });
});
