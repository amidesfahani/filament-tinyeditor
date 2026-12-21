<?php

namespace AmidEsfahani\FilamentTinyEditor;

use Closure;
use Filament\Forms\Components\Field;
use Filament\Forms\Components\Concerns;
use Filament\Forms\Components\Contracts;
use Filament\Support\Components\Attributes\Exposed;
use Filament\Support\Concerns\HasExtraAlpineAttributes;
use Filament\Support\RawJs;
use Illuminate\Support\Str;
use Livewire\Attributes\Renderless;
use Livewire\Features\SupportFileUploads\TemporaryUploadedFile;
use AmidEsfahani\FilamentTinyEditor\FileAttachmentProviders\Contracts\FileAttachmentProvider;
use AmidEsfahani\FilamentTinyEditor\MediaPickers\Contracts\MediaPicker;

class TinyEditor extends Field implements Contracts\CanBeLengthConstrained
{
    use Concerns\CanBeLengthConstrained;
    use Concerns\HasExtraInputAttributes;
    use Concerns\HasFileAttachments;
    use Concerns\HasPlaceholder;
    use Concerns\InteractsWithToolbarButtons;
    use HasExtraAlpineAttributes;

    protected string $view = 'filament-tinyeditor::tiny-editor';
    protected string | Closure | null $uploadingFileMessage = null;

    protected ?FileAttachmentProvider $fileAttachmentProvider = null;
    protected MediaPicker | Closure | null $mediaPicker = null;
    protected bool | Closure $sanitizeHtml = false;

    protected string $profile = 'default';
    protected bool $isSimple = false;
    protected string $direction = 'ltr';
    protected int $width = 0;
    protected int $height = 0;
    protected int $maxHeight = 0;
    protected int $minHeight = 500;
    protected int $previewMaxHeight = 0;
    protected int $previewMinHeight = 0;
    protected int $tinyMaxWidth = 0;
    protected int $minWidth = 500;
    protected int $previewMaxWidth = 0;
    protected int $previewMinWidth = 0;
    protected string $toolbar;
    protected bool $toolbarSticky = true;
    protected int $toolbarStickyOffset = 64;
    protected string $toolbarMode = 'sliding';
    protected string $toolbarLocation = 'auto';
    protected bool $inlineOption = false;
    protected bool $toolbarPersist = false;
    protected bool $showMenuBar = false;
    protected array $externalPlugins = [];
    protected array|\Closure $customConfigs = [];
    protected bool $relativeUrls = false;
    protected bool $removeScriptHost = true;
    protected bool $convertUrls = true;
    protected string|bool $darkMode = 'auto';
    protected string $skinsUI = 'oxide';
    protected string $skinsContent = 'default';
    protected string|\Closure $language;
    protected string|array|bool|\Closure $imageList = false;
    protected string|array|bool $imageClassList = false;
    protected string|bool|\Closure $imagesUploadUrl = false;
    protected bool $imageAdvtab = false;
    protected bool $imageDescription = true;
    protected bool|string $resize = false;
    protected bool $textPattern = true;
    protected string $contentStyle = '';

    protected string $tiny;
    protected string $languageVersion;
    protected string $languagePackage;

