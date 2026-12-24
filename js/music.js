/* =========================================================
   背景音乐：播放 index.html 里 <audio id="bgm"> 指向的本地音频文件。
   浏览器不允许网页自己出声，所以先试自动播放，被拦住就等第一次点击或按键时开始。
   改这里可以调：音量、淡入淡出时长。
   ========================================================= */
(function () {
  'use strict';

  var audio = document.getElementById('bgm');
  var btn = document.getElementById('music-btn');
  if (!audio || !btn) { return; }

  var VOLUME = 0.55;        // 音量（0 ~ 1）
  var FADE_IN = 1600;       // 淡入时长（毫秒）
  var FADE_OUT = 400;       // 淡出时长（毫秒）

  var available = false;    // 音频文件能不能用
  var wanted = true;        // 想不想听（点过开关后以用户为准）
  var on = false;           // 现在是不是在放
  var fadeTimer = 0;

  function setVolume(v) {
    try { audio.volume = Math.max(0, Math.min(1, v)); } catch (err) { /* 个别手机浏览器不让脚本改音量 */ }
  }

  function setUi() {
    btn.classList.toggle('is-on', on);
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    btn.title = on ? '背景音乐：开' : '背景音乐：关';
  }

  function fadeTo(target, ms, done) {
    window.clearInterval(fadeTimer);
    var from = audio.volume, n = Math.max(1, Math.round(ms / 16)), i = 0;
    fadeTimer = window.setInterval(function () {
      i++;
      setVolume(from + (target - from) * (i / n));
      if (i >= n) {
        window.clearInterval(fadeTimer);
        if (done) { done(); }
      }
    }, 16);
  }

  function play() {
    if (!available || !wanted) { return; }
    window.clearInterval(fadeTimer);
    var p = audio.play();
    if (!p || typeof p.then !== 'function') {       // 很老的浏览器没有返回值，按已播放处理
      on = true;
      setUi();
      setVolume(VOLUME);
      return;
    }
    p.then(function () {
      on = true;
      setUi();
      fadeTo(VOLUME, FADE_IN);
    }).catch(function () {
      /* 被浏览器拦住了：等第一次点击或按键 */
    });
  }

  function pause() {
    on = false;
    setUi();
    fadeTo(0, FADE_OUT, function () { if (!on) { audio.pause(); } });
  }

  btn.addEventListener('click', function () {
    if (!available) { return; }
    if (on) { wanted = false; pause(); } else { wanted = true; play(); }
  });

  /* 循环：不用 <audio loop>，自己接住"播完"，这样服务器不支持拖动进度时也能重播 */
  audio.addEventListener('ended', function () {
    if (!wanted) { return; }
    if (audio.seekable.length) {
      audio.currentTime = 0;                       // 能拖动：直接回到开头
    } else {
      audio.load();                               // 不能拖动（比如 python 自带的预览服务）：从头重新加载
    }
    play();
  });

  /* 第一次点击或按键时开始；点的是音乐开关本身就不算，交给开关自己处理 */
  function onGesture(e) {
    if (on || !wanted || !available) { return; }
    if (e.target && e.target.closest && e.target.closest('#music-btn')) { return; }
    play();
  }
  window.addEventListener('pointerdown', onGesture, true);
  window.addEventListener('keydown', onGesture, true);

  function onReady() {
    if (available) { return; }
    available = true;
    btn.hidden = false;
    setUi();
    play();
  }
  audio.addEventListener('canplay', onReady);
  audio.addEventListener('error', function () {          // 没有音频文件：当作没有音乐
    available = false;
    btn.hidden = true;
  });
  if (audio.readyState >= 3) { onReady(); }              // 脚本加载前文件就已经就绪

  setVolume(0);                                          // 从静音淡入，不会突然吓一跳
})();
