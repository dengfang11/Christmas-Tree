/* =========================================================
   粒子外衣：几千颗小粒子贴在树上；散开时飞进夜空，聚合时回到树上。
   位置的过渡全部在显卡里算（顶点着色器），每帧不占 CPU，所以不会卡。
   依赖 scene.js 暴露的 window.XmasScene。
   改这里可以调：粒子数量、颜色、大小、亮度、散开范围。
   ========================================================= */
(function () {
  'use strict';

  var S = window.XmasScene;
  if (!S || !S.ready) { return; }
  var THREE = window.THREE;

  var COARSE = window.matchMedia('(pointer: coarse)').matches;
  var N = COARSE ? 1500 : 3000;                 // 改这里：粒子数量（触屏设备少一半）

  var DUST = [0xFFF1CC, 0xFFF1CC, 0xF5C869, 0xF5C869, 0x9DB8FF];     // 星尘
  var BLOCK = [0x3FB57E, 0x3FB57E, 0xE0A84A];                        // 小方片
  var BALL = [0xF5C869, 0xF5C869, 0xD9483A];                         // 小彩球
  var SPARK = [0xFFF7E6, 0xFFE2A6];                                  // 十字星芒
  var BOOST = 0.8;                                // 改这里：整体亮度

  /* 每一层只有下半截露在外面（上面那层把它盖住了），粒子只铺在露出来的部分 */
  var tiers = S.tierData.map(function (t, i) {
    var next = S.tierData[i + 1];
    var fMax = next ? Math.max(0.2, (next.y - t.y) / t.h) : 1;
    return { r: t.r, h: t.h, y: t.y, fMax: Math.min(1, fMax) * 0.97, w: t.r };
  });
  var wSum = tiers.reduce(function (a, t) { return a + t.w; }, 0);
  function pickTier() {
    var x = Math.random() * wSum;
    for (var i = 0; i < tiers.length; i++) {
      x -= tiers[i].w;
      if (x <= 0) { return tiers[i]; }
    }
    return tiers[tiers.length - 1];
  }
  function pick(list) { return list[Math.floor(Math.random() * list.length)]; }

  var pos = new Float32Array(N * 3), scat = new Float32Array(N * 3);
  var col = new Float32Array(N * 3), rnd = new Float32Array(N * 4);
  var c = new THREE.Color();
  for (var i = 0; i < N; i++) {
    var u = Math.random(), kind, size, hex;
    if (u < 0.56) { kind = 0; size = 0.022 + Math.random() * 0.03; hex = pick(DUST); }
    else if (u < 0.73) { kind = 1; size = 0.07 + Math.random() * 0.045; hex = pick(BLOCK); }
    else if (u < 0.9) { kind = 2; size = 0.085 + Math.random() * 0.055; hex = pick(BALL); }
    else { kind = 3; size = 0.11 + Math.random() * 0.08; hex = pick(SPARK); }

    var t = pickTier();
    var f = t.fMax * (1 - Math.sqrt(Math.random()));          // 越靠下越密：圆锥下宽上窄
    var ang = Math.random() * Math.PI * 2;
    var rad = t.r * (1 - f) + 0.04 + 0.03 * t.r * (1 - f) + Math.random() * 0.07;    // 贴在树皮外面一点点
    pos[i * 3] = Math.cos(ang) * rad;
    pos[i * 3 + 1] = t.y + f * t.h;
    pos[i * 3 + 2] = Math.sin(ang) * rad;

    c.set(hex);
    var k = 0.8 + Math.random() * 0.2;
    col[i * 3] = c.r * k;
    col[i * 3 + 1] = c.g * k;
    col[i * 3 + 2] = c.b * k;

    rnd[i * 4] = Math.random();          // 出发先后
    rnd[i * 4 + 1] = Math.random();      // 相位
    rnd[i * 4 + 2] = size;              // 大小（世界单位）
    rnd[i * 4 + 3] = kind;              // 形状
  }

  var geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aScatter', new THREE.BufferAttribute(scat, 3));
  geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aRand', new THREE.BufferAttribute(rnd, 4));

  var uniforms = {
    uTree: { value: new THREE.Matrix4() },          // 树（会转的那一层）的世界矩阵
    uCenter: { value: new THREE.Vector3() },        // 树的位置：星尘绕着它转
    uMix: { value: 0 },                             // 0 聚合 → 1 散开
    uTime: { value: 0 },
    uSpin: { value: 0 },
    uPx: { value: 1 },                              // 深度为 1 处，一个世界单位有多少像素
    uScale: { value: 1 },                           // 树的缩放
    uBoost: { value: BOOST }
  };

  var vertexShader = [
    'attribute vec3 aScatter;',
    'attribute vec3 aColor;',
    'attribute vec4 aRand;',                         // x 出发先后 · y 相位 · z 大小 · w 形状
    'uniform mat4 uTree;',
    'uniform vec3 uCenter;',
    'uniform float uMix;',
    'uniform float uTime;',
    'uniform float uSpin;',
    'uniform float uPx;',
    'uniform float uScale;',
    'varying vec3 vColor;',
    'varying float vKind;',
    'varying float vTw;',
    'void main() {',
    '  float t = clamp((uMix - aRand.x * 0.38) / 0.62, 0.0, 1.0);',     // 每颗粒子错开出发
    '  t = t * t * (3.0 - 2.0 * t);',
    '  float fly = sin(t * 3.14159265);',                                 // 飞行途中：0 → 1 → 0
    '  vec3 onTree = (uTree * vec4(position, 1.0)).xyz;',
    '  vec3 s = aScatter - uCenter;',
    '  float a = uSpin + fly * (aRand.y - 0.5) * 2.2;',                    // 途中绕着树转半圈
    '  float cs = cos(a), sn = sin(a);',
    '  s = vec3(cs * s.x + sn * s.z, s.y, cs * s.z - sn * s.x) + uCenter;',
    '  float ph = aRand.y * 6.2831853;',
    '  s += vec3(sin(uTime * 0.50 + ph), cos(uTime * 0.37 + ph * 1.7), sin(uTime * 0.43 + ph * 0.6)) * 0.16 * t;',   // 散开后轻轻漂浮
    '  vec4 mv = viewMatrix * vec4(mix(onTree, s, t), 1.0);',
    '  gl_Position = projectionMatrix * mv;',
    '  vTw = 0.7 + 0.3 * sin(uTime * (1.1 + aRand.x * 2.6) + ph);',       // 闪烁
    '  vColor = aColor;',
    '  vKind = aRand.w;',
    '  gl_PointSize = max(1.0, aRand.z * (1.0 + 0.3 * t + 0.2 * fly) * uScale * uPx / -mv.z);',
    '}'
  ].join('\n');

  var fragmentShader = [
    'uniform float uBoost;',
    'varying vec3 vColor;',
    'varying float vKind;',
    'varying float vTw;',
    'void main() {',
    '  vec2 q = gl_PointCoord * 2.0 - 1.0;',
    '  float r = length(q);',
    '  vec3 col = vColor;',
    '  float a;',
    '  if (vKind < 0.5) {',                                  // 星尘：柔光点
    '    a = max(0.0, exp(-r * r * 4.2) - 0.015);',
    '  } else if (vKind < 1.5) {',                           // 小方片
    '    float m = max(abs(q.x), abs(q.y));',
    '    a = 1.0 - smoothstep(0.66, 0.8, m);',
    '    col *= 0.78 + 0.32 * clamp(0.5 - 0.5 * (q.x + q.y), 0.0, 1.0);',
    '  } else if (vKind < 2.5) {',                           // 小彩球：带高光
    '    float z = sqrt(max(0.0, 1.0 - r * r));',
    '    vec3 n = vec3(q.x, -q.y, z);',
    '    float lit = 0.3 + 0.7 * clamp(dot(n, normalize(vec3(-0.45, 0.55, 0.7))), 0.0, 1.0);',
    '    float spec = pow(max(0.0, dot(n, normalize(vec3(-0.4, 0.5, 0.77)))), 22.0);',
    '    col = vColor * lit + vec3(spec * 0.6);',
    '    a = 1.0 - smoothstep(0.86, 1.0, r);',
    '  } else {',                                            // 十字星芒
    '    float m = max(0.0, 1.0 - r);',
    '    a = min(1.0, m * m * m * 1.4 + exp(-abs(q.x) * 22.0) * exp(-abs(q.y) * 3.0) + exp(-abs(q.y) * 22.0) * exp(-abs(q.x) * 3.0));',
    '  }',
    '  a *= vTw * uBoost;',
    '  if (a < 0.004) { discard; }',
    '  gl_FragColor = vec4(col, a);',
    '  #include <tonemapping_fragment>',
    '  #include <colorspace_fragment>',
    '}'
  ].join('\n');

  var points = new THREE.Points(geo, new THREE.ShaderMaterial({
    uniforms: uniforms,
    vertexShader: vertexShader,
    fragmentShader: fragmentShader,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  }));
  points.frustumCulled = false;
  points.raycast = function () {};          // 不参与点击检测：点树还是点灯
  S.scene.add(points);

  var tmp = new THREE.Vector3();
  var size = new THREE.Vector2();

  /* 散开后的位置：围着树的一大片，近处密、远处疏；不会飞进文字所在的区域 */
  function buildScatter() {
    var wide = S.state.wide, hero = S.state.poseHero;
    var W = window.innerWidth, H = window.innerHeight;
    var box = null, el = document.querySelector('.hero-grid > div');
    if (el) {
      var r = el.getBoundingClientRect(), m = 0.05, sy = window.scrollY;      // 按"滚回顶部"时的位置算
      box = {
        x0: (r.left / W) * 2 - 1 - m, x1: (r.right / W) * 2 - 1 + m,
        y0: -((r.bottom + sy) / H) * 2 + 1 - m, y1: -((r.top + sy) / H) * 2 + 1 + m
      };
    }
    S.camera.updateMatrixWorld();
    for (var i = 0; i < N; i++) {
      var x = 0, y = 0, z = 0;
      for (var k = 0; k < 16; k++) {
        var d = 0.5 + 3.3 * Math.pow(Math.random(), 0.62);
        var a = Math.random() * Math.PI * 2;
        x = hero[0] + Math.cos(a) * d * hero[3] * (wide ? 0.95 : 1.05);
        z = hero[2] + Math.sin(a) * d * hero[3] * 0.9;
        y = hero[1] + (-2.5 + Math.random() * (wide ? 6.6 : 5.6)) * hero[3];
        if (!box) { break; }
        tmp.set(x, y, z).project(S.camera);
        if (tmp.x < box.x0 || tmp.x > box.x1 || tmp.y < box.y0 || tmp.y > box.y1) { break; }
      }
      scat[i * 3] = x;
      scat[i * 3 + 1] = y;
      scat[i * 3 + 2] = z;
    }
    geo.attributes.aScatter.needsUpdate = true;
  }

  S.onSim = function () {
    var st = S.state;
    S.tree.updateMatrixWorld(true);
    uniforms.uTree.value.copy(S.spinner.matrixWorld);
    S.tree.getWorldPosition(uniforms.uCenter.value);
    uniforms.uMix.value = st.scatterMix;
    uniforms.uTime.value = st.time;
    uniforms.uSpin.value = st.spin + st.time * 0.05;
    uniforms.uScale.value = S.tree.scale.x;
    uniforms.uBoost.value = BOOST * (1 - 0.36 * st.lit / st.total);     // 灯点亮得越多，外衣越收敛，把光让给灯
    S.renderer.getDrawingBufferSize(size);
    uniforms.uPx.value = size.y / (2 * S.tanHalf);
  };

  buildScatter();
  var timer = 0;
  window.addEventListener('resize', function () {
    window.clearTimeout(timer);
    timer = window.setTimeout(buildScatter, 250);
  });
  window.addEventListener('load', buildScatter);       // 字体到位后文字区域可能变，再算一次
})();
