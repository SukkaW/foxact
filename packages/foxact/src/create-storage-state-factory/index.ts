import { createStorage, createStorageChange } from '../create-storage-hook';
import type {
  NotUndefined,
  StateHookTuple,
  StorageChangeHandler,
  StorageType,
  UseStorageChangeOptions,
  UseStorageParserOption,
  UseStorageRawOption
} from '../create-storage-hook';

export type { StorageChangeHandler, UseStorageChangeOptions };

export type ValueHook<T> = () => T;
export type SetValueHook<T> = () => React.Dispatch<React.SetStateAction<T>>;
export type StateHook<T> = () => StateHookTuple<T>;
export type OnChangeHook<T> = (
  callback: StorageChangeHandler<T>,
  options?: UseStorageChangeOptions
) => void;

export function createStorageStateFactory(type: StorageType) {
  function createStorageState<T>(
    key: string,
    serverValue: NotUndefined<T>,
    options?: UseStorageRawOption | UseStorageParserOption<T>
  ): readonly [StateHook<T>, ValueHook<T>, SetValueHook<T | null>, OnChangeHook<T>];
  function createStorageState<T>(
    key: string,
    serverValue?: undefined,
    options?: UseStorageRawOption | UseStorageParserOption<T>
  ): readonly [StateHook<T | null>, ValueHook<T | null>, SetValueHook<T | null>, OnChangeHook<T | null>];
  function createStorageState<T>(
    key: string,
    serverValue?: NotUndefined<T>,
    // eslint-disable-next-line sukka/unicorn/no-object-as-default-parameter -- two different shape of options
    options: UseStorageRawOption | UseStorageParserOption<T> = {
      raw: false,
      serializer: JSON.stringify,
      deserializer: JSON.parse
    }
  ): readonly [StateHook<T>, ValueHook<T>, SetValueHook<T | null>, OnChangeHook<T>] | readonly [StateHook<T | null>, ValueHook<T | null>, SetValueHook<T | null>, OnChangeHook<T | null>] {
    const { useStorage: useStorageOriginal, useStorageValue: useStorageValueOriginal, useSetStorage: useSetStorageOriginal } = createStorage(type);
    const useStorageChangeOriginal = createStorageChange(type);

    const useStorage = () => useStorageOriginal<T>(key, serverValue!, options);
    const useStorageValue = () => useStorageValueOriginal<T>(key, serverValue!, options);
    const useSetStorageValue = () => useSetStorageOriginal<T>(key, options);
    const useOnStorageChange = (
      callback: StorageChangeHandler<T> | StorageChangeHandler<T | null>,
      changeOptions?: UseStorageChangeOptions
    ) => useStorageChangeOriginal<T>(key, serverValue!, options, callback as StorageChangeHandler<T>, changeOptions);

    return [useStorage, useStorageValue, useSetStorageValue, useOnStorageChange];
  };

  return createStorageState;
}
