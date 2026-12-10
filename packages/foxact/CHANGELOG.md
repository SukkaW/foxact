# 0.3.14

**Core Changes**

- `useIntersection`: Add an optional `onIntersected` callback to `UseIntersectionArgs` that fires once when the target element enters the viewport (and again after calling `resetHasIntersected`), removing the need to watch `hasIntersected` in `useEffect`.
- `useResizing`: Add optional `onResizeStart` and `onResizeEnd` callbacks to `UseResizingOptions` that fire once when resizing begins and once after resizing stops (`timeout` elapses).
- `useClipboard`: Add an optional `onCopied(value)` callback alongside `onCopyError` that fires when copying succeeds, and export the `UseClipboardOption` type.
- `createLocalStorageState` & `createSessionStorageState`: Return a 4th hook (`useOnChange`) that listens to stored value changes `(nextValue, prevValue, isExternal) => void` without triggering re-renders on the calling component. Pass `{ externalOnly: true }` as the second argument to react only to `StorageEvent` updates from other tabs or windows. Also export the `OnChangeHook`, `StorageChangeHandler`, and `UseStorageChangeOptions` types.

# 0.3.13

**Core Changes**

- Introduce `useAsyncStatus`, a React hook for tracking the status (`isPending`, `data`, `error`) of imperative async calls and promises with re-render optimization like dependency tracking and React 19 `<form action>` support. A typical usage would be like the following:

```tsx
import { useAsyncStatus } from 'foxact/use-async-status';

function Example() {
  const { isPending, data, error, track } = useAsyncStatus();

  async function handleSubmit(formData: FormData) {
    try {
      const result = await track(someAsyncOperation(formData));
      console.log('Success:', result);
    } catch (err) {
      console.error('Error:', err);
    }
  }

  return (
    <form action={handleSubmit}>
      <button type="submit" disabled={isPending}>
        {isPending ? 'Loading...' : 'Click Me'}
      </button>
    </form>
  );
}
```

# 0.3.12

**Core Changes**

- Fixed a bug when `useClipboard` won't preserve the white space when `execCommand` fallback method is used.

# 0.3.11

**Core Changes**

- Add an optional `ReadonlySearchParamsProvider` for `useReadonlySearchParams`.
  - Previously, `useReadonlySearchParams` only subscribes to the browser's `popstate` event, which keeps it up-to-date during history traversal (e.g. when the user navigates back or forward). Calling `window.history.pushState` or `window.history.replaceState` does not emit `popstate` and therefore does not update the hook by default.
  - Now, if you wrap your app with `ReadonlySearchParamsProvider`, the provider will patch both History API methods and allows `useReadonlySearchParams` to also update after `window.history.pushState` and `window.history.replaceState`.
  - Existing usage of `useReadonlySearchParams` without the provider will continue to work as before.

# 0.3.10

**Core Changes**

