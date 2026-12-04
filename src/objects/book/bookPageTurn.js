import { gsap } from 'gsap';

// 单页手动翻阅逻辑只依赖共享的 progress 列表，不依赖具体开本尺寸。
export function createBookPageTurn({ pageStates, timeline, isExiting }) {
  let currentPage = 0;
  let turning = false;

  function turnPage(direction) {
    if (timeline.time() < 6.1 || turning || isExiting()) return;
    // 首次点击结束自动演示，之后每次只翻一张。
    if (timeline.isActive()) {
      timeline.pause();
      currentPage = pageStates.filter((page) => page.progress > 0.5).length;
      pageStates.forEach((page, index) => { page.progress = index < currentPage ? 1 : 0; });
    }
    const index = direction === 1 ? currentPage : currentPage - 1;
    if (index < 0 || index >= pageStates.length) return;
    turning = true;
    gsap.to(pageStates[index], {
      progress: direction === 1 ? 1 : 0,
      duration: 0.65,
      ease: 'power2.inOut',
      onComplete: () => { currentPage += direction; turning = false; },
    });
  }

  return {
    turnPage,
    get currentPage() { return pageStates.filter((page) => page.progress > 0.5).length; },
    get turning() { return turning; },
    setCurrentPage(index) { currentPage = index; turning = false; },
    dispose() { gsap.killTweensOf(pageStates); },
  };
}
