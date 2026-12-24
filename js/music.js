/* =========================================================
   背景音乐：播放 index.html 里 <audio id="bgm"> 指向的本地音频文件。
   点击开场即播放，不等待动画结束或音频加载完成。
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

  var wanted = false;       // 进入贺卡前保持安静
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
    if (!wanted || audio.error) { return; }
    var p = audio.play();
    if (p && p.catch) {
      p.catch(function () {
        // 自动播放被拦截时保持关闭图标，下一次有效交互会再试。
        if (audio.paused) { setOn(false); }
      });
    }
  }

  function setOn(value) {
    if (on === value) { return; }
    on = value;
    setUi();
    if (on) { fadeTo(VOLUME, FADE_IN); }
  }

  // 原生自动播放和脚本播放都以实际播放事件为准。
  audio.addEventListener('playing', function () {
    if (wanted) { setOn(true); }
  });
  audio.addEventListener('pause', function () {
    if (audio.paused) { setOn(false); }
  });

  btn.addEventListener('click', function () {
    if (on || (wanted && !audio.paused)) {
      wanted = false;
      setOn(false);
      fadeTo(0, FADE_OUT, function () { if (!wanted) { audio.pause(); } });
    } else {
      wanted = true;
      // 淡出还没结束时重新开启，不会再次触发 playing。
      if (!audio.paused) { setOn(true); } else { play(); }
    }
  });

  // 优先原生循环。不能跳回开头的音频流在结束时重新加载。
  audio.addEventListener('canplay', function () {
    audio.loop = audio.seekable.length > 0 && audio.seekable.start(0) === 0;
  });
  audio.addEventListener('ended', function () {
    if (!wanted) { return; }
    if (audio.loop) { audio.currentTime = 0; } else { audio.load(); }
    play();
  });

  var enter = document.getElementById('enter-card');
  if (enter) {
    enter.addEventListener('click', function () {
      wanted = true;
      play();
    }, { once: true });
  }

  function onGesture(e) {
    if (!wanted || !audio.paused || btn.contains(e.target)) { return; }
    play();
  }
  // 触屏的有效交互可能在手指抬起时才生效。
  ['pointerdown', 'touchend', 'click', 'keydown'].forEach(function (type) {
    window.addEventListener(type, onGesture, { capture: true, passive: true });
  });
  audio.addEventListener('error', function () {
    window.clearInterval(fadeTimer);
    setOn(false);
    btn.hidden = true;
  });

  if (!audio.error) {
    btn.hidden = false;
    setVolume(0.01);
    setUi();
    if (!enter) { wanted = true; play(); }
  }
})();
