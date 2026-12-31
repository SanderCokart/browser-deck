/**
 * The retry timer of the bridge client. Chrome runs the timers of a hidden page
 * once a minute after five minutes, and the offscreen document is always
 * hidden; a worker's timers keep their time.
 */
let timer: ReturnType<typeof setTimeout> | undefined;

/** A number of milliseconds sets the one timer; `null` clears it. */
self.onmessage = (event: MessageEvent<number | null>) => {
  clearTimeout(timer);
  if (event.data !== null) {
    timer = setTimeout(() => self.postMessage(null), event.data);
  }
};
