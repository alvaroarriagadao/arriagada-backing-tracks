const SESSION_KEY = 'aa-auth'
// Simple personal-use auth — password checked client-side
const PWD_HASH = 'Q29ycmVxdWV0ZXBpbGxvMTAx' // base64("Correquetepillo101")

export function checkPassword(input: string): boolean {
  return btoa(input) === PWD_HASH
}

export function getSession(): boolean {
  if (typeof window === 'undefined') return false
  return sessionStorage.getItem(SESSION_KEY) === '1'
}

export function setSession() {
  sessionStorage.setItem(SESSION_KEY, '1')
}

export function clearSession() {
  sessionStorage.removeItem(SESSION_KEY)
}
