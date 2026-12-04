import * as THREE from 'three';
import { getBookDimensions } from './bookConfig.js';
import { resolvePageLayout } from './bookStyles.js';
import { drawMarkdownPage } from './markdownLayout.js';
import { drawComposedCover, drawWindowCover } from './coverLayouts.js';

export function createPageStack(parent, rightSide, materials, paperMaterial, edgeMaterial, resources, dimensions = getBookDimensions()) {
  const stack = new THREE.Group();
  parent.add(stack);
  const pages = [];
  const { width, height, pageCount, spineGap, thickness, layerStep, baseZ = -0.02 } = dimensions;
  for (let index = 0; index < pageCount; index++) {
    const pivot = new THREE.Group();
    // 按阅读顺序从左向右回翻时，后翻的页落在右侧页堆更高的位置。
    const rightZ = baseZ + (pageCount - 1 - index) * layerStep;
    const leftZ = baseZ + index * layerStep;
    pivot.position.set(0, 0, rightZ);
    stack.add(pivot);
    const sheetWidth = width - spineGap / 2 - index * 0.002 * dimensions.widthScale;
    const sheetHeight = height - index * 0.002 * dimensions.heightScale;
    const geometry = createCurvedPageGeometry(sheetWidth, sheetHeight, thickness, dimensions);
    resources.geometries.push(geometry);
    const faceMaterial = rightSide ? materials[index] : edgeMaterial;
    const sheetEdgeMaterial = rightSide ? edgeMaterial.clone() : edgeMaterial;
    const burn = { value: 0 };
    if (rightSide) {
      resources.materials.push(sheetEdgeMaterial);
      preparePageBurnMaterial(faceMaterial, burn);
    }
    // 正面承载内页图像，背面是纸张本色；两面共用网格，弯曲时不会脱离纸面。
    const mesh = new THREE.Mesh(geometry, [faceMaterial, paperMaterial, sheetEdgeMaterial]);
    mesh.position.x = rightSide ? spineGap / 2 : -width;
    mesh.castShadow = index === 0;
    mesh.receiveShadow = true;
    pivot.add(mesh);
    if (rightSide) pages.push({
      pivot, geometry, mesh, material: faceMaterial, edgeMaterial: sheetEdgeMaterial,
      burn, rightZ, leftZ,
      flight: new THREE.Vector3(),
    });
  }
  return { stack, pages };
}

function preparePageBurnMaterial(material, burnState) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uPageBurnProgress = burnState;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <common>',
      '#include <common>\nvarying vec2 vPageBurnUv;',
    ).replace(
      '#include <uv_vertex>',
      '#include <uv_vertex>\nvPageBurnUv = uv;',
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <common>',
      `#include <common>
      uniform float uPageBurnProgress;
      varying vec2 vPageBurnUv;
      float pageBurnNoise(vec2 point) {
        float broad = sin(point.y * 17.0 + sin(point.x * 8.0) * 2.2);
        float fine = sin(point.y * 47.0 + point.x * 13.0);
        return broad * 0.7 + fine * 0.3;
      }`,
    ).replace(
      '#include <map_fragment>',
      `#include <map_fragment>
      float pageBurnWobble = pageBurnNoise(vPageBurnUv) * 0.085;
      float pageBurnFront = 1.2 - uPageBurnProgress * 1.32 + pageBurnWobble;
      float pageBurnDistance = pageBurnFront - vPageBurnUv.x;
      if (pageBurnDistance < 0.0) discard;
      float pageBurnGlow = 1.0 - smoothstep(0.0, 0.045, pageBurnDistance);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0), pageBurnGlow * 0.96);`,
    ).replace(
      '#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(0.92, 0.97, 1.0) * pageBurnGlow * 1.8;',
    );
  };
  material.customProgramCacheKey = () => 'page-edge-dissolve-v1';
}

