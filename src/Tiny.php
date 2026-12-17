<?php

namespace AmidEsfahani\FilamentTinyEditor;

class Tiny
{
	public static function version()
	{
		return config('filament-tinyeditor.version.tiny', '8.0.2');
	}

	public static function languageVersion()
	{
		return config('filament-tinyeditor.version.language.version', '25.8.4');
	}

	public static function languagePackage()
	{
		return config('filament-tinyeditor.version.language.package', 'langs8');
	}

	/**
	 * Language files in tinymce-i18n's langs8 folder; each file registers its own name as the TinyMCE language code.
	 * The first entry of a language is its default when the locale has no matching region (pt => pt-BR, zh => zh-CN).
	 */
	public static array $languages = [
		'ar',
		'ar-SA',
		'az',
		'be',
		'bg-BG',
		'bn-BD',
		'ca',
		'cs',
		'cy',
		'da',
		'de',
		'dv',
		'el',
		'eo',
		'es',
		'es-MX',
		'et',
		'eu',
		'fa',
		'fi',
		'fr-FR',
		'ga',
		'gl',
		'he-IL',
		'hr',
		'hu-HU',
		'hy',
		'id',
		'is-IS',
		'it',
		'ja',
		'ka-GE',
		'kab',
		'kk',
		'ko-KR',
		'ku',
		'ky',
		'lt',
		'lv',
		'nb-NO',
		'ne',
		'nl',
		'nl-BE',
		'oc',
		'pl',
		'pt-BR',
		'pt-PT',
		'ro',
		'ru',
		'sk',
		'sl-SI',
		'sq',
		'sr',
		'sv-SE',
		'ta',
		'tg',
		'th-TH',
		'tr',
		'ug',
		'uk',
		'uz',
		'vi',
		'zh-CN',
		'zh-HK',
		'zh-MO',
		'zh-SG',
		'zh-TW',
	];

	/**
	 * Map an app locale (pt_PT, pt-PT, zh_CN, zh-Hant-TW, fr, ...) to a TinyMCE language code from $languages, or 'en'.
	 */
	public static function resolveLanguage(?string $locale): string
	{
		$parts = preg_split('/[-_]/', (string) $locale);
		$language = strtolower(array_shift($parts));
		$region = '';

		foreach ($parts as $part) {
			$region = match (strtolower($part)) {
				'hans' => 'CN',
				'hant' => 'TW',
				default => strlen($part) === 2 ? strtoupper($part) : $region,
			};
		}

		foreach (["{$language}-{$region}", $language] as $code) {
			if (in_array($code, static::$languages, true)) {
				return $code;
			}
		}

		foreach (static::$languages as $code) {
			if (str_starts_with($code, "{$language}-")) {
				return $code;
			}
		}

		return 'en';
	}

	public static function getLanguageURL($lang): string
	{
		return 'https://cdn.jsdelivr.net/npm/tinymce-i18n@' . static::languageVersion() . '/' . static::languagePackage() . '/' . $lang . '.min.js';
	}

	public static function getLanguages(): array
	{
		$languages = [];
		foreach (static::$languages as $lang) {
			$languages['tinymce-lang-' . $lang] = static::getLanguageURL($lang);
		}

		return $languages;
	}
}
