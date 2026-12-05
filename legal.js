// legal.js — سلوك صفحات المستندات القانونية (زر أعلى الصفحة، إبراز الفهرس، طيّ الفهرس على الهاتف)
(function () {
  // 1) زر العودة لأعلى
  var btn = document.getElementById('toTop');
  if (btn) {
    btn.addEventListener('click', function () {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
    var onScroll = function () {
      btn.classList.toggle('show', window.scrollY > 320);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  // 2) إبراز البند الحالي في الفهرس
  var links = Array.prototype.slice.call(document.querySelectorAll('.legal-toc a'));
  var sections = links.map(function (a) { return document.querySelector(a.getAttribute('href')); });

  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        var id = '#' + e.target.id;
        links.forEach(function (a) {
          var on = a.getAttribute('href') === id;
          a.classList.toggle('is-active', on);
        });
      });
    }, { rootMargin: '-15% 0px -70% 0px' });
    sections.forEach(function (s) { if (s) io.observe(s); });
  }

  // 3) طيّ فهرس المحتويات على الهاتف فقط
  var toc = document.querySelector('.legal-toc .toc-details');
  if (toc) {
    var mq = window.matchMedia('(min-width: 1000px)');
    var sync = function () { toc.open = mq.matches; };
    sync();
    if (mq.addEventListener) mq.addEventListener('change', sync);
    else if (mq.addListener) mq.addListener(sync);
  }
})();
