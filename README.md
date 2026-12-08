# 原页面打开（增强版）

强制哔哩哔哩 / 百度的链接在当前页面打开：同时处理 `<a target="_blank">`、JS 里的
`window.open()`、Ctrl/中键点击。

- 脚本源码：[`原页面打开-增强版.user.js`](./原页面打开-增强版.user.js)
- 直接安装（GitHub）：<https://raw.githubusercontent.com/GTX300011/bilibili_Open_the_original_page/main/原页面打开-增强版.user.js>
- Greasy Fork：<https://greasyfork.org/zh-CN/scripts/PLACEHOLDER>

原脚本：<https://greasyfork.org/zh-CN/scripts/396288>（v0.2，只改 `target`）

## 原版为什么会漏

```
document.body.addEventListener('mousedown', function (e) {
  e.target.target = '_top';
  e.target.parentNode.target = '_top';
  ... 往上 4 层
});
```

1. **只管 `<a>` 的默认跳转。** B 站大量按钮是在点击处理器里调用 `window.open(url, '_blank')`，
   这时 `<a>` 上的 `target` 完全不起作用——新标签照样弹出来。
2. **只改 mousedown 那一刻的 4 层祖先。** 卡片里嵌套很深的 `<a>`（图标、`<span>`、svg 内层）够不到；
   页面在 mousedown 之后重建 DOM 或重新写 `target`，改动就丢了。
3. **键盘 Enter、程序化 `a.click()` 都不会触发 mousedown。**
4. **Ctrl/⌘/Shift + 左键、鼠标中键** 浏览器原生开新标签，跟 `target` 无关。
5. `document-end` 启动太晚，页面脚本早就跑过一轮了。

## 增强版做了什么

| 场景 | 处理方式 |
| --- | --- |
| 普通左键点 `<a target="_blank">` | capture 阶段把 `target` 改成 `_top` |
| 站点 JS 里 `window.open(url, '_blank')` | 重写 `window.open`，直接 `location.assign(url)` |
| 站点 JS 再给 `a.target = '_blank'` | 覆写 `HTMLAnchorElement.prototype.target` 的 setter |
| Ctrl/⌘/Shift + 左键 | `preventDefault()` 后当前页跳转（可关） |
| 鼠标中键 | `auxclick` 拦截后当前页跳转（可关） |
| 深层嵌套 / shadow DOM 里的链接 | `composedPath()` 找最近的 `<a>`/`<area>` |
| 第三方登录 / 支付 | 白名单放行，保持弹窗，避免登录回调挂掉 |

`@run-at` 改成 `document-start`，抢在站点脚本之前接管 `window.open`。

## 安装

1. 打开 Tampermonkey / Violentmonkey 面板 →「添加新脚本」。
2. 用 `原页面打开-增强版.user.js` 的全文覆盖默认模板，保存。
3. 删掉或停用旧脚本（两者同时开会互相干扰）。
4. **刷新 B 站页面**（`window.open` 的接管只在页面加载时生效，不刷新不算数）。

## 可调项（脚本顶部）

- `TARGET`：`_top` / `_self`。
- `FORCE_MODIFIER_CLICK`：是否连 Ctrl 点击、中键也压到当前页。嫌太激进就改成 `false`。
- `ALLOW_PATTERNS`：不想被接管的地址（登录、支付、验证码）。清空数组 = 全部压到当前页。
- `PATCH_ANCHOR_TARGET`：是否连 `a.target` 赋值一起锁死。

## 已知限制

- **跨域 iframe 里的广告/推荐位**（域名不是 `*.bilibili.com`）脚本注入不进去，那里的 `window.open` 拦不到。
- 站点若用 `window.open('about:blank')` 先开空窗口再写内容，脚本会放行（否则会把当前页写成空白）。
- B 站改版后如果又出现漏网的按钮，把控制台里的 `window.open` 调用参数发我，加进拦截条件即可。