- Introduce `getReactChildren` and `getSingleReactChildren` as workarounds for [React issue #32392](https://github.com/react/react/issues/32392).

# 0.3.9

**Core Changes**

- Introduce new `browser`, serves as a drop-in replacement for `react-dom`'s `browser` API for React DOM versions that don't ship it yet. It provides a re-export and automatically falls back to a polyfill so that you can adopt it today.

# 0.3.8

**Core Changes**

- Introduce new `mergeProps`, a utility that merges props smartly, with special handling for `className`, `style`, and event handlers.
- Introduce new `polymorphic`, a set of utilities function and types that allows you to create polymorphic components.

# 0.3.7

**Core Changes**

- Introduce new `useResizing`, a React hook that allows you to detect whether an element is currently being resized via `ResizeObserver` and ref callback.

**Other Changes**

- Add `displayName` for `Breadcrumbs`'s components (guarded with non-production mode check), enabling better DX via React DevTools.
- Disable `hoistTransitiveImports` in `foxact`'s Rollup build config.

# 0.3.6

**Core Changes**

- Introduce new `Breadcrumbs`, a React utility that allows you to colocate your breadcrumb declarations within your UI, without breaking React's one-way data flow. See [the documentation](https://foxact.skk.moe/breadcrumbs) for more information.

**Other Changes**

- Removed the undocumented and unstable `<EmailProtection />` component. It was never intended to be used.

# 0.3.5

**Core Changes**

- `<ComposeContextProvider />` now has a more strict types. Only `React.ReactElement<React.PropsWithChildren>` is allowed from now on at the TypeScript level.
  - You will most likely not affect by this. The types update is to align with the actual runtime behavior.
- `useStateWithDeps` is now finalized, stable, and documented.

**Other Changes**

- foxact now has a test suite (mocha + earl + Happy DOM + `@testing-library/react`, with nyc coverage), covering every documented behavior of every hook, including SSR, hydration, and a worker-thread based "real server realm" harness for `typeof window`-dependent behaviors.

# 0.3.4

**Core Changes**

- `useClipboard` now implements a new fallback mechanism using `document.execCommand('copy')` when `navigator.clipboard` is unavailable or throws an error. This fallback method is enabled by default and can be disabled via the `useExecCommandAsFallback` option.
  - Now `useClipboard` will try `navigator.clipboard` first
  - If `navigator.clipboard` fails, it will try `document.execCommand('copy')` + hidden `<span />` if `useExecCommandAsFallback` option is set to `true` (which is the default)
  - If `document.execCommand('copy')` also fails, it will show a `window.prompt` for manual copy if `usePromptAsFallback` option is set to `true` (which is `false` by default, you will need to enable it explicitly)

# 0.3.3

**Core Changes**

- Make `NoopComponent` a client component. This is to avoid potential issues when `<NoopComponent />` is passed to React Server Components that uses `React.cloneElement` under the hood.

# 0.3.2

**Core Changes**

- Add `NoopComponent`, a component that renders nothing by returning an empty fragment (`<Fragment />`). This is useful when a library expects a React component or a `ReactElement` (instead of `ReactNode`, so you can't pass a `null` or `undefined`) but you intentionally want no UI output.

# 0.3.1

**Core Changes**

- Add undocumented `createStacklessError` utility function, which creates an error without stack trace (Firefox and SpiderMonkey are not supported). This is an internal utility that is exposed for some other libraries to use.
- Previously, `foxact/create-local-storage-state` and `foxact/create-session-storage-state` has an undocumented 3rd returned hook, which is the setter hook. The implementation is now finalized, stable, and documented.

# 0.3.0

**BREAKING CHANGES**

- Remove `foxact/use-next-link`
  - This hook was implemented before Next.js [https://nextjs.org/docs/app/api-reference/functions/use-link-status](https://nextjs.org/docs/app/api-reference/functions/use-link-status) API was implemented, which you should use instead.
- Remove `foxact/use-next-pathname`
  - You can import [`usePathname`](https://nextjs.org/docs/app/api-reference/functions/use-pathname) from `next/navigation` in your Pages Router app (yes that's supported) now.
- Remove `foxact/use-react-router-enable-concurrent-navigation`
  - The hook was implemented before React Router had implemented the native concurrent navigation support, which is enabled by default now in React Router v7. If you are on React Router v6, enable `v7_startTransition` flag instead.
- Remove `foxact/use-react-router-is-match`
  - You should use [`<NavLink />`](https://reactrouter.com/api/components/NavLink), [`useMatch`](https://reactrouter.com/api/hooks/useMatch) and [`useMatches`](https://reactrouter.com/api/hooks/useMatches) from React Router instead.

# 0.2.55

**Core Changes**

- Add `mergeRefs` utility function, supports both React 19+ new ref callback cleanup behavior (`((T) => void | cleanup function)`) and traditional ref callback behavior (`(T | null) => void`).

# 0.2.54

**Performance Improvements**

Many foxact hooks have been refactored to use [`event-target-bus`](https://www.npmjs.com/package/event-target-bus) under the hood, which is a tiny library (190 bytes gzipped) that reduces the number of event listeners added to the DOM/Web APIs, and allows multiple hook usages to share the same event listener. This can improve performance and reduce memory usage, especially when you have many components using the same hook across your entire app.

# 0.2.53

**Core Changes**

- Add new `useReadonlySearchParams` hook, which provides a convenient way to read the `window.location.search` as a `ReadonlyURLSearchParams` object and keep it up-to-date when the URL changes. It also supports server-side rendering with an optional server default value getter.

# 0.2.52

**Core Changes**

- Add `createContextReducer` API, which is similar to `createContextState`, but powered by `useReducer` instead of `useState`. This is useful when you need more complex state management logic that benefits from reducer patterns, while avoiding prop drilling or third-party global state management libraries.

# 0.2.51

**Core Changes**

- `createMagicPortal` now supports SSR fallback. Instead of rendering nothing on the server, you can now provide a fallback content to be rendered during server-side rendering via `ssrFallback` prop of `PortalTarget`. See the documentation for more information.

# 0.2.50

**Core Changes**

- New `createMagicPortal` API, allows you practice "child component update what parent component renders" pattern, without breaking React fundermentals (of top-down one-way data flow).

# 0.2.49

**Bug Fixes**

- Fix a type error introduced by @himself65 in 0.2.48

# 0.2.48

**Bug Fixes**

- Fix the incorrect types of `context-state`

# 0.2.47

**Core Changes**

- `context-state` now supports reading default state from within the React (a.k.a. through providers' props). This allows you to set default state from within React.

# 0.2.46

**Core Changes**

- Improve types of `context-state`

# 0.2.45

**Core Changes**

- Add `openInNewTab` and `isSafari`

# 0.2.44

**Core Changes**

- Add `useFastClick`

# 0.2.43

**Core Changes**

- Change callbackname generated by `fetchJsonp` to prevent triggering blocking on some CDNs/Firewalls

# 0.2.42

**Core Changes**

- Add `fetchJsonp` utility function

# 0.2.41

- `useComponentWillReceiveUpdate` now returns whether the props have changed. You can early return your component to skip the JSX creation, so React can re-execute the component function earlier.

# 0.2.40

**Core Changes**

- Add `createLocalStorageState` and `createSessionStorageState`. Example usage:

```tsx
// src/context/sidebar-active.tsx
import { createLocalStorageState } from 'foxact/create-local-storage-state';

const [useSidebarActive, useSidebarActiveValue] = createLocalStorageState(
  'sidebar-active', // The localStorage key
  /**
   * The initial value to use if there is no item in the local storage with the provided key,
   * the undefined value will be used if no initial value is provided.
   *
   * Also, the initial value will also be used during the server-side rendering, see below.
   */
  false,
  /**
   * Optional configuration object enables the customization of value serialization before it's stored in local storage.
   */
  {
    // Optional, default to false. When set to "true", the value will be passed to the localStorage API as is.
    raw: false,
    // Optional, default to "JSON.stringify". Can only be specified when the "raw" is set to false (which is the default).
    serializer: JSON.stringify,
    // Optional, default to "JSON.parse". Can only be specified when the "raw" is set to false (which is the default).
    deserializer: JSON.parse,
  }
);

export { useSidebarActive, useSidebarActiveValue };
```

And now you can use the getter and setter hooks anywhere in your app:

```tsx
// src/components/sidebar.tsx
import { memo } from 'react';
import { useSidebarActive, useSidebarActiveValue } from '../context/sidebar-active';

function Sidebar() {
  const [sidebarActive, setSidebarActive] = useSidebarActive();
  // If you only need the value, you can use `useSidebarActiveValue` instead:
  const sidebarActive = useSidebarActiveValue();

  return (
    <div className={`sidebar ${sidebarActive ? 'active' : ''}`}>
      <button onClick={() => setSidebarActive(false)}>Close Sidebar</button>
    </div>
  );
}

export default memo(Sidebar);
```

See the documentation for more information.

# 0.2.39

**Core Changes**

- Add `useComponentWillReceiveUpdate` which mimics the behavior of `UNSAFE_componentWillReceiveProps`.

# 0.2.38

**Core Changes**

- Add `useIsOnline`, `usePageVisibility` and `useTypeScriptHappyCallback`

# 0.2.37

**Core Changes**

- `foxact/rem` now also exports converter factory function
- `foxact/rem` now supports customize html font size

# 0.2.36

**Core Changes**

- Add `foxact/types`
- `createFixedArray` now supports GC-friendly array creation when `WeakRef` is available
  - Created array will be garbage-collected if not used (e.g. all components that use the array are unmounted)

# 0.2.35

**Misc Changes**

- Improve the types of `useLocalStorage` and `useSessionStorage`.

# 0.2.34

**Core Changes**

- Add `useMediaQuery`
- `useCompositionInput` now supports `<textarea />`

    ```tsx
    export const Example2 = () => {
      const textareaProps = useCompositionInput<HTMLTextAreaElement>(useCallback((value: string) => {
        // Do something with the value
      }, []));

      return (
        <textarea
          {...textareaProps}
          // useCompositionInput is uncontrolled, so you might need to provide defaultValue
          defaultValue={defaultValue}
        />
      );
    }
    ```

# 0.2.33

**Core Changes**

- Add `useAbortableEffect`

# 0.2.32

**Core Changes**

- Make `no-ssr` digest configurable
- Change default digest of `no-ssr` to the Next.js latest digest

# 0.2.31

**Core Changes**

- Add `unstable_useNextLink`

# 0.2.30

**Breaking Changes**

- `<CurrentYear />` component change from default export to named export

# 0.2.29

**Core Changes**

- `rem` and `em` functions now accepts multiple values
- `invariant` function now accepts custom error message
- Add `<CurrentYear />` component

**Misc Changes**

- Improve error messages

# 0.2.28

**Core Changes**

- Add `invariant` function
- Add `nullthrow` function
- Re-implement `unstable_useUrlHashState`

# 0.2.27

**Core Changes**

- Add `useSessionStorage`
- Improve performance of `noSSR`

# 0.2.26

**Core Changes**

- Allow the `deserializer` of `useLocalStorage` to return an un-memoized value

# 0.2.25

**Core Changes**

- Allow customize `useLocalStorage`'s `serializer` and `deserializer`

# 0.2.24

**Core Changes**

- Make `noSSR` only throw on the server

# 0.2.23

**Core Changes**

- Add `unstable_useUrlHashState`
- Add `useLocalStorage`
- Add `noSSR`

# 0.2.22

**Core Changes**

- Remove leaking `dependencies`

# 0.2.21

**Core Changes**

- Add `rem` and `em` CSS units converter
- Disallow `useDebouncedValue` a function

# 0.2.20

**Core Changes**

- Add `composeContextProvider`

# 0.2.19

**Core Changes**

- Change `createFixedArray`'s return types

# 0.2.18

**Core Changes**

- Add `forceSetValue` to `useDebouncedState`
- Add `createFixedArray`

# 0.2.17

**Core Changes**

- Fix `useNextPathname` to work with Next.js
- Add `useSingleton`

**Misc Changes**

- Refactor `useCompositionInput` to use `useSingleton`
- Refactor `useUncontrolled`, remove the memoization of the inline reducer

# 0.2.16

**Core Changes**

- Add `useNextPathname`

# 0.2.15

**Core Changes**

- Add `useIsClient`
- Make `useErrorBoundary`'s parameter optional

# 0.2.14

**Core Changes**

- Make the 2nd parameter of `useReactRouterIsMatch` optional
- Add invariant type check for `NavigationContext` in `useReactRouterEnableConcurrentNavigation`

# 0.2.13

**Core Changes**

- Add `useReactRouterEnableConcurrentNavigation` and `<ReactRouterConcurrentNavigationProvider />`

# 0.2.12

**Core Changes**

- Add `useReactRouterIsMatch`

**Misc Changes**

- Replace `eslint-plugin-import` with `eslint-plugin-i`
  - Why you should also do `npm install -D eslint-plugin-import@npm:eslint-plugin-i@latest` in your projects:

  - https://github.com/import-js/eslint-plugin-import/pull/2812#issuecomment-1617241548
  - https://github.com/import-js/eslint-plugin-import/pull/2447

  <details>
  <summary>Screenshots</summary>

  ![](https://img.skk.moe/misc/HdUAUWOEQFVs9Tk0MvRqq.png)
  ![](https://img.skk.moe/misc/lO3aKLfXBo3hcAwJoGCED.jpeg)
  ![](https://img.skk.moe/misc/4bWD1kBv65_8oYRlU7rsg.jpeg)

  </details>

# 0.2.11

**Misc Changes**

- Making `useUncontrolled` more React Concurrent Rendering resilient by avoiding a hacky workaround.

# 0.2.10

**Core Changes**

- Add `useCompositionInput`
- `createContextState` now returns a fourth value in the tuple, which is the React Context that holds the state value. It is designed to be used with `React.use`.

# 0.2.9

**Core Changes**

- Add `useDebouncedValue` and `useDebouncedValue`

# 0.2.8

**Core Changes**

- Add `onCopyError` to `useClipboard`
- Introduce `useStableHandler`

# 0.2.7

**Misc Changes**

- Documentation: https://foxact.skk.moe
- Finish TSDocs

# 0.2.6

**Misc Changes**

- Publish `sizes.json`

# 0.2.5

**Misc Changes**

- Add CI to auto publish release
- Enable npm provenance

# 0.2.4

**Core Changes**

`useArray` now supports remove by index.

# 0.2.2

**Core Changes**

`useMap`, `useSet`, `useArray` now accept an optional initial value.

# 0.2.1

**Core Changes**

- New hook: `useMap`
- New hook: `useSet`
- New hook: `useArray`
- New hook: `useErrorBoundary`
- New hook: `useUncontrolled`
- New hook: `useClipboard`
- New util: `noop`
- New util: `request-idle-callback`
- New util: `typescriptHappyForwardRef`

# 0.2.0

**Core Changes**

- New hook: `useIsomorphicLayoutEffect`
- New hook: `useIntersection`

**Misc Changes**

- Enable minify for dist build

# 0.1.1

Initial release.
