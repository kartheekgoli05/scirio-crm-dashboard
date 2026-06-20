import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY

// Strip characters above U+00FF (ISO-8859-1 limit) from header values.
// Browsers throw a TypeError if Headers.set() receives such characters.
// All real Supabase header values (JWT, Content-Type, Prefer) are pure ASCII,
// so stripping non-Latin chars is safe and never corrupts valid data.
function safeFetch(input, init = {}) {
  if (init.headers) {
    const entries =
      init.headers instanceof Headers
        ? [...init.headers.entries()]
        : Object.entries(init.headers)
    const clean = {}
    for (const [k, v] of entries) {
      clean[k] = String(v).replace(/[^\x00-\xFF]/g, '')
    }
    init = { ...init, headers: clean }
  }
  return fetch(input, init)
}

export const supabase = createClient(url, key, {
  global: { fetch: safeFetch },
})
