export const marketPollMs = 60_000

// First hit sets the deadline. Later hits update the journal, never the deadline.
export function batchUploads(send: () => void, visible: () => boolean) {
  let timer: ReturnType<typeof setTimeout> | undefined
  function flush() {
    clearTimeout(timer)
    timer = undefined
    send()
  }
  function schedule() {
    if (timer !== undefined || !visible()) return
    timer = setTimeout(() => {
      timer = undefined
      if (visible()) send()
    }, 10_000)
  }
  return { schedule, flush }
}