function createCurvedPageGeometry(width, height, thickness, dimensions = getBookDimensions()) {
  const segmentsX = 28;
  const segmentsY = 18;
  const geometry = new THREE.BufferGeometry();
  const positions = [];
  const uvs = [];
  const vertexU = [];
  const vertexV = [];
  const baseZ = [];
  const front = [];
  const back = [];
  const addVertex = (x, y, z, u, v) => {
    const index = positions.length / 3;
    positions.push(x, y, z);
    uvs.push(u, v);
    vertexU.push(u);
    vertexV.push(v);
    baseZ.push(z);
    return index;
  };
  const pageArch = (u, v) => 0.045 * dimensions.widthScale * Math.sin(Math.PI * u)
    + 0.006 * dimensions.widthScale * (1 - u) * Math.cos(v * Math.PI * 2)
    + 0.01 * dimensions.widthScale * Math.pow(u, 8) * Math.abs(v * 2 - 1);

  for (let layer = 0; layer < 2; layer++) {
    const grid = [];
    for (let j = 0; j <= segmentsY; j++) {
      const v = j / segmentsY;
      const row = [];
      for (let i = 0; i <= segmentsX; i++) {
        const u = i / segmentsX;
        row.push(addVertex(u * width, (v - 0.5) * height,
          pageArch(u, v) - layer * thickness, u, v));
      }
      grid.push(row);
    }
    if (layer === 0) front.push(...grid);
    else back.push(...grid);
  }

  const indices = [];
  const addSurface = (grid, reverse = false) => {
    for (let j = 0; j < segmentsY; j++) {
      for (let i = 0; i < segmentsX; i++) {
        const a = grid[j][i];
        const b = grid[j][i + 1];
        const c = grid[j + 1][i];
        const d = grid[j + 1][i + 1];
        if (reverse) indices.push(a, c, b, b, c, d);
        else indices.push(a, b, c, b, d, c);
      }
    }
  };
  addSurface(front);
  const frontIndexCount = indices.length;
  addSurface(back, true);
  const backIndexCount = indices.length - frontIndexCount;

  const addEdge = (frontA, frontB, backA, backB) => {
    indices.push(frontA, frontB, backB, frontA, backB, backA);
  };
  for (let i = 0; i < segmentsX; i++) {
    addEdge(front[0][i], front[0][i + 1], back[0][i], back[0][i + 1]);
    addEdge(front[segmentsY][i + 1], front[segmentsY][i], back[segmentsY][i + 1], back[segmentsY][i]);
  }
  for (let j = 0; j < segmentsY; j++) {
    addEdge(front[j + 1][0], front[j][0], back[j + 1][0], back[j][0]);
    addEdge(front[j][segmentsX], front[j + 1][segmentsX], back[j][segmentsX], back[j + 1][segmentsX]);
  }

  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.addGroup(0, frontIndexCount, 0);
  geometry.addGroup(frontIndexCount, backIndexCount, 1);
  geometry.addGroup(frontIndexCount + backIndexCount,
    indices.length - frontIndexCount - backIndexCount, 2);
  geometry.userData.vertexU = vertexU;
  geometry.userData.vertexV = vertexV;
  geometry.userData.baseZ = baseZ;
  geometry.computeVertexNormals();
  return geometry;
}

export function createPageBlockGeometry(width, height, dimensions = getBookDimensions()) {
  const shape = new THREE.Shape();
  shape.moveTo(0, -height / 2);
  shape.lineTo(width, -height / 2);
  shape.lineTo(width, height / 2);
  shape.lineTo(0, height / 2);
  shape.closePath();
  return new THREE.ExtrudeGeometry(shape, {
    depth: 0.12 * dimensions.widthScale, bevelEnabled: true, bevelSegments: 3,
    bevelSize: 0.012 * dimensions.widthScale, bevelThickness: 0.01 * dimensions.widthScale, steps: 1,
  });
}

