let gl
/** WebGL 2 on a device with enough memory to use it well. Everyone else gets the drawn sky. */
export function canRender() {
  if (gl === undefined) {
    try {
      const c = document.createElement('canvas').getContext('webgl2')
      gl = !!c && (navigator.deviceMemory ?? 4) >= 2
      c?.getExtension('WEBGL_lose_context')?.loseContext()
    } catch { gl = false }
  }
  return gl
}
