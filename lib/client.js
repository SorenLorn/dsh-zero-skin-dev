/**
 * dsh-ayanami-skin — Client 半边
 *
 * 以「不破坏 DSH」为前提做两件事：
 *
 *   1. 皮肤作用域：给 <html> 打 data-dsh-skin="ayanami"
 *      所有皮肤样式都挂在 html[data-dsh-skin="ayanami"] 下，属性不在 = 零生效。
 *
 *   2. 顺序入场：皮肤就绪后给 <html> 打 data-dsh-skin-go="1"，
 *      skin.css 里标题栏 → 顶部导航 → 侧边栏 → 主区 → 输入框
 *      依次错开淡入上浮。
 *
 * 开场动画（开机视频）已移除：本插件不创建任何元素，不播放任何视频。
 *
 * ── 边界说明：只加属性，不新增 DOM ──────────────────────────────────
 * 一切都只靠给 <html> 加 data-* 属性驱动 CSS，不改 DSH 的 DOM 结构、
 * 不进 React 树、不占插槽、不影响任何事件冒泡。
 *
 * ── ★ 侧栏折叠状态镜像（backdrop 修复的前提）─────────────────────
 * 遮罩是 ::backdrop 伪元素，它的宿主是 <html>。而 DSH 把折叠状态写在
 * **frame 元素**上（frame[data-sidebar-collapsed]），<html> 上并没有。
 *
 * 要用规格要求的 html[data-sidebar-collapsed="true"]::backdrop 控制遮罩，
 * 就必须把那个状态「镜像」到 <html> 上。做法：只读监听 frame 的属性变化，
 * 把值同步成 "true" / 移除，**不写回、不改 DSH 的 DOM**。
 *   · 只增加一个 data-* 属性，零结构改动；
 *   · 用 MutationObserver 只观察 attributes，开销极低；
 *   · 大小写/布尔/空串统一归一为 "true" 或移除，保证 CSS 选择器能命中。
 */

