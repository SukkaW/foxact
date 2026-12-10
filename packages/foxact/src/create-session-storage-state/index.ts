import 'client-only';

import { createStorageStateFactory } from '../create-storage-state-factory';

export type { OnChangeHook, StorageChangeHandler, UseStorageChangeOptions } from '../create-storage-state-factory';

/**
 * @see https://foxact.skk.moe/create-session-storage-state
 *
 * @example
 * ```ts
 * const [useOpenState, useOpen, useSetOpen, useOnOpenChange] = createSessionStorageState(
 *   'open', // storage key
 *   false, // server default value
 *   { raw: false } // options
 * );
 *
 * const [open, setOpen] = useOpenState();
 * const open = useOpen();
 * const setOpen = useSetOpen();
 * useOnOpenChange((nextOpen, prevOpen, isExternal) => { ... });
 * ```
 */
export const createSessionStorageState = createStorageStateFactory('sessionStorage');
