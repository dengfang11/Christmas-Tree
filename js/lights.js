/* =========================================================
   彩灯：一串绕着树的灯，点一点树就亮一盏，全亮之后放烟花。
   星星散开时，灯和灯线一起淡出，把夜空让给飞起来的礼物。
   改这里可以调：灯泡大小、亮度、灯线颜色。
   ========================================================= */
(function () {
  'use strict';

  var X = window.Xmas, S = X.stage, U = X.util, C = X.config;
  var THREE = window.THREE;
  if (!S) { return; }

  var L = C.lights, shape = X.tree.shape;
  var group = new THREE.Group();
  S.spinner.add(group);

  /* ---------- 暖金细线和一串微光，彩灯点亮时仍能分辨每一盏 ---------- */
  var pts = [];
  for (var i = 0; i <= 220; i++) {
    var p = shape.spiral(i / 220);
    pts.push(new THREE.Vector3(Math.cos(p.ang) * p.rad, p.y, Math.sin(p.ang) * p.rad));
  }
  var wire = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 440, 0.006, 5, false),
    new THREE.MeshBasicMaterial({ color: 0xFFCA6C, transparent: true, depthWrite: false })
  );
  wire.raycast = function () {};
  group.add(wire);

  // 等弧长取样，顶部不会挤成一团光。亮芯和柔光共用一份顶点数据。
  var path = new THREE.CatmullRomCurve3(pts);
  var beads = new THREE.BufferGeometry().setFromPoints(path.getSpacedPoints(315));
  function strand(size, color) {
    var string = new THREE.Points(beads, new THREE.PointsMaterial({
      color: color, size: size, map: S.tex.glow, transparent: true,
      blending: THREE.AdditiveBlending, depthWrite: false
    }));
    string.raycast = function () {};
    group.add(string);
    return string.material;
  }
  var filament = strand(0.12, new THREE.Color(2.4, 1.37, 0.42));
  var shimmer = strand(0.44, 0xFF9F41);

  /* ---------- 灯泡 ---------- */
  var bulbs = [];
  var bulbGeo = new THREE.SphereGeometry(0.064, 18, 12);
  for (var b = 0; b < L.count; b++) {
    var s = L.count === 1 ? 0.5 : 0.03 + 0.94 * (b / (L.count - 1));
    var q = shape.spiral(s);
    var color = L.colors[b % L.colors.length];
    var mesh = new THREE.Mesh(bulbGeo, new THREE.MeshStandardMaterial({
      color: 0x6A5632, emissive: color, emissiveIntensity: 0.1, roughness: 0.3, metalness: 0.2, transparent: true
    }));
    mesh.position.set(Math.cos(q.ang) * q.rad, q.y, Math.sin(q.ang) * q.rad);
    group.add(mesh);
    var glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: S.tex.glow, color: color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0
    }));
    glow.position.copy(mesh.position);
    glow.scale.set(0.01, 0.01, 1);
    glow.raycast = function () {};
    group.add(glow);
    bulbs.push({ mesh: mesh, glow: glow, lit: false, level: 0, target: 0, flash: 0, ph: b * 1.7 });
  }
  S.state.total = bulbs.length;

  /* 灯亮得越多，暖光越强，照亮树上的装饰和礼物 */
  var starLight = new THREE.PointLight(0xFFC66B, 0, 14, 1.6);
  starLight.position.set(0, 2.9, 1.55);
  S.tree.add(starLight);

  /* ---------- 每帧 ---------- */
  S.addUpdater(function (dt) {
    var st = S.state;
    var fade = 1 - U.smooth(st.scatterMix * 3);          // 散开时淡出
    group.visible = fade > 0.01;
    wire.material.opacity = 0.53 * fade;
    filament.opacity = 0.93 * fade;
    shimmer.opacity = (0.17 + 0.025 * Math.sin(st.time * 1.6)) * fade;
    for (var i = 0; i < bulbs.length; i++) {
      var bulb = bulbs[i];
      bulb.level = S.reduce ? bulb.target : bulb.level + (bulb.target - bulb.level) * Math.min(1, dt * 6);
      bulb.flash *= Math.exp(-dt * 5.5);
      bulb.mesh.material.opacity = fade;
      bulb.mesh.material.emissiveIntensity = 0.32 + bulb.level * 1.75 + 5 * bulb.flash;
      bulb.glow.material.opacity = (bulb.level * 0.63 + bulb.flash) * fade;
      var gs = 0.04 + bulb.flash * 1.65 + bulb.level * 0.52 * (1 + 0.08 * Math.sin(st.time * 3 + bulb.ph));
      bulb.glow.scale.set(gs, gs, 1);
    }
    // 让光源跟随星核，强度按树的缩放补偿，避免手机上树顶过曝。
    starLight.position.y = 2.9 * (1 - U.smooth(st.scatterMix / 0.77));
    var power = U.lerp(st.lit / Math.max(1, st.total) * 4.5, 3, st.scatterMix);
    starLight.intensity = power * Math.pow(S.tree.scale.x, starLight.decay);
  });

  /* ---------- 点灯 ---------- */
  var local = new THREE.Vector3();

  /* 点亮离 point 最近的那盏还没亮的灯；不给 point 就按顺序点下一盏 */
  function lightNext(point) {
    var st = S.state;
    if (st.allLit) { return false; }
    var best = null, bestD = Infinity;
    if (point) {
      S.spinner.updateWorldMatrix(true, false);
      S.spinner.worldToLocal(local.copy(point));
    }
    for (var i = 0; i < bulbs.length; i++) {
      if (bulbs[i].lit) { continue; }
      var d = point ? bulbs[i].mesh.position.distanceTo(local) : i;
      if (d < bestD) { bestD = d; best = bulbs[i]; }
    }
    if (!best) { return false; }
    best.lit = true;
    best.target = 1;
    best.flash = S.reduce ? 0 : 1;
    if (st.scatter) { X.tree.pulse(); }
    st.lit++;
    if (st.lit >= st.total) {
      st.allLit = true;
      X.tree.setLit(true);
      var shots = S.reduce ? 3 : 7;
      for (var k = 0; k < shots; k++) {
        window.setTimeout(function () { X.fireworks.atRandom(); S.redraw(); }, k * 520);
      }
    }
    if (S.onChange) { S.onChange(st.allLit ? 'allLit' : 'lit'); }
    S.redraw();
    return true;
  }

  X.lights = { list: bulbs, lightNext: lightNext };
})();
