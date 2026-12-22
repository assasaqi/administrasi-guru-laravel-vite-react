<?php

namespace App\Support;

final class RichText
{
    private const ALLOWED_TAGS = ['p', 'br', 'strong', 'b', 'em', 'i', 'u', 'ul', 'ol', 'li'];

    private const ALLOWED_ALIGN_CLASSES = [
        'doc-align-left',
        'doc-align-center',
        'doc-align-right',
        'doc-align-justify',
    ];

    /**
     * Sanitasi HTML sisi server untuk kolom teks kaya (defence in depth).
     * Aturan allowlist selaras dengan klien: hanya tag format dasar & kelas perataan teks.
     * Teks polos tanpa tag HTML dipertahankan apa adanya agar simbol matematika (<, >) aman.
     */
    public static function sanitize(mixed $value, int $max = 20000): string
    {
        $raw = is_scalar($value) ? trim((string) $value) : '';
        if ($raw === '') {
            return '';
        }

        $raw = mb_substr($raw, 0, $max);
        if (! preg_match('/<\/?[a-z!][a-z0-9:_-]*(?:\s[^>]*)?\/?>/i', $raw)) {
            return $raw;
        }

        $dom = new \DOMDocument('1.0', 'UTF-8');
        $prev = libxml_use_internal_errors(true);
        $dom->loadHTML(
            '<?xml encoding="utf-8" ?><body>'.$raw.'</body>',
            LIBXML_HTML_NOIMPLIED | LIBXML_HTML_NODEFDTD | LIBXML_NOERROR | LIBXML_NOWARNING
        );
        libxml_clear_errors();
        libxml_use_internal_errors($prev);

        $body = $dom->getElementsByTagName('body')->item(0);
        if (! $body) {
            return '';
        }

        self::sanitizeNode($body);

        $clean = '';
        foreach ($body->childNodes as $child) {
            $clean .= $dom->saveHTML($child);
        }

        return mb_substr(trim($clean), 0, $max);
    }

    public static function plainText(string $html): string
    {
        $text = html_entity_decode(strip_tags($html), ENT_QUOTES | ENT_HTML5, 'UTF-8');

        return trim((string) preg_replace('/\s+/u', ' ', str_replace("\u{00A0}", ' ', $text)));
    }

    private static function sanitizeNode(\DOMNode $parent): void
    {
        $children = [];
        foreach ($parent->childNodes as $child) {
            $children[] = $child;
        }

        foreach ($children as $child) {
            if ($child instanceof \DOMComment || $child instanceof \DOMProcessingInstruction) {
                $parent->removeChild($child);
                continue;
            }

            if (! $child instanceof \DOMElement) {
                continue;
            }

            $tag = strtolower($child->tagName);
            if (! in_array($tag, self::ALLOWED_TAGS, true)) {
                $parent->removeChild($child);
                continue;
            }

            $attrNames = [];
            foreach ($child->attributes as $attr) {
                $attrNames[] = $attr->name;
            }

            foreach ($attrNames as $attrName) {
                if (strtolower($attrName) !== 'class') {
                    $child->removeAttribute($attrName);
                    continue;
                }

                $classes = preg_split('/\s+/', trim($child->getAttribute($attrName))) ?: [];
                $safe = array_values(array_intersect($classes, self::ALLOWED_ALIGN_CLASSES));
                if ($safe === []) {
                    $child->removeAttribute($attrName);
                } else {
                    $child->setAttribute('class', implode(' ', $safe));
                }
            }

            self::sanitizeNode($child);
        }
    }
}