window.__ModuleLoader__.load({
	id: "dsh-ayanami-skin",
	factory: function (require) {
		var module = { exports: {} };
		var exports = module.exports;

		var PACKAGE_ID = "dsh-ayanami-skin";

		/* --- 属性名（与 skin.css 一一对应） --- */
		var ATTR = "data-dsh-skin"; // 皮肤作用域
		var GO_ATTR = "data-dsh-skin-go"; // 顺序入场起跑枪
		var ARMED_ATTR = "data-dsh-skin-armed"; // ★新增：入场待命（元素已藏成动画起始态）
		var VALUE = "ayanami";

		/* 触发 preload 重新取色的「探针变量」：写一下立刻删掉，
		   只为在 body 上制造一次 style 属性变动（preload 只监听这个）。 */
		var CAPTION_TICK_VAR = "--dsh-ayanami-caption-tick";

		/* --- 侧栏折叠状态 / 遮罩控制（供 ::backdrop 修复使用） --- */
		var COLLAPSED_ATTR = "data-sidebar-collapsed"; // DSH 写在 frame 上，我们镜像到 <html>
		var COLLAPSED_MIRROR = "data-dsh-sidebar-collapsed"; // 可选：镜像副本，便于调试观察

		/* 遮罩控制变量（与 skin.css §12.1 一一对应，改名必须两边同步） */
		var BD_OPACITY_VAR = "--ayanami-backdrop-opacity";
		var BD_EVENTS_VAR = "--ayanami-backdrop-pointer-events";

		/* --- 右侧栏折叠：状态属性由官方写在 frame 上 ---
		 * 皮肤不再用 JS 监听，纯粹由 skin.css §14 的属性选择器处理：
		 *     :root[data-rightbar-collapsed] [data-sidebar-right-panel] { ... }
		 * 这里只保留属性名，供需要时查询（例如调试），不做任何监听。
		 */
		var RIGHTBAR_ATTR = "data-rightbar-collapsed";

		/* --- ★ 2026-10 第四轮：页面分流（skin.css §19 的主判定通道）-----------
		 * 工作页 = 插件页 / 插件详情弹窗 / 自动化任务页 / 上下文洞察（全屏坞）。
		 * 这些页面自动换 3.jpg 背景 + 拆毛玻璃；对话页维持原状。
		 *
		 * 为什么用 JS 写属性而不是纯 CSS :has()：
		 *   对话流式输出时 DOM 每秒变化上百次，html 上的 :has() 要对整棵树做
		 *   失效匹配，会成为常态开销（这也是「悬浮抖动」的来源之一）。
		 *   这里在 DOM 变动后 90ms 防抖算一次，结果写成 <html data-dsh-page="work">
		 *   —— 只是**属性**，不新增任何 DOM 节点，CSS 只读属性、零遍历。
		 *
		 * 判定标记全部来自 app.asar 实测（不是猜的）：
		 *   [data-shell-leading]      插件页 / 自动化页的整页挂载席
		 *                             （layout 包渲染，cordis-client-runner 注册）
		 *   [data-plugin-*-detail]    插件 / 包 / 能力行 / 市场 详情面板
		 *   [data-plugin-scope]       插件页分组容器（值 global / preset）
		 *   [data-sidebar-right-panel="fullscreen"]  右坞全屏（上下文洞察等）
		 * ★ 刻意排除 [data-session-schedule-tasks]：那是侧栏会话行的悬浮预览卡，
		 *   对话页也会渲染，写进来会让对话页误切背景。
		 * ★ 兜底：连会话输入框都不在 = 不是对话页（懒加载页 / 未知路由也能覆盖）。
		 */
		var PAGE_ATTR = "data-dsh-page";
		var PAGE_WORK = "work";
		var PAGE_DEBOUNCE_MS = 90;

		/**
		 * 「新会话空白初始态」标记（skin.css §21 的唯一闸门）。
		 *
		 * 只写属性、不新增 DOM：`<html data-dsh-blank>` 存在 = 空白态。
		 * 为什么不能只靠 CSS 读 `data-content-phase="hero"`：
		 *   相位是 React 算出来写到 DOM 上的，用户按下回车到 React 重渲染之间
		 *   有一个异步空档（提交 → 请求发出 → 状态更新）。那几十毫秒里
		 *   AYANAMI'S MESSAGE 还挂着，视觉上就是「消息已经发出去了，卡片还在」。
		 *   这里在 DOM 一变就直接摘属性，CSS 立刻失效，不用等 React。
		 * 反过来也成立：属性缺失时无论相位怎么变都不会画（fail-closed）。
		 */
		var BLANK_ATTR = "data-dsh-blank";
		var WORK_MARKERS = [
			"[data-shell-leading]",
			"[data-plugin-scope]",
			"[data-plugin-item-detail]",
			"[data-plugin-detail]",
			"[data-plugin-row-detail]",
			"[data-market-detail]",
			'[data-sidebar-right-panel="fullscreen"]',
		];
		/* --- 资源（由 Host 侧 lib/index.js 的 /ayanami-skin 路由提供） ---
		   ★ 必须排在 PAGE_BG_URL / HUD_BANNER_URL 之前：`var` 只是声明提升，
		     赋值仍是逐句执行，写反了拿到的是 undefined，URL 会变成
		     "undefined/3.jpg" —— 预热静默 404，切页时白闪照旧。 */
		var ASSET_BASE = "/ayanami-skin";
		/* 插件页背景（§19.1）；提前 decode，切页那一帧就能直接上屏，不会白闪 */
		var PAGE_BG_URL = ASSET_BASE + "/3.jpg";
		/* 新会话页顶部 HUD 横幅（§20）；同样预热，避免 hero 相首帧空一拍 */
		var HUD_BANNER_URL = ASSET_BASE + "/5.jpg";

		/* --- 时控（毫秒） --- */
		/* ★ 入场动画总时长：必须 ≥ skin.css §8.3 的最后一档
		   （400ms 延迟 + 560ms 时长 = 960ms）。armed 在这之后再摘，
		   保证动画播完才恢复官方默认态，摘除时零视觉变化。 */
		var ENTER_TOTAL_MS = 960;
		var ARMED_RELEASE_MS = ENTER_TOTAL_MS + 120;

		var state = {
			goFired: false,
			disposed: false,
			// ★ 交接 / 待命
			armedTimer: 0,
			armed: false,
			// 标题条重采的递增计数（nudgeCaptionColors 用）
			captionTick: 0,
			// 遮罩控制相关
			backdropSheetReady: false,
			backdropSheet: null,
			backdropStyleEl: null,
			// ★ 页面分流：3.jpg 已预热标记
			pageBgPreloaded: false,
			// ★ 新会话横幅：5.jpg 已预热标记
			hudBannerPreloaded: false,
		};

		/* ------------------------------------------------------------------ */
		/* 工具：全部自带 try/catch，绝不把异常抛给 DSH 加载器                */
		/* ------------------------------------------------------------------ */

		function html() {
			try {
				return typeof document !== "undefined" ? document.documentElement : null;
			} catch (e) {
				return null;
			}
		}

		function setAttr(name, value) {
			try {
				var doc = html();
				if (doc) doc.setAttribute(name, value);
			} catch (e) {
				/* ignore */
			}
		}

		function removeAttr(name) {
			try {
				var doc = html();
				if (doc) doc.removeAttribute(name);
			} catch (e) {
				/* ignore */
			}
		}

		function hasAttr(name) {
			try {
				var doc = html();
				return !!doc && doc.hasAttribute(name);
			} catch (e) {
				return false;
			}
		}

		function query(name) {
			try {
				return new URLSearchParams(location.search).get(name);
			} catch (e) {
				return null;
			}
		}

		function prefersReducedMotion() {
			try {
				return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
			} catch (e) {
				return false;
			}
		}

		/** ?noskin=1 临时关闭皮肤。 */
		function skinDisabled() {
			var v = query("noskin");
			if (v === null) return false;
			v = String(v).trim().toLowerCase();
			return v === "" || v === "1" || v === "true" || v === "yes" || v === "on";
		}

		function warn(msg) {
			try {
				console.warn("[" + PACKAGE_ID + "] " + msg);
			} catch (e) {
				/* ignore */
			}
		}

		/* ------------------------------------------------------------------ */
		/* 起跑枪：开始顺序入场                                                */
		/* ------------------------------------------------------------------ */

		/**
		 * ★ 2026-10 重写：起跑 + 待命态释放。
		 *
		 * ── 只在「真的 armed 过」时才打 go ──────────────────────────────────
		 * 这是本版最关键的一条约束，防止加载时整屏闪一下：
		 *
		 *   减少动效等跳过入场的路径**不会 armed**，元素保持官方可见态（opacity:1）。
		 *   如果这时照样打 go，入场动画会以 fill-mode:both 的反向填充
		 *   把元素瞬间压到 opacity:0，再淡回来 —— 就是「先闪没再长回来」。
		 *
		 *   所以：armed 是入场动画的**前置条件**。没 armed = 没有起点态
		 *   = 不打 go = 元素一直是官方原样。CSS 侧也因此只需依赖 go
		 *   （因为 go 出现就必然意味着 armed 曾经出现过）。
		 *
		 * ── 顺序 ────────────────────────────────────────────────────────────
		 *   1. 打 [data-dsh-skin-go]   —— 入场动画从此刻起算；
		 *   3. armed 保留到动画播完（scheduleArmedRelease）。
		 *      armed 提供起点态，go 的动画在层叠上压过它，两者共存无冲突。
		 */
		function fireGo() {
			if (state.disposed || state.goFired) return;
			state.goFired = true;

			// 只有进入过待命态才起跑动画；否则保持官方原样（零闪）
			if (state.armed) {
				setAttr(GO_ATTR, "1");
				scheduleArmedRelease(); // 动画播完后摘 armed
			}

			// 原生标题条：补一次重采，让 preload 用皮肤令牌重绘窗口按钮，
			// 避免按钮停在官方配色上与皮肤背景不协调。
			nudgeCaptionColorsLater();
		}

		/**
		 * 入场待命：把入场元素预先藏成动画起始态。
		 *
		 * 调用时机：皮肤就绪、起跑入场之前。目的：让「隐藏 → 淡入」的
		 * 隐藏那一步发生在用户可能看到界面之前，配合 fireGo 的起跑枪，
		 * 得到一次干净的顺序入场，而不是「先闪没再长回来」。
		 *
		 * 安全前提：已 disposed / 已 armed / 已起跑 时一律不重复 armed。
		 *
		 * @returns {boolean} 是否成功进入待命态
		 */
		function armEnter() {
			if (state.disposed || state.armed || state.goFired) return false;
			state.armed = true;
			setAttr(ARMED_ATTR, "1");
			return true;
		}

		/** 摘掉待命态，元素回到官方默认可见态（动画的 to 与默认态一致，零跳变）。 */
		function disarmEnter() {
			if (state.armedTimer) {
				try {
					clearTimeout(state.armedTimer);
				} catch (e) {
					/* ignore */
				}
				state.armedTimer = 0;
			}
			state.armed = false;
			removeAttr(ARMED_ATTR);
		}

		/**
		 * 动画播完再摘 armed。
		 *
		 * 为什么要等：armed 提供了动画的「起始态」，如果动画还在跑就摘掉，
		 * 元素会在中途回到 opacity:1 → 正在淡入的组件突然全亮，就是「跳变」。
		 * 960ms（§8.3 最后一档的 400ms 延迟 + 560ms 时长）之后动画已全部
		 * 结束在 to 态，此时摘 armed 与不摘在视觉上完全一致。
		 *
		 * 用 setTimeout 而不是 animationend：每个组件的 animationend 时间
		 * 不同，而且动画可能因为元素被 React 重建而根本不触发；
		 * 固定时长 + 兜底最可靠。标签页隐藏时 setTimeout 会被节流，
		 * 但那正好：用户看不到，晚点摘也无所谓。
		 */
		function scheduleArmedRelease() {
			if (!state.armed) return;
			try {
				if (state.armedTimer) clearTimeout(state.armedTimer);
				state.armedTimer = setTimeout(disarmEnter, ARMED_RELEASE_MS);
			} catch (e) {
				disarmEnter();
			}
		}

		/* ------------------------------------------------------------------ */
		/* 原生窗口按钮（最小化 / 最大化 / 关闭）                              */
		/* ------------------------------------------------------------------ */

		/**
		 * 逼 DSH 的 preload 重新采集一次标题栏配色。
		 *
		 * ── 为什么需要「戳一下」──────────────────────────────────────────────
		 * 这三个按钮是 Windows 画的（Electron WCO），不在 DOM 里，CSS 选不中。
		 * 它们的配色由 preload（app.asar → lib/preload-app.cjs 的
		 * syncWindowsAppearance）读取 body 里一个隐藏探针的 computed style，
		 * 再通过 IPC 交给主进程 setTitleBarOverlay() 重绘。
		 *
		 * 但 preload **只在**这三种变动时重发：
		 *   · html[lang]
		 *   · body 的 data-ds-dark-theme 或 style 属性
		 *   · <head> 的 childList / 子树 / characterData
		 * 「html 上多了个 data-dsh-skin」并不在其中。
		 *
		 * 于是就有了「按钮色差」：preload 首次采样发生在皮肤作用域打上之前，
		 * 读到的是**官方**配色；之后皮肤把 --dsw-specific-sidebar-fill /
		 * --dsw-alias-label-primary 全改了，探针的 computed 值早已是对的，
		 * 但没有任何被监听的变动 → 按钮永远停在官方色上，跟皮肤背景不协调。
		 *
		 * 修法：在 body 上写一个自定义属性再立刻删掉，制造一次 style 变动。
		 * 这一下同时解决两件事：
		 *   · 皮肤就绪后重采 → 按钮换成皮肤配色（修色差）；
		 *   · §8.6 的探针改色生效 → 开场期间按钮消失 / 结束后重新出现。
		 * preload 侧自带去重（值没变就不发 IPC），多点几次也无害。
		 *
		 * ★ 全程只碰 body.style 上一个临时变量，不新增节点、不改别人的样式。
		 */
		function nudgeCaptionColors() {
			try {
				var b = document.body;
				if (!b || !b.style) return false;
				state.captionTick = (state.captionTick || 0) + 1;
				b.style.setProperty(CAPTION_TICK_VAR, String(state.captionTick));
				b.style.removeProperty(CAPTION_TICK_VAR);
				return true;
			} catch (e) {
				return false;
			}
		}

		/** 同上，但 body 还没建好时挂在 DOMContentLoaded 上补一次（幂等）。 */
		function nudgeCaptionColorsLater() {
			if (nudgeCaptionColors()) return;
			try {
				if (document.readyState === "loading") {
					document.addEventListener("DOMContentLoaded", function () {
						nudgeCaptionColors();
					}, { once: true });
					return;
				}
			} catch (e) {
				/* ignore */
			}
			// readyState 已过、body 却仍拿不到：等一拍再试一次
			try {
				setTimeout(nudgeCaptionColors, 0);
			} catch (e) {
				/* ignore */
			}
		}

		/* ------------------------------------------------------------------ */
		/* 侧栏折叠状态镜像 → <html data-sidebar-collapsed>                    */
		/* ------------------------------------------------------------------ */

		/**
		 * 把 DSH 写在 frame 上的折叠状态同步到 <html> 上。
		 *
		 * 为什么需要：遮罩是 ::backdrop，宿主是 <html>，而 skin.css §12 的
		 * 修复规则写的是 html[data-sidebar-collapsed="true"]::backdrop。
		 * 如果不镜像，html 上永远没有这个属性，规则就永远不生效。
		 *
		 * 只做三件事，全部无损：
		 *   1. 读 frame 的属性（只读，不写 frame）
		 *   2. 在 <html> 上加/删同一个属性名
		 *   3. 归一化取值：布尔/空串/1/true 全部统一成 "true"
		 */
		function readCollapsedFrom(node) {
			try {
				if (!node || !node.getAttribute) return false;
				if (!node.hasAttribute(COLLAPSED_ATTR)) return false;
				var raw = node.getAttribute(COLLAPSED_ATTR);
				// 无值（空串）、"1"、"true" 都算折叠；"false"/"0" 算展开
				if (raw === null) return false;
				var v = String(raw).trim().toLowerCase();
				return v === "" || v === "1" || v === "true" || v === "yes" || v === "on";
			} catch (e) {
				return false;
			}
		}

		/** 找到承载折叠状态的 frame（官方是 AppFrame 根节点）。 */
		function findFrame() {
			try {
				// 优先找「自己带 data-sidebar-collapsed」的那个元素
				var direct = document.querySelector("[" + COLLAPSED_ATTR + "]");
				if (direct) return direct;
				// 否则找 AppFrame 根节点（类名含 frame）
				var cands = document.querySelectorAll('[class*="frame"]');
				for (var i = 0; i < cands.length; i++) {
					// 排除 frame 内部的子元素，只取第一层
					if (!cands[i].parentElement ||
						!cands[i].parentElement.className ||
						String(cands[i].parentElement.className).indexOf("frame") < 0) {
						return cands[i];
					}
				}
			} catch (e) {
				/* ignore */
			}
			return null;
		}

		/**
		 * 安装左侧栏折叠状态监听（**仅用于 ::backdrop 遮罩**）。
		 *
		 * ⚠ 与右侧栏不同：右栏折叠已改为纯 CSS（skin.css §14），
		 *   本函数只服务于「左侧遮罩」这一个 JS 才能解决的问题。
		 *
		 * ── 为什么遮罩必须用 JS ──────────────────────────────────────────────
		 * ::backdrop 是伪元素：
		 *   · 不能用 element.style 内联设置（伪元素没有 style 对象）；
		 *   · 只能由样式表规则控制，而样式表规则需要 <html> 上有对应属性；
		 *   · 但 DSH 把折叠状态写在 **frame** 上，<html> 上没有。
		 * 所以必须用 JS 把状态「镜像」到 <html>，再配合 CSS 变量控制遮罩。
		 *
		 * ── 双通道 ──────────────────────────────────────────────────────────
		 *   ① 同步通道：包装 frame 的 setAttribute / removeAttribute，
		 *      在官方写入的同一调用栈内完成镜像 → 不会闪白帧。
		 *   ② 异步通道：MutationObserver 兜底（React 绕过实例方法时补上）。
		 *
		 * 两条通道都只「读 frame、写 <html>」，绝不回写 frame。
		 *
		 * @returns {Function} 卸载函数
		 */
		function installCollapsedMirror() {
			var observers = [];
			var attached = [];
			var patched = [];

			/** 同步包装：接管一个元素上的属性写入。 */
			function patchSync(node) {
				if (!node || patched.some(function (p) { return p.node === node; })) return;
				try {
					var origSet = node.setAttribute;
					var origRemove = node.removeAttribute;
					if (typeof origSet !== "function" || typeof origRemove !== "function") return;

					node.setAttribute = function (name, value) {
						var r = origSet.apply(this, arguments);
						try {
							if (String(name) === COLLAPSED_ATTR) {
								applyBackdrop(readCollapsedFrom(this));
							}
						} catch (e) {
							/* ignore */
						}
						return r;
					};
					node.removeAttribute = function (name) {
						var r = origRemove.apply(this, arguments);
						try {
							if (String(name) === COLLAPSED_ATTR) {
								applyBackdrop(readCollapsedFrom(this));
							}
						} catch (e) {
							/* ignore */
						}
						return r;
					};

					patched.push({ node: node, set: origSet, remove: origRemove });
				} catch (e) {
					/* 某些环境不允许改写实例方法：忽略，交给 MutationObserver */
				}
			}

			function attach(node) {
				if (!node || attached.indexOf(node) >= 0) return;
				try {
					patchSync(node);
					var mo = new MutationObserver(function () {
						applyBackdrop(readCollapsedFrom(node));
					});
					mo.observe(node, { attributes: true, attributeFilter: [COLLAPSED_ATTR] });
					observers.push(mo);
					attached.push(node);
					// 挂上时先同步一次当前状态
					applyBackdrop(readCollapsedFrom(node));
				} catch (e) {
					/* ignore */
				}
			}

			// 立刻尝试；frame 可能还没挂载，DOMContentLoaded 后补
			attach(findFrame());
			try {
				if (document.readyState === "loading") {
					document.addEventListener("DOMContentLoaded", function () {
						attach(findFrame());
					}, { once: true });
				}
			} catch (e) {
				/* ignore */
			}

			// React 可能在路由切换时重建 frame，用轻量 observer 补挂
			var bodyMo = null;
			try {
				bodyMo = new MutationObserver(function () {
					var f = findFrame();
					if (f && attached.indexOf(f) < 0) attach(f);
				});
				if (document.body) {
					bodyMo.observe(document.body, { childList: true, subtree: false });
				}
			} catch (e) {
				/* ignore */
			}

			return function () {
				// 还原被包装的方法
				for (var p = 0; p < patched.length; p++) {
					try {
						if (patched[p].node.setAttribute) patched[p].node.setAttribute = patched[p].set;
						if (patched[p].node.removeAttribute)
							patched[p].node.removeAttribute = patched[p].remove;
					} catch (e) {
						/* ignore */
					}
				}
				for (var i = 0; i < observers.length; i++) {
					try {
						observers[i].disconnect();
					} catch (e) {
						/* ignore */
					}
				}
				try {
					if (bodyMo) bodyMo.disconnect();
				} catch (e) {
					/* ignore */
				}
				// 卸载时清掉镜像属性
				try {
					var doc = html();
					if (doc) {
						doc.removeAttribute(COLLAPSED_ATTR);
						doc.removeAttribute(COLLAPSED_MIRROR);
					}
				} catch (e) {
					/* ignore */
				}
			};
		}

		/**
		 * ★ 核心：按折叠状态控制弹窗遮罩（::backdrop）。
		 *
		 * ── 为什么要用 JS，而不是纯 CSS ────────────────────────────────────
		 * 实测结论（Edge/Chromium）：
		 *
		 *   ① ::backdrop 由「进入 top layer 的元素」自动生成，宿主是 <html>；
		 *   ② **不能**用 element.style 内联设置它 ——
		 *      element.style 只作用于元素本身，伪元素没有 style 对象；
		 *      element.style.setProperty('::backdrop', ...) 会被静默忽略
		 *      （不报错，但完全不生效，这是最难排查的一类问题）；
		 *   ③ **可以**由样式表规则控制（<style> 或 adoptedStyleSheets）。
		 *
		 * 上一版的纯 CSS 方案写的是：
		 *      html[data-sidebar-collapsed="true"]::backdrop { opacity:0 !important }
		 * 该规则本身有效，但它要求 <html> 上真的存在这个属性；
		 * 而 DSH 把折叠状态写在 **frame 元素**上 —— <html> 上并没有。
		 * 既然无论如何都要用 JS 把状态同步过去，不如把「开关」也一并交给 JS，
		 * 避免「镜像属性 + 属性选择器 + !important」三套机制互相牵制。
		 *
		 * ── 本函数怎么控 ────────────────────────────────────────────────────
		 * 不增删 DOM 节点，也不改 DSH 的任何元素样式，只做两件事：
		 *   1. 在 <html> 上写两个 CSS 变量（--ayanami-backdrop-opacity /
		 *      --ayanami-backdrop-pointer-events）；
		 *   2. 首次调用时通过 adoptedStyleSheets 注入一条使用这两个变量的
		 *      ::backdrop 规则（不产生 <style> 节点；不支持时回退到 <style>）。
		 *
		 * 于是「隐藏遮罩」= 把变量改成 0 / none，
		 *      「显示遮罩」= 把变量改回 1 / auto。
		 * 全程只改变量值，不反复增删样式表，切换开销接近零。
		 *
		 * ── 容错 ────────────────────────────────────────────────────────────
		 * 任何一步失败都保持「遮罩正常显示」（变量默认值 1 / auto），
		 * 绝不会因为插件异常而误伤界面。
		 *
		 * @param {boolean} collapsed 侧栏是否折叠
		 */
		function applyBackdrop(collapsed) {
			try {
				var doc = html();
				if (!doc) return;

				// 第一次调用时准备好 ::backdrop 规则
				ensureBackdropSheet();

				// 写变量：折叠 → 0 / none；展开 → 1 / auto
				doc.style.setProperty(BD_OPACITY_VAR, collapsed ? "0" : "1");
				doc.style.setProperty(BD_EVENTS_VAR, collapsed ? "none" : "auto");

				// 同步镜像属性，供 CSS 侧的「即时兜底」规则（skin.css §12.3）使用。
				// 这一步只增加一个 data-* 属性，零结构改动。
				if (collapsed) {
					if (doc.getAttribute(COLLAPSED_ATTR) !== "true") {
						doc.setAttribute(COLLAPSED_ATTR, "true");
					}
					doc.setAttribute(COLLAPSED_MIRROR, "true");
				} else {
					if (doc.hasAttribute(COLLAPSED_ATTR)) doc.removeAttribute(COLLAPSED_ATTR);
					doc.removeAttribute(COLLAPSED_MIRROR);
				}
			} catch (e) {
				/* 失败就保持默认：遮罩正常显示，界面不受影响 */
			}
		}

		/**
		 * 准备 ::backdrop 的控制规则（只执行一次）。
		 *
		 * 优先 adoptedStyleSheets：它是纯 CSSOM 对象，**不产生 DOM 节点**。
		 * 老浏览器不支持时回退到 <style>（会多一个节点，但只多这一个，
		 * 且挂在 <head> 里不参与布局；卸载时一并移除）。
		 */
		function ensureBackdropSheet() {
			if (state.backdropSheetReady) return;
			state.backdropSheetReady = true;

			var css =
				"html::backdrop{" +
				"opacity:var(" + BD_OPACITY_VAR + ",1)!important;" +
				"pointer-events:var(" + BD_EVENTS_VAR + ",auto)!important;" +
			"background-color:var(--ayanami-backdrop-bg,rgba(252,253,253,.86));" +
				"}";

			// ① 首选：adoptedStyleSheets（无 DOM 节点）
			try {
				if (typeof CSSStyleSheet === "function" && "adoptedStyleSheets" in document) {
					var sheet = new CSSStyleSheet();
					sheet.replaceSync(css);
					document.adoptedStyleSheets = document.adoptedStyleSheets.concat([sheet]);
					state.backdropSheet = sheet;
					return;
				}
			} catch (e) {
				/* 落到 <style> 回退 */
			}

			// ② 回退：动态 <style>
			try {
				var st = document.createElement("style");
				st.setAttribute("data-dsh-ayanami-skin", "backdrop");
				st.textContent = css;
				(document.head || document.documentElement).appendChild(st);
				state.backdropStyleEl = st;
			} catch (e) {
				/* 两条路都失败：skin.css §12.2 的静态规则仍能兜住 */
			}
		}

		/** 卸载时清理遮罩控制，把页面还回原生状态。 */
		function disposeBackdrop() {
			try {
				state.backdropSheetReady = false;
				// 移除注入的样式表
				if (state.backdropSheet) {
					document.adoptedStyleSheets = document.adoptedStyleSheets.filter(function (s) {
						return s !== state.backdropSheet;
					});
					state.backdropSheet = null;
				}
				if (state.backdropStyleEl) {
					if (state.backdropStyleEl.parentNode) {
						state.backdropStyleEl.parentNode.removeChild(state.backdropStyleEl);
					}
					state.backdropStyleEl = null;
				}
				// 清掉变量与镜像属性，避免把状态留给下一个插件
				var doc = html();
				if (doc) {
					doc.style.removeProperty(BD_OPACITY_VAR);
					doc.style.removeProperty(BD_EVENTS_VAR);
					doc.removeAttribute(COLLAPSED_ATTR);
					doc.removeAttribute(COLLAPSED_MIRROR);
				}
			} catch (e) {
				/* ignore */
			}
		}

		/* ------------------------------------------------------------------ */
		/* 右侧栏折叠：已改为纯 CSS 方案（见 skin.css §14）                    */
		/* ------------------------------------------------------------------ */
		/*
		 * ★ 2026-10 变更：此处原有的 JS 监听全部移除。
		 *
		 * 移除的原因（需求要求「纯 CSS 根治」）：
		 *   1. 折叠状态属性由官方写在 frame 上，CSS 属性选择器本就能直接选中，
		 *      不需要 JS 中转；
		 *   2. JS 动态写内联样式有几个固有代价：
		 *      · 需要记录/还原原值，逻辑复杂且容易在 React 重渲染后失效；
		 *      · 必须先包装 setAttribute 才能消除一帧白闪，属于侵入式手段；
		 *      · 节点被 React 替换后内联样式丢失，要额外用 MutationObserver 补。
		 *   3. 纯 CSS 没有时序问题：属性一变，样式同一帧生效，天然无白闪。
		 *
		 * 现在的做法：skin.css §14 用
		 *   :root[data-rightbar-collapsed] [data-sidebar-right-panel]
		 *   :root[data-rightbar-collapsed] [data-sidebar-right-guide]
		 *   :root[data-rightbar-collapsed] .detailsCol
		 * 直接在折叠态把三层宽高归零、透明、禁点，展开时规则自动失效、
		 * 官方样式自然恢复 —— 无需任何还原逻辑。
		 *
		 * 已删除的函数（如后续需要可参考 git 历史）：
		 *   applyRightPanel / applyRightPanelDebounced / readRightbarCollapsed
		 *   collectRightPanelNodes / setRightPanelState / disposeRightPanel
		 *   installRightPanelWatch
		 *
		 * 注意：state 中原有的 rpRaf / rpTimer 防抖字段也已一并移除。
		 */

		/* ------------------------------------------------------------------ */
		/* 挂载                                                                */
		/* ------------------------------------------------------------------ */

		/* ------------------------------------------------------------------ */
		/* 页面分流：<html data-dsh-page="work">（skin.css §19 的主判定通道）   */
		/* ------------------------------------------------------------------ */

		/**
		 * 提前把一张图解码进内存（3.jpg 插件页背景 / 5.jpg 新会话横幅）。
		 *
		 * background-image 是惰性解码的：等到切换属性那一帧才发起加载，
		 * 就会出现「先闪一帧兜底色、图才出现」。这里在插件启动时就用游离的
		 * Image 对象预热（不插入 DOM，不违反「不新增 DOM」的约束），
		 * decode() 完成即已进入内存，切页那一帧可直接上屏。
		 * 全程 fail-open：解码失败也只是没预热成功，CSS 仍会按需加载。
		 *
		 * @param {string} url   资源地址（/ayanami-skin/xxx.png）
		 * @returns {boolean}    是否已经处理过（重复调用直接跳过）
		 */
		function predecodeImage(url) {
			try {
				if (typeof Image !== "function") return false;
				var img = new Image();
				img.src = url;
				if (typeof img.decode === "function") {
					var p = img.decode();
					if (p && typeof p.then === "function") {
						p.then(null, function () {
							/* 解码失败无所谓：CSS 仍会按需加载 */
						});
					}
				}
				return true;
			} catch (e) {
				return false;
			}
		}

		/**
		 * 预热两个「切相即用」的大图。
		 * 用 state 上的布尔位去重，避免每次 flush 都新建 Image 对象。
		 */
		function predecodeStaticAssets() {
			if (!state.pageBgPreloaded) {
				state.pageBgPreloaded = true;
				predecodeImage(PAGE_BG_URL);
			}
			if (!state.hudBannerPreloaded) {
				state.hudBannerPreloaded = true;
				predecodeImage(HUD_BANNER_URL);
			}
		}

		/**
		 * 当前是不是「新会话空白初始态」（skin.css §21 的闸门）。
		 *
		 * 判据三条，全部只读、零副作用：
		 *   ① 不是工作页（插件 / 自动化 / 详情都不算对话页）；
		 *   ② 有 ConversationRoot 的 body，且 data-content-phase 缺失或为 "hero"
		 *      —— hero 相 = 没有 sessionId，或 session 还没发出第一条消息；
		 *   ③ 输入卡已经在（排除懒加载中的骨架屏 / 未知路由）。
		 * ★ 刻意不去数「有没有消息节点」：消息列表的类名与 data-* 都带构建哈希，
		 *   官方也没暴露稳定属性，靠 :has() 去数反而是最脆的一环。
		 *   相位本身就是权威判据，②已经足够。
		 *
		 * @param {boolean} [isWorkPage] 由调用方算好的工作页判定（省一次遍历）
		 */
		function detectBlankSession(isWorkPage) {
			try {
				var body = document.body;
				if (!body) return false;
				var isWork = typeof isWorkPage === "boolean" ? isWorkPage : detectWorkPage();
				if (isWork) return false;
				var content = body.querySelector("[data-conversation-content]");
				if (!content) return false;
				var phase = content.getAttribute("data-content-phase");
				if (phase && phase !== "hero") return false;
				return !!body.querySelector("[data-composer-card]");
			} catch (e) {
				return false;
			}
		}

		/**
		 * 兼容壳：老代码里叫这个名字的调用点只有一处（apply 里的首次预热）。
		 * 现在两个大图一起预热，直接转到 predecodeStaticAssets。
		 * ★ 保留这个名字是为了让 diff 里「谁在什么时候预热」一目了然；
		 *   如果将来只有一处调用，可以整块删掉、直接调 predecodeStaticAssets。
		 */
		function predecodePageBackground() {
			predecodeStaticAssets();
		}

		/**
		 * 当前是不是「工作页」。
		 *
		 * 三层判定，全部只读、零副作用：
		 *   ① 页面级标记命中（且不在侧栏内）→ 是；
		 *   ② 右坞全屏（上下文洞察等）→ 是；
		 *   ③ 兜底：连会话输入框都不在 → 不是对话页 → 是。
		 *
		 * ① 里要求「不在侧栏内」是为了排除侧栏自己渲染的同名组件，
		 *   例如侧栏会话行的悬浮任务预览卡 —— 那是对话页的一部分。
		 */
		function detectWorkPage() {
			try {
				var body = document.body;
				if (!body) return false;
				for (var i = 0; i < WORK_MARKERS.length; i++) {
					var els = body.querySelectorAll(WORK_MARKERS[i]);
					for (var j = 0; j < els.length; j++) {
						var el = els[j];
						if (typeof el.closest === "function" && el.closest('[data-slot="sidebar"]')) continue;
						return true;
					}
				}
				/* 兜底：对话页一定有输入框。这里不区分「加载中」——
				   短暂误判会由防抖自行收敛，且入场前元素仍是官方态。 */
				return !body.querySelector("[data-composer-card]");
			} catch (e) {
				return false;
			}
		}

		/**
		 * 安装页面分流观察器。
		 *
		 * ── 为什么要防抖 ──────────────────────────────────────────────────────
		 * React 每次状态更新都会触发 childList / attributes 变动，对话流式输出时
		 * 一秒几十次。检测本身是 querySelectorAll（很快），但每次都写属性会让
		 * 样式失效计算跟着抖。90ms 防抖后，一秒最多 11 次、且值不变时直接跳过。
		 *
		 * ── 为什么 observe body 的 subtree ────────────────────────────────────
		 * 插件页 / 详情弹窗 / 右坞面板都挂在 body 子树的任意深度，
		 * attributes 过滤掉无关的 style 变动，只看 class（面板挂载会改 class）。
		 *
		 * @returns {Function} 卸载函数
		 */
		function installPageScope() {
			var doc = html();
			if (!doc || typeof MutationObserver !== "function") return function () {};

			var timer = 0;

			function flush() {
				timer = 0;
				/* isWork 提到 try 外面：空白态判定要用同一个结果，
				   不能在 detectBlankSession 里再跑一遍 detectWorkPage
				   （那是 7 个 querySelectorAll + 若干 closest，流式输出时
				     一秒 11 次，省一半是一半）。 */
				var isWork = false;
				try {
					isWork = detectWorkPage();
					if (isWork) {
						if (doc.getAttribute(PAGE_ATTR) !== PAGE_WORK) {
							setAttr(PAGE_ATTR, PAGE_WORK);
						}
					} else if (doc.getAttribute(PAGE_ATTR) === PAGE_WORK) {
						removeAttr(PAGE_ATTR);
					}
				} catch (e) {
					/* ignore */
				}

				/* 空白态标记（§21 的闸门）：与页面分流共用同一次防抖，
				   不多开一个 MutationObserver —— 两次遍历的代价不值得。
				   ★ 只在「值真的变了」时写 DOM，避免每次 stream 都触发
				     一次属性回流（属性写入本身会失效样式，写平了才安全）。 */
				try {
					var isBlank = detectBlankSession(isWork);
					var hasBlank = doc.hasAttribute(BLANK_ATTR);
					if (isBlank && !hasBlank) {
						setAttr(BLANK_ATTR, "");
					} else if (!isBlank && hasBlank) {
						removeAttr(BLANK_ATTR);
					}
				} catch (e) {
					/* ignore */
				}
			}

			function schedule() {
				if (timer) return;
				try {
					timer = setTimeout(flush, PAGE_DEBOUNCE_MS);
				} catch (e) {
					flush();
				}
			}

			/* 首次立即算一次：插件启动时如果正好停在工作页（刷新恢复），
			   不能等第一次 DOM 变动才切换背景。 */
			flush();

			var mo = new MutationObserver(schedule);
			try {
				/* attributeFilter 里必须带 data-content-phase：
				   它就是「hero → settling → active」这条相位的落点，也是
				   §21 最主要的隐藏信号。只监听 class 的话，提交消息后
				   相位变了我们却收不到通知，只能等下一次 childList 变动
				   —— 那可能已经过去好几帧，卡片会「赖」在屏幕上。 */
				mo.observe(document.body, {
					childList: true,
					subtree: true,
					attributes: true,
					attributeFilter: ["class", "data-content-phase"],
				});
			} catch (e) {
				/* ignore */
			}

			return function () {
				try {
					if (timer) clearTimeout(timer);
					mo.disconnect();
				} catch (e) {
					/* ignore */
				}
				try {
					if (doc.getAttribute(PAGE_ATTR) === PAGE_WORK) doc.removeAttribute(PAGE_ATTR);
				} catch (e) {
					/* ignore */
				}
				try {
					if (doc.hasAttribute(BLANK_ATTR)) doc.removeAttribute(BLANK_ATTR);
				} catch (e) {
					/* ignore */
				}
			};
		}

		/**
		 * 不依赖任何服务：声明 [] 而不是写一堆服务名。
		 * 声明了没人 provide 的服务会让 fiber 停在 PENDING，拖住整棵插件树。
		 */
		var inject = [];

		function apply(ctx) {
			try {
				// ---- ?noskin=1：整页关闭 --------------------------------------
				if (skinDisabled()) {
					release();
					return;
				}

				setAttr(ATTR, VALUE);

				// ---- ★ 原生窗口按钮：先修正一次配色（修「按钮色差」）--------
				// preload 的首次取色很可能发生在 data-dsh-skin 打上之前，
				// 读到的是官方配色。这里补一次重采，让 WCO 立刻用皮肤令牌重绘；
				// 否则按钮会一直停在官方色上，与皮肤背景明显不协调。
				nudgeCaptionColorsLater();

				// ---- ★ 侧栏折叠状态镜像（::backdrop 修复的前提）--------------
				// 必须在其它逻辑之前装上：遮罩可能在界面首帧就存在，
				// 越早镜像，越不会出现「白雾闪一下再消失」。
				var unmirror = null;
				try {
					unmirror = installCollapsedMirror();
				} catch (e) {
					warn("collapsed mirror failed: " + e);
				}

				// ---- 右侧栏折叠：已改为纯 CSS（skin.css §14），此处无需挂载 ----

				// ---- ★ 页面分流（skin.css §19 的主判定通道）------------------
				// 提前预热 3.jpg，再装观察器；首帧就落在工作页（刷新恢复）时
				// 也能立刻切背景，不会等第一次 DOM 变动。
				predecodePageBackground();
				var unpage = null;
				try {
					unpage = installPageScope();
				} catch (e) {
					warn("page scope failed: " + e);
				}

				// ---- 开场动画已去除：不再播放开机视频，直接进入顺序入场 ----
				// 减少动效时跳过入场动画，元素直接呈现最终态。
				if (prefersReducedMotion()) {
					fireGo();
				} else {
					armEnter();
					fireGo();
				}

				// ---- 卸载清理 ------------------------------------------------
				if (ctx && typeof ctx.effect === "function") {
					ctx.effect(function () {
						return function () {
							state.disposed = true;
							try {
								if (unmirror) unmirror();
							} catch (e) {
								/* ignore */
							}
							try {
								if (unpage) unpage();
							} catch (e) {
								/* ignore */
							}
							release();
						};
					});
				}
			} catch (e) {
				// 任何异常都不能让插件崩：先把界面放出来
				warn("client init failed: " + e);
				try {
					state.disposed = false;
					fireGo();
				} catch (_) {
					/* ignore */
				}
			}
		}

		/** 关掉皮肤：摘属性 + 清镜像。 */
		function release() {
			disposeBackdrop();
			/* ★ armed 必须一起摘：否则元素会停在 opacity:0 的动画起始态，
			   ?noskin=1 之后整屏空白 —— 这是本版最容易踩的坑。 */
			disarmEnter();

			// 触发 preload 用皮肤令牌重采一次标题条配色
			nudgeCaptionColors();

			removeAttr(GO_ATTR);
			removeAttr(COLLAPSED_ATTR);
			removeAttr(COLLAPSED_MIRROR);
			/* ★ 页面分流属性也一并摘掉：?noskin=1 之后 §19 的 3.jpg 背景
			   必须跟着失效，否则皮肤「关不干净」。
			   §21 的空白态标记同理：留着它，AYANAMI'S MESSAGE 会在
			   ?noskin=1 之后继续画在官方界面上。 */
			removeAttr(PAGE_ATTR);
			removeAttr(BLANK_ATTR);
			try {
				var doc = html();
				if (doc && doc.getAttribute(ATTR) === VALUE) doc.removeAttribute(ATTR);
			} catch (e) {
				/* ignore */
			}
		}

		exports.apply = apply;
		exports.inject = inject;

		// 供预览页 / 调试使用：不依赖 DSH 也能手动重放一次顺序入场
		exports.replay = function () {
			state.goFired = false;
			disarmEnter(); // 重放前先归零，否则第二轮不会有「待命 → 淡入」
			removeAttr(GO_ATTR);
			armEnter();
			fireGo();
		};

		return module.exports;
	},
});
