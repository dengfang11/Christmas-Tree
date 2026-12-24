/* =========================================================
   圣诞树：星尘附着在松枝之间，枝叶细节由 foliage.js 绘制。
   聚在树上时是一棵五层的树；散开时星核留在树心，外层星尘飞向整个视野。
   位置的过渡全部在显卡里算（顶点着色器），每帧不占 CPU。
   改这里可以调：星星的分布比例、大小、闪烁、散开后的形状。
   ========================================================= */
(function () {
  'use strict';

  var X = window.Xmas, S = X.stage, U = X.util, C = X.config;
  var THREE = window.THREE;
  if (!S) { return; }

  var T = C.tree, B = C.nebula;
  var COARSE = window.matchMedia('(pointer: coarse)').matches;
  var N = COARSE ? T.starsTouch : T.stars;

  /* ---------- 树的形状 ---------- */
  /* 五层圆锥：半径 r、高 h、底面高度 y。星星贴着每一层露在外面的部分 */
  var TIERS = [
    { r: 1.85, h: 2.0, y: -1.9 },
    { r: 1.52, h: 1.8, y: -1.0 },
    { r: 1.2, h: 1.6, y: -0.1 },
    { r: 0.88, h: 1.4, y: 0.7 },
    { r: 0.56, h: 1.2, y: 1.4 }
  ];
  var FOOT_Y = -2.5;                                    // 树脚（地面）的高度
  /* [高度, 半径]：从树脚到树梢，每一层树梢连成的外轮廓。灯串和绕树的亮带沿着它走 */
  var TIP = [[-2.5, 2.05], [-1.9, 1.87], [-1.0, 1.54], [-0.1, 1.22], [0.7, 0.9], [1.4, 0.58], [2.6, 0.02]];

  /* 某个高度上，树的半径（五层里最宽的那一层） */
  function radiusAt(y) {
    var best = 0;
    for (var i = 0; i < TIERS.length; i++) {
      var t = TIERS[i], f = (y - t.y) / t.h;
      if (f >= 0 && f <= 1) { best = Math.max(best, t.r * (1 - f)); }
    }
    if (y < TIERS[0].y && y >= FOOT_Y) {               // 树脚：最下面一层微微向外张开，落到地面上
      var k = (TIERS[0].y - y) / (TIERS[0].y - FOOT_Y);
      best = Math.max(best, TIERS[0].r + 0.2 * k * k);
    }
    return best;
  }

  /* 某个高度上，树的外轮廓半径 */
  function envelope(y) {
    if (y <= TIP[0][0]) { return TIP[0][1]; }
    for (var i = 1; i < TIP.length; i++) {
      if (y <= TIP[i][0]) {
        var a = TIP[i - 1], b = TIP[i];
        return a[1] + (b[1] - a[1]) * ((y - a[0]) / (b[0] - a[0]));
      }
    }
    return 0;
  }

  /* 灯串（和绕树的那条亮带）走的螺旋线：s 从 0（树脚）到 1（树梢） */
  function spiral(s) {
    var ang = s * C.lights.turns * Math.PI * 2 + 0.6;
    var y = -1.96 + s * 4.22 + 0.095 * Math.sin(ang * 3) * (1 - s);
    return { y: y, ang: ang, rad: envelope(y) + 0.055 };
  }

  /* ---------- 星星在树上的位置 ---------- */
  /* 改这里：各类星星的比例（加起来不必等于 1） */
  var SHARE = { surface: 0.61, inner: 0.24, band: 0.13, foot: 0.02 };

  /* 每一层露在外面的那一截；w 越大分到的星星越多 */
  var SEGS = [{ y0: FOOT_Y, y1: TIERS[0].y, w: 1.2, flat: true }].concat(TIERS.map(function (t, i) {
    var next = TIERS[i + 1];
    var fMax = next ? Math.max(0.2, (next.y - t.y) / t.h) : 1;
    return { y0: t.y, y1: t.y + fMax * t.h, w: t.r, flat: false };
  }));
  var segSum = SEGS.reduce(function (a, s) { return a + s.w; }, 0);

  function sampleTree(rand, out) {
    var u = rand(), ang, rad, y, i;
    if (u < SHARE.surface) {                             // 贴着树表面的
      var pick = rand() * segSum, seg = SEGS[SEGS.length - 1];
      for (i = 0; i < SEGS.length; i++) {
        pick -= SEGS[i].w;
        if (pick <= 0) { seg = SEGS[i]; break; }
      }
      var f = seg.flat ? rand() : 1 - Math.sqrt(rand());  // 越靠下越宽，星星越密
      y = seg.y0 + (seg.y1 - seg.y0) * f;
      rad = envelope(y) * (0.8 + rand() * 0.23) + 0.024;
      ang = rand() * Math.PI * 2;
    } else if (u < SHARE.surface + SHARE.inner) {        // 树身里面的：让树有厚度
      y = FOOT_Y + 0.1 + (2.5 - FOOT_Y - 0.1) * (1 - Math.sqrt(rand()));
      rad = radiusAt(y) * Math.sqrt(rand());
      ang = rand() * Math.PI * 2;
    } else if (u < SHARE.surface + SHARE.inner + SHARE.band) {   // 沿着灯串绕树的一条亮带
      var p = spiral(0.02 + rand() * 0.96);
      y = p.y + (rand() + rand() - 1) * 0.07;
      ang = p.ang + (rand() + rand() - 1) * 0.09;
      rad = p.rad + (rand() + rand() - 1) * 0.05;
    } else {                                            // 树脚一圈：落在地上的星光
      y = FOOT_Y - 0.06 + rand() * 0.12;
      rad = 1.25 + 1.3 * Math.pow(rand(), 1.6);
      ang = rand() * Math.PI * 2;
    }
    out[0] = Math.cos(ang) * rad;
    out[1] = y;
    out[2] = Math.sin(ang) * rad;
  }

  var pos = new Float32Array(N * 3), scat = new Float32Array(N * 4);
  var col = new Float32Array(N * 3), rnd = new Float32Array(N * 4);
  (function () {
    var rand = U.rng(1225), c = new THREE.Color(), v = [0, 0, 0];
    var wSum = T.colorWeights.reduce(function (a, b) { return a + b; }, 0);
    for (var i = 0; i < N; i++) {
      sampleTree(rand, v);
      pos[i * 3] = v[0];
      pos[i * 3 + 1] = v[1];
      pos[i * 3 + 2] = v[2];

      var w = rand() * wSum, ci = 0;                     // 按权重挑颜色
      while (ci < T.colorWeights.length - 1 && w > T.colorWeights[ci]) { w -= T.colorWeights[ci]; ci++; }
      c.set(T.colors[ci]);
      var k = 0.75 + rand() * 0.25;
      col[i * 3] = c.r * k;
      col[i * 3 + 1] = c.g * k;
      col[i * 3 + 2] = c.b * k;

      var u = rand(), size, kind;                        // 改这里：星星大小（小星点 / 亮星点 / 十字星芒）
      if (u < 0.7) { kind = 0; size = 0.016 + rand() * 0.016; }
      else if (u < 0.94) { kind = 0; size = 0.032 + rand() * 0.02; }
      else { kind = 1; size = 0.1 + rand() * 0.08; }

      rnd[i * 4] = rand();          // 出发先后
      rnd[i * 4 + 1] = rand();      // 相位
      rnd[i * 4 + 2] = size;        // 大小（世界单位）
      rnd[i * 4 + 3] = kind;        // 形状
    }
  })();

  var geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aScatter', new THREE.BufferAttribute(scat, 4));
  geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aRand', new THREE.BufferAttribute(rnd, 4));

  // 复用飞往全屏的星点。松枝建好后只绑定一次，散开、聚合和中途反向都读同一组针尖。
  var release = new THREE.BufferAttribute(new Float32Array(N), 1);
  geo.setAttribute('aRelease', release);
  function bindNeedles(anchors, tips) {
    var rand = U.rng(2514);
    for (var i = 0; i < N && tips.length; i++) {
      if (scat[i * 4 + 3] >= 0 || rand() > 0.86) { continue; }
      var pick = Math.floor(rand() * tips.length), index = tips[pick] * 3;
      tips[pick] = tips[tips.length - 1];
      tips.pop();
      geo.attributes.position.setXYZ(i, anchors.getX(index), anchors.getY(index), anchors.getZ(index));
      release.setX(i, anchors.getW(index));
    }
  }

  var uniforms = {
    uTree: { value: new THREE.Matrix4() },          // 树（会转的那一层）的世界矩阵
    uCenter: { value: new THREE.Vector3() },        // 树的位置：星云绕着它转
    uRadius: { value: 1 },
    uIce: { value: new THREE.Color(B.ice) },
    uLilac: { value: new THREE.Color(B.lilac) },
    uCore: { value: new THREE.Color(B.core) },
    uHand: { value: S.state.hand },
    uReach: { value: B.reach },
    uMix: { value: 0 },                             // 0 聚合 → 1 散开
    uTime: { value: 0 },
    uPx: { value: 1 },                              // 深度为 1 处，一个世界单位有多少像素
    uScale: { value: 1 },                           // 树的缩放
    uBoost: { value: T.brightness }
  };

  Object.assign(uniforms, X.sky.galaxyUniforms);
  var vertexShader = [
    X.sky.galaxyGLSL,
    'attribute vec4 aScatter;',                     // w 为负是全屏星尘，为正是星核
    'attribute float aRelease;',
    'uniform float uRadius, uReach;',
    'uniform vec3 uIce, uLilac, uCore, uHand;',
    'attribute vec3 aColor;',
    'attribute vec4 aRand;',                         // x 出发先后 · y 相位 · z 大小 · w 形状
    'uniform mat4 uTree;',
    'uniform vec3 uCenter;',
    'uniform float uMix;',
    'uniform float uTime;',
    'uniform float uPx;',
    'uniform float uScale;',
    'varying vec3 vColor;',
    'varying float vKind;',
    'varying float vTw;',
    'varying vec2 vStreak;',
    // 沿视线展开，远处的星带缓慢流动，近处的星点从身旁掠过。
    'vec3 fieldPosition(vec3 seed, vec3 center, out float fade) {',
    '  vec2 p = seed.xy;',
    '  float depth = 4.0 + abs(seed.z) * 12.0;',
    '  float phase = uTime * 0.08 + aRand.y * 6.283;',
    '  p.x += 0.09 * sin(uFlow + phase);',
    '  if (seed.z < 0.0) {',
    '    p.y += spine(p.x);',
    '    p = alongBand(p);',
    '  }',
    '  p.y += 0.045 * cos(phase + uFlow);',
    '  fade = 1.0;',
    '  if (seed.z > 0.0 && seed.z < 0.25) {',
    '    float travel = fract(seed.z * 4.0 + uTime * (0.048 + 0.045 * aRand.x));',
    '    depth = mix(8.0, 1.7, travel);',
    '    p = mix(uOrigin, p, 6.5 / depth);',
    '    fade = smoothstep(0.0, 0.13, travel) * (1.0 - smoothstep(0.86, 1.0, travel));',
    '  }',
    '  vec2 lens = vec2(projectionMatrix[0][0], projectionMatrix[1][1]);',
    '  vec2 xy = p * depth / lens;',
    '  xy -= cameraPosition.xy * (1.0 + depth / center.z) * 0.24;',
    '  return vec3(xy, -depth);',
    '}',
    'void main() {',
    '  // 从树顶向下依次散开，反向播放时最后一缕光收回树顶。',
    '  float delay = 0.19 * aRand.x + 0.21 * clamp((2.6 - position.y) / 5.1, 0.0, 1.0);',
    '  float ignite = 0.0;',
    '  if (aRelease > 0.0) {',
    '    delay = aRelease;',
    '    ignite = smoothstep(delay - 0.085, delay, uMix) * (1.0 - smoothstep(delay, delay + 0.13, uMix));',
    '  }',
    '  float t = smoothstep(delay, min(1.0, delay + 0.64), uMix);',
    '  float fly = sin(t * 3.14159265);',
    '  float ph = aRand.y * 6.2831853;',
    '  vec3 onTree = (uTree * vec4(position, 1.0)).xyz;',
    '  vec3 s = aScatter.xyz;',
    '  float radius = length(s);',
    '  bool outer = aScatter.w < 0.0;',
    '  float mist = step(2.0, abs(aScatter.w));',
    '  float fade = 1.0;',
    '  vec3 center = (viewMatrix * vec4(uCenter, 1.0)).xyz;',
    '  vec3 target;',
    '  if (outer) {',
    '    target = fieldPosition(s, center, fade);',
    '    radius = 1.0;',
    '  } else {',
    '    // 先绕球轴旋转，再倾斜星云，保持球形轮廓。',
    '    float a = uFlow + fly * (1.45 + aRand.y) + 0.055 * sin(uTime * 0.55 + radius * 6.0);',
    '    s.xz = mat2(cos(a), sin(a), -sin(a), cos(a)) * s.xz;',
    '    s.yz = mat2(0.936, 0.352, -0.352, 0.936) * s.yz;',
    '    s.xy = mat2(0.887, 0.462, -0.462, 0.887) * s.xy;',
    '    s *= uRadius * (1.0 + 0.35 * radius + 0.018 * sin(uTime * 1.6 + ph));',
    '    s.xy += center.xy * (s.z / center.z);',
    '    target = center + s;',
    '  }',
    '  vec3 home = (viewMatrix * vec4(onTree, 1.0)).xyz;',
    '  // 在视平面上弯向同一侧，再随景深轻轻向前浮。两端的速度都降到零。',
    '  vec3 chord = target - home;',
    '  vec2 span = target.xy - home.xy * (target.z / home.z);',
    '  vec3 arc = vec3(vec2(-span.y, span.x) * (0.10 + 0.15 * aRand.x), 0.0);',
    '  arc += uRadius * vec3(0.16 * cos(ph), 0.19 + 0.17 * sin(ph), 0.24 + 0.18 * aRand.y);',
    '  vec3 mv = mix(home, target, t) + fly * arc;',
    '  // 投影后的弧线切向，给飞行中的细星点留一道短光痕。',
    '  vec3 tangent = chord + 3.14159265 * cos(t * 3.14159265) * arc;',
    '  vec2 dir = tangent.xy - mv.xy * (tangent.z / mv.z);',
    '  float streak = (1.0 - mist) * (1.0 - aRand.w) * max(0.0, fly) * smoothstep(0.0, 5.0, length(dir));',
    '  vStreak = vec2(dir.x, -dir.y) / max(0.001, length(dir)) * streak * (1.5 + 3.0 * aRand.y);',
    '  // 手指附近的星尘轻轻向内打旋，距离在视平面上计算。',
    '  vec2 hand = -mv.z * uHand.xy / vec2(projectionMatrix[0][0], projectionMatrix[1][1]);',
    '  vec2 delta = hand - mv.xy;',
    '  float pull = uHand.z * t * (1.0 - smoothstep(0.0, uRadius * uReach * (-mv.z / 10.0), length(delta)));',
    '  mv.xy += (delta * 0.48 + vec2(-delta.y, delta.x) * 0.34) * pull;',
    '  gl_Position = projectionMatrix * vec4(mv, 1.0);',
    '  float twinkle = 0.7 + 0.3 * sin(uTime * (1.1 + aRand.x * 2.6) + ph);',
    '  vec3 dust = mix(uIce, uLilac, fract(abs(aScatter.w)));',
    '  dust = mix(uCore, dust, smoothstep(0.07, 0.43, radius));',
    '  dust = mix(dust, aColor, aRand.x * 0.23);',
    '  float haze = mist * smoothstep(0.32, 0.91, t);',
    '  vTw = mix(twinkle, 0.036, min(1.0, haze * 5.0)) * (1.0 + 0.76 * fly + 1.4 * pull);',
    '  float brightness = outer ? 1.0 : 1.18 + 0.23 * s.z / uRadius;',
    '  vTw *= mix(1.0, brightness * visibilityAt(gl_Position.xy / gl_Position.w), t);',
    '  // 近景星点循环时先淡出，避免飞行途中突然换位。',
    '  vTw *= mix(1.0, fade, smoothstep(0.0, 0.06, t));',
    '  vec3 sparkle = mix(vec3(1.0, 0.57, 0.19), aColor, smoothstep(0.32, 0.67, aRand.y));',
    '  vColor = mix(mix(sparkle, vec3(1.0, 0.64, 0.25), ignite), dust, smoothstep(0.0, 0.82, t));',
    '  vTw += 0.8 * ignite;',
    '  vTw *= mix(0.72, 1.0, t);',
    '  vKind = aRand.w * (1.0 - haze);',
    '  float star = (aRand.z * (0.81 + (0.64 - 0.47 * aRand.w) * fly) + 0.026 * ignite) * uScale;',
    '  float orb = uRadius * mix(0.006 + 0.012 * aRand.x, 0.055, aRand.w);',
    '  float field = mix(0.011 + 0.032 * aRand.x, 0.13, aRand.w);',
    '  float size = mix(mix(star, outer ? field : orb, t), 0.29 * uRadius, haze);',
    '  gl_PointSize = max(1.0, size * (1.0 + 0.48 * pull) * uPx / -mv.z) * (1.0 + length(vStreak));',
    '}'
  ].join('\n');

  var fragmentShader = [
    'uniform float uBoost;',
    'varying vec2 vStreak;',
    'varying vec3 vColor;',
    'varying float vKind;',
    'varying float vTw;',
    'void main() {',
    '  float stretch = length(vStreak);',
    '  vec2 q = (gl_PointCoord * 2.0 - 1.0) * (1.0 + stretch);',
    '  float r = length(q);',
    '  float a;',
    '  if (vKind < 0.5) {',                                  // 星点：柔光
    '    a = max(0.0, exp(-r * r * 4.2) - 0.015);',
    '    if (stretch > 0.01) {',
    '      vec2 axis = vStreak / stretch;',
    '      float along = dot(q, axis) / (1.0 + stretch);',
    '      float across = dot(q, vec2(-axis.y, axis.x));',
    '      a += 0.45 * min(1.0, stretch) * exp(-7.0 * across * across - 4.5 * along * along);',
    '    }',
    '  } else {',                                            // 十字星芒
    '    float m = max(0.0, 1.0 - r);',
    '    a = min(1.0, m * m * m * 1.4 + exp(-abs(q.x) * 22.0) * exp(-abs(q.y) * 3.0) + exp(-abs(q.y) * 22.0) * exp(-abs(q.x) * 3.0));',
    '  }',
    '  a *= vTw * uBoost;',
    '  if (a < 0.004) { discard; }',
    '  gl_FragColor = vec4(vColor, a);',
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

  /* ---------- 树顶的星 ---------- */
  // 十个独立切面共用一个凸起的中心，交替的金色深浅使星尖有折面感。
  function starGem() {
    var vertices = [], colors = [];
    var hues = [0xFFF2B7, 0xC77918, 0xFFF7CF, 0xE0992F];
    var c = new THREE.Color();
    function corner(i) {
      var a = i * Math.PI / 5 + Math.PI / 2, r = i % 2 ? 0.144 : 0.352;
      vertices.push(Math.cos(a) * r, Math.sin(a) * r, 0);
    }
    for (var i = 0; i < 10; i++) {
      vertices.push(0, 0, 0.15);
      corner(i);
      corner(i + 1);
      colors.push(1.43, 0.97, 0.38);
      c.set(hues[i % 2 + (i > 4 ? 2 : 0)]);
      for (var j = 0; j < 2; j++) { colors.push(c.r, c.g, c.b); }
    }
    var gem = new THREE.BufferGeometry();
    gem.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    gem.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    return gem;
  }
  var starMesh = new THREE.Mesh(starGem(), new THREE.MeshBasicMaterial({ vertexColors: true }));
  starMesh.position.set(0, 2.86, 0);
  S.spinner.add(starMesh);
  var starGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: S.tex.flare, color: 0xFFE9B8, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.7
  }));
  starGlow.position.set(0, 2.86, 0);
  starGlow.scale.set(1.05, 1.05, 1);
  S.spinner.add(starGlow);

  /* 球面边缘的一层薄光，外缘比粒子稍宽，沿圆周逐渐过渡到夜色。 */
  var rimTex = U.texture(512, 512, function (g, w) {
    var c = w / 2;
    var halo = g.createRadialGradient(c, c, 0, c, c, c);
    halo.addColorStop(0, 'rgba(67,102,255,0)');
    halo.addColorStop(0.68, 'rgba(79,104,255,0.1)');
    halo.addColorStop(0.82, 'rgba(102,137,255,0.26)');
    halo.addColorStop(0.86, 'rgba(142,189,255,0.46)');
    halo.addColorStop(0.88, 'rgba(128,164,255,0.19)');
    halo.addColorStop(1, 'rgba(107,128,255,0)');
    g.fillStyle = halo;
    g.fillRect(0, 0, w, w);
  });
  var rim = new THREE.Sprite(new THREE.SpriteMaterial({
    map: rimTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
  }));
  rim.raycast = function () {};
  S.tree.add(rim);

  /* 灯全亮之后，树顶的星更亮更大 */
  var litOn = false, litLevel = 0, flash = 0;
  S.addUpdater(function (dt) {
    litLevel += ((litOn ? 1 : 0) - litLevel) * (S.reduce ? 1 : Math.min(1, dt * 3));
    var mix = S.state.scatterMix, t = U.smooth(mix / 0.77);
    var r = S.state.orbRadius / S.tree.scale.x;
    flash *= Math.exp(-dt * 4);
    // 最后几缕星尘接近树顶时柔和地亮起，回到原位后逐渐熄下。
    if (!S.reduce && !S.state.scatter && mix > 0 && S.state.scroll < 0.3) {
      flash = Math.max(flash, 0.65 * U.smooth(1 - mix / 0.12));
    }
    starMesh.position.y = starGlow.position.y = 2.81 * (1 - t);
    starMesh.rotation.y = -S.spinner.rotation.y;       // 让五角星始终朝向收卡人
    starMesh.scale.setScalar(U.lerp(1, 0.16 * r, t) + 0.25 * flash);
    var pulse = Math.sin(t * Math.PI);
    var gs = U.lerp(1.5 + 0.38 * litLevel, 0.83 * r, t) + 1.12 * pulse + 2.2 * flash;
    starGlow.scale.set(gs, gs, 1);
    starGlow.material.opacity = 0.45 + 0.55 * t + flash;
    starMesh.material.color.setScalar(1.06 + 0.47 * litLevel + 2 * t + 3 * (pulse + flash));
    ground.material.opacity = 0.115 * (1 - t);
    // 光圈只在展开和收回时掠过，散开后不留边界。
    rim.visible = mix > 0 && mix < 1;
    rim.material.opacity = 0.20 * Math.pow(Math.sin(Math.PI * mix), 2);
    rim.scale.setScalar(r * (0.6 + 4.5 * mix));
  });

  /* ---------- 树下的一圈雪光 ---------- */
  var groundTex = U.texture(256, 256, function (g, w) {
    var c = w / 2;
    var gr = g.createRadialGradient(c, c, 0, c, c, c);
    gr.addColorStop(0, 'rgba(255,255,255,.9)');
    gr.addColorStop(0.5, 'rgba(190,205,255,.32)');
    gr.addColorStop(1, 'rgba(190,205,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, w, w);
  });
  var ground = new THREE.Mesh(
    new THREE.CircleGeometry(3.45, 64),
    new THREE.MeshBasicMaterial({ map: groundTex, transparent: true, depthWrite: false, opacity: 0.22, blending: THREE.AdditiveBlending })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -2.6;
  ground.raycast = function () {};
  S.tree.add(ground);

  /* ---------- 接住点击用的隐形圆锥 ---------- */
  var hitCone = new THREE.Mesh(new THREE.ConeGeometry(2.0, 5.1, 20, 1, true), new THREE.MeshBasicMaterial());
  hitCone.position.y = 0.05;
  hitCone.visible = false;                    // 看不见，只用来接住点击
  S.spinner.add(hitCone);
  S.addPickRoot(S.tree);

  /* 固定种子，窗口尺寸变化时不重排。外层分为贯穿视野的银河带和四周的近远星点。 */
  function buildScatter() {
    var rand = U.rng(1224), tau = Math.PI * 2;
    for (var i = 0; i < N; i++) {
      if (rand() < B.spread) {
        var band = rand() < 0.52;
        scat[i * 4] = (rand() - 0.5) * 2.6;
        scat[i * 4 + 1] = band ? (rand() + rand() + rand() - 1.5) * 0.325 : (rand() - 0.5) * 2.6;
        scat[i * 4 + 2] = (band ? -1 : 1) * rand();
        scat[i * 4 + 3] = -(0.01 + rand() * 0.98 + (band && rand() < 0.045 ? 2 : 0));
        continue;
      }
      var kind = rand(), angle = rand() * tau, h = rand() * 2 - 1;
      var r = Math.cbrt(rand()) * 0.98;
      if (kind < 0.32) {
        r = 0.98 - 0.19 * Math.pow(rand(), 2) + (rand() + rand() - 1) * 0.045;
      } else if (kind < 0.68) {
        r = 0.1 + 0.88 * Math.sqrt(rand());
        angle = (rand() < 0.5 ? 0 : Math.PI) + 5.6 * r + (rand() + rand() - 1) * 0.62;
        h = 0.14 * Math.sin(angle * 2) + (rand() + rand() - 1) * 0.22;
      } else if (kind < 0.76) {
        r = 0.39 * Math.pow(rand(), 0.72);
      }
      var ring = r * Math.sqrt(1 - h * h);
      scat[i * 4] = ring * Math.cos(angle);
      scat[i * 4 + 1] = r * h;
      scat[i * 4 + 2] = ring * Math.sin(angle);
      var tint = 0.5 + 0.34 * Math.sin(angle + h * 4 + r * 3) + (rand() - 0.5) * 0.3;
      scat[i * 4 + 3] = tint + (rand() < 0.09 ? 2 : 0);   // 少量星点化为柔雾
    }
  }
  buildScatter();

  /* ---------- 每帧 ---------- */
  var size = new THREE.Vector2();
  S.addUpdater(function () {
    var st = S.state;
    S.tree.updateMatrixWorld(true);
    uniforms.uTree.value.copy(S.spinner.matrixWorld);
    S.tree.getWorldPosition(uniforms.uCenter.value);
    uniforms.uMix.value = st.scatterMix;
    uniforms.uTime.value = st.time;
    uniforms.uRadius.value = st.orbRadius;
    uniforms.uScale.value = S.tree.scale.x;
    uniforms.uBoost.value = T.brightness * U.lerp(1 - T.dimWhenLit * st.lit / Math.max(1, st.total), COARSE ? 1.55 : 1.05, st.scatterMix);   // 灯亮得越多，星星越收敛，把光让给灯
    S.renderer.getDrawingBufferSize(size);
    uniforms.uPx.value = size.y / (2 * S.tanHalf);
  });

  X.tree = {
    bindNeedles: bindNeedles,
    shape: { tiers: TIERS, footY: FOOT_Y, radiusAt: radiusAt, envelope: envelope, spiral: spiral },
    pulse: function () { if (!S.reduce) { flash = 0.42; } },
    setLit: function (on) { litOn = !!on; }
  };
})();
