/* =========================================================
   礼物：三份礼物放在树脚；星星散开时飞到空中，慢慢转、轻轻浮动。
   捏住手指（或用鼠标 / 手指点一下）就能拆开；拆开时盒盖飞起，弹出礼物里的话。
   改这里可以调：礼物飞多高、浮动幅度、拆开时的动作。
   ========================================================= */
(function () {
  'use strict';

  var X = window.Xmas, S = X.stage, U = X.util, C = X.config;
  var THREE = window.THREE;
  if (!S) { return; }

  var list = [];
  var target = -1;                       // 被手（或鼠标）"指着"的那份礼物
  var home = new THREE.Vector3(), air = new THREE.Vector3();

  /* 只在棱边增加分段，盒面保持平整，倒角接得住高光。 */
  function parcel(w, h, d, radius) {
    var geo = new THREE.BoxGeometry(2, 2, 2, 5, 5, 5);
    var pos = geo.attributes.position, normal = geo.attributes.normal;
    var mid = new THREE.Vector3(), edge = new THREE.Vector3();
    var half = new THREE.Vector3(w / 2 - radius, h / 2 - radius, d / 2 - radius);
    for (var i = 0; i < pos.count; i++) {
      edge.fromBufferAttribute(pos, i);
      mid.set(Math.sign(edge.x), Math.sign(edge.y), Math.sign(edge.z));
      edge.addScaledVector(mid, -0.2).normalize();
      normal.setXYZ(i, edge.x, edge.y, edge.z);
      mid.multiply(half).addScaledVector(edge, radius);
      pos.setXYZ(i, mid.x, mid.y, mid.z);
    }
    return geo;
  }

  /* 丝带沿两条回环铺开，两侧金边和缎面一起随盒盖翻起。 */
  function bow(width, material) {
    var pos = [], colors = [], faces = [];
    [-1, 1].forEach(function (side) {
      var curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.03, 0), new THREE.Vector3(side * 0.15, 0.18, -0.03),
        new THREE.Vector3(side * 0.28, 0.16, 0), new THREE.Vector3(side * 0.27, 0.068, 0.04),
        new THREE.Vector3(side * 0.13, 0.025, 0.03), new THREE.Vector3(0, 0.04, 0)
      ]);
      var start = pos.length / 3;
      for (var i = 0; i <= 32; i++) {
        var t = i / 32, p = curve.getPoint(t);
        for (var j = 0; j < 5; j++) {
          var z = (j - 2) / 2;
          var spread = Math.sin(t * Math.PI);
          pos.push(p.x + side * z * 0.025 * spread, p.y + 0.016 * (1 - z * z) - 0.036 * z * spread,
            p.z + z * (0.042 + 0.044 * spread));
          var shine = j === 0 || j === 4 ? 2.3 : 0.72 + 0.48 * (1 - z * z);
          colors.push(shine, shine, shine);
          if (i && j) {
            var k = start + i * 5 + j;
            faces.push(k - 6, k - 5, k, k, k - 1, k - 6);
          }
        }
      }
    });
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(faces);
    geo.computeVertexNormals();
    var silk = material.clone();
    silk.side = THREE.DoubleSide;
    silk.vertexColors = true;
    var loops = new THREE.Mesh(geo, silk);
    var knot = new THREE.Mesh(parcel(0.12, 0.105, 0.15, 0.034), material);
    knot.position.y = 0.065;
    loops.add(knot);
    loops.scale.setScalar(width * 1.08);
    loops.rotation.y = -0.3;
    loops.position.y = 0.067;
    return loops;
  }

  var shadowTex = U.texture(128, 128, function (g) {
    var grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, 'rgba(0,0,0,0.94)');
    grad.addColorStop(0.52, 'rgba(0,0,0,0.62)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
  });

  C.gifts.forEach(function (spec, i) {
    var g = new THREE.Group();
    g.userData.kind = 'gift';
    g.userData.index = i;
    var w = spec.size[0], h = spec.size[1], d = spec.size[2];
    var boxMat = new THREE.MeshStandardMaterial({ color: spec.box, roughness: 0.6, metalness: 0.05 });
    var ribMat = new THREE.MeshPhongMaterial({ color: spec.ribbon, specular: 0xFFF2BF, shininess: 28 });
    boxMat.emissive.set(spec.box);
    boxMat.emissiveIntensity = 0.19;
    ribMat.emissive.set(spec.ribbon);
    ribMat.emissiveIntensity = 0.33;
    var box = new THREE.Mesh(parcel(w, h, d, 0.027), boxMat);
    box.position.y = h / 2;
    g.add(box);
    var r1 = new THREE.Mesh(parcel(0.105, h + 0.008, d + 0.012, 0.009), ribMat);
    r1.position.y = h / 2;
    g.add(r1);
    var r2 = new THREE.Mesh(parcel(w + 0.012, h + 0.008, 0.105, 0.009), ribMat);
    r2.position.y = h / 2;
    g.add(r2);
    var lidMat = new THREE.MeshStandardMaterial({ color: spec.box, roughness: 0.6, metalness: 0.05, transparent: true });
    lidMat.emissive.copy(boxMat.emissive);
    lidMat.emissiveIntensity = boxMat.emissiveIntensity;
    var lid = new THREE.Group();
    lid.add(new THREE.Mesh(parcel(w + 0.065, 0.14, d + 0.065, 0.019), lidMat));
    // 盒盖与缎带一起淡出，避免留下两条悬空的色带。
    var lidRibbon = ribMat.clone();
    lidRibbon.transparent = true;
    lid.add(new THREE.Mesh(parcel(0.11, 0.15, d + 0.076, 0.009), lidRibbon));
    lid.add(new THREE.Mesh(parcel(w + 0.076, 0.15, 0.11, 0.009), lidRibbon));
    lid.position.y = h + 0.07;
    var loops = bow(w, lidRibbon);
    lid.add(loops);
    g.add(lid);
    var shadow = new THREE.Mesh(new THREE.PlaneGeometry(w * 2.35, d * 2.35),
      new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = -0.008;
    shadow.renderOrder = 1;
    shadow.raycast = function () {};
    g.add(shadow);
    var inner = new THREE.Sprite(new THREE.SpriteMaterial({
      map: S.tex.glow, color: 0xFFE9B8, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0
    }));
    inner.position.y = h * 0.8;
    inner.scale.set(0.01, 0.01, 1);
    g.add(inner);
    /* 飞在空中时身边的一圈柔光；被手"指着"时更亮 */
    var halo = new THREE.Sprite(new THREE.SpriteMaterial({
      map: S.tex.glow, color: 0xFFE9B8, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0
    }));
    halo.position.y = h * 0.5;
    halo.scale.set(2.2, 2.2, 1);
    halo.raycast = function () {};
    g.add(halo);

    S.scene.add(g);
    S.addPickRoot(g);
    list.push({
      group: g, shadow: shadow, lid: lid, lidMat: lidMat, lidRibbon: lidRibbon, silk: loops.material, inner: inner, halo: halo,
      open: false, t: 0, e: 0, aim: 0, h: h, text: spec.text, index: i, spec: spec,
      anchor: new THREE.Vector3(),        // 礼物里那句话挂在它的上方
      center: new THREE.Vector3(),        // 礼物的中心
      ph: i * 2.1, spin: (i - 1) * 1.3
    });
  });

  /* ---------- 每帧：树脚和空中之间过渡 ---------- */
  S.addUpdater(function (dt) {
    var st = S.state, mix = st.scatterMix;
    var floats = st.wide ? C.giftFloat.wide : C.giftFloat.narrow;
    S.tree.updateMatrixWorld(true);
    for (var i = 0; i < list.length; i++) {
      var g = list[i], spec = g.spec;
      var t = S.reduce ? mix : U.smooth((mix - i * 0.07) / 0.86);          // 错开出发
      g.e = t;
      g.shadow.material.opacity = 0.83 * (1 - U.smooth(t * 5));
      g.shadow.visible = t < 0.2;
      home.set(spec.pos[0], spec.pos[1], spec.pos[2]).applyMatrix4(S.tree.matrixWorld);
      S.orbPoint(air, floats[i][0], floats[i][1], floats[i][2]);
      var sc = U.lerp(S.tree.scale.x, st.orbRadius * 0.34, t);
      air.y -= g.h * sc * 0.5;
      var y = U.lerp(home.y, air.y, t) + Math.sin(st.time * 0.9 + g.ph) * 0.09 * sc * t;      // 空中轻轻浮动
      g.group.position.set(U.lerp(home.x, air.x, t), y, U.lerp(home.z, air.z, t));
      // 只在散开后累计转角，沿较短的弧线回正，避免页面开久了切换时突然快转。
      if (t === 1) {
        g.spin += dt * 0.45;
        if (g.spin > Math.PI) { g.spin -= 2 * Math.PI; }
      }
      g.group.rotation.set(
        Math.cos(st.time * 0.6 + g.ph) * 0.05 * t,
        U.lerp(spec.yaw || 0, g.spin, t),
        Math.sin(st.time * 0.7 + g.ph) * 0.06 * t
      );

      g.aim += ((target === i ? 1 : 0) - g.aim) * (S.reduce ? 1 : Math.min(1, dt * 8));
      var gs = sc * (1 + 0.14 * g.aim);
      g.group.scale.setScalar(gs);

      /* 拆开：盒盖飞起、淡出，里面的光涌出来 */
      g.t = S.reduce ? (g.open ? 1 : 0) : g.t + ((g.open ? 1 : 0) - g.t) * Math.min(1, dt * 5);
      var pop = Math.sin(g.t * Math.PI);
      g.lid.position.y = g.h + 0.07 + g.t * 0.85 + 0.32 * pop;
      g.lid.rotation.z = g.t * 1.1;
      g.lid.rotation.x = g.t * 0.6;
      g.lidMat.opacity = g.lidRibbon.opacity = g.silk.opacity = 1 - g.t;
      g.lid.visible = g.t < 0.98;
      g.inner.material.opacity = g.t * 0.9;
      var is = 0.05 + g.t * 1.5 + 1.65 * pop;
      g.inner.scale.set(is, is, 1);

      g.halo.material.opacity = t * (0.14 + 0.58 * g.aim) * (g.open ? 0.5 : 1) + 0.35 * pop;
      var hs = 2.2 + 0.8 * g.aim + 0.1 * Math.sin(st.time * 2 + g.ph);
      g.halo.scale.set(hs, hs, 1);

      g.center.set(g.group.position.x, g.group.position.y + g.h * 0.5 * gs, g.group.position.z);
      g.anchor.set(g.group.position.x, g.group.position.y + (g.h + U.lerp(0.95, 0.5, t)) * gs, g.group.position.z);   // 在空中时字离礼物近一点
    }
  });

  /* ---------- 拆开 ---------- */
  function open(i) {
    var g = list[i];
    if (!g || g.open) { return false; }
    g.open = true;
    if (target === i) { target = -1; }
    X.fireworks.burst(g.center, g.group.scale.x);
    if (X.labels) {
      var item = X.labels.add(g.text, g.anchor, 'gift');
      item.index = i;
      X.labels.showFor(item, 5200);
    }
    if (S.onChange) { S.onChange('gift'); }
    S.redraw();
    return true;
  }

  function openNext() {
    for (var i = 0; i < list.length; i++) {
      if (!list[i].open) { return open(i); }
    }
    return false;
  }

  /* 屏幕上（像素）这一点点到的礼物 */
  function openAt(x, y) {
    var hit = S.pick((x / window.innerWidth) * 2 - 1, -(y / window.innerHeight) * 2 + 1);
    return !!(hit && hit.kind === 'gift' && open(hit.index));
  }

  /* 离屏幕上（像素）这一点最近的、还没拆的礼物；够远就返回 null */
  function nearest(x, y) {
    var best = null, bestD = C.gesture.aimRadius;
    for (var i = 0; i < list.length; i++) {
      var g = list[i];
      if (g.open) { continue; }
      var p = S.project(g.center);
      if (p.behind) { continue; }
      var d = Math.hypot(p.x - x, p.y - y);
      if (d < bestD) { bestD = d; best = { index: i, dist: d }; }
    }
    return best;
  }

  function setTarget(i) { target = (i === undefined || i === null) ? -1 : i; }

  X.gifts = { list: list, open: open, openNext: openNext, openAt: openAt, nearest: nearest, setTarget: setTarget };
})();
