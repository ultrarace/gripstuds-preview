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
  camera.position.set(0, 0.78, 4.85);
  camera.lookAt(0, -0.04, 0);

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

  var keyLight = new THREE.DirectionalLight(0xdff0ff, 0.85);
  keyLight.position.set(3.2, 4.6, 3.6);
  scene.add(keyLight);

  var rimLight = new THREE.DirectionalLight(0xff8a55, 1.0);
  rimLight.position.set(-4.2, 1.6, -2.8);
  scene.add(rimLight);

  var fillLight = new THREE.PointLight(0x7fd3f0, 2.6, 12);
  fillLight.position.set(-1.6, -2.2, 3.2);
  scene.add(fillLight);

  // 钉尖前面补一盏小灯，不然朝下的尖会黑成一团
  var tipFill = new THREE.PointLight(0xe6f4ff, 4.0, 9);
  tipFill.position.set(0.3, -1.9, 2.9);
  scene.add(tipFill);

  // ---------- 6. 材质 ----------
  // 304 不锈钢：metalness=1 表示纯金属，roughness 越小越亮
  var steelMat = new THREE.MeshStandardMaterial({
    color: 0x97a4ae,
    metalness: 1.0,
    roughness: 0.19,
    envMapIntensity: 1.55
  });

  // 驱动头稍微哑一点，避免和杆身糊成一片
  var headMat = new THREE.MeshStandardMaterial({
    color: 0x86929c,
    metalness: 1.0,
    roughness: 0.34,
    envMapIntensity: 1.3
  });

  // ---------- 7. 搭模型（照着真实产品做：薄锥形法兰 + 粗牙螺纹 + 尖头）----------
  var stud = new THREE.Group();   // 整个钉，拖拽/自动旋转都转这个组
  scene.add(stud);

  // 7.1 钉身：上粗下细的锥形杆
  var core = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.105, 1.33, 28), steelMat);
  core.position.y = -0.245;       // 顶端 y≈0.42，底端 y≈-0.91
  stud.add(core);

  // 7.2 钉尖：真正的螺丝尖（一个小小的圆锥），不是另加的装饰
  var gimlet = new THREE.Mesh(new THREE.ConeGeometry(0.105, 0.30, 28), steelMat);
  gimlet.rotation.x = Math.PI;    // 圆锥默认尖朝上，翻过来尖朝下
  gimlet.position.y = -1.06;
  stud.add(gimlet);

  // 7.3 螺纹：自己按「圆柱坐标 + 一个梯形截面」扫出来
  //     为什么不用现成的挤出？因为沿螺旋线挤出时截面会被「扭」成一片薄飘带，
  //     手工按柱坐标铺面，齿形才会稳稳地朝外、厚度一致，像真正的粗牙螺纹。
  function buildThread() {
    var N = 260;                 // 沿螺旋的分段数
    var threadTurns = 5.5;       // 圈数
    var yTop = 0.44;             // 从哪里开始
    var span = 1.30;             // 往下走多长
    var positions = [];
    var indices = [];

    for (var i = 0; i <= N; i++) {
      var t = i / N;
      var a = t * threadTurns * Math.PI * 2;
      var rc = 0.175 - t * 0.062;            // 杆身半径，往下越来越细
      var y = yTop - t * span;
      var ca = Math.cos(a);
      var sa = Math.sin(a);

      // 截面四个点：根上、齿顶上、齿顶下、根下（径向偏移, 轴向偏移）
      var prof = [
        [rc - 0.02, 0.058],
        [rc + 0.095, 0.015],
        [rc + 0.095, -0.015],
        [rc - 0.02, -0.058]
      ];
      for (var p = 0; p < 4; p++) {
        positions.push(prof[p][0] * ca, y + prof[p][1], prof[p][0] * sa);
      }
    }

    // 把相邻两圈的四个点连成四段带子（每段两个三角形）
    for (var s = 0; s < N; s++) {
      for (var e = 0; e < 4; e++) {
        var a0 = s * 4 + e;
        var a1 = s * 4 + (e + 1) % 4;
        var b0 = (s + 1) * 4 + e;
        var b1 = (s + 1) * 4 + (e + 1) % 4;
        indices.push(a0, b0, a1, a1, b0, b1);
      }
    }

    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return new THREE.Mesh(geo, threadMat);
  }

  // 螺纹单独一份材质：双面渲染，避免手工铺面时有个别面朝向反了发黑
  var threadMat = new THREE.MeshStandardMaterial({
    color: 0x9aa7b1, metalness: 1.0, roughness: 0.26, envMapIntensity: 1.5,
    side: THREE.DoubleSide
  });
  stud.add(buildThread());

  // 7.4 法兰：薄薄的锥形圆盘（照片里那块 8–9 mm 的盘，厚约 1 mm）
  //     截面从底面内圈往上绕到顶面内圈，法线朝外；再用双面材质兜底，
  //     保证从任何角度看都是实心金属，不会像透明的一样看穿。
  var flangeProfile = [
    new THREE.Vector2(0.175, -0.090),
    new THREE.Vector2(0.330, -0.080),
    new THREE.Vector2(0.560, -0.066),
    new THREE.Vector2(0.610, -0.044),
    new THREE.Vector2(0.616, 0.004),
    new THREE.Vector2(0.585, 0.030),
    new THREE.Vector2(0.460, 0.056),
    new THREE.Vector2(0.300, 0.088),
    new THREE.Vector2(0.175, 0.100)
  ];
  // 法兰单独一份材质并双面渲染：不管从哪个角度看都不会「透」
  var flangeMat = steelMat.clone();
  flangeMat.side = THREE.DoubleSide;
  var flange = new THREE.Mesh(new THREE.LatheGeometry(flangeProfile, 64), flangeMat);
  flange.position.y = 0.330;
  stud.add(flange);

  // ---------- 8. 两种防滑面 ----------
  // 尺寸照照片：直径 4 mm、高出法兰 3 mm，是一整块又粗又高的凸台，
  // 不是薄薄一层贴片。法兰顶面在 y≈0.43，凸台从 0.43 长到 0.83。
  var FACE_BASE_Y = 0.430;
  var FACE_HEIGHT = 0.400;
  var FACE_MID_Y = FACE_BASE_Y + FACE_HEIGHT / 2;

  // 8.1 三角防滑面：一整块三棱台，三条竖棱就是咬冰的边
  var triangleGroup = new THREE.Group();
  var triPad = new THREE.Mesh(new THREE.CylinderGeometry(0.265, 0.290, FACE_HEIGHT, 3), headMat);
  triPad.rotation.y = 0;             // 让一个平面正对镜头，三角面更清楚
  triPad.position.y = FACE_MID_Y;
  triangleGroup.add(triPad);

  // 8.2 三叉防滑面：中心圆柱 + 三条呈 120° 分布的厚棱
  var tridentGroup = new THREE.Group();
  var hub = new THREE.Mesh(new THREE.CylinderGeometry(0.130, 0.150, FACE_HEIGHT, 24), headMat);
  hub.position.y = FACE_MID_Y;
  tridentGroup.add(hub);
  for (var k = 0; k < 3; k++) {
    var armAngle = (k / 3) * Math.PI * 2 - Math.PI / 2;
    // 臂做宽一点，俯视时更饱满
    var arm = new THREE.Mesh(new THREE.BoxGeometry(0.330, FACE_HEIGHT, 0.170), headMat);
    arm.rotation.y = -armAngle;
    arm.position.set(Math.cos(armAngle) * 0.140, FACE_MID_Y, Math.sin(armAngle) * 0.140);
    tridentGroup.add(arm);
  }

  // 8.3 两种面共用中心的内六角孔（照片里那个深色小孔，用来插专用扳手）
  var socketMat = new THREE.MeshStandardMaterial({
    color: 0x1b2a36, metalness: 0.75, roughness: 0.8, side: THREE.DoubleSide
  });
  var socket = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.07, 6, 1, true), socketMat);
  socket.position.y = FACE_BASE_Y + FACE_HEIGHT + 0.005;

  // 两个面放在同一位置，只显示其中一个
  tridentGroup.visible = false;
  stud.add(triangleGroup);
  stud.add(tridentGroup);
  // 内六角孔跟着当前显示的面一起切换，所以各放一个
  var triSocket = socket.clone();
  var triSocket2 = socket.clone();
  triangleGroup.add(triSocket);
  tridentGroup.add(triSocket2);

  // 让模型整体稍微倾斜，看起来更有产品图的感觉
  stud.rotation.z = -0.55;   // 侧倾一点，让法兰的防滑面能被看到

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
  shadow.position.y = -1.28;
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
