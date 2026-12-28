import { registerPlugins } from './plugins/index.js';

const allowedMimeTypes = ['image/png', 'image/jpeg', 'image/gif', 'image/webp']

const dispatchFormEvent = (editor, name, detail = {}) => {
	editor.getContainer().closest('form')?.dispatchEvent(
		new CustomEvent(name, {
			composed: true,
			cancelable: true,
			detail,
		}),
	)
};

// const dispatchFormEvent = (editor, name, detail = {}) => {
// 	editor.getContainer().closest('form')?.dispatchEvent(
// 		new CustomEvent(name, {
// 			composed: true,
// 			cancelable: true,
// 			detail,
// 		}),
// 	);
// };

const generateUUID = () => {
	if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
		return crypto.randomUUID();
	}
	return ([1e7] + -1e3 + -4e3 + -8e3 + -1e11).replace(/[018]/g, c =>
		(c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16)
	);
};

// Filament closes a modal on Escape with a window listener. TinyMCE dialogs and menus live outside the modal, at the end
// of <body>: once TinyMCE has handled Escape there, stop it at document so it closes only the dialog or menu (#131).
document.addEventListener('keydown', (event) => {
	if (event.key === 'Escape' && event.target instanceof Element && event.target.closest('.tox-tinymce-aux, .tox-dialog-wrap')) {
		event.stopPropagation();
	}
});

const absoluteUrl = (url) => {
	try {
		return new URL(url, document.baseURI).href;
	} catch (e) {
		return url;
	}
};

const normalizeContent = (content) => {
	if (content == null) {
		return "";
	}

	return typeof content === "string" ? content : "";
};

