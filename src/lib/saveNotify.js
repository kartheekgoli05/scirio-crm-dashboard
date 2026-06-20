export function notifySaved() {
  window.dispatchEvent(new CustomEvent('scirio:saved'))
}
