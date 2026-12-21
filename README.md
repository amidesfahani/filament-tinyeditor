# Filament TinyMCE Editor

A [TinyMCE](https://www.tiny.cloud/) integration for [Filament](https://filamentphp.com/) Admin/Forms.

![tiny-editor](images/filament-tinyeditor.jpg?raw=true)

## Version Compatibility

| Package Version | Filament | Laravel | PHP |
|-----------------|----------|---------|-----|
| 5.x | 5.x | 12.x | 8.2+ |
| 4.x | 4.x | 11.x | 8.2+ |
| 3.x | 3.x | 10.x+ | 8.1+ |

## Installation

Install the package via composer

```bash
# Filament 5.x
composer require amidesfahani/filament-tinyeditor:^5.0

# Filament 4.x
composer require amidesfahani/filament-tinyeditor:^4.0
```

Publish assets

```bash
php artisan vendor:publish --provider="AmidEsfahani\FilamentTinyEditor\TinyeditorServiceProvider"
php artisan vendor:publish --provider="AmidEsfahani\FilamentTinyEditor\TinyeditorServiceProvider" --tag="config"
php artisan vendor:publish --provider="AmidEsfahani\FilamentTinyEditor\TinyeditorServiceProvider" --tag="views"
php artisan vendor:publish --provider="AmidEsfahani\FilamentTinyEditor\TinyeditorServiceProvider" --tag="public"
```

## Usage

The editor extends the default Field class so most other methods available on that class can be used when adding it to a form.

```php
use AmidEsfahani\FilamentTinyEditor\TinyEditor;

TinyEditor::make('content')
	->fileAttachmentsDisk('public')
	->fileAttachmentsVisibility('public')
	->fileAttachmentsDirectory('uploads')
    ->profile('default|simple|full|minimal|none|custom')
	->rtl() // Set RTL or use ->direction('auto|rtl|ltr')
	->resize('both')
	->columnSpan('full')
    ->required();
```

### Custom TinyMCE options

Any [TinyMCE option](https://www.tiny.cloud/docs/tinymce/latest/) can be set per field. Field values override the same keys in the profile's `custom_configs`. Options that take a JavaScript function, such as `file_picker_callback` or the AI Assistant's `ai_request`, go in as `RawJs`:

```php
use Filament\Support\RawJs;

TinyEditor::make('content')
	->setCustomConfigs([
		'block_formats' => 'Paragraph=p; Heading 2=h2; Heading 3=h3',
		'file_picker_callback' => RawJs::make(<<<'JS'
			(callback, value, meta) => {
				// open your own media picker here, then:
				callback('https://example.com/image.png', { alt: 'My image' });
			}
		JS),
	])
	->setExternalPlugins([
		'myplugin' => asset('js/tinymce/myplugin/plugin.min.js'),
	]);
```

Uploaded images go through Livewire to `fileAttachmentsDisk()` / `fileAttachmentsDirectory()` (or the profile's `upload_directory`). With `imagesUploadUrl('/your/route')` TinyMCE posts uploads to that URL itself instead; a `images_upload_handler` in `setCustomConfigs()` replaces both.

### Sanitizing the saved HTML

`sanitizeHtml()` cleans the HTML before it is saved with Filament's sanitizer (`Str::sanitizeHtml()`, the one Filament's RichEditor uses). Scripts, event handlers and iframes are removed; `class`, `style` and the images' `data-id` are kept. It is off by default, and the editor's content on screen is not changed.

```php
TinyEditor::make('content')->sanitizeHtml();
```

Filament's sanitizer also drops `iframe` (so `custom_iframe` and media embeds) and limits input to 500,000 characters. To change its rules, rebind `Symfony\Component\HtmlSanitizer\HtmlSanitizerConfig` in your app.

### Bundled plugins

Add them to a profile's `plugins` and `toolbar` (the `full` profile has them):

| Plugin | Toolbar items | What it does |
|---|---|---|
| `newline` | `newline`, `newlinebefore` | Inserts an empty paragraph after (Alt+Enter) or before (Alt+Shift+Enter) the current block, so you can get out of a table, video or accordion at the start or end of the text. |
| `mediaratio` | `mediaratio` | Gives a selected video or iframe a responsive aspect ratio (16:9, 4:3, 1:1, 21:9, 9:16, or none) with inline CSS (`aspect-ratio`), so no site CSS is needed. It also shows on the media's context toolbar. |
| `custom_iframe` | `custom_iframe` | Inserts an iframe from an http(s) URL, with a title, ratio and fullscreen option. YouTube and Vimeo page links are turned into embed URLs. |

TinyMCE sandboxes iframes from hosts outside `sandbox_iframes_exclusions` (YouTube, Vimeo and a few others by default). Add other hosts, such as a maps provider, with `setCustomConfigs(['sandbox_iframes_exclusions' => [...]])`.

### Media picker

A media library can plug into the editor: `mediaPicker()` adds a `mediapicker` toolbar button (added to the toolbar automatically unless the profile places it) and a browse button to the image, media and link dialogs.

```php
TinyEditor::make('content')
	->mediaPicker(new MyMediaPicker()); // or a Closure returning one
```

A picker implements `AmidEsfahani\FilamentTinyEditor\MediaPickers\Contracts\MediaPicker`. The editor dispatches the window event `getOpenEvent()` with `{target, multiple, selected, constraints}` and waits for `getPickedEvent()` with `{target, ids}`. It then asks the server for `toHtml($ids)` (toolbar button) or `toLink($id)` (dialogs). The ids come from the browser, so both methods must skip files the user may not see. [filament-media-library](https://github.com/mizbanha/filament-media-library) ships one (`MediaLibraryPicker`), and a `FileAttachmentProvider` that stores uploads in the library.

## Config

The plugin will work without publishing the config, but should you need to change any of the default settings you can publish the config file with the following Artisan command:

```bash
php artisan vendor:publish --tag="filament-tinyeditor-config"
```

Self-hosted TinyMCE uses the `license_key` option `gpl` by default; set `TINYMCE_LICENSE_KEY` (config `license_key`) for a commercial key. `version.licence_key` (`TINY_LICENSE_KEY`) is the separate Tiny Cloud API key.

### Profiles / Tools

The package comes with 4 profiles (or toolbars) out of the box. You can also use a pipe `|` to separate tools into groups. The default profile is the full set of tools.

```php
'profiles' => [
    'default' => [
		'plugins' => 'accordion autoresize codesample directionality advlist link image lists preview pagebreak searchreplace wordcount code fullscreen insertdatetime media table emoticons',
		// Installing external plugins
		'external_plugins' => [
		'paste_from_word' => 'https://unpkg.com/@pangaeatech/tinymce-paste-from-word-plugin@latest/index.js'
    ],
		'toolbar' => 'undo redo removeformat | styles | bold italic | rtl ltr | alignjustify alignright aligncenter alignleft | numlist bullist outdent indent | forecolor backcolor | blockquote table toc hr | image link media codesample emoticons | wordcount fullscreen',
		'upload_directory' => null,
		// Custom Configs
		'custom_configs' => [
		'paste_webkit_styles' => 'color font-size',
    ]
	],

	'simple' => [
		'plugins' => 'autoresize directionality emoticons link wordcount',
		'toolbar' => 'removeformat | bold italic | rtl ltr | numlist bullist | link emoticons',
		'upload_directory' => null,
	],

	'minimal' => [
		'plugins' => 'link wordcount',
		'toolbar' => 'bold italic link numlist bullist',
		'upload_directory' => null,
	],

	'full' => [
		'plugins' => 'accordion autoresize codesample directionality advlist autolink link image lists charmap preview anchor pagebreak searchreplace wordcount visualblocks visualchars code fullscreen insertdatetime media table emoticons template help',
		'toolbar' => 'undo redo removeformat | styles | bold italic | rtl ltr | alignjustify alignright aligncenter alignleft | numlist bullist outdent indent accordion | forecolor backcolor | blockquote table toc hr | image link anchor media codesample emoticons | visualblocks print preview wordcount fullscreen help',
		'upload_directory' => null,
	],
],
```

### RTL Support

In order for things like text align to work properly with RTL languages you
can switch the `direction` key in the config to 'rtl'.

```php
// config/filament-tinyeditor.php
'direction' => 'rtl'
```

## Versioning

This project follow the [Semantic Versioning](https://semver.org/) guidelines.

## License

Licensed under the MIT license, see [LICENSE.md](LICENSE.md) for details.