export function createPageMaterial(filename, resources, pageNumberOverride, aspect = 512 / 768) {
  const pageNumber = pageNumberOverride ?? Number(filename?.match(/\((\d+)\)/)?.[1] ?? filename?.match(/(\d+)(?=\.[^.]+$)/)?.[1] ?? 1);
  const canvas = document.createElement('canvas');
  canvas.height = 768;
  canvas.width = Math.round(canvas.height * aspect);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fffdf7';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const margin = 66;
  ctx.strokeStyle = 'rgba(103, 112, 112, .24)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(margin, 92);
  ctx.lineTo(canvas.width - margin, 92);
  ctx.stroke();

  ctx.fillStyle = '#526874';
  ctx.font = '500 18px Arial, "Microsoft YaHei", sans-serif';
  ctx.letterSpacing = '4px';
  ctx.fillText('O M N I A', margin, 69);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#8b9698';
  ctx.font = '14px Arial, sans-serif';
  ctx.fillText(`FIELD NOTES  ·  ${String(pageNumber).padStart(2, '0')}`, canvas.width - margin, 69);
  ctx.textAlign = 'left';

  const titles = [
    '雾从湖心升起', '云的慢速迁徙', '一封未寄出的信', '光停留的地方',
    '岛屿的轮廓', '雨落之前', '把名字还给天空',
  ];
  ctx.fillStyle = '#384e59';
  ctx.font = '30px "Noto Serif SC", "Songti SC", "SimSun", serif';
  ctx.fillText(titles[(pageNumber - 1) % titles.length], margin, 158);

  const passages = [
    '清晨把世界的边缘轻轻擦淡。\n湖水还没有决定要映出什么，\n天光便先落在了它的肩上。\n\n远处的云慢慢散开，\n像有人读到一半，\n把书页留在风里。',
    '每一朵云都有自己的方向，\n却不急着抵达任何地方。\n\n它们越过安静的山，\n把影子交给湖面，\n又把名字还给天空。',
    '如果你在这里停留片刻，\n请不要寻找故事的结尾。\n\n有些事情只在经过时发生：\n一道微光，一阵风，\n和水面上短暂的回声。',
    '光落下来的时候，\n所有圆孔都成了小小的窗。\n\n我们从书里望出去，\n也从远方被轻轻望见。',
    '岛屿没有移动，\n只是雾替它换了形状。\n\n岸边的草记得潮汐，\n石头记得雨水，\n而你记得来时的路。',
    '雨还没有落下来，\n空气已经有了新的重量。\n\n云层在远方叠起，\n湖面安静地等待，\n第一圈涟漪。',
    '把名字还给天空，\n把沉默留给水面。\n\n当最后一页翻过，\n故事仍然停在这里，\n轻轻地呼吸。',
  ];
  ctx.fillStyle = '#58666a';
  ctx.font = '19px "Noto Serif SC", "Songti SC", "SimSun", serif';
  ctx.textBaseline = 'top';
  const lines = passages[(pageNumber - 1) % passages.length].split('\n');
  let y = 220;
  for (const line of lines) {
    if (line.length === 0) {
      y += 18;
      continue;
    }
    ctx.fillText(line, margin, y);
    y += 38;
  }

  ctx.strokeStyle = 'rgba(103, 112, 112, .24)';
  ctx.beginPath();
  ctx.moveTo(margin, 690);
  ctx.lineTo(canvas.width - margin, 690);
  ctx.stroke();
  ctx.fillStyle = '#879294';
  ctx.font = '14px Arial, sans-serif';
  ctx.fillText('MIRROR LAKE  ·  THE LIVING STORY', margin, 718);
  ctx.textAlign = 'right';
  ctx.fillText(String(pageNumber).padStart(2, '0'), canvas.width - margin, 718);

  if (!filename) {
    ctx.fillStyle = '#fffdf7';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  resources.textures.push(texture);
  const material = new THREE.MeshStandardMaterial({
    color: '#ffffff', map: texture, roughness: 0.98, side: THREE.DoubleSide,
  });
  resources.materials.push(material);
  material.userData.pageCanvas = canvas;
  material.userData.pageTexture = texture;
  material.userData.pageNumber = pageNumber;
  material.userData.filename = filename;
  if (filename) loadJournalScan(filename, material);
  return material;
}

export function applyBookPageStyle(material, style) {
  material.userData.pageStyle = style;
  restoreBookScan(material);
}

function drawImageInRect(ctx, image, rect, crop = false) {
  const scale = crop
    ? Math.max(rect.width / image.width, rect.height / image.height)
    : Math.min(rect.width / image.width, rect.height / image.height);
  const width = image.width * scale;
  const height = image.height * scale;
  if (crop) { ctx.save(); ctx.beginPath(); ctx.rect(rect.x, rect.y, rect.width, rect.height); ctx.clip(); }
  ctx.drawImage(image, rect.x + (rect.width - width) / 2, rect.y + (rect.height - height) / 2, width, height);
  if (crop) ctx.restore();
}

export function restoreBookScan(material) {
  const { pageCanvas: canvas, pageTexture: texture, scanImage: image, pageNumber, pageStyle, markdown } = material.userData;
  drawPageLayout(canvas, image, pageStyle, pageNumber, markdown);
  texture.needsUpdate = true;
}

export function drawPageLayout(canvas, image, pageStyle, pageNumber = 1, markdown = null) {
  const ctx = canvas.getContext('2d');
  const width = canvas.width;
  const height = canvas.height;
  const palette = pageStyle?.palette ?? { paper: '#fffdf7', ink: '#454744' };
  const layout = resolvePageLayout(pageStyle?.layout ?? 'fit', width / height);
  const margin = Math.max(26, Math.min(width, height) * 0.075);
  const title = pageStyle?.title ?? 'OMNIA';
  ctx.fillStyle = palette.paper;
  ctx.fillRect(0, 0, width, height);
  if (markdown) {
    drawMarkdownPage(ctx, markdown, width, height, margin, palette.ink);
    return;
  }

  if (layout === 'bleed') {
    if (image) drawImageInRect(ctx, image, { x: 0, y: 0, width, height }, true);
  } else if (layout === 'spread') {
    const panelWidth = width * 0.61 - margin * 1.5;
    const frame = { x: margin, y: margin, width: panelWidth, height: height - margin * 2 };
    if (image) drawImageInRect(ctx, image, frame);
    ctx.strokeStyle = palette.ink;
    ctx.globalAlpha = 0.3;
    ctx.strokeRect(frame.x, frame.y, frame.width, frame.height);
    ctx.globalAlpha = 1;
    ctx.fillStyle = palette.ink;
    ctx.font = `600 ${Math.max(19, width * 0.035)}px Georgia, serif`;
    ctx.fillText(title, width * 0.65, height * 0.43, width * 0.29);
    ctx.font = `${Math.max(13, width * 0.018)}px Georgia, serif`;
    ctx.fillText(`FIELD NOTES  /  ${String(pageNumber).padStart(2, '0')}`, width * 0.65, height * 0.5, width * 0.29);
  } else if (layout === 'column') {
    const frame = { x: margin, y: margin, width: width - margin * 2, height: height * 0.63 - margin };
    if (image) drawImageInRect(ctx, image, frame);
    ctx.strokeStyle = palette.ink;
    ctx.globalAlpha = 0.3;
    ctx.strokeRect(frame.x, frame.y, frame.width, frame.height);
    ctx.globalAlpha = 1;
    ctx.fillStyle = palette.ink;
    ctx.font = `600 ${Math.max(18, width * 0.068)}px Georgia, serif`;
    ctx.fillText(title, margin, height * 0.74, width - margin * 2);
    ctx.font = `${Math.max(13, width * 0.04)}px Georgia, serif`;
    ctx.fillText(`FIELD NOTES  /  ${String(pageNumber).padStart(2, '0')}`, margin, height * 0.81, width - margin * 2);
  } else if (image) {
    drawImageInRect(ctx, image, { x: 0, y: 0, width, height });
  }
}

export function setBookPageImage(material, url) {
  material.userData.customImageUrl = url;
  const image = new Image();
  image.onload = () => {
    if (material.userData.customImageUrl !== url) return;
    material.userData.scanImage = image;
    material.userData.activePages = 'scans';
    restoreBookScan(material);
  };
  image.onerror = () => console.warn(`[book] 页面素材加载失败：${url}`);
  image.src = url;
}

export function setBookPageMarkdown(material, markdown) {
  material.userData.markdown = markdown;
  material.userData.scanImage = null;
  material.userData.customImageUrl = null;
  restoreBookScan(material);
}

function loadJournalScan(filename, material) {
  const image = new Image();
  image.onload = () => {
    if (material.userData.customImageUrl) return;
    material.userData.scanImage = image;
    if (material.userData.activePages !== 'scans') return;
    restoreBookScan(material);
  };
  image.onerror = () => console.warn(`[book] 手帐扫描图加载失败：${filename}`);
  material.userData.activePages = 'scans';
  image.src = `/assets/pages/${encodeURIComponent(filename)}`;
}

export function createBoardGeometry(width, height, withHoles, dimensions = getBookDimensions()) {
  const shape = new THREE.Shape();
  shape.moveTo(0, -height / 2);
  shape.lineTo(width, -height / 2);
  shape.lineTo(width, height / 2);
  shape.lineTo(0, height / 2);
  shape.closePath();

  if (withHoles) {
    const holes = [
      [0.34, 1.34, 0.10], [1.06, 1.08, 0.075], [0.68, 0.62, 0.24],
      [1.35, 0.30, 0.16], [0.39, -0.05, 0.085], [0.91, -0.37, 0.13],
      [1.47, -0.78, 0.07], [0.45, -1.15, 0.15], [1.02, -1.75, 0.28],
    ];
    for (const [baseX, baseY, baseRadius] of holes) {
      const x = baseX * dimensions.widthScale;
      const y = baseY * dimensions.heightScale;
      const radius = baseRadius * Math.min(dimensions.widthScale, dimensions.heightScale);
      const hole = new THREE.Path();
      hole.absellipse(x, y, radius, radius, 0, Math.PI * 2, true);
      shape.holes.push(hole);
    }
  }
  return new THREE.ExtrudeGeometry(shape, {
    depth: 0.09 * dimensions.widthScale, bevelEnabled: true, bevelSegments: 2, steps: 1,
    bevelSize: 0.025 * dimensions.widthScale, bevelThickness: 0.025 * dimensions.widthScale,
  });
}

export function addPanel(parent, x, y, z, geometry, material, resources) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  resources.geometries.push(geometry);
  return mesh;
}

