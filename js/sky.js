/* =========================================================
   夜空：远处的星星、极光、月亮，还有飘雪。
   改这里可以调：星星密度、极光亮度、月亮大小、雪量。
   ========================================================= */
(function () {
  'use strict';

  var X = window.Xmas, S = X.stage, U = X.util;
  var THREE = window.THREE;
  if (!S) { return; }
  var scene = S.scene, camera = S.camera, state = S.state;

  /* ---------- 星空：带闪烁的点 ---------- */
  var starUniforms = { uTime: { value: 0 }, uMap: { value: S.tex.glow }, uScale: { value: 1 } };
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
    var n = 1600;                                       // 改这里：远处星星的数量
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
  var moonTex = U.texture(512, 512, function (g, w) {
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
  moon.position.set(-18, 10.5, S.MOON_Z);
  moon.scale.set(9, 9, 1);                                // 改这里：月亮大小
  scene.add(moon);

  /* ---------- 极光：远处一张平面，用着色器画出两条缓慢飘动的光带 ---------- */
  var auroraUniforms = { uTime: { value: 0 }, uStrength: { value: 0.5 } };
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

  /* 银河光带和树上飞出的星尘共用同一条曲线。竖屏沿高度延伸，横屏沿宽度延伸。 */
  var galaxyUniforms = {
    uOrigin: { value: new THREE.Vector2() },
    uQuiet: { value: new THREE.Vector4() },       // 文案中心和半宽高，屏幕坐标 -1..1
    uPortrait: { value: 0 },
    uFlow: { value: 0 }
  };
  var galaxyGLSL = [
    'uniform vec2 uOrigin;',
    'uniform vec4 uQuiet;',
    'uniform float uPortrait, uFlow;',
    'vec2 alongBand(vec2 p) { return mix(p, p.yx, uPortrait); }',
    'float spine(float x) {',
    '  vec2 origin = alongBand(uOrigin);',
    '  float d = x - origin.x;',
    '  return origin.y + 0.52 * d + 0.19 * sin(d * 3.1 + 0.32 * sin(uFlow));',
    '}',
    'float visibilityAt(vec2 p) {',
    '  vec2 q = abs((p - uQuiet.xy) / uQuiet.zw);',
    '  return 0.14 + 0.86 * smoothstep(0.91, 1.66, length(q * q));',
    '}',
  ].join('\n');

  /* 用一张可平铺的噪声纹理叠加大块云团和细丝，只在散开时绘制。 */
  var noiseData = new Uint8Array(256 * 256);
  var random = U.rng(2525);
  for (var n = 0; n < noiseData.length; n++) { noiseData[n] = random() * 256; }
  var grain = new THREE.DataTexture(noiseData, 256, 256, THREE.RedFormat);
  grain.wrapS = grain.wrapT = THREE.RepeatWrapping;
  grain.magFilter = grain.minFilter = THREE.LinearFilter;
  grain.needsUpdate = true;
  var clouds = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: Object.assign({ uNoise: { value: grain }, uLight: { value: 0 }, uAspect: { value: 1 } }, galaxyUniforms),
    vertexShader: [
      'varying vec2 vScreen;',
      'void main() {',
      '  vScreen = position.xy;',
      '  gl_Position = vec4(position.xy, 0.9999, 1.0);',
      '}',
    ].join('\n'),
    fragmentShader: [
      galaxyGLSL,
      'varying vec2 vScreen;',
      'uniform sampler2D uNoise;',
      'uniform float uLight, uAspect;',
      'float cloud(vec2 p) {',
      '  float value = 0.0;',
      '  float amp = 0.51;',
      '  for (int i = 0; i < 5; i++) {',
      '    value += amp * texture2D(uNoise, p / 256.0).r;',
      '    p = mat2(1.65, 1.23, -1.23, 1.65) * p + 17.6;',
      '    amp *= 0.51;',
      '  }',
      '  return value;',
      '}',
      'void main() {',
      '  vec2 p = alongBand(vScreen);',
      '  float d = p.y - spine(p.x);',
      '  vec2 uv = vec2(p.x * uAspect, d) * 2.9;',
      '  uv.x += 0.48 * sin(uFlow * 0.7);',
      '  float swirl = cloud(uv + 8.4) - 0.5;',
      '  float gas = cloud(uv * vec2(1.25, 2.8) + 2.4 * swirl);',
      '  float strand = d + 0.46 * swirl + 0.16 * (gas - 0.5);',
      '  float density = exp(-3.1 * abs(strand)) * gas * gas;',
      '  float lane = smoothstep(0.006, 0.08, abs(strand - 0.026));',
      '  vec3 tint = mix(vec3(0.085, 0.34, 1.0), vec3(0.52, 0.115, 0.94), smoothstep(-0.23, 0.25, swirl - 0.3 * d));',
      '  vec3 mist = density * (0.32 + 0.68 * lane) * tint;',
      '  mist += vec3(0.55, 0.68, 1.0) * pow(gas, 4.0) * exp(-9.0 * abs(strand)) * lane;',
      '  gl_FragColor = vec4(mist, uLight * visibilityAt(vScreen));',
      '}',
    ].join('\n'),
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
  }));
  clouds.frustumCulled = false;
  clouds.renderOrder = -1;
  clouds.visible = false;
  scene.add(clouds);

  var origin = new THREE.Vector3();
  function updateGalaxy() {
    var mix = U.smooth(state.scatterMix);
    clouds.visible = mix > 0;
    aurora.visible = moon.visible = mix < 1;
    moon.material.opacity = 1 - mix;
    snow.material.opacity = 0.8 * (1 - 0.94 * mix);
    auroraUniforms.uStrength.value = (state.wide ? 0.46 : 0.3) * (1 - mix);
    if (!clouds.visible) { return; }
    camera.updateMatrixWorld();
    origin.copy(S.tree.position).project(camera);
    galaxyUniforms.uOrigin.value.set(origin.x, origin.y);
    galaxyUniforms.uFlow.value = state.spin + state.time * X.config.nebula.spin;
    clouds.material.uniforms.uLight.value = X.config.nebula.cloud * U.smooth((state.scatterMix - 0.24) / 0.76);
  }

  /* ---------- 飘雪：真正有纵深的粒子 ---------- */
  var SNOW_N = 700;                                        // 改这里：雪量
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
    size: 0.11, map: S.tex.glow, transparent: true, depthWrite: false, opacity: 0.8, sizeAttenuation: true
  }));
  snow.frustumCulled = false;
  scene.add(snow);

  /* ---------- 每帧 ---------- */
  var size = new THREE.Vector2();
  S.addUpdater(function (dt) {
    updateGalaxy();
    starUniforms.uTime.value = state.time;
    auroraUniforms.uTime.value = state.time;
    stars.rotation.y = state.time * 0.004;
    S.renderer.getDrawingBufferSize(size);
    starUniforms.uScale.value = size.y / Math.max(1, window.innerHeight);

    for (var i = 0; i < SNOW_N; i++) {
      var y = snowPos[i * 3 + 1] - snowVel[i * 2] * dt;
      if (y < -11) { y = 11; snowPos[i * 3] = (Math.random() - 0.5) * 34; }
      snowPos[i * 3 + 1] = y;
      snowPos[i * 3] += Math.sin(state.time * 0.7 + snowVel[i * 2 + 1]) * 0.12 * dt;
    }
    snowGeo.attributes.position.needsUpdate = true;
  });

  /* ---------- 布局：极光铺满画面上半部分的夜空；月亮避开文字 ---------- */
  S.addLayoutHook(function () {
    var aspect = camera.aspect;
    var ah = S.halfHAt(S.AURORA_Z);
    aurora.scale.set(2 * ah * aspect * 1.04, ah * 1.05, 1);
    aurora.position.set(0, S.centerYAt(S.AURORA_Z) + ah * 0.475, S.AURORA_Z);
    galaxyUniforms.uPortrait.value = aspect < 1 ? 1 : 0;
    clouds.material.uniforms.uAspect.value = Math.max(aspect, 1 / aspect);
    var text = document.querySelector('.hero-grid > div').getBoundingClientRect();
    galaxyUniforms.uQuiet.value.set(
      (text.left + text.right) / innerWidth - 1, 1 - (text.top + text.bottom + 2 * window.scrollY) / innerHeight,
      (text.width + 18) / innerWidth, (text.height + 24) / innerHeight
    );
    var mh = S.halfHAt(S.MOON_Z);
    if (state.wide) {
      moon.position.set(-mh * aspect * 0.64, S.centerYAt(S.MOON_Z) + mh * 0.72, S.MOON_Z);
    } else {
      moon.position.set(mh * aspect * 0.62, S.centerYAt(S.MOON_Z) + mh * 0.82, S.MOON_Z);
    }
  });

  X.sky = { moon: moon, galaxyGLSL: galaxyGLSL, galaxyUniforms: galaxyUniforms };
})();
