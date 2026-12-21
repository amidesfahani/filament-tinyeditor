<?php

namespace AmidEsfahani\FilamentTinyEditor\MediaPickers\Contracts;

/**
 * A media library the editor picks files from: the "mediapicker" toolbar button and the browse button of the
 * image, media and link dialogs.
 *
 * Browser protocol: the editor dispatches the window event getOpenEvent() with
 * {target, multiple, selected: [], constraints}, and the picker answers with the window event getPickedEvent()
 * with {target, ids}. The editor then asks the server for the HTML (toHtml) or one link (toLink) of those ids,
 * so the ids come from the browser: both methods must skip files the signed-in user may not see.
 */
interface MediaPicker
{
    /** Whether the picker can open on this page for this user; when false the editor shows no picker. */
    public function isAvailable(): bool;

    public function getOpenEvent(): string;

    public function getPickedEvent(): string;

    /**
     * Sent with the open event. The editor adds `accept` (['image/*'], or ['video/*', 'audio/*']) for the image and
     * media dialogs.
     *
     * @return array<string, mixed>
     */
    public function getConstraints(): array;

    /**
     * @param  list<int|string>  $ids
     */
    public function toHtml(array $ids): string;

    /**
     * @return array{url: string, alt?: string, title?: string, text?: string}|null
     */
    public function toLink(int|string $id): ?array;
}