    protected function setUp(): void
    {
        parent::setUp();

        $this->tiny = Tiny::version();
        $this->languageVersion = Tiny::languageVersion();
        $this->languagePackage = Tiny::languagePackage();

        $this->language = app()->getLocale();
        $this->direction = config('filament-tinyeditor.direction', 'ltr');
        $this->darkMode = config('filament-tinyeditor.darkMode', 'auto');
        $this->skinsUI = config('filament-tinyeditor.skins.ui', 'oxide');
        $this->skinsContent = config('filament-tinyeditor.skins.content', 'default');
        $this->contentStyle = config('filament-tinyeditor.extra.content_style', '');

        // The profile's upload_directory, unless the field sets fileAttachmentsDirectory() itself.
        $this->fileAttachmentsDirectory(static fn (TinyEditor $component): ?string => config("filament-tinyeditor.profiles.{$component->getProfile()}.upload_directory"));

        // Static: Builder and Repeater items are clones, and $this would stay the field the closure was made on (#113).
        $this->beforeStateDehydrated(static function (TinyEditor $component, ?string $rawState) {
            $fileAttachmentProvider = $component->getFileAttachmentProvider();

            $fileAttachmentIds = [];
            $updated = false;

            if (!$rawState) {
                return;
            }

            // Parse HTML to find images
            $doc = new \DOMDocument();
            @$doc->loadHTML('<?xml encoding="utf-8" ?>' . $rawState); // Ensure proper encoding
            $images = $doc->getElementsByTagName('img');

            foreach ($images as $image) {
                $fileKey = $image->getAttribute('data-id'); // Use data-id for fileKey

                if (!$image->getAttribute('src') || !$fileKey) {
                    continue;
                }

                // A pending Livewire upload of this field, wherever Livewire keeps temporary files.
                $attachment = $component->getUploadedFileAttachment($fileKey);

                if ($attachment) {
                    $nodeAttrsId = $component->saveUploadedFileAttachment($attachment);
                    $nodeAttrsSrc = $component->getFileAttachmentUrl($nodeAttrsId);

                    $image->setAttribute('src', $nodeAttrsSrc);
                    $image->setAttribute('data-mce-src', $nodeAttrsSrc);
                    $image->setAttribute('data-id', $nodeAttrsId);

                    $updated = true;

                    $fileAttachmentIds[] = $nodeAttrsId;

                    continue;
                }

                // Keep attachments that are already stored, or the provider's clean-up deletes them.
                if ($fileAttachmentProvider && filled($component->getFileAttachmentUrl($fileKey))) {
                    $fileAttachmentIds[] = $fileKey;
                }
            }

            // Update state if modified
            if ($updated) {
                $body = $doc->getElementsByTagName('body')->item(0);
                $newState = '';
                foreach ($body->childNodes as $node) {
                    $newState .= $doc->saveHTML($node);
                }
                $component->state($newState);
            }

            // Clean up unused files
            $fileAttachmentProvider?->cleanUpFileAttachments(exceptIds: $fileAttachmentIds);
        }, shouldUpdateValidatedStateAfter: true);
    }

    public function getId(): ?string
    {
        if (!isset($this->id)) {
            $this->id = 'tiny_editor_' . str_replace('.', '_', uniqid('', true));
        }
        return parent::getId();
    }

    public function getToolbar(): string
    {
        $toolbar = 'undo redo removeformat | styles | bold italic | rtl ltr | alignjustify alignright aligncenter alignleft | numlist bullist outdent indent accordion | forecolor backcolor | blockquote table toc hr | image link anchor media codesample emoticons | visualblocks print preview wordcount fullscreen help';
        if ($this->isSimple()) {
            $toolbar = 'removeformat | bold italic | rtl ltr | link emoticons';
        }

        if (config('filament-tinyeditor.profiles.' . $this->profile . '.toolbar')) {
            $toolbar = config('filament-tinyeditor.profiles.' . $this->profile . '.toolbar');
        }

        if ($this->getMediaPicker() && ! str_contains($toolbar, 'mediapicker')) {
            $toolbar .= ' | mediapicker';
        }

        return $toolbar;
    }

    public function setCustomConfigs(array|\Closure $configs): static
    {
        $this->customConfigs = $configs;
        return $this;
    }

    public function getCustomConfigs(): string
    {
        $profileConfigs = config("filament-tinyeditor.profiles.{$this->profile}.custom_configs", []);
        $fieldConfigs = $this->evaluate($this->customConfigs);

        // A key set on the field replaces the profile's value for that key.
        return $this->toJsObject(array_replace(
            is_array($profileConfigs) ? $profileConfigs : [],
            is_array($fieldConfigs) ? $fieldConfigs : [],
        ));
    }

    /**
     * JSON for an object literal in the view's x-data. Blade's {{ }} escapes it for the attribute, so values may hold any quotes.
     *
     * @param  array<mixed>  $values
     */
    protected function toJsObject(array $values): string
    {
        $flags = JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR;
        $entries = [];

        foreach ($values as $name => $value) {
            // RawJs values (callbacks such as file_picker_callback or ai_request) are written as code, not as a string.
            // shortcut: only top-level values are checked, move to a recursive encoder if nested callbacks are needed.
            $entries[] = json_encode((string) $name, $flags) . ':' . ($value instanceof RawJs ? (string) $value : json_encode($value, $flags));
        }

        return '{' . implode(',', $entries) . '}';
    }

