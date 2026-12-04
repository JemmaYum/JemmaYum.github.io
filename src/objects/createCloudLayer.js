import * as THREE from 'three';
import { ENVIRONMENT_BASE } from '../environment/environmentBase.js';

const cloudVertex = `
  varying vec2 vUv;
  varying vec3 vWorldPosition;
  void main() {
    vUv = uv;
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorldPosition = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const cloudFragment = `
  varying vec2 vUv;
  varying vec3 vWorldPosition;
  uniform float uTime;
  uniform float uOpacity;
  uniform float uSeed;
  uniform float uDeformation;
  uniform vec3 uCloudColor;
  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7)) + uSeed) * 43758.5453123);
  }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
               mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  float fbm(vec2 p) {
    float value = 0.0, amplitude = 0.52;
    for (int i = 0; i < 5; i++) {
      value += amplitude * noise(p);
      p = p * 2.03 + vec2(11.7, 8.3);
      amplitude *= 0.5;
    }
    return value;
  }
  void main() {
    vec2 p = vUv;
    // 两个方向以不同速度缓慢平流，打破“整张贴图匀速平移”的感觉。
    vec2 flow = uTime * vec2(0.012, 0.0036);
    // 低频噪声扭曲采样坐标，让云边缘随时间呼吸、聚散。
    vec2 warpPoint = p * vec2(2.6, 1.8) + vec2(uSeed * 0.31, 2.7);
    vec2 warp = vec2(
      fbm(warpPoint + uTime * vec2(-0.0017, 0.0024)),
      fbm(warpPoint + vec2(7.1, 3.2) + uTime * vec2(0.0012, -0.0019))
    ) - 0.5;
    vec2 cloudPoint = p + flow + warp * (0.12 + uDeformation * 0.36);
    float n = fbm(cloudPoint * vec2(7.0, 4.0) + vec2(uSeed * 0.13, 0.0));
    float broad = fbm(cloudPoint * vec2(2.2, 1.45) + vec2(uSeed, 4.0)
                      + uTime * vec2(0.0011, -0.0014));
    // 大尺度噪声控制云团外轮廓；比规则椭圆或矩形淡出更自然，并随风缓慢变化。
    vec2 shape = (p - 0.5) * vec2(1.15, 1.55);
    float outline = fbm(p * vec2(4.3, 3.1) + vec2(uSeed * 0.23, 4.7) + warp * 0.8);
    float lobes = fbm(p * vec2(2.1, 2.6) + vec2(3.8, uSeed * 0.11));
    float irregularRadius = 0.56 + (outline - 0.5) * 0.48 + (lobes - 0.5) * 0.38;
    float envelope = 1.0 - smoothstep(irregularRadius - 0.16, irregularRadius + 0.11, length(shape));
    envelope *= smoothstep(0.0, 0.09, p.x) * smoothstep(0.0, 0.09, 1.0 - p.x)
              * smoothstep(0.0, 0.09, p.y) * smoothstep(0.0, 0.09, 1.0 - p.y);
    float detail = fbm(cloudPoint * vec2(12.0, 7.0) + vec2(3.4, uSeed * 0.19)
                       + uTime * vec2(-0.0015, 0.0021));
    float densityField = n * 0.67 + broad * 0.53 + detail * 0.19;
    // 细节噪声与更明显的阈值波动让云边缘持续起伏、散开和重新凝聚。
    float breathing = sin(uTime * 0.16 + uSeed) * (0.025 + uDeformation * 0.11);
    float density = smoothstep(0.51 + breathing, 0.76 + breathing, densityField);
    float alpha = density * envelope * uOpacity;
    vec3 color = mix(uCloudColor * 0.9, vec3(1.0), smoothstep(0.52, 0.83, n));
    float silverEdge = pow(1.0 - abs(p.y - 0.5) * 2.0, 4.0) * density * 0.12;
    gl_FragColor = vec4(color + silverEdge, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function createCloudLayer(scene) {
  const group = new THREE.Group();
  group.name = 'Procedural cloud banks';
  const materials = [];
  const random = seededRandom(ENVIRONMENT_BASE.cloudSeed);
  // 四层云从远到近排列：远层更宽、更扁、更淡，近层更小、更厚实。
  const cloudBanks = ENVIRONMENT_BASE.cloudBanks;

  let renderOrder = 0;
  for (const [bankIndex, bank] of cloudBanks.entries()) {
    const bankGroup = new THREE.Group();
    bankGroup.name = bank.name;
    bankGroup.position.set(bank.x, bank.y, bank.z);
    bankGroup.userData.driftOffset = bank.driftOffset;
    bankGroup.userData.baseY = bank.y;
    bankGroup.userData.followsSun = bank.followsSun;
    bankGroup.userData.heightOffset = bank.heightOffset ?? 0;

    for (let i = 0; i < bank.count; i++) {
      const width = bank.width * (bank.widthMin + random() * (bank.widthMax - bank.widthMin));
      const height = bank.height * (bank.heightMin + random() * (bank.heightMax - bank.heightMin));
      const geometry = new THREE.PlaneGeometry(width, height, 1, 1);
      // 云片彼此轻微错位并重叠，组合成轮廓更自然的独立云群。
      const positions = geometry.attributes.position;
      for (let j = 0; j < positions.count; j++) {
        const edge = Math.abs(positions.getX(j)) / (width * 0.5);
        positions.setZ(j, Math.sin(positions.getX(j) * 0.42 + i) * 0.18 * edge);
      }
      geometry.computeVertexNormals();
      const material = new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 }, uOpacity: { value: bank.opacity },
          uDeformation: { value: 0.38 },
          uSeed: { value: random() * 50 + bankIndex * 17 },
          uCloudColor: { value: new THREE.Color(bank.color) },
        },
        vertexShader: cloudVertex,
        fragmentShader: cloudFragment,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.NormalBlending,
      });
      material.userData.driftOffset = bank.driftOffset;
      material.userData.opacity = bank.opacity;
      materials.push(material);
      const cloud = new THREE.Mesh(geometry, material);
      cloud.position.set(
        (random() - 0.5) * bank.width * 0.9,
        (random() - 0.5) * bank.height * 0.62,
        (random() - 0.5) * 2.2,
      );
      cloud.rotation.y = (random() - 0.5) * 0.15;
      cloud.rotation.z = (random() - 0.5) * 0.06;
      // 云层覆盖 additive 太阳光晕，使云确实能遮住太阳下缘。
      cloud.renderOrder = 2 + renderOrder++;
      bankGroup.add(cloud);
    }
    group.add(bankGroup);
  }
  scene.add(group);

  const parameters = { ...ENVIRONMENT_BASE.defaults.clouds };
  let flowTime = 0;
  return {
    group, parameters,
    update(elapsed, delta = 0) {
      flowTime += Math.max(0, Math.min(delta, 0.05)) * parameters.drift;
      for (let i = 0; i < materials.length; i++) {
        materials[i].uniforms.uTime.value = flowTime + materials[i].userData.driftOffset;
        materials[i].uniforms.uOpacity.value = parameters.opacity * (materials[i].userData.opacity / 0.82);
        materials[i].uniforms.uDeformation.value = parameters.deformation;
      }
      for (const bank of group.children) {
        bank.position.y = bank.userData.followsSun
          ? parameters.sunCloudHeight + parameters.height
          : bank.userData.baseY + parameters.height + bank.userData.heightOffset;
      }
      group.scale.setScalar(parameters.scale);
    },
    dispose() {
      group.traverse((object) => {
        if (object.isMesh) object.geometry.dispose();
      });
      materials.forEach((material) => material.dispose());
      scene.remove(group);
    },
  };
}

function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}
