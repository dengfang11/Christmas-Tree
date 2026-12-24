/* =========================================================
   愿望星：在落款处写一句愿望，就有一颗星挂到夜空里；点一下它，那句话会再显示出来。
   改这里可以调：愿望星的大小、颜色、挂在哪一片夜空。
   ========================================================= */
(function () {
  'use strict';

  var X = window.Xmas, S = X.stage;
  var THREE = window.THREE;
  if (!S) { return; }

  var camera = S.camera, state = S.state;
  var list = [];

  /* 挂在屏幕上方那一带夜空里，避开月亮，也尽量不和已有的愿望星叠在一起 */
  function randomWishPoint() {
    var halfW = state.wide ? 0.86 : 0.5;
    var moon = X.sky.moon.position;
    var moonX = moon.x / (S.halfHAt(S.MOON_Z) * camera.aspect);
    var moonY = (moon.y - S.centerYAt(S.MOON_Z)) / S.halfHAt(S.MOON_Z);
    var best = null, bestD = -1;
    for (var k = 0; k < 14; k++) {
      var nx = (Math.random() * 2 - 1) * halfW;
      var ny = (state.wide ? 0.66 : 0.68) + Math.random() * (state.wide ? 0.16 : 0.14);
      var d = Math.hypot((moonX - nx) * camera.aspect, moonY - ny);
      for (var i = 0; i < list.length; i++) {
        var q = list[i].ndc;
        d = Math.min(d, Math.hypot((q.x - nx) * camera.aspect, q.y - ny));
      }
      if (d > bestD) { bestD = d; best = { x: nx, y: ny }; }
    }
    return { point: S.skyPoint(best.x, best.y, 26), ndc: best };
  }

  function add() {
    var spot = randomWishPoint();
    var sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: S.tex.flare, color: 0xFFE2A6, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
    }));
    sprite.position.copy(spot.point);
    var base = 1.7;                                    // 改这里：愿望星的大小
    sprite.scale.set(base, base, 1);
    sprite.userData.kind = 'wish';
    sprite.userData.index = list.length;
    S.scene.add(sprite);
    S.addPickRoot(sprite);
    var ws = { sprite: sprite, anchor: spot.point, ndc: spot.ndc, base: base, ph: Math.random() * 6.283, text: '' };
    list.push(ws);
    S.redraw();
    return ws;
  }

  S.addUpdater(function () {
    for (var i = 0; i < list.length; i++) {
      var ws = list[i];
      var sc = ws.base * (1 + 0.12 * Math.sin(state.time * 2.4 + ws.ph));
      ws.sprite.scale.set(sc, sc, 1);
    }
  });

  X.wishes = { list: list, add: add };
})();
