import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { ENVIRONMENT_BASE } from './environmentBase.js';

function createSkyMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      topColor: { value: new THREE.Color(ENVIRONMENT_BASE.sky.topColor) },
      horizonColor: { value: new THREE.Color(ENVIRONMENT_BASE.sky.horizonColor) },
      lowerColor: { value: new THREE.Color(ENVIRONMENT_BASE.sky.lowerColor) },
      sunDirection: { value: new THREE.Vector3(-0.45, 0.38, -0.8).normalize() },
      sunColor: { value: new THREE.Color(ENVIRONMENT_BASE.sky.sunColor) },
      turbidity: { value: ENVIRONMENT_BASE.sky.turbidity },
      rayleigh: { value: ENVIRONMENT_BASE.sky.rayleigh },
    },
    vertexShader: `
      varying vec3 vWorldDirection;
      void main() {
        vec4 worldPosition = modelMatrix * vec4(position, 1.0);
        vWorldDirection = normalize(worldPosition.xyz - cameraPosition);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vWorldDirection;
      uniform vec3 topColor;
      uniform vec3 horizonColor;
      uniform vec3 lowerColor;
      uniform vec3 sunDirection;
      uniform vec3 sunColor;
      uniform float turbidity;
      uniform float rayleigh;
      void main() {
        vec3 direction = normalize(vWorldDirection);
        float elevation = clamp(direction.y * 0.5 + 0.5, 0.0, 1.0);
        float upperBlend = smoothstep(0.40, 0.98, elevation);
        float lowerBlend = smoothstep(0.02, 0.58, elevation);
        vec3 sky = mix(lowerColor, horizonColor, lowerBlend);
        sky = mix(sky, topColor, upperBlend);
        float horizonGlow = exp(-pow((direction.y - 0.035) * 9.0, 2.0));
        sky = mix(sky, vec3(0.91, 0.96, 1.0), horizonGlow * 0.38);
        float sunGlow = pow(max(dot(direction, normalize(sunDirection)), 0.0), mix(24.0, 62.0, rayleigh));
        float sunCore = pow(max(dot(direction, normalize(sunDirection)), 0.0), 380.0);
        sky += sunColor * (sunGlow * 0.13 * turbidity + sunCore * 0.16);
        gl_FragColor = vec4(sky, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
}

export function createEnvironment(scene, camera, host) {
  const sky = new THREE.Mesh(new THREE.SphereGeometry(ENVIRONMENT_BASE.sky.radius, ENVIRONMENT_BASE.sky.widthSegments, ENVIRONMENT_BASE.sky.heightSegments), createSkyMaterial());
  sky.name = 'Procedural sky dome';
  scene.add(sky);

  const ambient = new THREE.HemisphereLight(ENVIRONMENT_BASE.lighting.ambientSky, ENVIRONMENT_BASE.lighting.ambientGround, ENVIRONMENT_BASE.lighting.ambientIntensity);
  scene.add(ambient);

  // DirectionalLight 是太阳光照的基础占位，方向和强度可在 GUI 调整。
  const sun = new THREE.DirectionalLight(ENVIRONMENT_BASE.lighting.sunColor, ENVIRONMENT_BASE.lighting.sunIntensity);
  sun.position.set(-14, 18, -20);
  scene.add(sun);

  const sunSprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: createSunTexture(), color: ENVIRONMENT_BASE.lighting.sunSpriteColor, transparent: true, opacity: ENVIRONMENT_BASE.lighting.sunSpriteOpacity,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  sunSprite.renderOrder = 1;
  sunSprite.position.set(-17, 14, -45);
  sunSprite.scale.set(9, 9, 1);
  scene.add(sunSprite);

  const controls = new OrbitControls(camera, host);
  controls.enableDamping = true;
  controls.dampingFactor = 0.055;
  controls.rotateSpeed = 0.55;
  controls.enablePan = true;
  controls.screenSpacePanning = false;
  controls.minDistance = 3.8;
  controls.maxDistance = 34;
  // 贴近水平线的观察范围，可以看清书页侧边，又不会变成俯视镜头。
  controls.minPolarAngle = 1.27;
  controls.maxPolarAngle = 1.9;
  controls.target.set(0.2, 2.9, 1.0);

  const parameters = { ...ENVIRONMENT_BASE.defaults.environment };
  return {
    sun, sunSprite, ambient, controls, parameters, sky,
    update() {
      sun.position.set(parameters.sunX * 0.82, parameters.sunHeight + 4, parameters.sunZ * 0.44);
      sunSprite.position.set(parameters.sunX, parameters.sunHeight, parameters.sunZ);
      sky.material.uniforms.sunDirection.value.copy(sunSprite.position).normalize();
    },
    dispose() { sky.geometry.dispose(); sky.material.dispose(); sunSprite.material.map.dispose(); sunSprite.material.dispose(); },
  };
}

function createSunTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(64, 64, 1, 64, 64, 64);
  gradient.addColorStop(0, 'rgba(255,249,231,0.95)');
  gradient.addColorStop(0.16, 'rgba(255,242,215,0.42)');
  gradient.addColorStop(1, 'rgba(255,237,204,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
