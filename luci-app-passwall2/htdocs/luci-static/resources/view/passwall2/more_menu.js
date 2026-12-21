/* global L, E, document */
/*
 * PassWall 2 "+" 菜单：在菜单栏的 "+" 格上挂一个径向展开菜单。
 * 子项渲染在 document.body 上的 fixed 浮层里，避免被主题的 z-index/overflow 裁掉。
 * 子项列表来自后端 more_menu 接口（由 api.is_install 决定是否含 bypass）。
 */
(function () {
	'use strict';

	var LI_SEL = 'a[href*="/passwall2/more"]';
	var R = 35;             /* 子项半径 */
	var STEP = 60;          /* 相邻子项夹角，整体以正下方(90°)居中 */

	var css = [
		'li.pw-more-tab > a { font-weight:600 }',
		/* 只旋转内部的小方块，链接本身的盒子保持不变 */
		'li.pw-more-tab .pw-more-icon { display:inline-block; width:1em; height:1em; line-height:1em;',
		'  text-align:center; transition: transform .4s cubic-bezier(.3,1.45,.5,1) }',
		'li.pw-more-tab > a.pw-open .pw-more-icon { transform: rotate(45deg) }',
		/* 提权：Argon 的 .tabs li a 和 bootstrap 的 .cbi-tabmenu li a 都会把 + 撑宽 */
		'li.pw-more-tab > a[href*="/passwall2/more"] { padding:0 !important;',
		'  width:1.55rem !important; height:1.1rem !important;',
		'  box-sizing:border-box !important; display:inline-flex !important }',

		/* 浮层根：fixed，挂在 body 下，脱离所有祖先层叠上下文 */
		'#pw-more-layer { position: fixed; inset: 0; margin: 0; padding: 0;',
		'  border: 0; background: none; pointer-events: none; z-index: 2147483000 }',

		'#pw-more-layer .pw-more-item { position: fixed; display:flex; align-items:center;',
		'  justify-content:center; width:28px; height:28px; margin:0; padding:0;',
		'  border:0; border-radius:50%; background:transparent; color:var(--text-strong, currentColor);',
		'  box-shadow: 0 2px 12px var(--border-emphasis, rgba(0,0,0,.14));',
		'  transform: translate(-50%,-50%) scale(.2); opacity:0; visibility:hidden; pointer-events:none;',
		'  transition: transform .46s cubic-bezier(.3,1.45,.5,1), opacity .2s, color .15s, visibility 0s linear .2s }',
		'#pw-more-layer[data-open] .pw-more-item { pointer-events:auto; opacity:1; visibility:visible;',
		'  transform: translate(calc(-50% + var(--dx)), calc(-50% + var(--dy))) scale(1);',
		'  transition: transform .46s cubic-bezier(.3,1.45,.5,1), opacity .2s, color .15s, visibility 0s;',
		'  transition-delay: calc(var(--n) * 45ms) }',
		/* 深色模式：黑色阴影不可见，改用浅色描边和光晕（Argon 仍用自己的变量） */
		':root[data-darkmode="true"] #pw-more-layer .pw-more-item {',
		'  box-shadow: 0 0 0 1px var(--border-emphasis, rgba(255,255,255,.22)),',
		'  0 2px 12px var(--border-emphasis, rgba(255,255,255,.2)) }',
		'#pw-more-layer .pw-more-item:hover { color: var(--accent, currentColor) }',
		'#pw-more-layer .pw-more-item svg { width:12px; height:12px; fill:none; stroke:currentColor;',
		'  stroke-width:1.7; stroke-linecap:round; stroke-linejoin:round }',
		'#pw-more-layer .pw-more-item:focus-visible { outline:2px solid var(--accent, currentColor); outline-offset:3px }',

		'@media (prefers-reduced-motion:reduce){ #pw-more-layer .pw-more-item,',
		'  li.pw-more-tab .pw-more-icon { transition-duration:0s !important; transition-delay:0s !important } }'
	].join('\n');

	function ensureStyle() {
		if (document.getElementById('pw-more-style')) return;
		var s = document.createElement('style');
		s.id = 'pw-more-style';
		s.textContent = css;
		document.head.appendChild(s);
	}

	function icon(kind) {
		if (kind === 'bypass') {
			return '<svg viewBox="0 0 20 20" aria-hidden="true">'
				+ '<circle cx="10" cy="10" r="7"/><path d="M3.5 10h13M10 3.5v13"/></svg>';
		}
		return '<svg viewBox="0 0 20 20" aria-hidden="true">'
			+ '<path d="M4 5h12M4 10h12M4 15h8"/></svg>';
	}

	function getLayer() {
		var el = document.getElementById('pw-more-layer');
		if (!el) {
			el = document.createElement('div');
			el.id = 'pw-more-layer';
			document.body.appendChild(el);
		}
		return el;
	}

	function urlOf(path) {
		/* 用菜单栏 "+" 的 href 推断 URL 前缀，保留 ;stok=xxx */
		var a = document.querySelector(LI_SEL);
		if (!a) return '/cgi-bin/luci/admin/services/passwall2/' + path;
		return a.href.replace(/\/more(\?|;|$)/, '/' + path + '$1');
	}

	function render(items) {
		var layer = getLayer();
		layer.innerHTML = '';          /* 重建：子项数量可能变（装没装 bypass） */
		items.forEach(function (it, i) {
			var a = document.createElement('a');
			a.className = 'pw-more-item';
			a.href = it.href;
			a.setAttribute('aria-label', it.label);
			a.title = it.label;
			a.innerHTML = icon(it.id);     /* 后端返回 id: details / bypass */
			var ang = (90 + ((items.length - 1) / 2 - i) * STEP) * Math.PI / 180;
			a.style.setProperty('--n', i);
			a.style.setProperty('--dx', (Math.cos(ang) * R).toFixed(1) + 'px');
			a.style.setProperty('--dy', (Math.sin(ang) * R).toFixed(1) + 'px');
			layer.appendChild(a);
		});
	}

	function build(cb) {
		ensureStyle();
		var layer = getLayer();
		if (layer.dataset.built === '1') { cb(); return; }
		/* 请求进行中：首次的回调会按当时的展开状态处理 */
		if (layer.dataset.loading === '1') return;
		layer.dataset.loading = '1';

		var xhr = new XMLHttpRequest();
		xhr.open('GET', urlOf('more_menu'), true);
		xhr.onreadystatechange = function () {
			if (xhr.readyState !== 4) return;
			var items = [];
			try {
				var res = JSON.parse(xhr.responseText);
				if (res && res.code === 1 && res.data) items = res.data;
			} catch (e) {}
			if (!items.length) items = [{ id: 'details', href: urlOf('status_details'), label: 'Status Details' }];
			render(items);
			layer.dataset.built = '1';
			delete layer.dataset.loading;
			cb();
		};
		xhr.send();
	}

	function place(anchor) {
		/* 以 "+" 按钮中心为原点，摆好每个子项的固定坐标 */
		var r = anchor.getBoundingClientRect();
		var cx = r.left + r.width / 2;
		var cy = r.top + r.height / 2;
		var layer = getLayer();
		Array.prototype.forEach.call(layer.children, function (el) {
			el.style.left = cx + 'px';
			el.style.top = cy + 'px';
		});
	}

	function bind(anchor) {
		if (anchor.dataset.pwMoreBound === '1') return;
		anchor.dataset.pwMoreBound = '1';

		ensureStyle();                 /* 绑定时就注入样式，点击时标签栏不再变化 */
		var li = anchor.closest('li');
		if (li) li.classList.add('pw-more-tab');
		var glyph = document.createElement('span');
		glyph.className = 'pw-more-icon';
		glyph.textContent = '+';
		anchor.textContent = '';
		anchor.appendChild(glyph);
		/* 内联样式 + important：最高优先级，任何主题的 tabs 规则都盖不住 */
		anchor.style.setProperty('width', '1.55rem', 'important');
		anchor.style.setProperty('height', '1.1rem', 'important');
		anchor.style.setProperty('padding', '0', 'important');
		anchor.style.setProperty('display', 'inline-flex', 'important');
		anchor.style.setProperty('align-items', 'center', 'important');
		anchor.style.setProperty('justify-content', 'center', 'important');
		anchor.style.setProperty('line-height', '1', 'important');
		anchor.setAttribute('role', 'button');
		anchor.setAttribute('aria-expanded', 'false');
		anchor.setAttribute('aria-label', 'More');

		/* Safari 在加载中途会把标签栏容器的高度多算一个滚动条(5px)，之后不再重算；
		 * 发现容器比标签栏高时，切一下 overflow 逼它重新布局 */
		function settle() {
			var ul = li && li.parentNode, box = ul && ul.parentNode;
			if (!ul || !box || box.offsetHeight <= ul.offsetHeight + 1) return;
			ul.style.overflowX = 'hidden';
			void ul.offsetHeight;
			ul.style.overflowX = '';
		}
		settle();
		requestAnimationFrame(settle);
		window.addEventListener('load', settle);
		if (document.fonts && document.fonts.ready) document.fonts.ready.then(settle);
		setTimeout(settle, 500);

		function toggle(open) {
			var layer = getLayer();
			anchor.setAttribute('aria-expanded', String(open));
			anchor.classList.toggle('pw-open', open);
			if (open) {
				build(function () {          /* 等子项到位再摆位置 */
					/* 请求期间可能已被关闭 */
					if (anchor.getAttribute('aria-expanded') !== 'true') return;
					place(anchor);
					layer.setAttribute('data-open', '');
				});
			} else {
				layer.removeAttribute('data-open');
			}
		}

		anchor.addEventListener('click', function (ev) {
			ev.preventDefault();
			ev.stopPropagation();
			toggle(anchor.getAttribute('aria-expanded') !== 'true');
		});
		document.addEventListener('keydown', function (ev) {
			if (ev.key === 'Escape') toggle(false);
		});
		document.addEventListener('click', function (ev) {
			if (!anchor.contains(ev.target) && !getLayer().contains(ev.target))
				toggle(false);
		});
		window.addEventListener('resize', function () {
			if (anchor.getAttribute('aria-expanded') === 'true') place(anchor);
		});
		/* 滚动时跟着按钮走（Argon 的滚动在 .main-right 上，务必用捕获阶段） */
		document.addEventListener('scroll', function () {
			if (anchor.getAttribute('aria-expanded') === 'true') place(anchor);
		}, true);
	}

	function scan() {
		var a = document.querySelector(LI_SEL);
		if (a) bind(a);
		return !!a;
	}

	function boot() {
		if (scan() || !window.MutationObserver) return;
		var mo = new MutationObserver(function () {
			if (scan()) mo.disconnect();   /* 绑定成功即停止监听 */
		});
		mo.observe(document.body, { childList: true, subtree: true });
	}
	if (document.readyState === 'loading')
		document.addEventListener('DOMContentLoaded', boot);
	else
		boot();
})();
