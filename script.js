/* ==========================================================================
   StudlyLab Ice Studs · 本地预览站交互脚本
   --------------------------------------------------------------------------
   这个文件只做 5 件小事，每一件都单独成段，看不懂可以先跳过：
     1. 页脚年份自动更新
     2. 页面往下滚时，顶部导航加一条分割线
     3. 手机端点汉堡按钮展开 / 收起菜单
     4. 内容滚动进入屏幕时淡入（.reveal）
     5. 三个小功能：数据条动画、FAQ 折叠、鞋底适配判断

   说明：整个站点是纯静态的，没有任何后端请求，双击 index.html 就能用。
   ========================================================================== */

// 把代码包在一个立即执行的函数里，避免变量名污染全局
(function () {
  'use strict';

  /* ---------- 1. 页脚年份：自动取今年 ---------- */
  const yearEl = document.getElementById('year');
  if (yearEl) {
    yearEl.textContent = new Date().getFullYear();
  }

  /* ---------- 2. 滚动到一定距离时，给导航加一条底线 ---------- */
  const header = document.getElementById('siteHeader');
  function onScroll() {
    if (!header) return;
    // 滚动超过 8 像素就认为“已经离开顶部”
    header.classList.toggle('is-scrolled', window.scrollY > 8);
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll(); // 页面一打开先算一次（刷新后停在中间位置也不会错）

  /* ---------- 3. 手机端菜单 ---------- */
  const menuToggle = document.getElementById('menuToggle');
  const nav = document.getElementById('nav');

  function closeMenu() {
    if (!menuToggle || !nav) return;
    nav.classList.remove('is-open');
    menuToggle.classList.remove('is-open');
    menuToggle.setAttribute('aria-expanded', 'false'); // 告诉读屏软件“已收起”
    menuToggle.setAttribute('aria-label', 'Open menu');
  }

  if (menuToggle && nav) {
    menuToggle.addEventListener('click', function () {
      const willOpen = !nav.classList.contains('is-open');
      nav.classList.toggle('is-open', willOpen);
      menuToggle.classList.toggle('is-open', willOpen);
      menuToggle.setAttribute('aria-expanded', String(willOpen));
      menuToggle.setAttribute('aria-label', willOpen ? 'Close menu' : 'Open menu');
    });

    // 点了菜单里的链接就自动收起
    nav.querySelectorAll('a').forEach(function (link) {
      link.addEventListener('click', closeMenu);
    });

    // 屏幕变宽（回到电脑布局）时也收起，避免状态残留
    window.addEventListener('resize', function () {
      if (window.innerWidth > 700) closeMenu();
    });
  }

  /* ---------- 4. 滚动进入视口时淡入 ---------- */
  // 尊重系统的“减少动态效果”设置：如果用户设了，就直接显示，不做动画
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const revealEls = document.querySelectorAll('.reveal');

  if (prefersReducedMotion || !('IntersectionObserver' in window)) {
    // 老浏览器或不想要动画：全部直接显示
    revealEls.forEach(function (el) { el.classList.add('is-visible'); });
  } else {
    const revealObserver = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            revealObserver.unobserve(entry.target); // 出现一次就够了，不再重复监听
          }
        });
      },
      { threshold: 0.15, rootMargin: '0px 0px -40px 0px' }
    );
    revealEls.forEach(function (el) { revealObserver.observe(el); });
  }

  /* ---------- 5a. 抓地数据条：进入视口后再“长出来” ---------- */
  const chart = document.getElementById('tractionChart');
  if (chart && 'IntersectionObserver' in window && !prefersReducedMotion) {
    const chartObserver = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            chart.classList.add('chart-visible'); // CSS 里 .chart-visible 会让条形展开
            chartObserver.unobserve(chart);
          }
        });
      },
      { threshold: 0.4 }
    );
    chartObserver.observe(chart);
  } else if (chart) {
    chart.classList.add('chart-visible');
  }

  /* ---------- 5b. FAQ 折叠 ----------
     做法：给内容区设置 max-height，从 0 变到内容的真实高度，CSS 过渡会自动做出推拉效果。 */
  const faqItems = document.querySelectorAll('.faq-item');

  faqItems.forEach(function (item) {
    const button = item.querySelector('.faq-q');
    const answer = item.querySelector('.faq-a');
    if (!button || !answer) return;

    button.addEventListener('click', function () {
      const isOpen = item.classList.contains('is-open');

      // 先把其它打开的关掉，保证一次只展开一条
      faqItems.forEach(function (other) {
        if (other === item) return;
        other.classList.remove('is-open');
        const otherBtn = other.querySelector('.faq-q');
        const otherAns = other.querySelector('.faq-a');
        if (otherBtn) otherBtn.setAttribute('aria-expanded', 'false');
        if (otherAns) otherAns.style.maxHeight = '';
      });

      if (isOpen) {
        item.classList.remove('is-open');
        button.setAttribute('aria-expanded', 'false');
        answer.style.maxHeight = '';
      } else {
        item.classList.add('is-open');
        button.setAttribute('aria-expanded', 'true');
        // scrollHeight 是内容的真实高度，用像素值才能让过渡动画有效
        answer.style.maxHeight = answer.scrollHeight + 'px';
      }
    });
  });

  // 窗口尺寸变化时，重新计算已展开项的高度（字体换行会改变高度）
  window.addEventListener('resize', function () {
    document.querySelectorAll('.faq-item.is-open .faq-a').forEach(function (answer) {
      answer.style.maxHeight = answer.scrollHeight + 'px';
    });
  });

  /* ---------- 5c. 鞋底适配判断 ----------
     每个按钮上写了两个数据：
       data-fit="ok" / "no"  → 能不能装
       data-sole="..."      → 鞋底类型的文字，用来写进结论里
     点击后只改右侧面板的文字和配色，不做任何跳转。 */
  const chips = document.querySelectorAll('.fit-chip');
  const result = document.getElementById('fitResult');

  if (chips.length && result) {
    const statusEl = result.querySelector('.fit-status');
    const titleEl = result.querySelector('h3');
    const textEl = result.querySelector('p');

    chips.forEach(function (chip) {
      chip.addEventListener('click', function () {
        const canFit = chip.dataset.fit === 'ok';
        const sole = chip.dataset.sole;

        // 1) 按钮的选中状态：只让当前这个高亮
        chips.forEach(function (c) { c.classList.remove('is-active'); });
        chip.classList.add('is-active');

        // 2) 结论面板的配色：is-ok 绿色、is-no 橙色（颜色定义在 style.css 里）
        result.classList.toggle('is-ok', canFit);
        result.classList.toggle('is-no', !canFit);

        // 3) 结论文字
        if (canFit) {
          statusEl.textContent = 'Compatible';
          titleEl.textContent = 'Good — these will hold.';
          textEl.textContent =
            'Your sole type (' + sole + ') has the solid rubber the 10 mm thread needs. ' +
            'Install on the raised lugs and stop screwing once the flange sits flush.';
        } else {
          statusEl.textContent = 'Not compatible';
          titleEl.textContent = 'Skip this pair.';
          textEl.textContent =
            'A ' + sole.toLowerCase() + ' has nothing for the thread to bite into — studs can ' +
            'work loose, tear out, or reach your foot. Use a boot with a solid rubber sole instead.';
        }
      });
    });
  }
})();
