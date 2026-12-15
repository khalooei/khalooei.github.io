/* NN Lab — page chrome: language switch, chapter navigation, floating guide, render loop.
 * © Mohammad Khalooei (mohammad.khalooei@sharif.edu) */
(() => {
  'use strict';
  const U = window.NNUI, { $, t, views, tickers, refreshers, markAll } = U;
  const I18N = window.NN_I18N || { fa: {}, dyn: { en: {}, fa: {} } };

  /* --------------------------------------------- i18n application */
  const originals = new Map();
  document.querySelectorAll('[data-i18n]').forEach((el) => originals.set(el, el.innerHTML));
  function labelOf(el) { const key = el.dataset.i18n; return U.getLang() === 'fa' && I18N.fa[key] != null ? I18N.fa[key] : originals.get(el) || key; }
  function applyLang() {
    const lang = U.getLang();
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'fa' ? 'rtl' : 'ltr';
    originals.forEach((_, el) => { el.innerHTML = labelOf(el); });
    $('langBtn').textContent = lang === 'fa' ? 'English' : 'فارسی';
    document.title = t('docTitle');
    refreshers.forEach((f) => { try { f(); } catch (e) { console.error(e); } });
    markAll();
  }
  $('langBtn').addEventListener('click', () => {
    U.setLang(U.getLang() === 'fa' ? 'en' : 'fa');
    try { localStorage.setItem('mlLabLang', U.getLang()); } catch (e) { /* storage unavailable */ }
    applyLang();
  });
  document.querySelectorAll('[data-tex]').forEach((el) => U.renderTex(el, el.dataset.tex));

  /* ------------------------------------------- chapters & progress */
  const navLinks = [...document.querySelectorAll('#chapNav a')];
  const chapters = navLinks.map((a) => document.querySelector(a.getAttribute('href')));
  function onScroll() {
    const max = document.documentElement.scrollHeight - innerHeight;
    $('progressBar').style.width = (max > 0 ? (scrollY / max) * 100 : 0) + '%';
    let idx = -1;
    chapters.forEach((s, i) => { if (s.getBoundingClientRect().top < 160) idx = i; });
    navLinks.forEach((a, i) => a.classList.toggle('active', i === idx));
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  const rio = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); rio.unobserve(e.target); } }), { rootMargin: '0px 0px -40px 0px' });
  document.querySelectorAll('.reveal').forEach((el) => rio.observe(el));

  /* ---------------------------- floating guide (previous / next simulator) */
  const STOPS = ['simNeuron', 'simAct', 'simFit', 'simOpt', 'simGraph', 'simBp', 'simWarp', 'simPlay', 'simUat', 'simSoftmax', 'simDepth', 'simReg', 'simDrop', 'simStep', 'simConv', 'simChan', 'simVol', 'simReal', 'simRf', 'simCnn', 'simPipe', 'simTl', 'simTlWhen', 'simRnn', 'simAttn', 'simCheat', 'simPath'];
  const snDots = [...document.querySelectorAll('#snItems a')];
  const stopNum = (id) => { const m = /(\d+\.\d+)/.exec($(id).querySelector('.sim-tag').textContent); return m ? m[1] : '★'; };
  const stopLabel = (id) => `${stopNum(id)} · ${$(id).querySelector('h3').textContent.trim()}`;
  const currentStop = () => { let cur = -1; STOPS.forEach((id, i) => { if ($(id).getBoundingClientRect().top <= 150) cur = i; }); return cur; };
  const stepBack = (cur) => (cur >= 0 && $(STOPS[cur]).getBoundingClientRect().top < 60 ? cur : cur - 1);
  const goStop = (i) => { if (i < 0) { window.scrollTo({ top: 0, behavior: 'smooth' }); return; } if (STOPS[i]) $(STOPS[i]).scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  function updateGuide() {
    const cur = currentStop(), prev = stepBack(cur), next = cur + 1;
    $('snCur').textContent = cur >= 0 ? stopNum(STOPS[cur]) : '';
    $('snPrev').disabled = cur < 0; $('snNext').disabled = next >= STOPS.length;
    $('snPrev').dataset.tip = prev >= 0 ? `▲ ${stopLabel(STOPS[prev])}` : `▲ ${t('guideTop')}`;
    $('snNext').dataset.tip = next < STOPS.length ? `▼ ${stopLabel(STOPS[next])}` : t('guideEnd');
    navLinks.forEach((a, i) => { snDots[i].dataset.tip = a.textContent.trim(); snDots[i].classList.toggle('active', a.classList.contains('active')); });
  }
  $('snPrev').addEventListener('click', () => goStop(stepBack(currentStop())));
  $('snNext').addEventListener('click', () => goStop(currentStop() + 1));
  let guideRaf = 0;
  window.addEventListener('scroll', () => { if (!guideRaf) guideRaf = requestAnimationFrame(() => { guideRaf = 0; updateGuide(); }); }, { passive: true });
  refreshers.push(updateGuide);

  /* ------------------------------------------------------ render loop */
  function frame(ts) {
    for (const f of tickers) { try { f(ts); } catch (e) { console.error(e); } }
    for (const v of views) if (v.dirty && v.visible) { v.dirty = false; try { v.draw(); } catch (e) { console.error(e); } }
    requestAnimationFrame(frame);
  }
  applyLang();
  onScroll(); updateGuide();
  requestAnimationFrame(frame);
  window.__nnReady = true;
})();