export function createCoverArt(coverId = 'perforated', ink = '#454744', title = 'OMNIA · JEMMAYUM', aspect = 512 / 768) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(768 * aspect);
  canvas.height = 768;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  // 印刷面从 PlaneGeometry 背面观看；横向翻转 UV 抵消背面视角的镜像。
  texture.wrapS = THREE.RepeatWrapping;
  texture.repeat.x = -1;
  texture.offset.x = 1;
  updateCoverArt(texture, coverId, ink, title);
  return texture;
}

export function updateCoverArt(texture, coverId = 'perforated', ink = '#454744', title = 'OMNIA · JEMMAYUM', subtitle = 'A BOOK OF SMALL WONDERS', windowSettings = null) {
  const canvas = texture.image;
  if (drawComposedCover(canvas, coverId, { ink, title, subtitle }) ||
    drawWindowCover(canvas, coverId, { ink, title, subtitle, settings: windowSettings })) {
    texture.needsUpdate = true;
    return;
  }
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const artScale = Math.min(canvas.width / 512, canvas.height / 768);
  ctx.save();
  ctx.translate((canvas.width - 512 * artScale) / 2, (canvas.height - 768 * artScale) / 2);
  ctx.scale(artScale, artScale);
  ctx.strokeStyle = ink;
  ctx.globalAlpha = 0.78;
  ctx.lineWidth = 2;
  if (coverId === 'botanical') {
    ctx.beginPath();
    ctx.moveTo(250, 610); ctx.bezierCurveTo(150, 490, 350, 360, 240, 190);
    ctx.stroke();
    for (const [x, y, direction] of [[220, 510, -1], [290, 445, 1], [205, 370, -1], [270, 300, 1], [235, 235, -1]]) {
      ctx.beginPath();
      ctx.ellipse(x + direction * 34, y, 39, 16, direction * 0.7, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x, y + 8); ctx.lineTo(x + direction * 65, y - 14); ctx.stroke();
    }
  } else if (coverId === 'orbit') {
    for (const [x, y, radius] of [[256, 340, 128], [256, 340, 92], [256, 340, 52]]) {
      ctx.beginPath(); ctx.ellipse(x, y, radius, radius * 1.38, -0.24, 0, Math.PI * 2); ctx.stroke();
    }
    for (const [x, y, radius] of [[125, 210, 4], [365, 275, 6], [184, 475, 5], [330, 525, 3], [410, 410, 4]]) {
      ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.fillStyle = ink; ctx.fill();
    }
  } else {
    const holes = [
      [105, 205, 21], [331, 245, 16], [205, 315, 49], [414, 385, 33],
      [116, 440, 18], [277, 498, 27], [451, 570, 15], [132, 615, 30], [311, 685, 56],
    ];
    for (const [x, y, radius] of holes) {
      ctx.beginPath(); ctx.arc(x, y, radius + 4, 0, Math.PI * 2); ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = ink;
  ctx.font = '17px Arial, sans-serif';
  ctx.letterSpacing = '1px';
  ctx.fillText(title, 255, 715);
  ctx.font = '12px Arial, sans-serif';
  ctx.fillStyle = ink;
  ctx.globalAlpha = 0.72;
  ctx.fillText(subtitle, 255, 736);
  ctx.globalAlpha = 1;
  ctx.restore();
  texture.needsUpdate = true;
}

export function createSpine(parent, material, resources, dimensions = getBookDimensions()) {
  const spine = new THREE.Group();
  spine.name = 'Spine Assembly · fixed hinge frame';
  spine.userData.role = 'spine-and-hinge-axis';
  parent.add(spine);

  // A narrow internal bridge fills only the central gutter. It stays within the
  // covers and page block; the rotation axis itself is the group's origin.
  const width = dimensions.spineGap / 2;
  const depth = 0.415 * dimensions.widthScale;
  const geometry = new THREE.BoxGeometry(width, dimensions.height - 0.08 * dimensions.heightScale, depth);
  const core = new THREE.Mesh(geometry, material);
  core.name = 'Hidden spine bridge';
  core.position.set(width / 2, 0, -0.0975 * dimensions.widthScale);
  spine.add(core);
  resources.geometries.push(geometry);
  return spine;
}

export function addStitching(parent, resources, dimensions = getBookDimensions()) {
  const threadMaterial = new THREE.MeshStandardMaterial({ color: '#343738', roughness: 0.84 });
  resources.materials.push(threadMaterial);
  for (const fraction of [-0.355, -0.118, 0.118, 0.355]) {
    const y = fraction * dimensions.height;
    // 每个针脚绕过书脊截面形成闭合环，不再用横杆穿过纸页。
    const loop = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.045 * dimensions.widthScale, y, -0.3 * dimensions.widthScale),
      new THREE.Vector3(-0.06 * dimensions.widthScale, y, -0.18 * dimensions.widthScale),
      new THREE.Vector3(-0.06 * dimensions.widthScale, y, 0.08 * dimensions.widthScale),
      new THREE.Vector3(-0.04 * dimensions.widthScale, y, 0.2 * dimensions.widthScale),
      new THREE.Vector3(0.04 * dimensions.widthScale, y, 0.2 * dimensions.widthScale),
      new THREE.Vector3(0.06 * dimensions.widthScale, y, 0.08 * dimensions.widthScale),
      new THREE.Vector3(0.06 * dimensions.widthScale, y, -0.18 * dimensions.widthScale),
      new THREE.Vector3(0.045 * dimensions.widthScale, y, -0.3 * dimensions.widthScale),
    ], true, 'centripetal');
    const geometry = new THREE.TubeGeometry(loop, 36, 0.012 * dimensions.widthScale, 6, true);
    const stitch = new THREE.Mesh(geometry, threadMaterial);
    stitch.name = 'Looped linen binding stitch';
    parent.add(stitch);
    resources.geometries.push(geometry);
  }
}

