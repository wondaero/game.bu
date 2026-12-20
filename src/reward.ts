// Google Publisher Tag web rewarded inventory. Load only on an explicit request.
type Slot = {
  addService(service: Service): Slot
  setTargeting(key: string, value: string): Slot
}
type AdEvent = { slot: Slot; makeRewardedVisible(): boolean; isEmpty: boolean }
type Listener = (event: AdEvent) => void
type Service = {
  addEventListener(name: string, fn: Listener): void
  removeEventListener(name: string, fn: Listener): void
}
type GPT = {
  cmd: { push(fn: () => void): void }
  pubads(): Service
  enums: { OutOfPageFormat: { REWARDED: number } }
  defineOutOfPageSlot(path: string, format: number): Slot | null
  enableServices(): void
  display(slot: Slot): void
  destroySlots(slots: Slot[]): void
}
declare global {
  interface Window {
    googletag?: GPT
  }
}
export const adUnit = import.meta.env?.VITE_AD_UNIT_PATH
export function rewardedAd(): Promise<boolean> {
  return new Promise((resolve, reject) => {
    const g =
      window.googletag ?? (window.googletag = { cmd: [] } as unknown as GPT)
    let finished = false
    let cleanup = () => {}
    function finish(granted = false) {
      if (finished) return
      finished = true
      clearTimeout(timer)
      cleanup()
      resolve(granted)
    }
    const timer = setTimeout(() => finish(), 30000)
    if (!document.getElementById('pocket-gpt') && !g.pubads) {
      const script = document.createElement('script')
      script.id = 'pocket-gpt'
      script.src = 'https://securepubads.g.doubleclick.net/tag/js/gpt.js'
      script.async = true
      script.crossOrigin = 'anonymous'
      script.onerror = () => {
        script.remove()
        finish()
      }
      document.head.append(script)
    }
    g.cmd.push(() => {
      if (finished) return
      try {
        const slot = g.defineOutOfPageSlot(
          adUnit,
          g.enums.OutOfPageFormat.REWARDED,
        )
        if (!slot) return finish()
        const service = g.pubads()
        let granted = false
        const events: Record<string, Listener> = {
          rewardedSlotReady: (e) => {
            if (e.slot !== slot) return
            if (!e.makeRewardedVisible()) return finish()
            clearTimeout(timer)
          },
          rewardedSlotGranted: (e) => {
            if (e.slot === slot) granted = true
          },
          rewardedSlotClosed: (e) => {
            if (e.slot === slot) finish(granted)
          },
          slotRenderEnded: (e) => {
            if (e.slot === slot && e.isEmpty) finish()
          },
        }
        cleanup = () => {
          for (const [name, fn] of Object.entries(events))
            service.removeEventListener(name, fn)
          g.destroySlots([slot])
        }
        for (const [name, fn] of Object.entries(events))
          service.addEventListener(name, fn)
        slot.addService(service)
        g.enableServices()
        g.display(slot)
      } catch (error) {
        clearTimeout(timer)
        finished = true
        cleanup()
        reject(error)
      }
    })
  })
}
