/** Starts a timer only while the caller says the panel is visible, and always clears it. */
export class VisiblePoll {
  private timer: unknown = null;

  constructor(
    private readonly tick: () => void,
    private readonly everyMs: number,
    private readonly schedule: (tick: () => void, ms: number) => unknown = setInterval,
    private readonly cancel: (timer: unknown) => void = (timer) => {
      clearInterval(timer as ReturnType<typeof setInterval>);
    },
  ) {}

  setVisible(visible: boolean): void {
    if (!visible) {
      this.stop();
      return;
    }
    if (this.timer !== null) return;
    this.timer = this.schedule.call(
      globalThis,
      () => {
        this.tick();
      },
      this.everyMs,
    );
  }

  stop(): void {
    if (this.timer === null) return;
    this.cancel.call(globalThis, this.timer);
    this.timer = null;
  }
}