export function addDanglingThread(parent, resources, dimensions = getBookDimensions()) {
  // 封装线保留轻微自然弧度，但作为有挺度的织物线随书本整体移动，不做风摆。
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -dimensions.height / 2 + 0.04 * dimensions.heightScale, 0.2 * dimensions.widthScale),
    new THREE.Vector3(-0.02 * dimensions.widthScale, -1.98 * dimensions.heightScale, 0.21 * dimensions.widthScale),
    new THREE.Vector3(-0.035 * dimensions.widthScale, -2.25 * dimensions.heightScale, 0.2 * dimensions.widthScale),
    new THREE.Vector3(0.06 * dimensions.widthScale, -2.52 * dimensions.heightScale, 0.19 * dimensions.widthScale),
    new THREE.Vector3(0.24 * dimensions.widthScale, -2.74 * dimensions.heightScale, 0.18 * dimensions.widthScale),
  ], false, 'centripetal');
  const geometry = new THREE.TubeGeometry(curve, 48, 0.024 * dimensions.widthScale, 7, false);
  const material = new THREE.MeshStandardMaterial({ color: '#272b2b', roughness: 0.9 });
  parent.add(new THREE.Mesh(geometry, material));
  resources.geometries.push(geometry);
  resources.materials.push(material);
}

