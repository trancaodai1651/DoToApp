export class CameraHub {
  constructor(open, controller = () => new AbortController(), onFrame = null) {
    this.controller = controller
    this.open = open
    this.onFrame = typeof onFrame === 'function' ? onFrame : null
    this.active = new Map()
  }
  watch(id, now = Date.now()) {
    let slot = this.active.get(id)
    if (!slot) {
      slot = {until: now + 10000, controller: this.controller(), at: 0, jpeg: null}
      this.active.set(id, slot)
      void this.run(id, slot)
    }
    slot.until = now + 10000
    return slot
  }
  async run(id, slot) {
    const signal = slot.controller.signal
    while (!signal.aborted) {
      try {
        for await (const jpeg of this.open(id, signal)) {
          if (signal.aborted) break
          const ts = Math.max(Date.now(), (slot.at || 0) + 1)
          slot.jpeg = jpeg
          slot.at = ts
          if (this.onFrame) {
            try { this.onFrame(id, jpeg, ts, slot) } catch {}
          }
        }
      } catch {
        slot.jpeg = null
      }
      if (!signal.aborted) await new Promise(resolve => setTimeout(resolve, 1500))
    }
  }
  prune(now = Date.now()) {
    for (const [id, slot] of this.active) {
      if (slot.until < now) {
        slot.controller.abort()
        this.active.delete(id)
      }
    }
  }
}
