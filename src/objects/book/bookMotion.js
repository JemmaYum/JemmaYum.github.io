import * as THREE from 'three';
import { gsap } from 'gsap';
import { createBookFloat } from './bookFloat.js';
import { createBookPageTurn } from './bookPageTurn.js';

export function createBookMotion({ root, camera, leftHalf, animatedPages, ribbon, dimensions = { widthScale: 1, heightScale: 1 }, startOpen = false }) {
  const floating = createBookFloat(root, camera);
  const motion = { pages: animatedPages.map(() => ({ progress: 0 })) };
  const pageRest = animatedPages.map((page) => ({
    positions: page.geometry.attributes.position.array.slice(),
    vertexU: page.geometry.userData.vertexU,
    vertexV: page.geometry.userData.vertexV,
  }));
  // 书保持自然的斜侧阅读姿态，自动翻阅结束后停留在展开状态。
  const timeline = gsap.timeline({ defaults: { ease: 'sine.inOut' } });
  floating.addEntrance(timeline);
  const openCoverAngle = 0.42;
  const settledPageAngle = THREE.MathUtils.degToRad(140);
  const pageAngleOffsets = [0, 0.5, 1];
  timeline.to(leftHalf.rotation, { y: openCoverAngle, duration: 1.5, ease: 'power2.inOut' }, 4.6);
  timeline.to(leftHalf.position, { z: 0, duration: 1.5, ease: 'power2.inOut' }, 4.6);

  const slowPassStart = 6.6;
  const slowFlipDuration = 0.28;
  const slowFlipGap = 0.3;
  const slowPassEnd = addPagePass(1, slowPassStart, slowFlipDuration, slowFlipGap);
  const fastFlipDuration = 0.11;
  const fastFlipGap = 0.13;
  const fastPassStart = slowPassEnd + 0.6;
  const fastPassEnd = addPagePass(0, fastPassStart, fastFlipDuration, fastFlipGap, true);
  timeline.to({}, { duration: 0.01 }, fastPassEnd);
  let exiting = false;
  let exitTimeline = null;
  const pageTurn = createBookPageTurn({ pageStates: motion.pages, timeline, isExiting: () => exiting });

  function exit(onComplete) {
    if (exiting) {
      if (onComplete) exitTimeline?.eventCallback('onComplete', onComplete);
      return true;
    }
    if (timeline.time() < 6.1) return false;
    exiting = true;
    timeline.pause();
    gsap.killTweensOf(motion.pages);
    exitTimeline = gsap.timeline();
    const turnedCount = motion.pages.filter((page) => page.progress > 0.5).length;
    // 从左侧最上层往回收，确保合书时纸页依次落回右侧。
    for (let index = turnedCount - 1; index >= 0; index--) {
      exitTimeline.to(motion.pages[index], {
        progress: 0, duration: 0.18, ease: 'power1.inOut',
      }, (turnedCount - 1 - index) * 0.055);
    }
    const closeAt = Math.max(0.25, turnedCount * 0.055 + 0.18);
    exitTimeline.to(leftHalf.rotation, { y: Math.PI, duration: 1.3, ease: 'power2.inOut' }, closeAt);
    exitTimeline.to(leftHalf.position, { z: -0.01, duration: 1.3, ease: 'power2.inOut' }, closeAt);
    const travel = gsap.timeline();
    floating.addExit(travel);
    exitTimeline.add(travel, closeAt + 1.3);
    if (onComplete) exitTimeline.eventCallback('onComplete', onComplete);
    return true;
  }

  function addPagePass(target, start, duration, gap, reverse = false) {
    animatedPages.forEach((_, order) => {
      const index = reverse ? animatedPages.length - 1 - order : order;
      timeline.to(motion.pages[index], {
        progress: target,
        duration,
        ease: 'power1.inOut',
      }, start + order * gap);
    });
    return start + (animatedPages.length - 1) * gap + duration;
  }

  // GSAP 负责页序；逐帧更新网格表现纸张受重力和装订牵引的弯折。
  function update(elapsed = 0, delta = 1 / 60) {
    const animationTime = timeline.time();
    floating.update(elapsed, animationTime >= 5 && !exiting);
    animatedPages.forEach((page, index) => {
        // 负角度让页面翻向镜头一侧，而不是从书的背面掠过去。
        const progress = motion.pages[index].progress;
        // 左侧落页约 140°，相邻页带微小角差；差值随翻页进度自然进入。
        const pageOffset = THREE.MathUtils.degToRad(pageAngleOffsets[index % pageAngleOffsets.length]);
        const angle = -progress * (settledPageAngle - pageOffset);
        // 按同一页的左右落点插值；跨过书脊时用极薄的过渡层避免撞入固定纸芯。
        const stackZ = THREE.MathUtils.lerp(page.rightZ, page.leftZ, progress);
        const hingeClearance = Math.sin(Math.PI * progress) * 0.012 * dimensions.widthScale;
        page.pivot.position.set(
          page.flight.x,
          page.flight.y,
          stackZ + hingeClearance + page.flight.z,
        );
        page.pivot.rotation.y = angle;
        const position = page.geometry.attributes.position;
        const rest = pageRest[index];
        for (let vertex = 0; vertex < position.count; vertex++) {
          const u = rest.vertexU[vertex];
          const v = rest.vertexV[vertex];
          const bend = Math.sin(Math.PI * progress);
          const leftRestCurve = THREE.MathUtils.smoothstep(progress, 0.7, 1) * 0.14 * dimensions.widthScale;
          // 弯曲沿页宽分布成主拱形，装订边保持稳定，自由边受重力向下垂并略微卷起。
          const arch = bend * dimensions.widthScale * (0.42 * u * u + 0.11 * u * Math.sin(Math.PI * u))
            + leftRestCurve * u * u * (1 - 0.25 * Math.abs(v * 2 - 1));
          const gravitySag = bend * 0.075 * dimensions.heightScale * u * u * (1 - v);
          const crossCurl = bend * 0.045 * dimensions.widthScale * u * u * Math.sin(v * Math.PI * 2 + index * 0.19);
          const cornerCurl = (bend * 0.09 * dimensions.widthScale + leftRestCurve * 0.24 * dimensions.widthScale) * Math.pow(u, 5)
            * Math.pow(Math.abs(v * 2 - 1), 2);
          const source = vertex * 3;
          const lift = arch + gravitySag + crossCurl + cornerCurl;
          const sideBias = progress < 0.5 ? 0 : 0.014 * dimensions.widthScale;
          position.setXYZ(vertex,
            rest.positions[source] + bend * 0.10 * dimensions.widthScale * u * u,
            rest.positions[source + 1] - gravitySag * 0.35,
            rest.positions[source + 2] + lift + sideBias);
        }
        position.needsUpdate = true;
        page.geometry.computeVertexNormals();
    });
    ribbon.update(timeline.progress());
  }

  if (startOpen) timeline.seek(6.1).pause();
  update();
  return {
    update,
    turnPage: pageTurn.turnPage,
    get pageState() { return { index: pageTurn.currentPage, total: motion.pages.length + 1, busy: pageTurn.turning || timeline.time() < 6.1 || exiting }; },
    previewPage(index) {
      if (!startOpen || exiting) return;
      const page = Math.max(0, Math.min(index, motion.pages.length - 1));
      gsap.killTweensOf(motion.pages);
      motion.pages.forEach((state, i) => { state.progress = i < page ? 1 : 0; });
      pageTurn.setCurrentPage(page);
      update();
    },
    exit,
    get readyToExit() { return timeline.time() >= 6.1; },
    get exitProgress() { return exitTimeline ? exitTimeline.progress() : 0; },
    pause() { timeline.pause(); exitTimeline?.pause(); },
    resume() { if (exiting) exitTimeline?.resume(); else timeline.resume(); },
    dispose() { timeline.kill(); exitTimeline?.kill(); pageTurn.dispose(); },
  };
}
