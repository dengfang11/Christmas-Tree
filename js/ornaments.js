/* =========================================================
   树上的装饰：拐杖糖、圣诞帽、铃铛、花环、小礼物盒、彩球。
   每件装饰是拼好的一块网格（颜色直接写在顶点上），位置用固定种子算出来，每次打开都一样。
   星星散开时，装饰跟着飞到空中翻滚；聚合时回到树上原来的位置。
   改这里可以调：装饰的造型、颜色、大小、摆法。
   ========================================================= */
(function () {
  'use strict';

  var X = window.Xmas, S = X.stage, U = X.util, C = X.config;
  var THREE = window.THREE;
  if (!S) { return; }

  var shape = X.tree.shape;
  var c = new THREE.Color();

  /* 一块零件的位置和朝向 */
  function at(x, y, z, rx, ry, rz) {
    return new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx || 0, ry || 0, rz || 0)),
      new THREE.Vector3(1, 1, 1)
    );
  }

  /* ---------- 各种装饰的造型（都挂在自己的中心点上） ---------- */

  /* 拐杖糖：直的一段加一个钩子，红白条纹 */
  function candyCane() {
    var straight = 0.34, hook = 0.075, pts = [], i;
    for (i = 0; i <= 5; i++) { pts.push(new THREE.Vector3(0, -0.2 + straight * i / 5, 0)); }
    for (i = 1; i <= 10; i++) {
      var a = Math.PI * i / 10;
      pts.push(new THREE.Vector3(hook - hook * Math.cos(a), 0.14 + hook * Math.sin(a), 0));
    }
    pts.push(new THREE.Vector3(hook * 2, 0.09, 0));
    var tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 56, 0.034, 8, false).toNonIndexed();
    var uv = tube.attributes.uv, n = tube.attributes.position.count, col = new Float32Array(n * 3);
    for (var f = 0; f < n; f += 3) {                  // 每个三角面一个颜色，条纹的边才是齐的
      var u = (uv.getX(f) + uv.getX(f + 1) + uv.getX(f + 2)) / 3;
      c.set(Math.floor(u * 10) % 2 ? 0xFFFFFF : 0xD8342A);
      for (var k = 0; k < 3; k++) {
        col[(f + k) * 3] = c.r;
        col[(f + k) * 3 + 1] = c.g;
        col[(f + k) * 3 + 2] = c.b;
      }
    }
    tube.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return U.merge([
      { geo: tube },
      { geo: new THREE.SphereGeometry(0.034, 8, 6), color: 0xFFFFFF, matrix: at(0, -0.2, 0) },
      { geo: new THREE.SphereGeometry(0.034, 8, 6), color: 0xFFFFFF, matrix: at(hook * 2, 0.09, 0) }
    ]);
  }

  /* 一根歪向一边的圆锥：圣诞帽的帽身 */
  function bentCone(r, h, bend) {
    var curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -h / 2, 0),
      new THREE.Vector3(bend * 0.08, -h * 0.12, 0),
      new THREE.Vector3(bend * 0.4, h * 0.2, 0),
      new THREE.Vector3(bend, h * 0.48, 0)
    ]);
    var ts = 12, rs = 14;
    var tube = new THREE.TubeGeometry(curve, ts, r, rs, false);
    var P = tube.attributes.position, N = tube.attributes.normal;
    var ctr = new THREE.Vector3(), v = new THREE.Vector3();
    for (var i = 0; i <= ts; i++) {
      var u = i / ts;
      curve.getPointAt(u, ctr);
      var k = 0.07 + 0.93 * Math.pow(1 - u, 0.9);            // 越往上越细
      for (var j = 0; j <= rs; j++) {
        var idx = i * (rs + 1) + j;
        v.fromBufferAttribute(P, idx).sub(ctr).multiplyScalar(k).add(ctr);
        P.setXYZ(idx, v.x, v.y, v.z);
        v.fromBufferAttribute(N, idx);
        v.y += 0.5 * (1 - u);                                 // 侧面是斜的，法线往上方偏一点
        v.normalize();
        N.setXYZ(idx, v.x, v.y, v.z);
      }
    }
    return { geo: tube, tip: curve.getPointAt(1) };
  }

  /* 圣诞帽：红色帽身、白色帽檐、白色绒球 */
  function santaHat() {
    var h = 0.3, r = 0.125, cone = bentCone(r, h, 0.17);
    return U.merge([
      { geo: cone.geo, color: 0xC8322B },
      { geo: new THREE.TorusGeometry(r, 0.045, 8, 18), color: 0xFFFFFF, matrix: at(0, -h / 2 + 0.01, 0, Math.PI / 2, 0, 0) },
      { geo: new THREE.SphereGeometry(0.05, 10, 8), color: 0xFFFFFF, matrix: at(cone.tip.x, cone.tip.y, cone.tip.z) }
    ]);
  }

  /* 铃铛：车削出来的钟形，轮廓点自下而上 */
  function bell() {
    var prof = [[0.16, -0.035], [0.155, -0.02], [0.13, 0.005], [0.105, 0.05], [0.09, 0.11], [0.07, 0.165], [0.035, 0.195], [0.001, 0.2]]
      .map(function (p) { return new THREE.Vector2(p[0], p[1]); });
    return U.merge([
      { geo: new THREE.LatheGeometry(prof, 18), color: 0xE8B84A },
      { geo: new THREE.SphereGeometry(0.032, 10, 8), color: 0xB8862B, matrix: at(0, -0.035, 0) },          // 铃舌
      { geo: new THREE.TorusGeometry(0.03, 0.01, 6, 12), color: 0xB8862B, matrix: at(0, 0.215, 0) }         // 挂环
    ]);
  }

  /* 花环：绿色圆环、红色蝴蝶结、几颗小球 */
  function wreath() {
    var ball = function (x, y, z, color) {
      return { geo: new THREE.SphereGeometry(0.026, 8, 6), color: color, matrix: at(x, y, z) };
    };
    return U.merge([
      { geo: new THREE.TorusGeometry(0.15, 0.05, 8, 20), color: 0x2E7D4F },
      { geo: new THREE.ConeGeometry(0.05, 0.1, 8), color: 0xD8342A, matrix: at(-0.05, -0.15, 0.05, 0, 0, -Math.PI / 2) },
      { geo: new THREE.ConeGeometry(0.05, 0.1, 8), color: 0xD8342A, matrix: at(0.05, -0.15, 0.05, 0, 0, Math.PI / 2) },
      { geo: new THREE.SphereGeometry(0.028, 8, 6), color: 0xD8342A, matrix: at(0, -0.15, 0.055) },
      ball(0.15, 0, 0.045, 0xF5C869),
      ball(-0.106, 0.106, 0.045, 0xD8342A),
      ball(0.106, 0.106, 0.045, 0xF5C869)
    ]);
  }

  /* 小礼物盒 */
  function miniGift(box, ribbon) {
    return U.merge([
      { geo: new THREE.BoxGeometry(0.2, 0.15, 0.2), color: box },
      { geo: new THREE.BoxGeometry(0.21, 0.05, 0.21), color: box, matrix: at(0, 0.085, 0) },
      { geo: new THREE.BoxGeometry(0.045, 0.165, 0.215), color: ribbon, matrix: at(0, 0.005, 0) },
      { geo: new THREE.BoxGeometry(0.215, 0.165, 0.045), color: ribbon, matrix: at(0, 0.005, 0) },
      { geo: new THREE.SphereGeometry(0.03, 8, 6), color: ribbon, matrix: at(0, 0.13, 0) }
    ]);
  }

  /* 彩球 */
  function bauble(color) {
    return U.merge([
      { geo: new THREE.SphereGeometry(0.105, 24, 16), color: color },
      { geo: new THREE.CylinderGeometry(0.027, 0.034, 0.032, 12), color: 0xFFCC60, matrix: at(0, 0.11, 0) },
      { geo: new THREE.TorusGeometry(0.023, 0.006, 5, 12), color: 0xFFDA83, matrix: at(0, 0.14, 0) }
    ]);
  }

  var GIFT_PAIRS = [[0xB8362A, 0xF5C869], [0xE0A84A, 0x1E6B4B], [0x1E6B4B, 0xC4402E], [0x2F5FA8, 0xF4EBDD]];   // 改这里：礼盒 / 丝带颜色
  var BAUBLES = [0xE71933, 0xFFB93D, 0xAF102C, 0xF6D796, 0xF8EEDC];                                                      // 改这里：彩球颜色

  function oneOf(rand, list) { return list[Math.floor(rand() * list.length)]; }

  /* 改这里：每种装饰的大小范围 */
  var SPEC = {
    candy: { make: candyCane, glossy: true, scale: [1.05, 1.3] },
    hat: { make: santaHat, glossy: false, scale: [1.1, 1.35] },
    bell: { make: bell, glossy: true, scale: [1.3, 1.6] },
    wreath: { make: wreath, glossy: false, scale: [1.0, 1.2] },
    gift: { make: function (rand) { var p = oneOf(rand, GIFT_PAIRS); return miniGift(p[0], p[1]); }, glossy: false, scale: [1.2, 1.5] },
    bauble: { make: function (rand) { return bauble(oneOf(rand, BAUBLES)); }, glossy: true, scale: [1.0, 1.4] }
  };

  /* 两种材质：哑光和亮面。装饰不参与点击检测 */
  var matte = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.05, side: THREE.DoubleSide });
  var glossy = new THREE.MeshPhongMaterial({
    vertexColors: true, color: new THREE.Color(1.8, 1.6, 1.4), specular: 0xFFF5D4, shininess: 42, side: THREE.DoubleSide
  });

  /* ---------- 摆到树上：固定种子，互相隔开 ---------- */
  var rand = U.rng(1226);
  var kinds = [];
  Object.keys(C.ornaments).forEach(function (k) {
    for (var i = 0; i < C.ornaments[k]; i++) { kinds.push(k); }
  });
  for (var i = kinds.length - 1; i > 0; i--) {              // 打乱，免得同一种扎堆
    var j = Math.floor(rand() * (i + 1)), t = kinds[i];
    kinds[i] = kinds[j];
    kinds[j] = t;
  }

  var list = [];
  kinds.forEach(function (kind, n) {
    var spec = SPEC[kind];
    if (!spec) { return; }
    var best = null, bestD = -1;
    for (var k = 0; k < 60; k++) {
      var y = -1.8 + 3.65 * (1 - Math.sqrt(rand()));        // 下面宽，多放一些
      var ang = n * 2.39996 + k * 0.9 + rand() * 0.6;        // 黄金角：前后左右都能看到
      var rad = shape.envelope(y) + 0.018;
      var x = Math.cos(ang) * rad, z = Math.sin(ang) * rad;
      var d = Infinity;
      for (var q = 0; q < list.length; q++) {
        d = Math.min(d, Math.hypot(list[q].home.x - x, list[q].home.y - y, list[q].home.z - z));
      }
      if (d > bestD) { bestD = d; best = { x: x, y: y, z: z, ang: ang }; }
      if (d > 0.7) { break; }
    }
    var mesh = new THREE.Mesh(spec.make(rand), spec.glossy ? glossy : matte);
    mesh.raycast = function () {};
    S.scene.add(mesh);                                   // 放在场景里：位置每帧按世界坐标算（见下面）
    list.push({
      mesh: mesh, kind: kind,
      home: new THREE.Vector3(best.x, best.y, best.z),       // 树上（会转的那一层）的位置
      air: new THREE.Vector3(),                              // 散开后空中的位置（布局时算）
      rx: (rand() - 0.5) * 0.3, ry: Math.PI / 2 - best.ang, rz: (rand() - 0.5) * 0.5,   // 正面朝外
      tx: (rand() - 0.5) * 2.4, ty: rand() * 6.283, tz: (rand() - 0.5) * 1.6,           // 飞到空中时翻到的角度
      sx: (rand() - 0.5) * 0.5, sy: (rand() - 0.5) * 0.9, sz: (rand() - 0.5) * 0.4,     // 在空中慢慢转的速度
      at: 0,                                                 // 在空中已经待了多久
      delay: rand() * 0.38,                                  // 出发先后
      ph: rand(),
      scale: spec.scale[0] + rand() * (spec.scale[1] - spec.scale[0])
    });
  });

  /* ---------- 散开后空中的位置：避开飞起来的礼物，也互相避开 ---------- */
  function placeAir() {
    var r = U.rng(1227);
    var taken = (S.state.wide ? C.giftFloat.wide : C.giftFloat.narrow).slice();
    list.forEach(function (o) {
      var best, bestD = -1;
      for (var k = 0; k < 40; k++) {
        var a = r() * 2 * Math.PI, radius = 0.31 + 0.66 * Math.sqrt(r());
        var x = Math.cos(a) * radius, y = Math.sin(a) * radius;
        var d = Infinity;
        for (var q = 0; q < taken.length; q++) {
          var gap = Math.hypot(taken[q][0] - x, taken[q][1] - y);
          d = Math.min(d, gap - (q < C.gifts.length ? 0.19 : 0));
        }
        if (d > bestD) { bestD = d; best = [x, y]; }
        if (d > 0.22) { break; }
      }
      var z = Math.sqrt(Math.max(0, 1 - best[0] * best[0] - best[1] * best[1]));
      o.air.set(best[0], best[1], (r() - 0.6) * z * 0.86);
      taken.push(best);
    });
  }
  S.addLayoutHook(placeAir);

  /* ---------- 每帧：在树上和空中之间过渡 ---------- */
  var onTree = new THREE.Vector3(), air = new THREE.Vector3(), center = new THREE.Vector3();
  var qSpin = new THREE.Quaternion(), qTree = new THREE.Quaternion(), qAir = new THREE.Quaternion(), eul = new THREE.Euler();
  S.addUpdater(function (dt) {
    var st = S.state, mix = st.scatterMix;
    S.tree.updateMatrixWorld(true);
    S.tree.getWorldPosition(center);
    S.spinner.getWorldQuaternion(qSpin);
    for (var i = 0; i < list.length; i++) {
      var o = list[i];
      var t = U.smooth((mix - o.delay) / 0.62);
      var fly = Math.sin(t * Math.PI);
      onTree.copy(o.home).applyMatrix4(S.spinner.matrixWorld);
      var bob = 0.022 * Math.sin(o.at * 1.2 + o.ph * 6.28);
      S.orbPoint(air, o.air.x, o.air.y + bob, o.air.z);
      var a = fly * (o.ph - 0.5) * 2.2, cs = Math.cos(a), sn = Math.sin(a);     // 途中绕着树转半圈
      var ax = air.x - center.x, az = air.z - center.z;
      air.x = center.x + cs * ax + sn * az;
      air.z = center.z + cs * az - sn * ax;
      o.mesh.position.set(
        U.lerp(onTree.x, air.x, t),
        U.lerp(onTree.y, air.y, t) + fly * 0.35 * st.poseHero[3],
        U.lerp(onTree.z, air.z, t)
      );
      o.at += dt * t;
      qTree.setFromEuler(eul.set(o.rx, o.ry, o.rz)).premultiply(qSpin);          // 在树上：跟着树一起转
      qAir.setFromEuler(eul.set(o.rx + t * o.tx + o.at * o.sx, o.ry + t * o.ty + o.at * o.sy, o.rz + t * o.tz + o.at * o.sz));
      o.mesh.quaternion.copy(qTree).slerp(qAir, t);                               // 飞到空中：翻到自己的角度
      var size = o.kind === 'bauble' ? 0.86 : 0.57;
      o.mesh.scale.setScalar(o.scale * U.lerp(S.tree.scale.x * size, st.orbRadius * 0.145, t));
    }
  });

  X.ornaments = { list: list };
})();
