/* ==========================================================================
   3D 钉模型（Three.js）
   --------------------------------------------------------------------------
   给零基础朋友的说明：
   1. 这个文件只负责「页面里那块 3D 舞台」，不碰其他交互（其他交互在 script.js）。
   2. 用的是本地文件 assets/vendor/three.min.js，不连 CDN，断网也能显示。
   3. 模型没有外部 3D 文件，全部是用代码「搭」出来的：
      杆身是圆柱、螺纹是沿螺旋线扫出的管子、法兰是旋转成型、钉尖是三角/三叉。
   4. 如果浏览器不支持 WebGL，会自动退回一张静态产品图，页面不会白屏。
   ========================================================================== */

(function () {
  'use strict';

  // ---------- 1. 先确认页面上有这些元素 ----------
  var box = document.getElementById('stud3d');          // 整块容器
  var stage = document.getElementById('stud3dStage');   // 放 canvas 的舞台
  var canvas = document.getElementById('stud3dCanvas'); // 画 3D 的画布
  var note = document.getElementById('stud3dNote');     // 右侧那行说明文字
  if (!box || !stage || !canvas) return;                // 没有就什么也不做

  // 系统设置里勾了「减少动态效果」时，就别自动旋转了，避免有人头晕
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // 退回静态图：给容器加一个 class，CSS 会把 canvas 藏起来、把图片显示出来
  function useFallback() {
    box.classList.add('no-3d');
  }

  // 浏览器没加载到 Three.js（比如文件缺失），直接退回静态图
  if (!window.THREE) { useFallback(); return; }

  var THREE = window.THREE;

  // ---------- 2. 创建渲染器 ----------
  var renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas: canvas,
      antialias: true,   // 抗锯齿，边缘更顺滑
      alpha: true        // 背景透明，露出 CSS 里的蓝色光晕
    });
  } catch (err) {
    useFallback();       // 显卡/驱动不支持 WebGL 时走这里
    return;
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); // 高分屏最多 2 倍，省性能
  renderer.outputEncoding = THREE.sRGBEncoding;          // 颜色更接近设计稿
  renderer.toneMapping = THREE.ACESFilmicToneMapping;    // 影视级色调映射，金属不会死白
  renderer.toneMappingExposure = 1.02;

  // ---------- 3. 场景与相机 ----------
  var scene = new THREE.Scene();

  var camera = new THREE.PerspectiveCamera(34, 4 / 3, 0.1, 100);
  camera.position.set(0, 0.5, 5.4);
  camera.lookAt(0, -0.03, 0);

  // ---------- 4. 用一张「渐变图」冒充环境光反射 ----------
  // 金属材质如果没有环境反射会发黑，这里用 canvas 画一张渐变当环境贴图，不依赖任何图片文件
  function makeEnvTexture() {
    var c = document.createElement('canvas');
    c.width = 1024;
    c.height = 512;
    var g = c.getContext('2d');

    // 上亮下暗的竖向渐变，相当于「上面是天光，下面是地面」
    var grad = g.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0.00, '#dcecff');
    grad.addColorStop(0.30, '#7ba3bb');
    grad.addColorStop(0.47, '#12222d');
    grad.addColorStop(0.53, '#0a141c');
    grad.addColorStop(1.00, '#02070a');
    g.fillStyle = grad;
    g.fillRect(0, 0, 1024, 512);

    // 一条冷白高光带 + 一条暖橙高光带，让不锈钢表面有层次
    g.fillStyle = 'rgba(255,255,255,0.95)';
    g.fillRect(0, 30, 1024, 26);
    g.fillStyle = 'rgba(255,120,60,0.65)';
    g.fillRect(0, 150, 1024, 14);

    // 中间加一团柔光
    var radial = g.createRadialGradient(512, 96, 8, 512, 96, 250);
    radial.addColorStop(0, 'rgba(255,255,255,0.95)');
    radial.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = radial;
    g.fillRect(0, 0, 1024, 512);

    var tex = new THREE.CanvasTexture(c);
    tex.mapping = THREE.EquirectangularReflectionMapping; // 当成「全景环境」来反射
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  scene.environment = makeEnvTexture();

  // ---------- 5. 灯光 ----------
  scene.add(new THREE.HemisphereLight(0xbfe4ff, 0x0a1620, 0.35));

  var keyLight = new THREE.DirectionalLight(0xdff0ff, 1.15);
  keyLight.position.set(3.2, 4.6, 3.6);
  scene.add(keyLight);

  var rimLight = new THREE.DirectionalLight(0xff8a55, 1.0);
  rimLight.position.set(-4.2, 1.6, -2.8);
  scene.add(rimLight);

  var fillLight = new THREE.PointLight(0x7fd3f0, 3.4, 12);
  fillLight.position.set(-1.6, -2.2, 3.2);
  scene.add(fillLight);

  // 钉尖前面补一盏小灯，不然朝下的尖会黑成一团
  var tipFill = new THREE.PointLight(0xe6f4ff, 6.5, 9);
  tipFill.position.set(0.3, -1.9, 2.9);
  scene.add(tipFill);

  // ---------- 6. 材质 ----------
  // 304 不锈钢：metalness=1 表示纯金属，roughness 越小越亮
  var steelMat = new THREE.MeshStandardMaterial({
    color: 0x9fb1bf,
    metalness: 1.0,
    roughness: 0.22,
    envMapIntensity: 1.35
  });

  // 驱动头稍微哑一点，避免和杆身糊成一片
  var headMat = new THREE.MeshStandardMaterial({
    color: 0x8fa0ad,
    metalness: 1.0,
    roughness: 0.4,
    envMapIntensity: 1.15
  });

  // ---------- 7. 搭模型 ----------
  var stud = new THREE.Group();   // 整个钉，拖拽/自动旋转都转这个组
  scene.add(stud);

  // 7.1 杆身：上粗下细的圆柱
  var shank = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.265, 1.55, 28), steelMat);
  shank.position.y = 0.02;
  stud.add(shank);

  // 7.2 螺纹：沿一条螺旋线扫出一根细管
  //     螺旋半径特意做得和杆身差不多，让管体一半埋进杆里，
  //     露出来的部分才像「凸起的螺纹」，而不是一串独立的圆环
  var helixPoints = [];
  var turns = 9;        // 圈数
  var segments = 340;   // 采样点，越多越顺滑
  var helixRadius = 0.30;
  for (var i = 0; i <= segments; i++) {
    var t = i / segments;
    var angle = t * turns * Math.PI * 2;
    var y = 0.72 - t * 1.42;   // 从上往下走
    helixPoints.push(new THREE.Vector3(Math.cos(angle) * helixRadius, y, Math.sin(angle) * helixRadius));
  }
  var threadCurve = new THREE.CatmullRomCurve3(helixPoints);
  var thread = new THREE.Mesh(new THREE.TubeGeometry(threadCurve, 560, 0.085, 10, false), steelMat);
  stud.add(thread);

  // 7.3 法兰盘：用「旋转成型」画一条带倒角的截面，比直接叠圆柱更真实
  var flangeProfile = [
    new THREE.Vector2(0.30, 0.00),
    new THREE.Vector2(0.64, 0.00),
    new THREE.Vector2(0.665, 0.035),
    new THREE.Vector2(0.665, 0.115),
    new THREE.Vector2(0.62, 0.155),
    new THREE.Vector2(0.30, 0.155)
  ];
  var flange = new THREE.Mesh(new THREE.LatheGeometry(flangeProfile, 56), steelMat);
  flange.position.y = 0.735;
  stud.add(flange);

  // 7.4 驱动头：六角柱
  var head = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.30, 0.30, 6), headMat);
  head.position.y = 1.045;
  stud.add(head);

  // 7.5 六角孔：一个深色小圆筒，营造「内六角」的凹陷感
  var socket = new THREE.Mesh(
    new THREE.CylinderGeometry(0.145, 0.145, 0.10, 6, 1, true),
    new THREE.MeshStandardMaterial({
      color: 0x1b2a36,
      metalness: 0.7,
      roughness: 0.85,
      side: THREE.DoubleSide
    })
  );
  socket.position.y = 1.16;
  stud.add(socket);

  // 7.6 钉尖底座：连接杆身和防滑面
  var tipBase = new THREE.Mesh(new THREE.CylinderGeometry(0.40, 0.31, 0.16, 28), steelMat);
  tipBase.position.y = -0.755;
  stud.add(tipBase);

  // ---------- 8. 两种防滑面 ----------
  // 三角面：三棱锥（radialSegments = 3）
  var triangleGroup = new THREE.Group();
  var triCone = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.04, 0.60, 3), steelMat);
  triCone.rotation.y = Math.PI / 2;   // 转一下，让一个平面朝外，看着更「三角」
  triCone.position.y = -0.30;
  triangleGroup.add(triCone);

  // 三叉面：三个尖锥，120° 分布，再加一圈连接盘
  var tridentGroup = new THREE.Group();
  var tridentPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.40, 0.33, 0.10, 24), steelMat);
  tridentPlate.position.y = -0.05;
  tridentGroup.add(tridentPlate);

  for (var k = 0; k < 3; k++) {
    var a = (k / 3) * Math.PI * 2 - Math.PI / 2;
    var spike = new THREE.Mesh(new THREE.ConeGeometry(0.145, 0.52, 16), steelMat);
    spike.rotation.x = Math.PI;             // 圆锥默认尖朝上，翻过来尖朝下
    spike.position.set(Math.cos(a) * 0.19, -0.32, Math.sin(a) * 0.19);
    tridentGroup.add(spike);
  }

  // 两个防滑面放在同一个位置，只显示其中一个
  triangleGroup.position.y = -0.84;
  tridentGroup.position.y = -0.84;
  tridentGroup.visible = false;
  stud.add(triangleGroup);
  stud.add(tridentGroup);

  // 让模型整体稍微倾斜，看起来更有产品图的感觉
  stud.rotation.z = -0.06;

  // ---------- 9. 地面柔光（一个半透明圆盘，像产品图里的投影）----------
  function makeShadowTexture() {
    var c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    var g = c.getContext('2d');
    var radial = g.createRadialGradient(128, 128, 6, 128, 128, 126);
    radial.addColorStop(0, 'rgba(0,0,0,0.55)');
    radial.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = radial;
    g.fillRect(0, 0, 256, 256);
    return new THREE.CanvasTexture(c);
  }

  var shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4, 3.4),
    new THREE.MeshBasicMaterial({
      map: makeShadowTexture(),
      transparent: true,
      opacity: 0.55,
      depthWrite: false
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -1.42;
  scene.add(shadow);

  // ---------- 10. 防滑面切换 ----------
  var faceNoteText = {
    triangle: 'Pavements, commutes, packed snow. Three flat edges spread the bite.',
    trident: 'Sheet ice, frozen rock, steeper trails. Three sharp points dig in.'
  };

  var activeFace = 'triangle';
  var activeGroup = triangleGroup;
  var pendingFace = null;   // 正在切换的目标
  var fade = 1;             // 切换动画的进度：1 = 完整显示

  function applyFace(name) {
    activeFace = name;

    // 每次都用最新的按钮列表，避免缓存到旧节点
    var buttons = document.querySelectorAll('.face-btn');
    for (var b = 0; b < buttons.length; b++) {
      var btn = buttons[b];
      var on = btn.getAttribute('data-face') === name;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    }

    // 同步下方的说明文字
    if (note) note.textContent = faceNoteText[name] || '';
  }

  // 真正把模型换成某一种防滑面（不做动画，立刻生效并立刻重绘一帧）
  function commitFace(name) {
    triangleGroup.visible = name === 'triangle';
    tridentGroup.visible = name === 'trident';
    activeGroup = name === 'triangle' ? triangleGroup : tridentGroup;
    activeGroup.scale.setScalar(1);
    box.setAttribute('data-model-face', name);   // 记下当前 3D 显示的是哪一面
    renderer.render(scene, camera);
  }

  function requestFace(name) {
    if (name === activeFace && !pendingFace) return;
    pendingFace = name;

    // 按钮高亮和说明文字立刻更新，不用等 3D 换模型的动画
    applyFace(name);

    // 场景在屏幕外（或标签页不可见）时渲染循环是暂停的，
    // 这时直接切换几何体，保证点击一定会生效；可见时交给循环做缩放动画
    if (!running || document.hidden) {
      commitFace(name);
      pendingFace = null;
      fade = 1;
    }
  }

  var allButtons = document.querySelectorAll('.face-btn');
  for (var bi = 0; bi < allButtons.length; bi++) {
    allButtons[bi].addEventListener('click', function () {
      requestFace(this.getAttribute('data-face'));
    });
  }

  // ---------- 11. 拖拽旋转 ----------
  var dragging = false;
  var lastX = 0;
  var lastY = 0;
  var spinVelocity = 0;        // 松手后残留的惯性
  var tiltTarget = 0;          // 上下拽时的轻微俯仰
  var tilt = 0;

  stage.addEventListener('pointerdown', function (e) {
    dragging = true;
    lastX = e.clientX;
    lastY = e.clientY;
    stage.classList.add('is-dragging');
    if (stage.setPointerCapture) stage.setPointerCapture(e.pointerId);
  });

  stage.addEventListener('pointermove', function (e) {
    if (!dragging) return;
    var dx = e.clientX - lastX;
    var dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;

    stud.rotation.y += dx * 0.012;
    spinVelocity = dx * 0.012;
    tiltTarget = Math.max(-0.45, Math.min(0.45, tiltTarget + dy * 0.004));
  });

  function endDrag() {
    dragging = false;
    stage.classList.remove('is-dragging');
  }
  stage.addEventListener('pointerup', endDrag);
  stage.addEventListener('pointercancel', endDrag);
  stage.addEventListener('pointerleave', function () { if (dragging) endDrag(); });

  // ---------- 12. 尺寸自适应 ----------
  function resize() {
    var w = stage.clientWidth;
    var h = stage.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  resize();

  if (window.ResizeObserver) {
    new ResizeObserver(resize).observe(stage);
  } else {
    window.addEventListener('resize', resize);
  }

  // ---------- 13. 只在看得到的时候才渲染（省电、省 CPU）----------
  var running = true;
  if (window.IntersectionObserver) {
    new IntersectionObserver(function (entries) {
      running = entries[0].isIntersecting;
      if (running && !rafId) rafId = requestAnimationFrame(tick);
    }, { threshold: 0.05 }).observe(stage);
  }

  // ---------- 14. 主循环 ----------
  var prevTime = performance.now();
  var rafId = null;

  function tick(now) {
    rafId = requestAnimationFrame(tick);
    if (!running || document.hidden) { prevTime = now; return; }

    var dt = Math.min(0.05, (now - prevTime) / 1000);  // 限制最大步长，切后台回来不会「跳帧」
    prevTime = now;

    // 自动旋转：拖拽时不转，用户操作优先
    if (!dragging) {
      if (!reduceMotion) stud.rotation.y += 0.22 * dt;
      spinVelocity *= 0.94;                 // 惯性慢慢衰减
      stud.rotation.y += spinVelocity;
    }

    // 轻微的上下浮动，让画面活一点
    if (!reduceMotion) {
      stud.position.y = Math.sin(now * 0.0009) * 0.035;
    }

    // 俯仰平滑跟随
    tilt += (tiltTarget - tilt) * 0.08;
    stud.rotation.x = tilt;

    // 防滑面切换：旧的缩小 → 换人 → 新的放大
    if (pendingFace) {
      fade -= dt * 6.5;
      if (fade <= 0.12) {
        commitFace(pendingFace);
        pendingFace = null;
        fade = 0.12;
      } else {
        activeGroup.scale.setScalar(Math.max(0.12, fade));
      }
    } else if (fade < 1) {
      fade = Math.min(1, fade + dt * 5.5);
      activeGroup.scale.setScalar(fade);
    }

    renderer.render(scene, camera);
  }

  applyFace('triangle');
  box.setAttribute('data-model-face', 'triangle');
  rafId = requestAnimationFrame(tick);
})();
