/* =========================================================
   圣诞夜空 · three.js 场景
   负责：渲染器、相机、星空、极光、飘雪、月亮、圣诞树、礼物盒、烟花、每帧运镜。
   对外暴露 window.XmasScene，interactions.js / ui.js 通过它来交互。
   改这里可以调：树的造型与颜色、灯的数量、礼物、星星密度、辉光强度。
   ========================================================= */
(function () {
  'use strict';

  var THREE = window.THREE;
  var FX = window.THREE_FX || {};
  var canvas = document.getElementById('scene');
  if (!THREE || !canvas) { return; }

  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- 渲染器 ---------- */
  var renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, powerPreference: 'high-performance' });
  } catch (err) {
    document.body.classList.add('no-webgl');
    return;
  }
  var pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(pixelRatio);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  var scene = new THREE.Scene();
  var camera = new THREE.PerspectiveCamera(42, 1, 0.1, 200);
  var camHome = new THREE.Vector3(0, 0.6, 10);
  var camLook = new THREE.Vector3(0, 0.2, 0);
  camera.position.copy(camHome);
  camera.lookAt(camLook);
  var MOON_Z = -32;                          // 月亮所在的纵深
  var SIDE_Z = -2.5;                         // 贺卡 / 落款时树退到的纵深

  /* ---------- 贴图：全部用 canvas 现画，不依赖任何图片文件 ---------- */
  function makeTexture(w, h, draw) {
    var c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    draw(c.getContext('2d'), w, h);
    var t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  var glowTex = makeTexture(128, 128, function (g, w) {
    var gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.16, 'rgba(255,255,255,.9)');
    gr.addColorStop(0.42, 'rgba(255,255,255,.24)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, w, w);
  });

  var flareTex = makeTexture(256, 256, function (g, w) {
    var c = w / 2;
    var gr = g.createRadialGradient(c, c, 0, c, c, c);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.1, 'rgba(255,246,220,.75)');
    gr.addColorStop(0.38, 'rgba(255,214,140,.14)');
    gr.addColorStop(1, 'rgba(255,214,140,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, w, w);
    g.globalCompositeOperation = 'lighter';
    [0, Math.PI / 2].forEach(function (a) {
      g.save();
      g.translate(c, c);
      g.rotate(a);
      var lg = g.createLinearGradient(-c, 0, c, 0);
      lg.addColorStop(0, 'rgba(255,255,255,0)');
      lg.addColorStop(0.5, 'rgba(255,255,255,.95)');
      lg.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = lg;
      g.beginPath();
      g.ellipse(0, 0, c, 2.6, 0, 0, Math.PI * 2);
      g.fill();
      g.restore();
    });
  });

  var skyTex = makeTexture(8, 512, function (g, w, h) {
    var gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#040716');
    gr.addColorStop(0.45, '#0A1030');
    gr.addColorStop(1, '#1A2258');
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
  });
  scene.background = skyTex;

  /* ---------- 星空：带闪烁的点 ---------- */
  var starUniforms = { uTime: { value: 0 }, uMap: { value: glowTex }, uScale: { value: pixelRatio } };
  var starMat = new THREE.ShaderMaterial({
    uniforms: starUniforms,
    vertexShader: [
      'attribute float aSize;',
      'attribute float aPhase;',
      'attribute vec3 aColor;',
      'uniform float uTime;',
      'uniform float uScale;',
      'varying float vTw;',
      'varying vec3 vColor;',
      'void main() {',
      '  vec4 mv = modelViewMatrix * vec4(position, 1.0);',
      '  gl_Position = projectionMatrix * mv;',
      '  vTw = 0.6 + 0.4 * sin(uTime * (0.5 + fract(aPhase) * 1.6) + aPhase);',
      '  vColor = aColor;',
      '  gl_PointSize = aSize * uScale;',
      '}'
    ].join('\n'),
    fragmentShader: [
      'uniform sampler2D uMap;',
      'varying float vTw;',
      'varying vec3 vColor;',
      'void main() {',
      '  vec4 c = texture2D(uMap, gl_PointCoord);',
      '  gl_FragColor = vec4(c.rgb * vColor, c.a * vTw);',
      '}'
    ].join('\n'),
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });

  var starGeo = new THREE.BufferGeometry();
  (function () {
    var n = 1600;
    var pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
    var size = new Float32Array(n), ph = new Float32Array(n);
    for (var i = 0; i < n; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 150;
      pos[i * 3 + 1] = (Math.random() - 0.35) * 80;
      pos[i * 3 + 2] = -45 - Math.random() * 45;
      var warm = Math.random();
      col[i * 3] = 0.82 + warm * 0.18;
      col[i * 3 + 1] = 0.86 + warm * 0.1;
      col[i * 3 + 2] = 1.0 - warm * 0.22;
      size[i] = Math.random() < 0.06 ? 5 + Math.random() * 4 : 1.4 + Math.random() * 2.2;
      ph[i] = Math.random() * 6.283;
    }
    starGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    starGeo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
    starGeo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    starGeo.setAttribute('aPhase', new THREE.BufferAttribute(ph, 1));
  })();
  var stars = new THREE.Points(starGeo, starMat);
  stars.frustumCulled = false;
  scene.add(stars);

  /* ---------- 月亮 ---------- */
  var moonTex = makeTexture(512, 512, function (g, w) {
    var c = w / 2;
    var halo = g.createRadialGradient(c, c, 0, c, c, c);
    halo.addColorStop(0, 'rgba(245,200,105,.34)');
    halo.addColorStop(0.35, 'rgba(245,200,105,.12)');
    halo.addColorStop(1, 'rgba(245,200,105,0)');
    g.fillStyle = halo;
    g.fillRect(0, 0, w, w);
    var r = w * 0.2;
    var disc = g.createRadialGradient(c - r * 0.3, c - r * 0.32, r * 0.1, c, c, r);
    disc.addColorStop(0, '#FFF6DC');
    disc.addColorStop(0.55, '#F3DDA6');
    disc.addColorStop(1, '#D9B066');
    g.fillStyle = disc;
    g.beginPath();
    g.arc(c, c, r, 0, Math.PI * 2);
    g.fill();
    /* 几处淡淡的月海 */
    g.fillStyle = 'rgba(176,132,62,.2)';
    [[-0.34, -0.2, 0.2], [0.22, 0.1, 0.26], [-0.1, 0.42, 0.15], [0.42, -0.36, 0.12], [-0.48, 0.26, 0.1]].forEach(function (k) {
      g.beginPath();
      g.arc(c + k[0] * r, c + k[1] * r, k[2] * r, 0, Math.PI * 2);
      g.fill();
    });
  });
  var moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: moonTex, transparent: true, depthWrite: false }));
  moon.position.set(-18, 10.5, -32);
  moon.scale.set(9, 9, 1);
  scene.add(moon);

  /* ---------- 极光：远处一张平面，用着色器画出两条缓慢飘动的光带 ---------- */
  var AURORA_Z = -42;
  var auroraUniforms = { uTime: { value: 0 }, uStrength: { value: 0.5 } };    // 改这里：极光亮度
  var aurora = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.ShaderMaterial({
      uniforms: auroraUniforms,
      vertexShader: [
        'varying vec2 vUv;',
        'void main() {',
        '  vUv = uv;',
        '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
        '}'
      ].join('\n'),
      fragmentShader: [
        'uniform float uTime;',
        'uniform float uStrength;',
        'varying vec2 vUv;',
        'float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
        'float noise(vec2 p) {',
        '  vec2 i = floor(p), f = fract(p);',
        '  f = f * f * (3.0 - 2.0 * f);',
        '  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),',
        '             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);',
        '}',
        'float fbm(vec2 p) {',
        '  float v = 0.0, a = 0.5;',
        '  for (int i = 0; i < 3; i++) {',
        '    v += a * noise(p);',
        '    p = p * 2.02 + vec2(13.7, 7.3);',
        '    a *= 0.5;',
        '  }',
        '  return v / 0.875;',
        '}',
        '/* 一条极光带：下沿是起伏的曲线，往上渐隐，带竖向光柱；颜色从绿到青，再到紫 */',
        'vec4 ribbon(vec2 uv, float x, float base, float speed, float seed) {',
        '  float t = uTime * speed;',
        '  float edge = base',
        '    + 0.05 * sin(x * 1.3 + t * 1.7 + seed)',
        '    + 0.03 * sin(x * 3.1 - t * 2.3 + seed * 2.0)',
        '    + 0.10 * (fbm(vec2(x * 0.9 + seed, t * 0.8)) - 0.5);',
        '  float d = uv.y - edge;',
        '  float band = smoothstep(-0.04, 0.10, d) * exp(-max(d, 0.0) * 5.0);',
        '  float n = noise(vec2(x * 13.0 + 2.0 * fbm(vec2(x * 1.7 + seed, t * 0.6)), t * 1.2 + d * 1.5));',
        '  float rays = 0.22 + 0.78 * n * n;',
        '  float along = 0.6 + 0.4 * sin(x * 0.9 - t * 1.1 + seed * 3.0);',
        '  vec3 low = mix(vec3(0.30, 1.00, 0.55), vec3(0.12, 0.78, 0.85), clamp(smoothstep(0.0, 0.2, d) * 0.8 + 0.2 * (0.5 + 0.5 * sin(x * 0.7 + seed + t)), 0.0, 1.0));',
        '  vec3 col = mix(low, vec3(0.62, 0.32, 0.95), smoothstep(0.16, 0.5, d));',
        '  return vec4(col, band * rays * along);',
        '}',
        'void main() {',
        '  float x = vUv.x * 3.2;',
        '  vec4 a = ribbon(vUv, x, 0.60, 0.06, 0.0);',
        '  vec4 b = ribbon(vUv, x * 1.4 + 5.0, 0.80, 0.045, 4.0) * 0.45;',
        '  float fade = smoothstep(0.0, 0.16, vUv.x) * (1.0 - smoothstep(0.84, 1.0, vUv.x)) * (1.0 - smoothstep(0.86, 1.0, vUv.y));',
        '  float sum = a.a + b.a;',
        '  vec3 col = (a.rgb * a.a + b.rgb * b.a) / max(sum, 0.0001);',
        '  gl_FragColor = vec4(col, sum * fade * uStrength);',
        '}'
      ].join('\n'),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
  );
  scene.add(aurora);

  /* ---------- 飘雪：真正有纵深的粒子 ---------- */
  var SNOW_N = 700;
  var snowPos = new Float32Array(SNOW_N * 3);
  var snowVel = new Float32Array(SNOW_N * 2);
  for (var s = 0; s < SNOW_N; s++) {
    snowPos[s * 3] = (Math.random() - 0.5) * 34;
    snowPos[s * 3 + 1] = (Math.random() - 0.5) * 22;
    snowPos[s * 3 + 2] = -14 + Math.random() * 23;
    snowVel[s * 2] = 0.35 + Math.random() * 0.75;
    snowVel[s * 2 + 1] = Math.random() * 6.283;
  }
  var snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  var snow = new THREE.Points(snowGeo, new THREE.PointsMaterial({
    size: 0.11, map: glowTex, transparent: true, depthWrite: false, opacity: 0.8, sizeAttenuation: true
  }));
  snow.frustumCulled = false;
  scene.add(snow);

  /* ---------- 圣诞树 ---------- */
  var tree = new THREE.Group();      // 整棵树（会被滚动运镜移动）
  var spinner = new THREE.Group();   // 会自转的部分：树身、灯、星星
  tree.add(spinner);
  scene.add(tree);
  tree.userData.kind = 'tree';

  var tierData = [
    { r: 1.85, h: 2.0, y: -1.9 },
    { r: 1.52, h: 1.8, y: -1.0 },
    { r: 1.2, h: 1.6, y: -0.1 },
    { r: 0.88, h: 1.4, y: 0.7 },
    { r: 0.56, h: 1.2, y: 1.4 }
  ];
  var greens = [0x1C6246, 0x217152, 0x27805C, 0x2E8F67, 0x359E72];
  tierData.forEach(function (t, i) {
    var m = new THREE.Mesh(
      new THREE.ConeGeometry(t.r, t.h, 12, 1, false),
      new THREE.MeshStandardMaterial({ color: greens[i], roughness: 0.82, metalness: 0.02, flatShading: true })
    );
    m.position.y = t.y + t.h / 2;
    m.rotation.y = i * 0.35;
    spinner.add(m);
  });

  var trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.17, 0.24, 0.7, 10),
    new THREE.MeshStandardMaterial({ color: 0x5A3A22, roughness: 0.9 })
  );
  trunk.position.y = -2.25;
  spinner.add(trunk);

  /* 24 盏灯：每层 [第几层, 高度比例, 数量] */
  var bulbs = [];
  var bulbLayout = [[0, 0.22, 8], [1, 0.3, 6], [2, 0.36, 5], [3, 0.42, 3], [4, 0.5, 2]];
  var bulbColors = [0xFFC66B, 0xFFD98A, 0xFF8A70, 0xFFF1CC];
  var bulbGeo = new THREE.SphereGeometry(0.075, 12, 8);
  bulbLayout.forEach(function (row) {
    var t = tierData[row[0]], f = row[1], n = row[2];
    for (var k = 0; k < n; k++) {
      var ang = (k / n) * Math.PI * 2 + row[0] * 0.6;
      var rad = t.r * (1 - f) + 0.03;
      var color = bulbColors[(k + row[0]) % bulbColors.length];
      var mesh = new THREE.Mesh(bulbGeo, new THREE.MeshStandardMaterial({
        color: 0x6A5632, emissive: color, emissiveIntensity: 0.1, roughness: 0.3, metalness: 0.2
      }));
      mesh.position.set(Math.cos(ang) * rad, t.y + f * t.h, Math.sin(ang) * rad);
      spinner.add(mesh);
      var glow = new THREE.Sprite(new THREE.SpriteMaterial({
        map: glowTex, color: color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0
      }));
      glow.position.copy(mesh.position);
      glow.scale.set(0.01, 0.01, 1);
      spinner.add(glow);
      bulbs.push({ mesh: mesh, glow: glow, lit: false, level: 0, target: 0, ph: Math.random() * 6.283 });
    }
  });

  /* 装饰球（不参与互动） */
  var ornGeo = new THREE.SphereGeometry(0.09, 14, 10);
  [[0, 0.5, 0xC4402E], [0, 0.62, 0xE0A84A], [1, 0.55, 0xE0A84A], [1, 0.7, 0xC4402E], [2, 0.6, 0xC4402E], [2, 0.75, 0xE0A84A], [3, 0.65, 0xE0A84A], [4, 0.7, 0xC4402E]].forEach(function (o, i) {
    var t = tierData[o[0]], f = o[1];
    var ang = i * 2.4 + 0.7;
    var rad = t.r * (1 - f) + 0.02;
    var m = new THREE.Mesh(ornGeo, new THREE.MeshStandardMaterial({ color: o[2], roughness: 0.25, metalness: 0.5 }));
    m.position.set(Math.cos(ang) * rad, t.y + f * t.h, Math.sin(ang) * rad);
    spinner.add(m);
  });

  /* 树顶星 */
  function starShape(R, r) {
    var sh = new THREE.Shape();
    for (var i = 0; i < 10; i++) {
      var a = (i / 10) * Math.PI * 2 + Math.PI / 2;
      var rad = i % 2 === 0 ? R : r;
      if (i === 0) { sh.moveTo(Math.cos(a) * rad, Math.sin(a) * rad); }
      else { sh.lineTo(Math.cos(a) * rad, Math.sin(a) * rad); }
    }
    sh.closePath();
    return sh;
  }
  var starMesh = new THREE.Mesh(
    new THREE.ExtrudeGeometry(starShape(0.34, 0.15), { depth: 0.1, bevelEnabled: false }),
    new THREE.MeshStandardMaterial({ color: 0xFFD98A, emissive: 0xF5C869, emissiveIntensity: 0.9, metalness: 0.35, roughness: 0.3 })
  );
  starMesh.position.set(0, 2.86, -0.05);
  spinner.add(starMesh);
  var starGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: flareTex, color: 0xFFE9B8, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.7
  }));
  starGlow.position.set(0, 2.86, 0);
  starGlow.scale.set(1.05, 1.05, 1);
  spinner.add(starGlow);

  /* 树下的一圈雪光 */
  var groundTex = makeTexture(256, 256, function (g, w) {
    var c = w / 2;
    var gr = g.createRadialGradient(c, c, 0, c, c, c);
    gr.addColorStop(0, 'rgba(255,255,255,.9)');
    gr.addColorStop(0.5, 'rgba(190,205,255,.32)');
    gr.addColorStop(1, 'rgba(190,205,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, w, w);
  });
  var ground = new THREE.Mesh(
    new THREE.CircleGeometry(4.4, 48),
    new THREE.MeshBasicMaterial({ map: groundTex, transparent: true, depthWrite: false, opacity: 0.22, blending: THREE.AdditiveBlending })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -2.6;
  tree.add(ground);

  /* ---------- 礼物盒（不跟着树转，方便点） ---------- */
  var gifts = [];
  var giftSpec = [
    { pos: [-1.85, -2.6, 0.95], size: [0.82, 0.62, 0.82], box: 0xB8362A, ribbon: 0xF5C869, text: '愿你今年所有的辛苦，都有回响。' },
    { pos: [1.7, -2.6, 0.8], size: [0.7, 0.88, 0.7], box: 0xE0A84A, ribbon: 0x1E6B4B, text: '愿你想见的人，正在赶来的路上。' },
    { pos: [0.1, -2.6, 1.65], size: [0.98, 0.5, 0.7], box: 0x1E6B4B, ribbon: 0xC4402E, text: '愿你永远有拆礼物的期待。' }
  ];
  giftSpec.forEach(function (spec, i) {
    var g = new THREE.Group();
    g.position.set(spec.pos[0], spec.pos[1], spec.pos[2]);
    g.userData.kind = 'gift';
    g.userData.index = i;
    var w = spec.size[0], h = spec.size[1], d = spec.size[2];
    var boxMat = new THREE.MeshStandardMaterial({ color: spec.box, roughness: 0.6, metalness: 0.05 });
    var ribMat = new THREE.MeshStandardMaterial({ color: spec.ribbon, roughness: 0.4, metalness: 0.3 });
    var box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), boxMat);
    box.position.y = h / 2;
    g.add(box);
    var r1 = new THREE.Mesh(new THREE.BoxGeometry(0.1, h + 0.01, d + 0.01), ribMat);
    r1.position.y = h / 2;
    g.add(r1);
    var r2 = new THREE.Mesh(new THREE.BoxGeometry(w + 0.01, h + 0.01, 0.1), ribMat);
    r2.position.y = h / 2;
    g.add(r2);
    var lidMat = new THREE.MeshStandardMaterial({ color: spec.box, roughness: 0.6, metalness: 0.05, transparent: true });
    var lid = new THREE.Group();
    var lidBox = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.14, d + 0.08), lidMat);
    lid.add(lidBox);
    var lr1 = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.15, d + 0.09), ribMat);
    lid.add(lr1);
    var lr2 = new THREE.Mesh(new THREE.BoxGeometry(w + 0.09, 0.15, 0.12), ribMat);
    lid.add(lr2);
    lid.position.y = h + 0.07;
    g.add(lid);
    var inner = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex, color: 0xFFE9B8, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0
    }));
    inner.position.y = h * 0.8;
    inner.scale.set(0.01, 0.01, 1);
    g.add(inner);
    tree.add(g);
    gifts.push({ group: g, lid: lid, lidMat: lidMat, inner: inner, open: false, t: 0, h: h, text: spec.text, index: i });
  });

  /* ---------- 灯光 ---------- */
  scene.add(new THREE.AmbientLight(0x9DB4FF, 0.55));
  var moonLight = new THREE.DirectionalLight(0xC8D6FF, 0.9);
  moonLight.position.set(6, 8, -4);
  scene.add(moonLight);
  var frontLight = new THREE.DirectionalLight(0xFFE2B8, 0.4);
  frontLight.position.set(-3, 2, 8);
  scene.add(frontLight);
  var starLight = new THREE.PointLight(0xFFC66B, 0, 14, 1.6);
  starLight.position.set(0, 2.9, 0.7);
  tree.add(starLight);

  /* ---------- 烟花 ---------- */
  var fireworks = [];
  var fwPalette = [0xFFC66B, 0xFF8A70, 0x8FE8B8, 0xFFF1CC, 0x9DB8FF];
  function firework(world) {
    var n = 130;
    var pos = new Float32Array(n * 3), col = new Float32Array(n * 3), vel = [];
    var c = new THREE.Color(fwPalette[Math.floor(Math.random() * fwPalette.length)]);
    for (var i = 0; i < n; i++) {
      var u = Math.random() * 2 - 1, th = Math.random() * Math.PI * 2, q = Math.sqrt(1 - u * u);
      var sp = 2.2 + Math.random() * 2.8;
      vel.push(new THREE.Vector3(q * Math.cos(th) * sp, u * sp, q * Math.sin(th) * sp));
      pos[i * 3] = world.x; pos[i * 3 + 1] = world.y; pos[i * 3 + 2] = world.z;
      var k = 0.75 + Math.random() * 0.25;
      col[i * 3] = c.r * k; col[i * 3 + 1] = c.g * k; col[i * 3 + 2] = c.b * k;
    }
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    var mat = new THREE.PointsMaterial({
      size: 0.5, map: glowTex, vertexColors: true, transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending, sizeAttenuation: true
    });
    var pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    scene.add(pts);
    if (reduce) {                               // 减少动态效果：只亮出一朵静止的烟花，稍后撤掉
      for (var k = 0; k < n; k++) {
        pos[k * 3] += vel[k].x * 0.3; pos[k * 3 + 1] += vel[k].y * 0.3; pos[k * 3 + 2] += vel[k].z * 0.3;
      }
      geo.attributes.position.needsUpdate = true;
      window.setTimeout(function () { scene.remove(pts); geo.dispose(); mat.dispose(); redraw(); }, 1800);
      return;
    }
    fireworks.push({ pts: pts, geo: geo, mat: mat, vel: vel, life: 0, max: 2.0 });
  }

  /* ---------- 愿望星 ---------- */
  var wishStars = [];
  /* 屏幕坐标（-1..1）→ 镜头前方 dist 处的世界坐标 */
  function skyPoint(nx, ny, dist) {
    camera.updateMatrixWorld();
    var v = new THREE.Vector3(nx, ny, 0.5).unproject(camera);
    return camera.position.clone().add(v.sub(camera.position).normalize().multiplyScalar(dist));
  }
  function randomFireworkPoint() {
    return skyPoint(Math.random() * 1.7 - 0.85, 0.1 + Math.random() * 0.75, 16);
  }
  /* 愿望星挂在屏幕上方那一带夜空里，避开月亮，也尽量不和已有的愿望星叠在一起 */
  function randomWishPoint() {
    var halfW = state.wide ? 0.86 : 0.5;
    var moonX = moon.position.x / (halfHAt(MOON_Z) * camera.aspect);
    var moonY = (moon.position.y - centerYAt(MOON_Z)) / halfHAt(MOON_Z);
    var best = null, bestD = -1;
    for (var k = 0; k < 14; k++) {
      var nx = (Math.random() * 2 - 1) * halfW;
      var ny = (state.wide ? 0.66 : 0.68) + Math.random() * (state.wide ? 0.16 : 0.14);
      var d = Math.hypot((moonX - nx) * camera.aspect, moonY - ny);
      for (var i = 0; i < wishStars.length; i++) {
        var q = wishStars[i].ndc;
        d = Math.min(d, Math.hypot((q.x - nx) * camera.aspect, q.y - ny));
      }
      if (d > bestD) { bestD = d; best = { x: nx, y: ny }; }
    }
    return { point: skyPoint(best.x, best.y, 26), ndc: best };
  }

  /* ---------- 后期：辉光 ---------- */
  var composer = null, bloom = null;
  function buildComposer(w, h) {
    if (!FX.EffectComposer || reduce) { return; }
    composer = new FX.EffectComposer(renderer);
    composer.setPixelRatio(pixelRatio);
    composer.setSize(w, h);
    composer.addPass(new FX.RenderPass(scene, camera));
    bloom = new FX.UnrealBloomPass(new THREE.Vector2(w, h), 0.5, 0.6, 0.82);
    composer.addPass(bloom);
    composer.addPass(new FX.OutputPass());
  }

  /* ---------- 尺寸与布局 ---------- */
  var state = {
    scroll: 0, scrollTarget: 0,
    px: 0, py: 0, mx: 0, my: 0,
    lit: 0, total: bulbs.length, allLit: false,
    time: 0, quality: 2,
    spin: 0, spinVel: 0, spinDrive: null,      // 用户的转动：角度、角速度、手势给的目标角速度
    scatter: 0, scatterMix: 0,                 // 粒子外衣：0 贴在树上，1 散开
    wide: true, cardMid: 0.5, outroFrom: 1.9, outroTo: 2.05,
    poseHero: [3.3, 0.35, 0, 0.94],           // [x, y, z, 缩放]
    poseLetter: [4.9, -0.6, SIDE_Z, 0.85],
    poseOutro: [4.9, -0.9, SIDE_Z, 0.72]
  };

  /* 画面在某个纵深处的一半高 / 视野中心的高度，用来把东西摆到指定的位置 */
  var tanHalf = Math.tan((camera.fov * Math.PI / 180) / 2);
  function halfHAt(z) { return tanHalf * (camHome.z - z); }
  function centerYAt(z) { return camHome.y + (camLook.y - camHome.y) * ((camHome.z - z) / (camHome.z - camLook.z)); }

  function layout() {
    var w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    if (composer) { composer.setSize(w, h); }
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    var wide = w > 820;                       // 与 CSS 的断点保持一致
    state.wide = wide;
    /* 极光铺满画面上半部分的夜空；窄屏上文字在顶上，压暗一点 */
    var ah = halfHAt(AURORA_Z);
    aurora.scale.set(2 * ah * camera.aspect * 1.04, ah * 1.05, 1);
    aurora.position.set(0, centerYAt(AURORA_Z) + ah * 0.475, AURORA_Z);
    auroraUniforms.uStrength.value = wide ? 0.46 : 0.3;
    if (wide) {
      /* 三个机位：首屏（树在右边）/ 贺卡（树退到右后方）/ 落款（树更小，让出中间的文字） */
      var sideX = halfHAt(SIDE_Z) * camera.aspect * 0.58;
      state.poseHero = [Math.min(3.4, (w / h) * 1.9), 0.35, 0, 0.94];
      state.poseLetter = [sideX, -0.6, SIDE_Z, 0.85];
      state.poseOutro = [sideX, -0.9, SIDE_Z, 0.72];
      moon.position.set(-halfHAt(MOON_Z) * camera.aspect * 0.64, centerYAt(MOON_Z) + halfHAt(MOON_Z) * 0.72, MOON_Z);
    } else {
      /* 窄屏：树在文字下方、贴着屏幕下沿。量出文字底边，二分出刚好放得下的最大尺寸 */
      var textEl = document.querySelector('.hero-grid > div');
      var textBottom = textEl ? textEl.getBoundingClientRect().bottom : h * 0.55;
      var topNdc = 1 - 2 * (textBottom + 10) / h;         // 树顶不能高过这条线
      var fit = function (sc) {
        var zg = 1.65 * sc;                                // 最靠前的那个礼物
        var y = centerYAt(zg) - 0.97 * tanHalf * (camHome.z - zg) + 2.6 * sc;
        return { y: y, top: (y + 3.2 * sc - centerYAt(0)) / halfHAt(0) };
      };
      var lo = 0.2, hi = 0.72;
      for (var k = 0; k < 18; k++) {
        var mid = (lo + hi) / 2;
        if (fit(mid).top > topNdc) { hi = mid; } else { lo = mid; }
      }
      state.poseHero = [0, fit(lo).y, 0, lo];
      state.poseLetter = [0, -0.5, -7, 0.62];              // 窄屏没有空位，树藏在贺卡后面
      var outZ = -2, outSc = 0.34;                         // 落款：小树蹲在右下角
      state.poseOutro = [halfHAt(outZ) * camera.aspect * 0.7, centerYAt(outZ) - 0.97 * halfHAt(outZ) + 2.6 * outSc, outZ, outSc];
      /* 贺卡滚出屏幕（以"翻面"按钮为准）之后，才让树换到落款的机位 */
      var flipEl = document.getElementById('flip-btn');
      var outroEl = document.getElementById('outro');
      var leave = flipEl ? (flipEl.getBoundingClientRect().bottom + window.scrollY) / h : 1.9;
      var outroTop = outroEl ? outroEl.offsetTop / h : leave;
      state.outroFrom = Math.min(leave, outroTop);
      state.outroTo = Math.max(leave, outroTop) + 0.05;
      moon.position.set(halfHAt(MOON_Z) * camera.aspect * 0.62, centerYAt(MOON_Z) + halfHAt(MOON_Z) * 0.82, MOON_Z);
    }
  }

  /* ---------- 运镜：滚动决定树的位置，鼠标决定视角 ---------- */
  function lerp(a, b, t) { return a + (b - a) * t; }
  function smooth(t) { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); }

  function updateTree() {
    var s = smooth(state.scroll);                    // 首屏 → 贺卡
    var a = state.poseHero, b = state.poseLetter, c = state.poseOutro;
    var x, y, z, sc;
    if (state.wide) {
      var s2 = smooth(state.scroll - 1);             // 贺卡 → 落款
      x = lerp(lerp(a[0], b[0], s), c[0], s2);
      y = lerp(lerp(a[1], b[1], s), c[1], s2);
      z = lerp(lerp(a[2], b[2], s), c[2], s2);
      sc = lerp(lerp(a[3], b[3], s), c[3], s2);
    } else {
      /* 窄屏：树跟着贺卡一起滚（始终藏在它后面）；贺卡滚出屏幕后，再从右下角冒出来 */
      var t = smooth((state.scroll - state.outroFrom) / (state.outroTo - state.outroFrom));
      if (t > 0) {
        x = c[0]; y = c[1] - (1 - t) * 7; z = c[2]; sc = c[3];
      } else {
        var y1 = centerYAt(b[2]) + (1 - 2 * state.cardMid) * halfHAt(b[2]) - 0.3 * b[3];
        x = lerp(a[0], b[0], s);
        y = lerp(a[1], y1, s);
        z = lerp(a[2], b[2], s);
        sc = lerp(a[3], b[3], s);
      }
    }
    tree.position.set(x, y, z);
    tree.scale.setScalar(sc);
    spinner.rotation.y = state.time * 0.25 + state.spin;
  }

  /* ---------- 每帧 ---------- */
  var last = 0, slow = 0, frames = 0;
  /* 推进 dt 秒的模拟（不含渲染） */
  function advance(dt) {
    state.time += dt;

    if (reduce) {                               // 减少动态效果：不做缓动、不跟随鼠标，直接到位
      state.scroll = state.scrollTarget;
      state.mx = 0;
      state.my = 0;
    } else {
      state.scroll += (state.scrollTarget - state.scroll) * 0.1;
      state.mx += (state.px - state.mx) * 0.06;
      state.my += (state.py - state.my) * 0.06;
    }

    /* 转动：拖动和手势只给一个角速度，松开后靠惯性慢慢停下 */
    if (reduce) {
      state.spinVel = 0;
    } else if (state.spinDrive !== null) {
      state.spinVel += (state.spinDrive - state.spinVel) * Math.min(1, dt * 5);
    } else {
      state.spinVel *= Math.exp(-3.2 * dt);
      if (Math.abs(state.spinVel) < 0.002) { state.spinVel = 0; }
    }
    state.spin += state.spinVel * dt;

    /* 粒子外衣的散开 / 聚合：整体匀速推进，每颗粒子自己的缓动在显卡里算 */
    if (reduce) {
      state.scatterMix = state.scatter;
    } else {
      var sm = state.scatter - state.scatterMix;
      state.scatterMix += Math.sign(sm) * Math.min(Math.abs(sm), dt * (state.scatter ? 1 / 1.9 : 1 / 1.5));
    }

    camera.position.x = camHome.x + state.mx * 0.6;
    camera.position.y = camHome.y + state.my * 0.38;
    camera.lookAt(camLook);
    updateTree();

    starUniforms.uTime.value = state.time;
    auroraUniforms.uTime.value = state.time;
    stars.rotation.y = state.time * 0.004;

    for (var i = 0; i < SNOW_N; i++) {
      var y = snowPos[i * 3 + 1] - snowVel[i * 2] * dt;
      if (y < -11) { y = 11; snowPos[i * 3] = (Math.random() - 0.5) * 34; }
      snowPos[i * 3 + 1] = y;
      snowPos[i * 3] += Math.sin(state.time * 0.7 + snowVel[i * 2 + 1]) * 0.12 * dt;
    }
    snowGeo.attributes.position.needsUpdate = true;

    for (var b = 0; b < bulbs.length; b++) {
      var bulb = bulbs[b];
      bulb.level = reduce ? bulb.target : bulb.level + (bulb.target - bulb.level) * Math.min(1, dt * 6);
      bulb.mesh.material.emissiveIntensity = 0.1 + bulb.level * 2.1;
      bulb.glow.material.opacity = bulb.level * 0.6;
      var gs = 0.04 + bulb.level * 0.46 * (1 + 0.08 * Math.sin(state.time * 3 + bulb.ph));
      bulb.glow.scale.set(gs, gs, 1);
    }
    starLight.intensity = (state.lit / state.total) * 5.5;

    for (var g = 0; g < gifts.length; g++) {
      var gift = gifts[g];
      gift.t = reduce ? (gift.open ? 1 : 0) : gift.t + ((gift.open ? 1 : 0) - gift.t) * Math.min(1, dt * 5);
      gift.lid.position.y = gift.h + 0.07 + gift.t * 0.85;
      gift.lid.rotation.z = gift.t * 1.1;
      gift.lid.rotation.x = gift.t * 0.6;
      gift.lidMat.opacity = 1 - gift.t * 0.95;
      gift.lid.visible = gift.t < 0.98;
      gift.inner.material.opacity = gift.t * 0.9;
      var is = 0.05 + gift.t * 1.5;
      gift.inner.scale.set(is, is, 1);
    }

    for (var f = fireworks.length - 1; f >= 0; f--) {
      var fw = fireworks[f];
      fw.life += dt;
      var arr = fw.geo.attributes.position.array;
      for (var p = 0; p < fw.vel.length; p++) {
        var v = fw.vel[p];
        v.multiplyScalar(1 - 1.5 * dt);
        v.y -= 2.2 * dt;
        arr[p * 3] += v.x * dt; arr[p * 3 + 1] += v.y * dt; arr[p * 3 + 2] += v.z * dt;
      }
      fw.geo.attributes.position.needsUpdate = true;
      fw.mat.opacity = Math.max(0, 1 - fw.life / fw.max);
      if (fw.life >= fw.max) {
        scene.remove(fw.pts);
        fw.geo.dispose();
        fw.mat.dispose();
        fireworks.splice(f, 1);
      }
    }

    for (var w = 0; w < wishStars.length; w++) {
      var ws = wishStars[w];
      var sc = ws.base * (1 + 0.12 * Math.sin(state.time * 2.4 + ws.ph));
      ws.sprite.scale.set(sc, sc, 1);
    }

    if (api.onSim) { api.onSim(dt); }
  }

  function render() {
    if (composer) { composer.render(); } else { renderer.render(scene, camera); }
  }

  function frame(now) {
    var dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    advance(dt);
    render();

    /* 帧率跟不上时自动降画质：先降分辨率，再关辉光 */
    frames++;
    if (frames > 40) {
      if (dt > 0.03) { slow++; } else { slow = Math.max(0, slow - 1); }
      if (slow > 45 && state.quality > 0) {
        state.quality--;
        slow = 0;
        frames = 0;
        if (state.quality === 1) {
          pixelRatio = Math.min(pixelRatio, 1.25);
        } else {
          pixelRatio = 1;
          composer = null;
        }
        renderer.setPixelRatio(pixelRatio);
        starUniforms.uScale.value = pixelRatio;
        layout();
      }
    }

    if (api.onFrame) { api.onFrame(dt); }
    requestAnimationFrame(frame);
  }

  /* 减少动态效果时没有动画循环：每次有变化，直接画出结果 */
  function redraw() {
    if (!reduce) { return; }
    advance(0);
    render();
    if (api.onFrame) { api.onFrame(0); }
  }

  /* ---------- 对外接口 ---------- */
  var raycaster = new THREE.Raycaster();
  var ndc = new THREE.Vector2();
  var tmp = new THREE.Vector3();

  function pick(nx, ny) {
    ndc.set(nx, ny);
    raycaster.setFromCamera(ndc, camera);
    var hits = raycaster.intersectObjects([tree].concat(wishStars.map(function (w) { return w.sprite; })), true);
    for (var i = 0; i < hits.length; i++) {
      var o = hits[i].object;
      while (o && !o.userData.kind) { o = o.parent; }
      if (o) { return { kind: o.userData.kind, index: o.userData.index, point: hits[i].point }; }
    }
    return null;
  }

  function lightNext(point) {
    if (state.allLit) { return false; }
    var local = point ? tree.worldToLocal(tmp.copy(point)) : null;
    var best = null, bestD = Infinity;
    for (var i = 0; i < bulbs.length; i++) {
      if (bulbs[i].lit) { continue; }
      var d = local ? bulbs[i].mesh.position.distanceTo(local) : i;
      if (d < bestD) { bestD = d; best = bulbs[i]; }
    }
    if (!best) { return false; }
    best.lit = true;
    best.target = 1;
    state.lit++;
    if (state.lit >= state.total) {
      state.allLit = true;
      starGlow.scale.set(1.6, 1.6, 1);
      starMesh.material.emissiveIntensity = 1.7;
      celebrate();
    }
    if (api.onChange) { api.onChange(state.allLit ? 'allLit' : 'lit'); }
    redraw();
    return true;
  }

  function celebrate() {
    var shots = reduce ? 3 : 7;
    for (var i = 0; i < shots; i++) {
      window.setTimeout(function () { firework(randomFireworkPoint()); redraw(); }, i * 520);
    }
  }

  function openGift(i) {
    var gift = gifts[i];
    if (!gift || gift.open) { return false; }
    gift.open = true;
    var world = gift.group.getWorldPosition(new THREE.Vector3());
    world.y += gift.h * 0.6;
    firework(world);
    if (api.onChange) { api.onChange('gift'); }
    redraw();
    return true;
  }

  function addWish() {
    var spot = randomWishPoint();
    var p = spot.point;
    var sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: flareTex, color: 0xFFE2A6, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
    }));
    sprite.position.copy(p);
    var base = 1.7;
    sprite.scale.set(base, base, 1);
    sprite.userData.kind = 'wish';
    sprite.userData.index = wishStars.length;
    scene.add(sprite);
    var ws = { sprite: sprite, anchor: p, ndc: spot.ndc, base: base, ph: Math.random() * 6.283, text: '' };
    wishStars.push(ws);
    redraw();
    return ws;
  }

  function fireworkAt(nx, ny) {
    ndc.set(nx, ny);
    raycaster.setFromCamera(ndc, camera);
    var p = raycaster.ray.origin.clone().add(raycaster.ray.direction.clone().multiplyScalar(18));
    firework(p);
    redraw();
  }

  function project(v) {
    tmp.copy(v).project(camera);
    return {
      x: (tmp.x * 0.5 + 0.5) * window.innerWidth,
      y: (-tmp.y * 0.5 + 0.5) * window.innerHeight,
      behind: tmp.z > 1
    };
  }

  /* 树连同礼物在屏幕上的矩形（给"拖动区"用），单位是 CSS 像素 */
  var TREE_BOX = [[-2.4, -2.65, -1.95], [2.4, 3.3, 2.1]];
  function treeRect() {
    tree.updateMatrixWorld();
    camera.updateMatrixWorld();
    var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (var i = 0; i < 8; i++) {
      tmp.set(i & 1 ? TREE_BOX[1][0] : TREE_BOX[0][0], i & 2 ? TREE_BOX[1][1] : TREE_BOX[0][1], i & 4 ? TREE_BOX[1][2] : TREE_BOX[0][2]);
      tmp.applyMatrix4(tree.matrixWorld).project(camera);
      var px = (tmp.x * 0.5 + 0.5) * window.innerWidth, py = (-tmp.y * 0.5 + 0.5) * window.innerHeight;
      if (px < x0) { x0 = px; }
      if (px > x1) { x1 = px; }
      if (py < y0) { y0 = py; }
      if (py > y1) { y1 = py; }
    }
    return {
      left: x0, top: y0, right: x1, bottom: y1,
      peak: treePoint(0, 3.4, 0.4),                 // 树顶
      shoulderL: treePoint(-2.45, -1.45, 1),        // 礼物上沿的左、右两点
      shoulderR: treePoint(2.45, -1.45, 1)
    };
  }
  function treePoint(x, y, z) {
    tmp.set(x, y, z).applyMatrix4(tree.matrixWorld).project(camera);
    return { x: (tmp.x * 0.5 + 0.5) * window.innerWidth, y: (-tmp.y * 0.5 + 0.5) * window.innerHeight };
  }

  var api = {
    ready: true,
    state: state,
    gifts: gifts,
    wishStars: wishStars,
    setScroll: function (p, cardMid) { state.scrollTarget = p; if (cardMid !== undefined) { state.cardMid = cardMid; } redraw(); },
    setPointer: function (nx, ny) { state.px = nx; state.py = ny; },
    setScatter: function (on) {
      on = on ? 1 : 0;
      if (state.scatter === on) { return false; }
      state.scatter = on;
      if (api.onScatter) { api.onScatter(on); }
      redraw();
      return true;
    },
    spinBy: function (rad) { state.spin += rad; redraw(); },
    setSpinVel: function (v) { state.spinVel = Math.max(-5, Math.min(5, v)); },
    driveSpin: function (v) { state.spinDrive = (v === null || v === undefined) ? null : Math.max(-3, Math.min(3, v)); },
    treeRect: treeRect,
    pick: pick,
    lightNext: lightNext,
    openGift: openGift,
    addWish: addWish,
    firework: fireworkAt,
    project: project,
    redraw: redraw,
    onFrame: null,
    onChange: null,
    onScatter: null,        // 散开 / 聚合状态变了（gestures.js 用它改按钮文字）
    onSim: null,            // 每帧推进之后、渲染之前（particles.js 用它更新粒子）
    tree: tree, spinner: spinner, tierData: tierData,
    camera: camera, scene: scene, renderer: renderer,
    skyPoint: skyPoint, tanHalf: tanHalf, reduce: reduce
  };
  window.XmasScene = api;

  layout();
  buildComposer(window.innerWidth, window.innerHeight);
  layout();
  updateTree();
  renderer.render(scene, camera);

  window.addEventListener('resize', function () {
    layout();
    redraw();
  });
  window.addEventListener('load', layout);       // 字体到位后文字高度可能变，再量一次树的位置

  if (!reduce) { requestAnimationFrame(frame); }
})();
