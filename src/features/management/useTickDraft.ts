import { useCallback, useState } from 'react'

// One tick of a user's card that is saved by the card's «Αποθήκευση» (owner 10/12/2026): the saved value
// (onLoaded, from the field), the draft (onChange), whether it changed, the reset of «Ακύρωση» and the
// reload after the save. value is null while the draft is the saved value. T: a tick (boolean) or a choice such as
// the second department's id (string, '' = none).
export function useTickDraft<T = boolean>() {
  const [saved, setSaved] = useState<T | null>(null)
  const [value, setValue] = useState<T | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const onLoaded = useCallback((next: T) => { setSaved(next); setValue(null) }, [])
  const onChange = useCallback((next: T) => setValue(next), [])
  const reset = useCallback(() => setValue(null), [])
  const reload = useCallback(() => setReloadKey(key => key + 1), [])
  return { value, saved, changed: value !== null && saved !== null && value !== saved, onLoaded, onChange, reset, reload, reloadKey }
}
