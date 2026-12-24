/* =========================================================
   烟花：一小团往外飞散的光点。拆礼物时在礼物上炸开，灯全亮后在夜空里放几朵。
   改这里可以调：颜色、粒子数、炸开的速度和时长。
   ========================================================= */
(function () {
  'use strict';

  var X = window.Xmas, S = X.stage;
  var THREE = window.THREE;
  if (!S) { return; }

  var scene = S.scene;
  var list = [];
  var PALETTE = [0xFFC66B, 0xFF8A70, 0x8FE8B8, 0xFFF1CC, 0x9DB8FF];      // 改这里：烟花颜色

  /* 拆礼物时金色星火向上涌。全亮后放双色烟花，拖尾与火花共用一次绘制。 */
  function burst(world, giftScale) {
    var gift = !!giftScale, scale = giftScale || 1;
    var n = gift ? 78 : 130, tail = S.reduce ? 1 : S.state.quality ? 5 : 3;
    var pos = new Float32Array(n * tail * 3), col = new Float32Array(pos.length), vel = [];
    var c = new THREE.Color(gift ? 0xFFB744 : PALETTE[Math.floor(Math.random() * PALETTE.length)]);
    var gold = new THREE.Color(0xFFF1C2);
    for (var i = 0; i < n; i++) {
      var u = Math.random() * 2 - 1, th = Math.random() * Math.PI * 2, q = Math.sqrt(1 - u * u);
      var sp = (2.2 + Math.random() * 2.8) * scale;
      var v = new THREE.Vector3(q * Math.cos(th), u, q * Math.sin(th)).multiplyScalar(sp);
      if (gift) { v.y = Math.abs(v.y) + scale * 0.7; v.x *= 0.64; v.z *= 0.64; }
      vel.push(v);
      var hue = i % 4 === 0 ? gold : c;
      for (var j = 0; j < tail; j++) {
        var idx = (i * tail + j) * 3;
        var k = Math.pow(0.48, j) * (0.75 + Math.random() * 0.25);
        col[idx] = hue.r * k; col[idx + 1] = hue.g * k; col[idx + 2] = hue.b * k;
      }
    }
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    var mat = new THREE.PointsMaterial({
      size: gift ? scale * 0.29 : 0.36, map: S.tex.glow, vertexColors: true, transparent: true, depthWrite: false,
      blending: THREE.AdditiveBlending, sizeAttenuation: true
    });
    var pts = new THREE.Points(geo, mat);
    pts.position.copy(world);
    pts.frustumCulled = false;
    scene.add(pts);
    var fw = { pts: pts, geo: geo, mat: mat, vel: vel, tail: tail, scale: scale, life: 0, max: gift ? 1.35 : 2.0 };
    if (S.reduce) {
      move(fw, 0.34);
      window.setTimeout(function () { dispose(fw); S.redraw(); }, 1500);
    } else {
      list.push(fw);
    }
  }

  /* 按时间取样阻力和重力作用下的位置，拖尾长度不受帧率影响。 */
  function move(fw, age) {
    var arr = fw.geo.attributes.position.array;
    for (var j = 0; j < fw.tail; j++) {
      var t = Math.max(0, age - 0.028 * j);
      var d = (1 - Math.exp(-1.5 * t)) / 1.5;
      var fall = 2.2 * fw.scale * (t - d) / 1.5;
      for (var p = 0; p < fw.vel.length; p++) {
        var v = fw.vel[p], idx = (p * fw.tail + j) * 3;
        arr[idx] = v.x * d; arr[idx + 1] = v.y * d - fall; arr[idx + 2] = v.z * d;
      }
    }
    fw.geo.attributes.position.needsUpdate = true;
    fw.mat.opacity = Math.max(0, 1 - age / fw.max);
  }

  function dispose(fw) {
    scene.remove(fw.pts);
    fw.geo.dispose();
    fw.mat.dispose();
  }

  S.addUpdater(function (dt) {
    for (var f = list.length - 1; f >= 0; f--) {
      var fw = list[f];
      fw.life += dt;
      if (fw.life >= fw.max) {
        dispose(fw);
        list.splice(f, 1);
      } else {
        move(fw, fw.life);
      }
    }
  });

  X.fireworks = {
    burst: burst,
    /* 在屏幕上（-1..1）这一点放一朵 */
    at: function (nx, ny) { burst(S.skyPoint(nx, ny, 18)); S.redraw(); },
    /* 在夜空的随机位置放一朵 */
    atRandom: function () { burst(S.skyPoint(Math.random() * 1.7 - 0.85, 0.1 + Math.random() * 0.75, 16)); S.redraw(); }
  };
})();
