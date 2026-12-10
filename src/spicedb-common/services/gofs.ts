/**
 * restoreGoFsShim restores the global `fs` shim installed by wasm_exec.js, which
 * the Go WASM runtime uses for all of its output. Third-party scripts (such as
 * marketing tags that do `fs = document.getElementsByTagName("script")[0]`) can
 * clobber the global, in which case the Go program fails during init. Must be
 * called right before running a Go WASM instance.
 */
export function restoreGoFsShim() {
  if (window.goFsShim && window.fs !== window.goFsShim) {
    console.warn("Global `fs` was overwritten; restoring the Go WASM shim");
    window.fs = window.goFsShim;
  }
}