    public function getPlugins(): string
    {
        $plugins = 'accordion autoresize codesample directionality advlist autolink link image lists charmap preview anchor pagebreak searchreplace wordcount visualblocks visualchars code fullscreen insertdatetime media table emoticons help';

        if ($this->isSimple()) {
            $plugins = 'autoresize directionality emoticons link wordcount';
        }

        if (config('filament-tinyeditor.profiles.' . $this->profile . '.plugins')) {
            $plugins = config('filament-tinyeditor.profiles.' . $this->profile . '.plugins');
        }

        return $plugins;
    }

    public function isSimple(): bool
    {
        return (bool)$this->evaluate($this->isSimple);
    }

    public function language(string|\Closure $language): static
    {
        $this->language = $language;
        return $this;
    }

    public function getInterfaceLanguage(): string
    {
        return Tiny::resolveLanguage($this->evaluate($this->language));
    }

    public function getLanguageId(): string
    {
        $language = $this->getInterfaceLanguage();

        return in_array($language, Tiny::$languages, true) ? 'tinymce-lang-' . $language : 'tinymce';
    }

    public function getDirection()
    {
        if (!$this->direction || $this->direction == 'auto') {
            return match ($this->getInterfaceLanguage()) {
                'ar' => 'rtl',
                'fa' => 'rtl',
                default => 'ltr',
            };
        }

        return $this->direction;
    }

    public function direction(string $direction)
    {
        $this->direction = $direction;
        return $this;
    }

    public function rtl()
    {
        $this->direction = 'rtl';
        return $this;
    }

    public function ltr()
    {
        $this->direction = 'ltr';
        return $this;
    }

    public function profile(string $profile): static
    {
        $this->profile = $profile;
        return $this;
    }

    public function getProfile(): string
    {
        return $this->profile;
    }

    public function darkMode(): string|bool
    {
        return $this->darkMode;
    }

    public function skinsUI(): string
    {
        return $this->skinsUI;
    }

    public function skinsContent(): string
    {
        return $this->skinsContent;
    }

    public function getWidth(): int
    {
        return $this->width;
    }

    public function contentStyle(): string
    {
        return $this->contentStyle;
    }

    public function width(int $width): static
    {
        $this->width = $width;
        return $this;
    }

    public function getTinyMaxWidth(): int
    {
        return $this->tinyMaxWidth;
    }

    public function maxTinyWidth(int $maxWidth): static
    {
        $this->tinyMaxWidth = $maxWidth;
        return $this;
    }

    public function getMinWidth(): int
    {
        return $this->minWidth;
    }

    public function minWidth(int $minWidth): static
    {
        $this->minWidth = $minWidth;
        return $this;
    }

    public function getPreviewMaxWidth(): int
    {
        return $this->previewMaxWidth;
    }

    public function previewMaxWidth(int $previewMaxWidth): static
    {
        $this->previewMaxWidth = $previewMaxWidth;
        return $this;
    }

    public function getPreviewMinWidth(): int
    {
        return $this->previewMinWidth;
    }

    public function previewMinWidth(int $previewMinWidth): static
    {
        $this->previewMinWidth = $previewMinWidth;
        return $this;
    }

    public function getHeight(): int
    {
        return $this->height;
    }

    public function height(int $height): static
    {
        $this->height = $height;
        return $this;
    }

    public function getMaxHeight(): int
    {
        return $this->maxHeight;
    }

    public function maxHeight(int $maxHeight): static
    {
        $this->maxHeight = $maxHeight;
        return $this;
    }

    public function getMinHeight(): int
    {
        return $this->minHeight;
    }

    public function minHeight(int $minHeight): static
    {
        $this->minHeight = $minHeight;
        return $this;
    }

    public function getPreviewMaxHeight(): int
    {
        return $this->previewMaxHeight;
    }

    public function previewMaxHeight(int $previewMaxHeight): static
    {
        $this->previewMaxHeight = $previewMaxHeight;
        return $this;
    }

    public function getPreviewMinHeight(): int
    {
        return $this->previewMinHeight;
    }

    public function previewMinHeight(int $previewMinHeight): static
    {
        $this->previewMinHeight = $previewMinHeight;
        return $this;
    }

    public function getResize(): bool|string
    {
        return is_bool($this->resize) ? $this->resize : "'$this->resize'";
    }

    public function resize(bool|string $resize): static
    {
        $this->resize = $resize;
        return $this;
    }

    public function getToolbarSticky(): bool
    {
        return $this->toolbarSticky;
    }

    public function toolbarSticky(bool $toolbarSticky): static
    {
        $this->toolbarSticky = $toolbarSticky;
        return $this;
    }

