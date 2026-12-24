/* =========================================================
   核心：全局命名空间 window.Xmas 和几个通用小工具。
   其它文件都把自己的模块挂到 Xmas 上，文件之间只通过 Xmas 互相调用。
   加载顺序见 index.html 底部的 <script> 列表。
   ========================================================= */
(function () {
  'use strict';

  var X = window.Xmas = window.Xmas || {};

  X.util = {
    lerp: function (a, b, t) { return a + (b - a) * t; },

    /* 0 ~ 1 之间的平滑过渡 */
    smooth: function (t) {
      t = Math.max(0, Math.min(1, t));
      return t * t * (3 - 2 * t);
    },

    clamp: function (v, lo, hi) { return Math.max(lo, Math.min(hi, v)); },

    pick: function (list) { return list[Math.floor(Math.random() * list.length)]; },

    /* 固定种子的随机数：每次打开页面，装饰和星星摆的位置都一样，方便对照修改 */
    rng: function (seed) {
      var a = seed >>> 0;
      return function () {
        a = (a + 0x6D2B79F5) >>> 0;
        var t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    },

    /* 画一张 canvas 贴图 */
    texture: function (w, h, draw) {
      var c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      draw(c.getContext('2d'), w, h);
      var t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      return t;
    },

    /* 把几块几何体拼成一块，每块可以带自己的颜色和位置（matrix）。
       拼完只要一个网格、一次绘制。pieces: [{ geo, color, matrix }]
       geo 自带 color 属性时用自己的颜色（见 ornaments.js 的拐杖糖）。 */
    merge: function (pieces) {
      var pos = [], nor = [], col = [], c = new THREE.Color();
      pieces.forEach(function (p) {
        var g = p.geo.index ? p.geo.toNonIndexed() : p.geo;
        if (p.matrix) { g.applyMatrix4(p.matrix); }
        var P = g.attributes.position, N = g.attributes.normal, K = g.attributes.color;
        if (p.color !== undefined) { c.set(p.color); }
        for (var i = 0; i < P.count; i++) {
          pos.push(P.getX(i), P.getY(i), P.getZ(i));
          nor.push(N.getX(i), N.getY(i), N.getZ(i));
          if (K) { col.push(K.getX(i), K.getY(i), K.getZ(i)); }
          else { col.push(c.r, c.g, c.b); }
        }
      });
      var out = new THREE.BufferGeometry();
      out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      return out;
    }
  };
})();
