/** Follows a pointer until it is released, wherever it goes. */
export function trackPointer(pointerId: number, onMove: (event: PointerEvent) => void, onEnd: () => void) {
  const move = (event: PointerEvent) => event.pointerId === pointerId && onMove(event);
  const end = (event: PointerEvent) => {
    if (event.pointerId !== pointerId) return;
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", end);
    window.removeEventListener("pointercancel", end);
    onEnd();
  };
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", end);
  window.addEventListener("pointercancel", end);
}
