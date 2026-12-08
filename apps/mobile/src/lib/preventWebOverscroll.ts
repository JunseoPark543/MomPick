// iOS Safari는 내용이 짧은 화면에서 overscroll-behavior를 무시할 수 있다.
// 실제로 스크롤할 수 있는 방향은 그대로 두고 화면 끝에서만 당김을 막는다.
export function preventWebOverscroll() {
  if (typeof document === 'undefined' || typeof navigator === 'undefined') return;

  const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (!isIOS) return;

  let startX = 0;
  let startY = 0;
  let lastY = 0;
  let active = false;
  let scrollParents: HTMLElement[] = [];

  function onTouchStart(event: TouchEvent) {
    if (event.touches.length !== 1) {
      active = false;
      return;
    }

    const touch = event.touches[0];
    startX = touch.clientX;
    startY = touch.clientY;
    lastY = touch.clientY;
    active = true;
    scrollParents = [];

    let element = event.target instanceof Element ? event.target : null;
    while (element) {
      if (element instanceof HTMLElement) {
        const overflow = window.getComputedStyle(element).overflowY;
        if (overflow === 'auto' || overflow === 'scroll' || overflow === 'overlay') {
          scrollParents.push(element);
        }
      }
      element = element.parentElement;
    }
  }

  function onTouchMove(event: TouchEvent) {
    if (!active || event.touches.length !== 1) return;

    const touch = event.touches[0];
    const horizontal = touch.clientX - startX;
    const vertical = touch.clientY - startY;
    const step = touch.clientY - lastY;
    lastY = touch.clientY;

    // 가로 목록, 탭, 확대 동작은 건드리지 않는다.
    if (Math.abs(vertical) < 3 || Math.abs(horizontal) >= Math.abs(vertical) || step === 0) return;

    const canScroll = scrollParents.some((element) => {
      const maxScroll = element.scrollHeight - element.clientHeight;
      if (maxScroll <= 1) return false;
      return step > 0 ? element.scrollTop > 0 : element.scrollTop < maxScroll - 1;
    });
    if (!canScroll && event.cancelable) event.preventDefault();
  }

  function onTouchEnd() {
    active = false;
    scrollParents = [];
  }

  document.addEventListener('touchstart', onTouchStart, { passive: true });
  document.addEventListener('touchmove', onTouchMove, { passive: false });
  document.addEventListener('touchend', onTouchEnd, { passive: true });
  document.addEventListener('touchcancel', onTouchEnd, { passive: true });

  return () => {
    document.removeEventListener('touchstart', onTouchStart);
    document.removeEventListener('touchmove', onTouchMove);
    document.removeEventListener('touchend', onTouchEnd);
    document.removeEventListener('touchcancel', onTouchEnd);
  };
}
