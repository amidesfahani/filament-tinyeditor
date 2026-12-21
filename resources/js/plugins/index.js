// TinyMCE plugins shipped with the package. Add their names to a profile's `plugins` and `toolbar`:
//   newline        empty paragraph after (Alt+Enter) or before (Alt+Shift+Enter) the current block
//   mediaratio     responsive aspect ratio for a selected video or iframe
//   custom_iframe  insert an iframe from a URL (YouTube and Vimeo links become embeds)

const RATIOS = ['16 / 9', '4 / 3', '1 / 1', '21 / 9', '9 / 16'];

// The top-level block that holds the caret (a table, figure, accordion, paragraph ...).
const topBlock = (editor) => {
	const body = editor.getBody();
	let node = editor.selection.getNode();
	while (node && node.parentNode && node.parentNode !== body) node = node.parentNode;
	return node && node !== body && node.parentNode === body ? node : null;
};

const newline = (editor) => {
	const insert = (before) => {
		const block = topBlock(editor);
		const paragraph = editor.dom.create('p', {}, '<br data-mce-bogus="1">');
		editor.undoManager.transact(() => {
			if (block) block.parentNode.insertBefore(paragraph, before ? block : block.nextSibling);
			else editor.getBody().appendChild(paragraph);
		});
		editor.selection.setCursorLocation(paragraph, 0);
		editor.nodeChanged();
	};

	editor.addCommand('mceNewLineAfter', () => insert(false));
	editor.addCommand('mceNewLineBefore', () => insert(true));
	editor.addShortcut('alt+13', 'New line after the block', 'mceNewLineAfter');
	editor.addShortcut('alt+shift+13', 'New line before the block', 'mceNewLineBefore');
	editor.ui.registry.addButton('newline', { icon: 'chevron-down', tooltip: 'New line after the block (Alt+Enter)', onAction: () => editor.execCommand('mceNewLineAfter') });
	editor.ui.registry.addButton('newlinebefore', { icon: 'chevron-up', tooltip: 'New line before the block (Alt+Shift+Enter)', onAction: () => editor.execCommand('mceNewLineBefore') });
};

// The selected video or iframe: the media plugin shows iframes as a preview <span> it turns back on save.
const selectedMedia = (editor, node = editor.selection.getNode()) =>
	editor.dom.getParent(node, 'span.mce-preview-object, iframe, video', editor.getBody());

const mediaratio = (editor) => {
	const apply = (ratio) => {
		const media = selectedMedia(editor);
		if (!media) return;
		editor.undoManager.transact(() => {
			const on = RATIOS.includes(ratio);
			editor.dom.setStyles(media, { width: on ? '100%' : '', height: on ? 'auto' : '', 'aspect-ratio': on ? ratio : '' });
			// The preview's inner iframe gives the saved iframe its width and height: let it fill the box.
			if (media.classList.contains('mce-preview-object') && media.firstElementChild && on) {
				editor.dom.setAttribs(media.firstElementChild, { width: '100%', height: '100%' });
			}
		});
		editor.nodeChanged();
	};

	editor.addCommand('mceMediaRatio', (ui, ratio) => apply(ratio));
	editor.ui.registry.addMenuButton('mediaratio', {
		icon: 'resize',
		tooltip: 'Aspect ratio',
		onSetup: (api) => {
			const update = () => api.setEnabled(!!selectedMedia(editor));
			update();
			editor.on('NodeChange', update);
			return () => editor.off('NodeChange', update);
		},
		fetch: (done) => done([...RATIOS, 'none'].map((ratio) => ({
			type: 'menuitem',
			text: ratio === 'none' ? editor.translate('None') : ratio.replace(' / ', ':'),
			onAction: () => apply(ratio),
		}))),
	});
	editor.ui.registry.addContextToolbar('mediaratio', {
		predicate: (node) => !!selectedMedia(editor, node),
		items: 'mediaratio',
		position: 'node',
		scope: 'node',
	});
};

// A YouTube or Vimeo page link becomes its embed URL; other http(s) URLs are kept; anything else is refused.
export const embedUrl = (value) => {
	let url;
	try {
		url = new URL(String(value).trim());
	} catch (e) {
		return null;
	}
	if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;

	const host = url.hostname.replace(/^(www|m)\./, '');
	const youtubeId = host === 'youtu.be' ? url.pathname.slice(1)
		: host === 'youtube.com' && url.pathname === '/watch' ? url.searchParams.get('v')
		: host === 'youtube.com' ? (url.pathname.match(/^\/(?:shorts|live)\/([\w-]+)/) || [])[1]
		: null;
	if (youtubeId && /^[\w-]{6,}$/.test(youtubeId)) return `https://www.youtube.com/embed/${youtubeId}`;

	const vimeoId = host === 'vimeo.com' ? (url.pathname.match(/^\/(\d+)/) || [])[1] : null;
	if (vimeoId) return `https://player.vimeo.com/video/${vimeoId}`;

	return url.href;
};

const customIframe = (editor) => {
	const open = () => editor.windowManager.open({
		title: 'Insert iframe',
		body: {
			type: 'panel',
			items: [
				{ type: 'input', name: 'url', label: 'URL (YouTube and Vimeo links are converted)' },
				{ type: 'input', name: 'title', label: 'Title (for screen readers)' },
				{ type: 'listbox', name: 'ratio', label: 'Aspect ratio', items: RATIOS.map((ratio) => ({ text: ratio.replace(' / ', ':'), value: ratio })) },
				{ type: 'checkbox', name: 'fullscreen', label: 'Allow fullscreen' },
			],
		},
		initialData: { url: '', title: '', ratio: RATIOS[0], fullscreen: true },
		buttons: [
			{ type: 'cancel', text: 'Cancel' },
			{ type: 'submit', text: 'Insert', primary: true },
		],
		onSubmit: (dialog) => {
			const data = dialog.getData();
			const src = embedUrl(data.url);
			if (!src) {
				editor.notificationManager.open({ text: editor.translate('Enter an http or https URL.'), type: 'error', timeout: 4000 });
				return;
			}
			editor.insertContent(editor.dom.createHTML('iframe', {
				src,
				title: data.title || null,
				loading: 'lazy',
				referrerpolicy: 'strict-origin-when-cross-origin',
				allowfullscreen: data.fullscreen ? 'allowfullscreen' : null,
				style: `width: 100%; height: auto; aspect-ratio: ${data.ratio}; border: 0;`,
			}));
			dialog.close();
		},
	});

	editor.addCommand('mceCustomIframe', open);
	editor.ui.registry.addButton('custom_iframe', { icon: 'embed', tooltip: 'Insert iframe', onAction: open });
	editor.ui.registry.addMenuItem('custom_iframe', { icon: 'embed', text: 'Iframe...', onAction: open });
};

export const registerPlugins = (tinymce) => {
	const plugins = { newline, mediaratio, custom_iframe: customIframe };
	Object.entries(plugins).forEach(([name, plugin]) => {
		if (!tinymce.PluginManager.get(name)) tinymce.PluginManager.add(name, plugin);
	});
};
