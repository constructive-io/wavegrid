type PointerSample = Pick<PointerEvent, 'pointerId' | 'clientX' | 'clientY'>;

export class TabletTap {
  private start?: PointerSample;

  down(event: PointerSample & Pick<PointerEvent, 'isPrimary' | 'button'>): void {
    this.start = event.isPrimary && event.button === 0 ? event : undefined;
  }

  move(event: PointerSample): void {
    if (this.start?.pointerId === event.pointerId &&
        Math.hypot(event.clientX - this.start.clientX, event.clientY - this.start.clientY) >= 5) {
      this.start = undefined;
    }
  }

  up(event: PointerSample & Pick<PointerEvent, 'button'>): boolean {
    this.move(event);
    if (this.start?.pointerId !== event.pointerId) return false;
    this.start = undefined;
    return event.button === 0;
  }

  cancel(event: Pick<PointerEvent, 'pointerId'>): void {
    if (this.start?.pointerId === event.pointerId) this.start = undefined;
  }
}