    public function getToolbarStickyOffset(): int
    {
        return $this->toolbarStickyOffset;
    }

    public function toolbarStickyOffset(int $toolbarStickyOffset): static
    {
        $this->toolbarStickyOffset = $toolbarStickyOffset;
        return $this;
    }

    public function getToolbarMode(): string
    {
        return $this->toolbarMode;
    }

    public function toolbarMode(string $toolbarMode): static
    {
        $this->toolbarMode = $toolbarMode;
        return $this;
    }

    public function getToolbarLocation(): string
    {
        return $this->toolbarLocation;
    }

    public function toolbarLocation(string $toolbarLocation): static
    {
        $this->toolbarLocation = $toolbarLocation;
        return $this;
    }

    public function getInlineOption(): bool
    {
        return $this->inlineOption;
    }

    public function inlineTiny(bool $inlineOption): static
    {
        $this->inlineOption = $inlineOption;
        return $this;
    }

    public function getToolbarPersist(): bool
    {
        return $this->toolbarPersist;
    }

    public function toolbarPersist(bool $toolbarPersist): static
    {
        $this->toolbarPersist = $toolbarPersist;
        return $this;
    }

    public function getShowMenuBar(): bool
    {
        return $this->showMenuBar;
    }

    public function showMenuBar(): static
    {
        $this->showMenuBar = true;
        return $this;
    }

    public function getRelativeUrls(): bool
    {
        return $this->relativeUrls;
    }

    public function setRelativeUrls(bool $relativeUrls): static
    {
        $this->relativeUrls = $relativeUrls;
        return $this;
    }

    public function getRemoveScriptHost(): bool
    {
        return $this->removeScriptHost;
    }

    public function setRemoveScriptHost(bool $removeScriptHost): static
    {
        $this->removeScriptHost = $removeScriptHost;
        return $this;
    }

    public function getConvertUrls(): bool
    {
        return $this->convertUrls;
    }

    public function setConvertUrls(bool $convertUrls): static
    {
        $this->convertUrls = $convertUrls;
        return $this;
    }

    public function getExternalPlugins(): string
    {
        $profilePlugins = config("filament-tinyeditor.profiles.{$this->profile}.external_plugins", []);

        return $this->toJsObject(array_replace(is_array($profilePlugins) ? $profilePlugins : [], $this->externalPlugins));
    }

    public function setExternalPlugins(array $plugins): static
    {
        $this->externalPlugins = $plugins;
        return $this;
    }

    public function imageList(string|array|\Closure $list): static
    {
        if (is_array($list)) {
            $list = str_replace('"', "'", json_encode($list));
        }

        $this->imageList = $list;
        return $this;
    }

    public function getImageList(): string|bool
    {
        if (!$this->imageList) {
            return config('filament-tinyeditor.profiles.' . $this->profile . '.image_list') ?? 'false';
        }

        if (is_string($this->imageList)) {
            return $this->imageList;
        }

        $imageList = $this->evaluate($this->imageList);
        return str_replace('"', "'", json_encode($imageList));
    }

    public function imageClassList(string|array $list): static
    {
        if (is_array($list)) {
            $list = str_replace('"', "'", json_encode($list));
        }

        $this->imageClassList = $list;
        return $this;
    }

    /** A JS expression for the view, like getImageList(). */
    public function getImageClassList(): string
    {
        return $this->imageClassList ?: 'null';
    }

    public function imageAdvtab(): bool
    {
        return $this->imageAdvtab ?? false;
    }

    public function imageDescription(bool $imageDescription): static
    {
        $this->imageDescription = $imageDescription;
        return $this;
    }

    public function getImageDescription(): bool
    {
        return config('filament-tinyeditor.profiles.' . $this->profile . '.image_description') ?? $this->imageDescription;
    }

    public function imagesUploadUrl(string|\Closure $url): static
    {
        $this->imagesUploadUrl = $url;
        return $this;
    }

    public function getImagesUploadUrl(): string|bool
    {
        if (!$this->imagesUploadUrl) {
            return config('filament-tinyeditor.profiles.' . $this->profile . '.images_upload_url') ?? '';
        }

        return $this->evaluate($this->imagesUploadUrl);
    }

    public function options(array $options): static
    {
        foreach ($options as $key => $value) {
            if (property_exists($this, $key)) {
                $this->$key = $value;
            }
        }

        return $this;
    }

    public function getLanguageURL($lang): string
    {
        return Tiny::getLanguageURL($lang);
    }

