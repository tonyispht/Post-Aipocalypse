// A button that answers to any finger. Phones only send 'click' for the first finger down, so a tap made
// while the other thumb is on the stick (or looking around) is silently lost. Pointer events arrive for every finger.
export function onTap(el, fn) {
  let id = null;
  el.addEventListener('pointerdown', (e) => { if (e.button === 0) id = e.pointerId; });
  el.addEventListener('pointerup', (e) => {
    if (e.pointerId !== id) return;
    id = null;
    const r = el.getBoundingClientRect(); // slid off before letting go: not a tap
    if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) fn();
  });
  el.addEventListener('pointercancel', () => { id = null; });
  // no click after a touch: it would land on whatever the tap just opened (and close the note again)
  el.addEventListener('touchend', (e) => e.preventDefault());
  el.addEventListener('click', (e) => { if (e.detail === 0) fn(); }); // keyboard and screen readers
}
