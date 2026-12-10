import 'client-only';

import { useCallback, useRef, useState } from 'react';
import { noop } from '../noop';
import { useRetimer } from '../use-retimer';
import { useStableHandler } from '../use-stable-handler-only-when-you-know-what-you-are-doing-or-you-will-be-fired';

export interface UseResizingOptions {
  timeout?: number,
  leading?: boolean,
  onResizeStart?: () => void,
  onResizeEnd?: () => void
}

// TODO: once we drop React 19 supports, we can use ref callback cleanup, much simpler, w/o ref.

/** @see https://foxact.skk.moe/use-resizing */
export function useResizing({
  timeout = 150,
  leading = false,
  onResizeStart,
  onResizeEnd
}: UseResizingOptions = {}): [isResizing: boolean, refCallback: React.RefCallback<Element>] {
  const [isResizing, setIsResizing] = useState(false);
  const retimer = useRetimer();

  const observerRef = useRef<ResizeObserver | null>(null);
  const isFirstRef = useRef(true);
  const isResizingRef = useRef(false);

  const handleResizeStart = useStableHandler(onResizeStart || noop);
  const handleResizeEnd = useStableHandler(onResizeEnd || noop);

  const refCallback = useCallback((el: Element | null) => {
    if (observerRef.current) {
      observerRef.current.disconnect();
      observerRef.current = null;
    }

    retimer();
    isResizingRef.current = false;
    setIsResizing(false);
    isFirstRef.current = true;

    if (el) {
      observerRef.current = new ResizeObserver(() => {
        if (isFirstRef.current) {
          isFirstRef.current = false;
          if (!leading) return;
        }

        if (!isResizingRef.current) {
          isResizingRef.current = true;
          setIsResizing(true);
          handleResizeStart();
        }

        retimer(window.setTimeout(() => {
          isResizingRef.current = false;
          setIsResizing(false);
          handleResizeEnd();
        }, timeout));
      });

      observerRef.current.observe(el);
    }
  }, [leading, timeout, retimer, handleResizeStart, handleResizeEnd]);

  return [isResizing, refCallback];
}
