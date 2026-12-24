/* 松枝：每层大枝向下舒展，侧枝分叉，针叶向枝梢翘起。
   全部枝叶合在一份几何体里，沿用树的旋转和散开进度。 */
(function () {
  'use strict';

  var X = window.Xmas, S = X.stage, T = X.config.tree, THREE = window.THREE;
  if (!S) { return; }
  var rand = X.util.rng(2512), coarse = window.matchMedia('(pointer: coarse)').matches;
  var vertices = [], tones = [];
  var phases = [], tips = [], drift = X.util.rng(2513);
  var pine = new THREE.Color(T.pine), ice = new THREE.Color(0xCAE6FF);

  /* 在枝条的局部坐标里生成三角形。深处暗，向外渐亮，薄雪只落在朝上的针叶上。 */
  function bough(angle, y, length, drop, width) {
    var cs = Math.cos(angle), sn = Math.sin(angle);
    var light = 0.62 + rand() * 0.58, snow = Math.pow(rand(), 2) * T.frost;
    // 从树顶向下传递，枝梢先于枝根。单独用一组随机数，不打乱原来的枝形。
    var wave = 0.10 + 0.23 * X.util.clamp((2.55 - y) / 4.7, 0, 1) + drift() * 0.035;
    function vertex(r, side, height, tone, frost) {
      vertices.push(cs * r - sn * side, y + height, sn * r + cs * side);
      tones.push(tone * light, frost);
    }

    var rows = Math.ceil(length * (coarse ? 3.6 : 5.5)) + 3;
    for (var j = 0; j < rows; j++) {
      var t = j / rows;
      var release = wave + 0.09 * (1 - t);
      var r = length * t, height = drop * (1 - t) * (1 - t);
      var reach = Math.min(0.32, length * (1 - t)) * (0.85 + rand() * 0.3);
      var shade = 0.08 + 0.58 * t * t;
      for (var side = -1; side <= 1; side += 2) {
        var span = side * width * (0.25 + Math.sin(t * 2.9)) * (0.65 + rand() * 0.55);
        var lift = (rand() - 0.62) * 0.25 - drop * (1 - t) / rows;
        var frost = snow * t * t * (0.18 + rand());
        // 暗面连成松枝，避免从正面看穿树冠。
        vertex(r, 0, height, shade * 0.25, 0);
        vertex(r + reach * 0.72, span, height + lift, shade, 0);
        vertex(r + reach, 0, height - 0.095, shade * 0.48, 0);
        phases.push(release - 0.015);
        var pairs = coarse ? 4 : 7;
        for (var k = 0; k < pairs; k++) {
          var f = k / pairs, x = r + reach * f * 0.72, z = span * f;
          var h = height + lift * f + (rand() - 0.5) * 0.075;
          for (var a = -1; a <= 1; a += 2) {
            var len = (0.068 + rand() * 0.115) * Math.min(1, length * 2);
            var rise = rand() * 0.14 - 0.045;
            var size = coarse ? 0.037 : 0.024;
            vertex(x, z, h - size, shade * 0.32, 0);
            vertex(x + size, z + side * size, h + size, shade, frost * 0.17);
            vertex(x + len, z + side * len * (0.52 + a * 0.72), h + rise,
              shade * (0.85 + rand() * 1.05), rise > 0 ? frost * f : 0);
            if (x + len > length * 0.55) { tips.push(phases.length); }
            phases.push(release + drift() * 0.045);
          }
        }
      }
    }
  }

  // 每三层形成一组枝裙，错开方位和长度，转动时仍能看到层次。
  for (var layer = 0; layer < 19; layer++) {
    var y = -2.06 + layer * 0.25;
    var radius = X.tree.shape.envelope(y);
    var count = Math.round(6 + 8 * radius);
    for (var i = 0; i < count; i++) {
      var angle = layer * 2.4 + (i + rand() * 0.48) * Math.PI * 2 / count;
      var len = radius * (0.96 + rand() * 0.106 - (layer % 3) * 0.10);
      bough(angle, y + (rand() - 0.5) * 0.12, len,
        Math.min(2.55 - y, 0.36 + 0.48 * radius), Math.min(0.32, len * 0.5));
    }
  }

  var geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('tone', new THREE.Float32BufferAttribute(tones, 2));
  // 三角形的末顶点是针尖。三个顶点共用同一落点和时刻，星尘也从这里出发。
  var anchors = new THREE.BufferAttribute(new Float32Array(phases.length * 12), 4);
  phases.forEach(function (phase, face) {
    var tip = face * 9 + 6;
    for (var k = 0; k < 3; k++) {
      anchors.setXYZW(face * 3 + k, vertices[tip], vertices[tip + 1], vertices[tip + 2], phase);
    }
  });
  geometry.setAttribute('aTip', anchors);
  X.tree.bindNeedles(anchors, tips);
  vertices = tones = phases = tips = null;
  var material = new THREE.ShaderMaterial({
    uniforms: { pine: { value: pine }, ice: { value: ice }, scatter: { value: 0 }, warmth: { value: 0 } },
    vertexShader: [
      'attribute vec2 tone;',
      'attribute vec4 aTip;',
      'uniform vec3 pine, ice;',
      'uniform float scatter, warmth;',
      'varying vec3 vColor;',
      'void main() {',
      '  float peel = smoothstep(aTip.w - 0.11, aTip.w, scatter);',
      '  vec3 p = mix(position, aTip.xyz, peel);',
      '  vec4 eye = modelViewMatrix * vec4(p, 1.0);',
      '  vec3 dir = normalize(mat3(modelViewMatrix) * vec3(position.x, 0.2, position.z));',
      '  float key = dot(dir, vec3(-0.62, 0.38, 0.68));',
      '  vec3 branch = pine * tone.x * (0.74 + 0.44 * key);',
      '  branch += vec3(0.047, 0.021, 0.004) * warmth * tone.x;',
      '  vec3 ember = mix(vec3(1.0, 0.52, 0.13), ice, tone.y);',
      '  vColor = mix(mix(branch, ice, tone.y), ember, peel * peel);',
      '  gl_Position = projectionMatrix * eye;',
      '}'
    ].join('\n'),
    fragmentShader: [
      'varying vec3 vColor;',
      'void main() {',
      '  gl_FragColor = vec4(vColor, 1.0);',
      '  #include <tonemapping_fragment>',
      '  #include <colorspace_fragment>',
      '}'
    ].join('\n'),
    side: THREE.DoubleSide
  });
  var branches = new THREE.Mesh(geometry, material);
  branches.raycast = function () {};
  S.spinner.add(branches);
  // 露在下摆和礼盒之间的一小段树干和金边底座。
  var trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.21, 0.87, 18),
    new THREE.MeshStandardMaterial({ color: 0x865035, roughness: 0.85 }));
  var base = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.52, 0.16, 36),
    new THREE.MeshStandardMaterial({ color: 0xB97C35, roughness: 0.35, metalness: 0.38 }));
  trunk.position.y = -2.15;
  base.position.y = -2.51;
  trunk.raycast = base.raycast = function () {};
  S.spinner.add(trunk, base);

  S.addUpdater(function () {
    var support = 1 - X.util.smooth((S.state.scatterMix - 0.20) / 0.17);
    trunk.visible = base.visible = support > 0;
    trunk.scale.set(support, 1, support);
    base.scale.setScalar(support);
    branches.visible = S.state.scatterMix < 0.5;
    material.uniforms.scatter.value = S.state.scatterMix;
    material.uniforms.warmth.value = S.state.lit / Math.max(1, S.state.total);
  });
})();
