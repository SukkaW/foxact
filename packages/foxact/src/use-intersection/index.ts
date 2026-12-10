import 'client-only';

import { useCallback, useEffect, useRef, useState } from 'react';
import { requestIdleCallback, cancelIdleCallback } from '../request-idle-callback';
import { useStableHandler } from '../use-stable-handler-only-when-you-know-what-you-are-doing-or-you-will-be-fired';

type UseIntersectionObserverInit = Pick<IntersectionObserverInit, 'rootMargin' | 'root'>;

export type UseIntersectionArgs = { disabled?: boolean } & UseIntersectionObserverInit & {
  rootRef?: React.RefObject<HTMLElement> | null,
  onIntersected?: () => void
};
type ObserveCallback = () => void;
interface Identifier {
  root: Element | Document | null,
  margin: string
}
interface Observer {
  id: Identifier,
  observer: IntersectionObserver,
  elements: Map<Element, ObserveCallback>
}

const hasIntersectionObserver = typeof IntersectionObserver === 'function';

/** @see https://foxact.skk.moe/use-intersection */
export function useIntersection<T extends Element>({
  rootRef,
  rootMargin,
  disabled,
  onIntersected
}: UseIntersectionArgs): [(element: T | null) => void, boolean, () => void] {
  const [visible, setVisible] = useState(false);
  const elementRef = useRef<T | null>(null);

  const onVisible = useStableHandler(() => {
    setVisible(true);
    onIntersected?.();
  });

  useEffect(() => {
    if (hasIntersectionObserver) {
      if (disabled || visible) return;

      const el = elementRef.current;
      if (el?.tagName) {
        return observe(
          el,
          onVisible,
          { root: rootRef?.current, rootMargin }
        );
      }
    }
    /* istanbul ignore next -- the requestIdleCallback fallback only runs in environments
       without IntersectionObserver, but the capability is sniffed once at module load,
       so this branch cannot be reached from the (Happy DOM based) test environment */
    if (!visible) {
      const idleCallback = requestIdleCallback(onVisible);
      return () => cancelIdleCallback(idleCallback);
    }
  }, [disabled, rootMargin, rootRef, visible, onVisible]);

  const resetVisible = useCallback(() => {
    setVisible(false);
  }, []);

  const setRef = useCallback((el: T | null) => {
    elementRef.current = el;
  }, []);

  return [setRef, visible, resetVisible];
}

const observers = new Map<Identifier, Observer>();
const idList: Identifier[] = [];

function observe(
  element: Element,
  callback: ObserveCallback,
  options: UseIntersectionObserverInit
): () => void {
  const { id, observer, elements } = createObserver(options);
  let unobserved = false;
  const unobserve = () => {
    if (unobserved) return;
    unobserved = true;

    elements.delete(element);
    observer.unobserve(element);

    // Destroy observer when there's nothing left to watch:
    if (elements.size === 0) {
      observer.disconnect();
      observers.delete(id);
      const index = idList.indexOf(id);
      if (index > -1) {
        idList.splice(index, 1);
      }
    }
  };

  elements.set(element, () => {
    unobserve();
    callback();
  });

  observer.observe(element);
  return unobserve;
}

function createObserver(options: UseIntersectionObserverInit): Observer {
  const id = {
    root: options.root || null,
    margin: options.rootMargin || ''
  };
  const existing = idList.find(
    (obj) => obj.root === id.root && obj.margin === id.margin
  );
  let instance: Observer | undefined;

  if (existing) {
    instance = observers.get(existing);
    if (instance) {
      return instance;
    }
  }

  const elements = new Map<Element, ObserveCallback>();
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      const callback = elements.get(entry.target);
      const isVisible = entry.isIntersecting || entry.intersectionRatio > 0;
      if (callback && isVisible) {
        callback();
      }
    });
  }, options);

  instance = {
    id,
    observer,
    elements
  };

  idList.push(id);
  observers.set(id, instance);
  return instance;
}