export function addRibbonBookmark(parent, resources, dimensions = getBookDimensions(), lengthRatio = 1.22 / 3.72) {
  const width = 0.16 * dimensions.widthScale;
  const length = dimensions.height * lengthRatio;
  const thickness = 0.012 * dimensions.widthScale;
  const geometry = new THREE.BoxGeometry(width, length, thickness, 4, 24, 1);
  const positions = geometry.attributes.position;
  const base = [];
  const falloff = [];
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i);
    const y = positions.getY(i);
    const z = positions.getZ(i);
    const t = (length / 2 - y) / length;
    const u = x / (width / 2);
    positions.setY(i, y - length / 2);
    base.push(u, y - length / 2, z);
    falloff.push(t);
  }
  geometry.computeVertexNormals();
  const material = new THREE.MeshPhysicalMaterial({
    color: '#aa736b', roughness: 0.42, sheen: 0.32, sheenColor: '#efc4b7',
    sheenRoughness: 0.72, side: THREE.DoubleSide,
  });
  const ribbon = new THREE.Mesh(geometry, material);
  ribbon.name = 'Satin bookmark emerging from the spine channel';
  // 顶端落在两张中间纸页之间的书脊槽内，离开书页底边后逐渐展宽。
  const bookmarkLayer = 6;
  ribbon.position.set(0, -dimensions.height / 2 + 0.035 * dimensions.heightScale,
    -0.02 + bookmarkLayer * dimensions.layerStep + dimensions.thickness / 2);
  ribbon.renderOrder = 4;
  parent.add(ribbon);
  resources.geometries.push(geometry);
  resources.materials.push(material);

  return {
    material,
    setLengthRatio(ratio) { ribbon.scale.y = ratio / lengthRatio; },
    update(elapsed) {
      for (let i = 0; i < positions.count; i++) {
        const u = base[i * 3];
        const t = falloff[i];
        const flutter = THREE.MathUtils.smoothstep(t, 0.025, 0.16);
        const cycle = elapsed * Math.PI * 2;
        const originalY = base[i * 3 + 1];
        const originalZ = base[i * 3 + 2];
        const ribbonWidth = THREE.MathUtils.lerp(0.078, width, THREE.MathUtils.smoothstep(t, 0.025, 0.14));
        const x = (u * ribbonWidth) / 2 + Math.sin(cycle - t * 4.2) * 0.055 * dimensions.widthScale * flutter;
        const y = originalY + Math.sin(cycle * 2 - t * 3.1) * 0.012 * dimensions.heightScale * flutter;
        const z = originalZ + Math.sin(cycle - t * 4.8 + u * 1.5) * 0.06 * dimensions.widthScale * flutter;
        positions.setXYZ(i, x, y, z);
      }
      positions.needsUpdate = true;
      geometry.computeVertexNormals();
    },
  };
}

