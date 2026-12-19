import {randomUUID} from 'node:crypto'

export class CommandBroker {
  constructor(ttlMs = 15000) {
    this.ttlMs = ttlMs
    this.pending = new Map()
    this.waiters = new Map()
    this.lastPollAt = 0
  }
  markPoll(now = Date.now()) {
    this.lastPollAt = now
  }
  isOnline(now = Date.now()) {
    return this.lastPollAt > 0 && now - this.lastPollAt < 15000
  }
  request(task, {timeoutMs = 12000} = {}) {
    this.prune()
    if (this.waiters.size >= 24) return Promise.resolve({ok: false, error: 'COMMAND_BUSY'})
    const id = randomUUID()
    const expires = Date.now() + Math.max(3000, Math.min(this.ttlMs, timeoutMs + 1000))
    const entry = {
      id,
      printerId: task.printerId,
      action: task.action,
      params: task.params && typeof task.params === 'object' ? task.params : {},
      expires
    }
    this.pending.set(id, entry)
    return new Promise(resolve => {
      const timer = setTimeout(() => {
        this.pending.delete(id)
        this.waiters.delete(id)
        resolve({ok: false, error: 'GATEWAY_TIMEOUT'})
      }, timeoutMs)
      this.waiters.set(id, {resolve, timer, expires})
    })
  }
  take(now = Date.now()) {
    this.prune(now)
    const tasks = []
    for (const [id, entry] of this.pending) {
      tasks.push({
        id: entry.id,
        printerId: entry.printerId,
        action: entry.action,
        params: entry.params
      })
      this.pending.delete(id)
    }
    return tasks
  }
  complete(payload) {
    if (!payload || typeof payload !== 'object' || typeof payload.id !== 'string') return false
    const waiter = this.waiters.get(payload.id)
    if (!waiter) return false
    clearTimeout(waiter.timer)
    this.pending.delete(payload.id)
    this.waiters.delete(payload.id)
    waiter.resolve({
      ok: payload.ok === true,
      latencyMs: Number.isFinite(payload.latencyMs) ? Math.max(0, Math.round(payload.latencyMs)) : null,
      ...(typeof payload.state === 'string' ? {state: payload.state.slice(0, 32)} : {}),
      ...(typeof payload.detail === 'string' ? {detail: payload.detail.slice(0, 240)} : {}),
      ...(typeof payload.error === 'string' ? {error: payload.error.slice(0, 64)} : {}),
      ...(payload.data !== undefined ? {data: payload.data} : {})
    })
    return true
  }
  prune(now = Date.now()) {
    for (const [id, entry] of this.pending) {
      if (entry.expires <= now) this.pending.delete(id)
    }
  }
}
