// Mark the native action popup before its first layout, not ordinary tabs.
if (globalThis.chrome?.extension?.getViews?.({type: 'popup'}).includes(window)) {
  document.documentElement.classList.add('toolbar-popup');
}