export default function tinyeditor({
	activePanel,
	state,
	statePath,
	selector,
	plugins,
	external_plugins,
	toolbar,
	text_patterns,
	language = "en",
	language_url = null,
	directionality = "ltr",
	height = null,
	max_height = 0,
	min_height = 100,
	width = null,
	max_width = 0,
	min_width = 400,
	resize = false,
	skin = "oxide",
	content_css = "default",
	content_style = "",
	toolbar_sticky = true,
	toolbar_sticky_offset = 64,
	toolbar_mode = 'sliding',
	toolbar_location = 'auto',
	fixed_toolbar_container_target = null,
	inline = false,
	toolbar_persist = false,
	menubar = false,
	font_size_formats = "",
	fontfamily = "",
	relative_urls = true,
	image_list = null,
	image_advtab = false,
	image_description = false,
	image_class_list = null,
	images_upload_url = null,
	images_upload_base_path = null,
	remove_script_host = true,
	convert_urls = true,
	custom_configs = {},
	setup = null,
	disabled = false,
	locale = "en",
	license_key = "gpl",
	placeholder = null,
	removeImagesEventCallback = null,
	media_picker = null,
	uploadingMessage = "Uploading image...",
	key,
}) {

	let editors = window.filamentTinyEditors || {};

	return {
		activePanel,
		id: null,
		state,
		statePath,
		selector,
		language,
		language_url,
		directionality,
		height,
		max_height,
		min_height,
		width,
		max_width,
		min_width,
		resize,
		skin,
		content_css,
		content_style,
		plugins,
		external_plugins,
		toolbar,
		text_patterns,
		toolbar_sticky,
		menubar,
		relative_urls,
		remove_script_host,
		convert_urls,
		font_size_formats,
		fontfamily,
		setup,
		image_list,
		image_advtab,
		image_description,
		image_class_list,
		images_upload_url,
		images_upload_base_path,
		license_key,
		custom_configs,
		updatedAt: Date.now(),
		disabled,
		locale,
		placeholder,
		removeImagesEventCallback,
		media_picker,
		isUploadingFile: false,
		isModalOpen: false,
		// Temporary preview URL of each upload -> its Livewire file key; the server saves <img data-id="key">.
		uploadedImageKeys: {},

		init() {
			this.delete();

			// A disabled field renders a read-only preview (x-html="state") and no editor target.
			if (this.disabled) {
				return;
			}

			if (!this.inline || this.isModalOpen) {
				this.$nextTick(() => {
					this.tryInitializeEditor(normalizeContent(this.state));
				});
			}

			// this.$watch("state", (newState, oldState) => {
			// 	if (newState === "<p></p>" && newState !== this.editor()?.getContent()) {
			// 		if (this.editor()) {
			// 			this.editor().destroy();
			// 		}
			// 		this.initEditor(newState);
			// 	}

			// 	if (this.editor()?.container && newState !== this.editor()?.getContent()) {
			// 		this.updateEditorContent(newState || "");
			// 		this.putCursorToEnd();
			// 	}
			// });

			this.$watch('state', (value) => {
				if (!this.editor()) return;
				// Skip update if we're currently uploading a file to prevent editor refresh
				if (this.isUploadingFile) return;

				if (value !== this.editor().getContent()) {
					this.updateEditorContent(value);
					this.putCursorToEnd();
				}
			});

			window.addEventListener('rich-editor-uploading-file', (event) => {
				if (event.detail.livewireId !== this.$wire.id) return;
				if (event.detail.key !== key) return;
				this.isUploadingFile = true;
				event.stopPropagation();
			});

			window.addEventListener('rich-editor-uploaded-file', (event) => {
				if (event.detail.livewireId !== this.$wire.id) return;
				if (event.detail.key !== key) return;
				this.isUploadingFile = false;
				event.stopPropagation();
			});

			// Listen for Filament modal events
			this.$el.closest('.fi-modal')?.addEventListener('open-tinyeditor-modal', () => {
				this.isModalOpen = true;
				this.$nextTick(() => this.tryInitializeEditor(normalizeContent(this.state)));
			});

			this.$el.closest('.fi-modal')?.addEventListener('close-tinyeditor-modal', () => {
				this.isModalOpen = false;
				this.delete();
			});

			this.$watch('isModalOpen', (open) => {
				// Skip during file upload to prevent editor refresh
				if (this.isUploadingFile) return;

				if (open) {
					this.$nextTick(() => {
						this.delete();
						this.tryInitializeEditor(normalizeContent(this.state));
					});
				} else {
					this.delete();
				}
			});

			// Handle Repeater: Re-initialize editor after Livewire morphs DOM
			// This fixes the issue where TinyEditor inside Repeater doesn't show toolbar
			this._reinitOnMorph = () => {
				// Skip reinit during file upload to prevent all editors from refreshing
				if (this.isUploadingFile) return;

				this.$nextTick(() => {
					// Check if the editor element still exists in DOM but editor is not initialized
					const editorElement = document.querySelector(this.selector);
					if (editorElement && !this.editor()) {
						this.tryInitializeEditor(normalizeContent(this.state));
					}
				});
			};

			// Listen for Livewire v3 morph events
			document.addEventListener('livewire:morph', this._reinitOnMorph);

			// Also handle the case where the element is dynamically added (e.g., repeater item added)
			// Use MutationObserver as a fallback for repeater scenarios
			const repeaterContainer = this.$el.closest('[wire\\:sortable]') || this.$el.closest('.fi-fo-repeater');
			if (repeaterContainer) {
				this._repeaterObserver = new MutationObserver((mutations) => {
					// Skip during file upload to prevent all editors from refreshing
					if (this.isUploadingFile) return;

					this.$nextTick(() => {
						const editorElement = document.querySelector(this.selector);
						if (editorElement && !this.editor()) {
							this.tryInitializeEditor(normalizeContent(this.state));
						}
					});
				});

				this._repeaterObserver.observe(repeaterContainer, {
					childList: true,
					subtree: true
				});
			}

			// Ensure initialization after Livewire re-renders
			window.addEventListener('livewire:navigated', () => {
				if (this.isModalOpen) {
					this.$nextTick(() => this.tryInitializeEditor(normalizeContent(this.state)));
				}
			});

			window.filamentTinyEditors = editors;
		},
		editor() {
			return tinymce.get(editors[this.statePath]);
		},
		// Give every <img> that shows an upload's temporary URL that upload's key, however it got there
		// (image dialog insert, an existing image replaced through the dialog, quickimage, ...).
		tagUploadedImages(editor) {
			if (Object.keys(this.uploadedImageKeys).length === 0) return;
			editor.getBody()?.querySelectorAll('img').forEach((img) => {
				const fileKey = this.uploadedImageKeys[absoluteUrl(img.getAttribute('data-mce-src') || img.getAttribute('src'))];
				if (fileKey && img.getAttribute('data-id') !== fileKey) {
					img.setAttribute('data-id', fileKey);
				}
			});
		},
		isInsideRepeater() {
			return this.$el.closest('[wire\\:sortable]') !== null || 
				   this.$el.closest('.fi-fo-repeater') !== null ||
				   this.$el.closest('.fi-fo-builder') !== null;
		},
		tryInitializeEditor(content) {
			// Retry initialization until the target node is available
			if (!document.querySelector(this.selector)) {
				// Component was removed from the page (e.g. repeater item deleted): stop retrying.
				if (!this.$el.isConnected) {
					return;
				}

				console.warn(`TinyMCE target node ${this.selector} not found. Retrying...`);
				setTimeout(() => this.tryInitializeEditor(content), 100);
				return;
			}

			this.initEditor(content);
		},
		// Open the media picker (see MediaPicker); done(ids) runs with the ids picked for this call only.
		pickMedia(filetype, multiple, done) {
			const target = `tinyeditor:${this.statePath}:${generateUUID()}`;
			// A picker's focus trap leaves focus on <body> when it closes: give it back to a TinyMCE dialog that opened it,
			// on the field next to its browse button (Escape does not close the dialog from the button itself).
			const active = document.activeElement?.closest('.tox-dialog') ? document.activeElement : null;
			const opener = active?.parentElement?.querySelector('input') ?? active;
			const accept = { image: ['image/*'], media: ['video/*', 'audio/*'] }[filetype];

			// One pending pick per editor: a picker closed without choosing never answers.
			if (this._mediaPicked) window.removeEventListener(media_picker.picked, this._mediaPicked);
			this._mediaPicked = (event) => {
				if (event.detail?.target !== target) return;
				window.removeEventListener(media_picker.picked, this._mediaPicked);
				this._mediaPicked = null;
				if (event.detail.ids?.length) Promise.resolve(done(event.detail.ids)).finally(() => opener?.isConnected && opener.focus());
			};
			window.addEventListener(media_picker.picked, this._mediaPicked);

			window.dispatchEvent(new CustomEvent(media_picker.open, {
				detail: {
					target,
					multiple,
					selected: [],
					constraints: { ...media_picker.constraints, ...(accept ? { accept } : {}) },
				},
			}));
		},
		getFileAttachmentUrl: (fileKey) =>
			this.$wire.callSchemaComponentMethod(
				key,
				'getUploadedFileAttachmentTemporaryUrl',
				{
					attachment: fileKey,
				},
			),
		initEditor(content) {
			let _this = this;

			const defaultFontFamilyFormats = "Arial=arial,helvetica,sans-serif; Courier New=courier new,courier,monospace; AkrutiKndPadmini=Akpdmi-n";
			const fontFamilyFormats = fontfamily || defaultFontFamilyFormats;

			const defaultFontSizeFormats = "8pt 10pt 12pt 14pt 16pt 18pt 24pt 36pt 48pt";
			const fontSizeFormats = font_size_formats || defaultFontSizeFormats;

			const tinyConfig = {
				selector: selector,
				language: language,
				language_url: language_url,
				directionality: directionality,
				statusbar: false,
				promotion: false,
				height: height,
				max_height: max_height,
				min_height: min_height,
				width: width,
				max_width: max_width,
				min_width: min_width,
				resize: resize,
				skin: skin,
				content_css: content_css,
				content_style: content_style,
				plugins: plugins,
				external_plugins: external_plugins,
				toolbar: toolbar,
				text_patterns: text_patterns,
				// Disable sticky toolbar inside repeaters to prevent positioning issues
				toolbar_sticky: this.isInsideRepeater() ? false : toolbar_sticky,
				toolbar_sticky_offset: toolbar_sticky_offset,
				toolbar_mode: toolbar_mode,
				toolbar_location: toolbar_location,
				fixed_toolbar_container_target: fixed_toolbar_container_target,
				inline: inline,
				toolbar_persist: toolbar_persist,
				menubar: menubar,
				// Fix z-index issues inside repeaters and modals
				ui_mode: 'split',
				menu: {
					file: {
						title: "File",
						items: "newdocument restoredraft | preview | export print | deleteallconversations",
					},
					edit: {
						title: "Edit",
						items: "undo redo | cut copy paste pastetext | selectall | searchreplace",
					},
					view: {
						title: "View",
						items: "code | visualaid visualchars visualblocks | spellchecker | preview fullscreen | showcomments",
					},
					insert: {
						title: "Insert",
						items: "image link media addcomment pageembed codesample inserttable | charmap emoticons hr | pagebreak nonbreaking anchor tableofcontents | insertdatetime",
					},
					format: {
						title: "Format",
						items: "bold italic underline strikethrough superscript subscript codeformat | styles blocks fontfamily fontsize align lineheight | forecolor backcolor | language | removeformat",
					},
					tools: {
						title: "Tools",
						items: "spellchecker spellcheckerlanguage | a11ycheck code wordcount",
					},
					table: {
						title: "Table",
						items: "inserttable | cell row column | advtablesort | tableprops deletetable",
					},
					help: { title: "Help", items: "help" },
				},
				font_size_formats: fontSizeFormats,
				fontfamily: fontFamilyFormats,
				font_family_formats: fontFamilyFormats,
				relative_urls: relative_urls,
				remove_script_host: remove_script_host,
				convert_urls: convert_urls,
				image_list: image_list,
				image_advtab: image_advtab,
				image_description: image_description,
				image_class_list: image_class_list,
				images_upload_url: images_upload_url,
				images_upload_base_path: images_upload_base_path,
				license_key: license_key,

				...(media_picker ? {
					file_picker_types: 'image media file',
					file_picker_callback: (callback, value, meta) => this.pickMedia(meta.filetype, false, (ids) =>
						this.$wire.callSchemaComponentMethod(key, 'getMediaPickerLink', { id: ids[0] })
							.then((link) => link && callback(link.url, link))),
				} : {}),

				...custom_configs,

				setup: function (editor) {
					if (!window.tinySettingsCopy) {
						window.tinySettingsCopy = [];
					}

					if (
						editor.settings &&
						!window.tinySettingsCopy.some(
							(obj) => obj.id === editor.settings.id
						)
					) {
						window.tinySettingsCopy.push(editor.settings);
					}

					editor.on("blur", function (e) {
						_this.tagUploadedImages(editor);
						_this.updatedAt = Date.now();
						_this.state = editor.getContent();
					});

					editor.on("change", function (e) {
						_this.tagUploadedImages(editor);
						_this.updatedAt = Date.now();
						_this.state = editor.getContent();
					});

					editor.on("SetContent NodeChange", function () {
						_this.tagUploadedImages(editor);
					});

					editor.on("init", function (e) {
						editors[_this.statePath] = editor.id;
						if (content != null) {
							editor.setContent(normalizeContent(content));
						}

						// Moving the editor in the DOM (reordering or deleting Builder / Repeater items) reloads its
						// iframe empty and leaves TinyMCE on a dead document (#29): rebuild it from the state.
						editor.iframeElement?.addEventListener('load', () => {
							if (editor.removed || editors[_this.statePath] !== editor.id) return;
							// Firefox fires the iframe's first load after init, with the document still in place (#167).
							if (editor.iframeElement.contentDocument === editor.getDoc()) return;
							editor.remove();
							delete editors[_this.statePath];
							_this.initEditor(normalizeContent(_this.state));
						});
					});

					// Filament modals trap focus (x-trap="isTrapActive"), but TinyMCE renders its dialogs at the end of
					// <body>, outside the modal, so the trap took focus away from their inputs (#131). Pause the trap
					// while TinyMCE windows are open; focus-trap keeps focus on the editor when it resumes.
					let openWindows = 0;
					const filamentModal = () => {
						const modal = editor.getContainer()?.closest(".fi-modal");
						const data = modal && window.Alpine ? window.Alpine.$data(modal) : null;
						return data && "isTrapActive" in data ? data : null;
					};

					editor.on("OpenWindow", function () {
						const modal = filamentModal();
						if (!modal) return;
						openWindows++;
						modal.isTrapActive = false;
					});

					editor.on("CloseWindow", function () {
						const modal = filamentModal();
						if (!modal || openWindows === 0) return;
						openWindows--;
						if (openWindows === 0 && modal.isOpen) {
							modal.isTrapActive = true;
						}
					});

					if (media_picker) {
						editor.ui.registry.addButton('mediapicker', {
							icon: 'gallery',
							tooltip: 'Media library',
							onAction: () => _this.pickMedia(null, true, (ids) =>
								_this.$wire.callSchemaComponentMethod(key, 'getMediaPickerHtml', { ids })
									.then((html) => { if (html) editor.insertContent(html); editor.focus(); })),
						});
					}

					if (typeof setup === "function") {
						setup(editor);
					}
				},

				// A custom_configs handler wins; with images_upload_url (and no handler) TinyMCE posts there itself.
				images_upload_handler: custom_configs.images_upload_handler ?? (images_upload_url ? null : (blobInfo, progress) =>
					new Promise((success, failure) => {
						if (!blobInfo.blob()) {
							failure("No file provided");
							return;
						}

						// Show uploading state
						this.isUploadingFile = true;

						// Dispatch form processing event
						dispatchFormEvent(this.editor(), 'form-processing-started', {
							message: uploadingMessage,
						});

						// Generate unique file key (same as in Tiptap plugin)
						let fileKey = ([1e7] + -1e3 + -4e3 + -8e3 + -1e11).replace(
							/[018]/g, (c) =>
							(c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16)
						);
						// let fileKey = generateUUID();

						// Dispatch uploading event
						this.editor().getContainer().dispatchEvent(
							new CustomEvent('rich-editor-uploading-file', {
								bubbles: true,
								detail: {
									key: key,
									livewireId: this.$wire.id,
								},
							})
						);

						// Upload file using Livewire
						this.$wire.upload(
							`componentFileAttachments.${statePath}.${fileKey}`,
							blobInfo.blob(),
							() => {

								this.getFileAttachmentUrl(fileKey)
									.then((tempUrl) => {
										if (!tempUrl) {
											failure("Image upload failed - no URL returned");
											this.isUploadingFile = false;
											dispatchFormEvent(this.editor(), 'form-processing-finished');
											return;
										}

										// Dispatch uploaded event
										this.editor().getContainer().dispatchEvent(
											new CustomEvent('rich-editor-uploaded-file', {
												bubbles: true,
												detail: {
													key: key,
													livewireId: this.$wire.id,
												},
											})
										);

										// Dispatch form processing finished event
										dispatchFormEvent(this.editor(), 'form-processing-finished');
										this.isUploadingFile = false;

										const editor = this.editor();

										// Pasted / dropped images are already in the editor with the blob URI: tag them now,
										// TinyMCE only swaps their src after success() and fires no SetContent for it.
										const blobImgs = editor.getBody().querySelectorAll('img');
										const pending = Array.from(blobImgs).filter((img) => img.getAttribute('src') === blobInfo.blobUri());
										pending.forEach((img) => img.setAttribute('data-id', fileKey));

										// Image dialog uploads are inserted (or replace an image's src) after success():
										// tagUploadedImages() tags them by this URL.
										this.uploadedImageKeys[absoluteUrl(tempUrl)] = fileKey;

										success(tempUrl);
									})
									.catch((error) => {
										console.error('Upload error:', error);
										failure(error);
										this.isUploadingFile = false;
										dispatchFormEvent(this.editor(), 'form-processing-finished');
									});
							},
							(error) => {
								// Upload error
								failure("Upload failed: " + error);
								this.isUploadingFile = false;
								dispatchFormEvent(this.editor(), 'form-processing-finished');
							},
							(event) => {
								// Upload progress
								progress(event.detail.progress * 100); // Convert to percentage
							}
						);
					})),

				init_instance_callback: function (editor) {
					var MutationObserver = window.MutationObserver || window.WebKitMutationObserver || window.MozMutationObserver;

					var isEnabled = removeImagesEventCallback && typeof removeImagesEventCallback === 'function';

					if (!isEnabled) return;

					var observer = new MutationObserver(function (mutations, instance) {
						var addedImages = [];

						mutations.forEach(function (mutationRecord) {
							Array.from(mutationRecord.addedNodes).forEach(function (currentNode) {
								if (currentNode.nodeName === 'IMG' && currentNode.className !== "mce-clonedresizable") {
									if (addedImages.indexOf(currentNode.src) >= 0) return;

									addedImages.push(currentNode.getAttribute("src"));
									return;
								}

								var imgs = currentNode.getElementsByTagName('img');
								Array.from(imgs).forEach(function (img) {
									if (addedImages.indexOf(img.src) >= 0) return;

									addedImages.push(img.getAttribute("src"));
								});
							});
						});

						var removedImages = [];

						mutations.forEach(function (mutationRecord) {
							Array.from(mutationRecord.removedNodes).forEach(function (currentNode) {
								if (currentNode.nodeName === 'IMG' && currentNode.className !== "mce-clonedresizable") {
									if (removedImages.indexOf(currentNode.src) >= 0) return;

									removedImages.push(currentNode.getAttribute("src"));
									return;
								}

								if (currentNode.nodeType === 1) {
									var imgs = currentNode.getElementsByTagName('img');
									Array.from(imgs).forEach(function (img) {
										if (removedImages.indexOf(img.getAttribute("src")) >= 0) return;

										removedImages.push(img.getAttribute("src"));
									});
								}
							});
						});

						removedImages.forEach(function (imageSrc) {
							if (addedImages.indexOf(imageSrc) >= 0) return;
							if (removeImagesEventCallback && typeof removeImagesEventCallback === 'function') {
								removeImagesEventCallback(imageSrc);
							}
						});
					});

					observer.observe(editor.getBody(), {
						childList: true,
						subtree: true
					});
				},

				automatic_uploads: true,
			};

			if (!tinyConfig.images_upload_handler) delete tinyConfig.images_upload_handler;

			registerPlugins(tinymce);
			tinymce.init(tinyConfig);
		},
		updateEditorContent(content) {
			this.editor().setContent(normalizeContent(content));
		},
		putCursorToEnd() {
			this.editor().selection.select(this.editor().getBody(), true);
			this.editor().selection.collapse(false);
		},
		delete() {
			try {
				if (editors[this.statePath]) {
					this.editor().destroy();
					delete editors[this.statePath];
				}

				// Clean up event listeners
				if (this._reinitOnMorph) {
					document.removeEventListener('livewire:morph', this._reinitOnMorph);
				}
				// Clean up MutationObserver
				if (this._repeaterObserver) {
					this._repeaterObserver.disconnect();
				}

			} catch (error) {
				console.log(editors[this.statePath]);
				console.log(this.editor());
			}
		}
	};
}
