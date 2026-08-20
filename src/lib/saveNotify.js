export function notifySaved() {
  window.dispatchEvent(new CustomEvent('crm:saved'))
}
