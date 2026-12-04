type PointerSample = Pick<PointerEvent, 'pointerId' | 'clientX' | 'clientY'>;

export class TabletTap {
  private start?: { point: PointerSample; action?: () => void };

  down(event: PointerSample & Pick<PointerEvent, 'isPrimary' | 'button'>, pick?: (point: PointerSample) => (() => void) | undefined): void {
    this.start = event.isPrimary && event.button === 0 ? { point: event, action: pick?.(event) } : undefined;
  }

  move(event: PointerSample): void {
    const point = this.start?.point;
    if (point?.pointerId === event.pointerId &&
        Math.hypot(event.clientX - point.clientX, event.clientY - point.clientY) >= 5) {
      this.start = undefined;
    }
  }

  up(event: PointerSample & Pick<PointerEvent, 'button'>): boolean {
    this.move(event);
    if (this.start?.point.pointerId !== event.pointerId) return false;
    const action = this.start.action;
    this.start = undefined;
    if (event.button !== 0) return false;
    action?.();
    return true;
  }

  cancel(event: Pick<PointerEvent, 'pointerId'>): void {
    if (this.start?.point.pointerId === event.pointerId) this.start = undefined;
  }
}
