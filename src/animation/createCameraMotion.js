import { gsap } from 'gsap';

export function createCameraMotion(camera) {
  const parameters = { enabled: true, amount: 0.08, speed: 0.18 };
  const basePosition = camera.position.clone();
  let timeline = null;

  function start() {
    if (timeline) return;
    timeline = gsap.timeline({ repeat: -1, yoyo: true });
    timeline.to(camera.position, {
      x: basePosition.x + 0.7,
      y: basePosition.y + 0.42,
      duration: 5.5 / Math.max(parameters.speed, 0.01),
      ease: 'sine.inOut',
    }).to(camera.position, {
      x: basePosition.x - 0.35,
      y: basePosition.y - 0.14,
      duration: 7 / Math.max(parameters.speed, 0.01),
      ease: 'sine.inOut',
    });
  }
  function stop() {
    timeline?.kill();
    timeline = null;
    camera.position.copy(basePosition);
  }
  function hold() {
    timeline?.kill();
    timeline = null;
    parameters.enabled = false;
  }
  if (parameters.enabled) start();

  return {
    parameters,
    hold,
    update() {
      if (parameters.enabled && !timeline) start();
      if (!parameters.enabled && timeline) stop();
      if (timeline) timeline.timeScale(parameters.amount * 10);
    },
    dispose: stop,
  };
}