    public function getFontSizes(): string
    {
        return config('filament-tinyeditor.extra.toolbar.fontsize', '');
    }

    public function getFontFamilies(): string
    {
        return config('filament-tinyeditor.extra.toolbar.fontfamily', '');
    }

    public function getLicenseKey(): string
    {
        return config('filament-tinyeditor.license_key', 'gpl');
    }

    public function getUploadingMessage(): ?string
    {
        return $this->evaluate($this->uploadingFileMessage) ?? "";
    }

    public function getTextPattern(): bool
    {
        return $this->textPattern;
    }

    public function textPattern(bool $textPattern = true): static
    {
        $this->textPattern = $textPattern;
        return $this;
    }

    public function fileAttachmentProvider(?FileAttachmentProvider $provider): static
    {
        $this->fileAttachmentProvider = $provider?->attribute($this);
        return $this;
    }

    public function getFileAttachmentProvider(): ?FileAttachmentProvider
    {
        return $this->fileAttachmentProvider;
    }

    public function defaultSaveUploadedFileAttachment(TemporaryUploadedFile $file): mixed
    {
        return $this->getFileAttachmentProvider()?->saveUploadedFileAttachment($file);
    }

    public function getDefaultFileAttachmentUrl(mixed $file): ?string
    {
        return $this->getFileAttachmentProvider()?->getFileAttachmentUrl($file);
    }

    public function mediaPicker(MediaPicker | Closure | null $picker): static
    {
        $this->mediaPicker = $picker;
        return $this;
    }

    /** The picker, or null when none is set or it is not available to this user. */
    public function getMediaPicker(): ?MediaPicker
    {
        $picker = $this->evaluate($this->mediaPicker);

        return $picker instanceof MediaPicker && $picker->isAvailable() ? $picker : null;
    }

    /**
     * @return array{open: string, picked: string, constraints: array<string, mixed>}|null
     */
    public function getMediaPickerConfig(): ?array
    {
        $picker = $this->getMediaPicker();

        if (! $picker) {
            return null;
        }

        return [
            'open' => $picker->getOpenEvent(),
            'picked' => $picker->getPickedEvent(),
            'constraints' => $picker->getConstraints(),
        ];
    }

    /**
     * @param  array<mixed>  $ids  from the browser: the picker skips what the user may not see
     */
    #[Exposed]
    #[Renderless]
    public function getMediaPickerHtml(array $ids = []): string
    {
        $picker = $this->isDisabled() ? null : $this->getMediaPicker();
        $ids = array_values(array_filter($ids, static fn (mixed $id): bool => is_int($id) || (is_string($id) && $id !== '')));

        return $picker && $ids !== [] ? $picker->toHtml($ids) : '';
    }

    /**
     * @return array{url: string, alt?: string, title?: string, text?: string}|null
     */
    #[Exposed]
    #[Renderless]
    public function getMediaPickerLink(int | string | null $id = null): ?array
    {
        $picker = $this->isDisabled() ? null : $this->getMediaPicker();

        return $picker && filled($id) ? $picker->toLink($id) : null;
    }

    /**
     * Clean the HTML before it is saved, with Filament's sanitizer (`Str::sanitizeHtml()`, the one its RichEditor
     * uses): scripts, event handlers and iframes go, `class`, `style` and `data-id` stay. What the editor shows is
     * not changed.
     */
    public function sanitizeHtml(bool | Closure $condition = true): static
    {
        $this->sanitizeHtml = $condition;
        return $this;
    }

    public function shouldSanitizeHtml(): bool
    {
        return (bool) $this->evaluate($this->sanitizeHtml);
    }

    /**
     * @return array<string, mixed>
     */
    public function getStateToDehydrate(mixed $state): array
    {
        if (is_string($state) && $state !== '' && $this->shouldSanitizeHtml()) {
            $state = Str::sanitizeHtml($state);
        }

        return parent::getStateToDehydrate($state);
    }

    public function fileAttachmentsDisk(?string $name): static
    {
        $this->fileAttachmentsDiskName = $name;

        return $this;
    }

    public function fileAttachmentsVisibility(?string $visibility): static
    {
        $this->fileAttachmentsVisibility = $visibility;

        return $this;
    }

    public function getFileAttachmentsVisibility(): ?string
    {
        return $this->fileAttachmentsVisibility ?? $this->getFileAttachmentProvider()?->getDefaultFileAttachmentVisibility();
    }
}
