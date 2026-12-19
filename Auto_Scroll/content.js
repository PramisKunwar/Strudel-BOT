(function () {
  // Prevent multiple injections
  if (document.documentElement.dataset.casualBrowsingInjected === 'true') {
    return;
  }
  document.documentElement.dataset.casualBrowsingInjected = 'true';

  let running = false;
  let speed = 50;
  let timeouts = [];
  let animationFrame = null;
  let scrollAnimation = null;
  let currentX = window.innerWidth / 2;
  let currentY = window.innerHeight / 2;
  let noSelectStyleEl = null;

  // ---- Prevent text selection while running ----
  function enableNoSelect() {
    if (noSelectStyleEl) return;
    noSelectStyleEl = document.createElement('style');
    noSelectStyleEl.id = 'casual-browsing-no-select';
    noSelectStyleEl.textContent = `
      html, body, * {
        -webkit-user-select: none !important;
        -moz-user-select: none !important;
        -ms-user-select: none !important;
        user-select: none !important;
      }
    `;
    (document.head || document.documentElement).appendChild(noSelectStyleEl);
  }

  function disableNoSelect() {
    if (noSelectStyleEl && noSelectStyleEl.parentNode) {
      noSelectStyleEl.parentNode.removeChild(noSelectStyleEl);
    }
    noSelectStyleEl = null;
    try {
      const sel = window.getSelection();
      if (sel) sel.removeAllRanges();
    } catch (e) {}
  }

  // ---- Position tracking (invisible) ----
  function setCursorPosition(x, y) {
    currentX = x;
    currentY = y;
  }

  // ---- Synthetic mouse move only (no click, no drag) ----
  function dispatchMouseMove(x, y) {
    const el = document.elementFromPoint(x, y);
    if (!el) return;
    const event = new MouseEvent('mousemove', {
      bubbles: true,
      cancelable: true,
      clientX: x,
      clientY: y,
      buttons: 0,       // no button held — never a drag
      view: window
    });
    el.dispatchEvent(event);
  }

  // ---- Helpers ----
  function randomBetween(min, max) {
    return Math.random() * (max - min) + min;
  }

  function getSpeedFactor() {
    return speed / 100; // 0.01 .. 1.0
  }

  // ---- Scrollable element detection ----
  function getScrollableElement() {
    const docEl = document.scrollingElement || document.documentElement;
    if (docEl && docEl.scrollHeight > docEl.clientHeight + 10) {
      return docEl;
    }

    let best = null;
    let bestArea = 0;
    const all = document.querySelectorAll('body *');
    for (const el of all) {
      const style = getComputedStyle(el);
      const canScrollY =
        (style.overflowY === 'auto' || style.overflowY === 'scroll') &&
        el.scrollHeight > el.clientHeight + 10;
      const canScrollX =
        (style.overflowX === 'auto' || style.overflowX === 'scroll') &&
        el.scrollWidth > el.clientWidth + 10;
      if (canScrollY || canScrollX) {
        const rect = el.getBoundingClientRect();
        const area = rect.width * rect.height;
        if (area > bestArea) {
          bestArea = area;
          best = el;
        }
      }
    }
    return best || docEl;
  }

  // ---- Action scheduling ----
  function scheduleNextAction() {
    if (!running) return;

    const factor = getSpeedFactor();
    const baseDelay = 3000 - factor * 2700; // 3000ms at speed 1, 300ms at speed 100
    const delay = randomBetween(baseDelay * 0.5, baseDelay * 1.5);

    const id = setTimeout(() => {
      if (!running) return;
      performRandomAction();
      scheduleNextAction();
    }, delay);
    timeouts.push(id);
  }

  // Only two actions now: move mouse or scroll.
  // Weighted so it feels like a real person reading: a bit more scrolling.
  function performRandomAction() {
    const r = Math.random();
    if (r < 0.4) {
      moveMouseSmoothly();
    } else {
      scrollRandom();
    }
  }

  // ---- Mouse movement (invisible, no selection, no click) ----
  function moveMouseSmoothly() {
    if (!running) return;

    const targetX = randomBetween(0, window.innerWidth);
    const targetY = randomBetween(0, window.innerHeight);
    const startX = currentX;
    const startY = currentY;
    const factor = getSpeedFactor();
    const duration = 2000 - factor * 1800; // 2000ms at speed 1, 200ms at speed 100
    const startTime = performance.now();

    function step(now) {
      if (!running) return;
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / duration, 1);
      const ease =
        progress < 0.5
          ? 2 * progress * progress
          : 1 - Math.pow(-2 * progress + 2, 2) / 2;

      const x = startX + (targetX - startX) * ease;
      const y = startY + (targetY - startY) * ease;
      setCursorPosition(x, y);
      dispatchMouseMove(x, y);

      if (progress < 1) {
        animationFrame = requestAnimationFrame(step);
      } else {
        animationFrame = null;
      }
    }

    if (animationFrame) cancelAnimationFrame(animationFrame);
    animationFrame = requestAnimationFrame(step);
  }

  // ---- Scrolling ----
  function scrollRandom() {
    if (!running) return;

    const el = getScrollableElement();
    if (!el) return;

    const factor = getSpeedFactor();

    const maxAmount = 400 + factor * 900; // 400px .. 1300px
    const amount = randomBetween(200, maxAmount) * (Math.random() < 0.5 ? -1 : 1);

    const horizontal =
      el.scrollWidth > el.clientWidth + 10 && Math.random() < 0.15;

    const startTop = el.scrollTop;
    const startLeft = el.scrollLeft;

    const maxTop = Math.max(0, el.scrollHeight - el.clientHeight);
    const maxLeft = Math.max(0, el.scrollWidth - el.clientWidth);

    const targetTop = horizontal
      ? startTop
      : Math.max(0, Math.min(maxTop, startTop + amount));

    const targetLeft = horizontal
      ? Math.max(0, Math.min(maxLeft, startLeft + amount))
      : startLeft;

    const duration = 700 - factor * 500; // 700ms at speed 1, 200ms at speed 100
    const startTime = performance.now();

    function step(now) {
      if (!running) return;
      const t = Math.min((now - startTime) / duration, 1);
      const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;

      el.scrollTop = startTop + (targetTop - startTop) * ease;
      el.scrollLeft = startLeft + (targetLeft - startLeft) * ease;

      if (t < 1) {
        scrollAnimation = requestAnimationFrame(step);
      } else {
        scrollAnimation = null;
      }
    }

    if (scrollAnimation) cancelAnimationFrame(scrollAnimation);
    scrollAnimation = requestAnimationFrame(step);
  }

  // ---- Start / Stop ----
  function start(newSpeed) {
    if (running) {
      speed = newSpeed;
      return;
    }
    speed = newSpeed;
    running = true;
    enableNoSelect();
    setCursorPosition(window.innerWidth / 2, window.innerHeight / 2);
    scheduleNextAction();
  }

  function stop() {
    running = false;
    timeouts.forEach(clearTimeout);
    timeouts = [];
    if (animationFrame) {
      cancelAnimationFrame(animationFrame);
      animationFrame = null;
    }
    if (scrollAnimation) {
      cancelAnimationFrame(scrollAnimation);
      scrollAnimation = null;
    }
    disableNoSelect();
  }

  // ---- Message listener ----
  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'start') {
      start(request.speed);
      sendResponse({ status: 'started' });
    } else if (request.action === 'stop') {
      stop();
      sendResponse({ status: 'stopped' });
    } else if (request.action === 'ping') {
      sendResponse({ running: running });
    }
    return true;
  });
})();