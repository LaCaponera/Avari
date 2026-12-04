import { useCallback, useEffect, useRef, useState } from 'react'

// Loads data from the API and exposes { data, error, loading, reload }.
// `key` identifies the request (e.g. the category or ref); it reloads on change.
export function useApi(loader, deps) {
  const [state, setState] = useState({ data: null, error: null, loading: true, key: null })
  const [attempt, setAttempt] = useState(0)
  const loaderRef = useRef(loader)
  const key = JSON.stringify(deps)

  // Keep the latest loader without re-running the request on every render.
  useEffect(() => {
    loaderRef.current = loader
  })

  useEffect(() => {
    let active = true
    loaderRef
      .current()
      .then((data) => active && setState({ data, error: null, loading: false, key }))
      .catch((error) => active && setState({ data: null, error, loading: false, key }))
    return () => {
      active = false
    }
  }, [key, attempt])

  const reload = useCallback(() => setAttempt((n) => n + 1), [])
  // While the request for a new key is in flight, report loading.
  const stale = state.key !== key
  return {
    data: stale ? null : state.data,
    error: stale ? null : state.error,
    loading: stale || state.loading,
    reload,
  }
}
