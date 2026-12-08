// ==UserScript==
// @name         原页面打开·增强版（B站/百度 当前页打开）
// @namespace    https://github.com/GTX300011/bilibili_Open_the_original_page
// @version      1.0.0
// @description  强制哔哩哔哩 / 百度的链接在当前页面打开：同时处理 <a target="_blank">、JS 里的 window.open()、Ctrl/中键点击。基于脚本 396288 的思路重写。
// @author       GTX300011
// @license      MIT
// @homepageURL  https://github.com/GTX300011/bilibili_Open_the_original_page
// @supportURL   https://github.com/GTX300011/bilibili_Open_the_original_page/issues
// @match        *://*.bilibili.com/*
// @match        *://bilibili.com/*
// @match        *://*.baidu.com/*
// @match        *://baidu.com/*
// @grant        none
// @run-at       document-start
// ==/UserScript==

(function () {
  'use strict';

  /* ============================== 配置 ============================== */

  const TARGET = '_top';              // '_top' 可以跳出 iframe；只想在本 frame 里打开就改成 '_self'

  const FORCE_ANCHOR = true;          // 接管 <a> / <area> 的点击
  const FORCE_WINDOW_OPEN = true;     // 接管 JS 的 window.open(url, '_blank')
  const FORCE_MODIFIER_CLICK = true;  // Ctrl / ⌘ / Shift + 左键、鼠标中键 也改成当前页打开
  const PATCH_ANCHOR_TARGET = true;   // 让任何 a.target = '_blank' 的赋值都失效

  // 命中这些地址时保持原样（新窗口/新标签）。
  // 第三方登录和支付要走弹窗 + 回调，强行改成当前页会把流程搞坏。
  // 如果你确实想把它们也压到当前页，把这个数组清空即可。
  const ALLOW_PATTERNS = [
    /^https?:\/\/([^/]*\.)?passport\.bilibili\.com\//i,
    /^https?:\/\/([^/]*\.)?passport\.weibo\.com\//i,
    /^https?:\/\/([^/]*\.)?pay\.bilibili\.com\//i,
    /^https?:\/\/([^/]*\.)?alipay\.com\//i,
    /^https?:\/\/graph\.qq\.com\//i,
    /^https?:\/\/open\.weixin\.qq\.com\//i,
  ];

  /* ============================== 工具 ============================== */

  function isAllowed(url) {
    for (var i = 0; i < ALLOW_PATTERNS.length; i++) {
      if (ALLOW_PATTERNS[i].test(url)) return true;
    }
    return false;
  }

  // 相对地址 -> 绝对地址；解析失败返回 ''
  function absolute(url) {
    try {
      return new URL(String(url), location.href).href;
    } catch (e) {
      return '';
    }
  }

  // 从事件里找出被点的 <a> / <area>，兼容 shadow DOM 和深层嵌套（原版只往上找 4 层）
  function anchorOf(e) {
    if (typeof e.composedPath === 'function') {
      var path = e.composedPath();
      for (var i = 0; i < path.length; i++) {
        var n = path[i];
        if (n === window || n === document) break;
        if (n instanceof HTMLAnchorElement || n instanceof HTMLAreaElement) return n;
      }
    }
    var el = e.target;
    while (el) {
      if (el.nodeType === 1 &&
          (el.tagName === 'A' || el.tagName === 'AREA') &&
          el.hasAttribute('href')) {
        return el;
      }
      el = el.parentNode || (el.getRootNode && el.getRootNode().host) || null;
    }
    return null;
  }

  // 不是“当前页可以打开”的地址就跳过（锚点、javascript:、下载等）
  function navigable(href) {
    var h = String(href || '').trim();
    if (!h) return false;
    if (/^(javascript:|#|mailto:|tel:|blob:|data:)/i.test(h)) return false;
    return true;
  }

  function go(url) {
    location.assign(url);
  }

  /* ==================== 1. 只让 a.target 变成 _top ==================== */

  if (PATCH_ANCHOR_TARGET) {
    [HTMLAnchorElement, HTMLAreaElement].forEach(function (cls) {
      var d = Object.getOwnPropertyDescriptor(cls.prototype, 'target');
      if (!d || typeof d.set !== 'function') return;
      Object.defineProperty(cls.prototype, 'target', {
        configurable: true,
        enumerable: d.enumerable,
        get: d.get,
        set: function () { d.set.call(this, TARGET); },
      });
    });
  }

  /* ==================== 2. 点击委派（capture 阶段） ==================== */
  // capture 阶段先于页面自己的 click 处理器执行，所以改 target 一定来得及。

  function handleAnchor(e) {
    if (!FORCE_ANCHOR || e.defaultPrevented) return;

    var a = anchorOf(e);
    if (!a) return;
    if (!navigable(a.getAttribute('href'))) return;

    var url = absolute(a.href);
    if (!url || isAllowed(url)) return;

    var plainLeft = e.button === 0 && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey;

    if (plainLeft) {
      // 普通左键：只改 target，交给浏览器原生跳转，最不容易破坏站点逻辑
      a.target = TARGET;
      return;
    }

    // 带修饰键的左键：浏览器会无视 target 直接开新标签，只能拦下来自己跳
    if (!FORCE_MODIFIER_CLICK) return;
    e.preventDefault();
    go(url);
  }

  // 中键点击不会触发 click，走 auxclick
  function handleAuxClick(e) {
    if (!FORCE_MODIFIER_CLICK || e.button !== 1 || e.defaultPrevented) return;
    if (!FORCE_ANCHOR) return;

    var a = anchorOf(e);
    if (!a) return;
    if (!navigable(a.getAttribute('href'))) return;

    var url = absolute(a.href);
    if (!url || isAllowed(url)) return;

    e.preventDefault();
    go(url);
  }

  document.addEventListener('click', handleAnchor, true);
  document.addEventListener('auxclick', handleAuxClick, true);

  /* ==================== 3. 接管 window.open ==================== */
  // 这一条才是原版脚本漏掉 B 站很多按钮的真正原因：
  // 这些按钮不是 <a>，或者虽然有 <a> 但点击处理器里自己调了 window.open()。

  var nativeOpen = window.open;
  var noop = function () {};

  // 返回一个“假窗口”，避免站点代码去操作真窗口（比如 w.close() 把当前页关掉）
  function fakeWindow() {
    var fakeDoc = {
      write: noop, writeln: noop, close: noop,
      open: function () { return fakeDoc; },
    };
    var fake = {
      closed: false,
      document: fakeDoc,
      opener: window,
      focus: noop, blur: noop, close: noop, print: noop,
      moveTo: noop, moveBy: noop, resizeTo: noop, resizeBy: noop,
      postMessage: noop, addEventListener: noop, removeEventListener: noop,
    };
    Object.defineProperty(fake, 'location', {
      configurable: true,
      get: function () { return window.location; },
      set: function (v) { try { go(String(v)); } catch (err) {} },
    });
    return fake;
  }

  window.open = function (url, name, features) {
    try {
      if (!FORCE_WINDOW_OPEN || arguments.length === 0 || url === null || url === undefined || url === '') {
        return nativeOpen.apply(window, arguments);
      }

      var abs = new URL(String(url), location.href);

      // 只接管 http(s)，about:blank / blob: / javascript: 这类照样放行
      if (abs.protocol !== 'http:' && abs.protocol !== 'https:') {
        return nativeOpen.apply(window, arguments);
      }
      if (isAllowed(abs.href)) {
        return nativeOpen.apply(window, arguments);
      }

      // 带 width/height 的 features 说明站点是故意要一个独立小窗口（登录、分享、支付之类）
      if (typeof features === 'string' && /(^|,)\s*(width|height|left|top)\s*=/i.test(features)) {
        return nativeOpen.apply(window, arguments);
      }

      go(abs.href);
      return fakeWindow();
    } catch (e) {
      return nativeOpen.apply(window, arguments);
    }
  };
})();
