<?php

namespace App\Support;

final class JurnalText
{
    /**
     * Merapikan teks jurnal (materi/TP, catatan, LKPD, dll.) agar hanya memakai tanda
     * baca standar: tanpa titik tengah, tanda pisah panjang, atau kurung siku pembungkus.
     */
    public static function rapikan(string $value): string
    {
        if ($value === '') {
            return '';
        }

        $text = str_replace(["\r\n", "\r"], "\n", $value);

        // Entitas HTML umum untuk spasi/simbol tipografis.
        $text = str_ireplace(
            [
                '&nbsp;', '&#160;',
                '&middot;', '&#183;', '&#xB7;',
                '&mdash;', '&#8212;', '&#x2014;',
                '&ndash;', '&#8211;', '&#x2013;',
                '&hellip;', '&#8230;',
                '&ldquo;', '&#8220;', '&rdquo;', '&#8221;',
                '&lsquo;', '&#8216;', '&rsquo;', '&#8217;',
            ],
            [
                ' ', ' ',
                '·', '·', '·',
                '—', '—', '—',
                '–', '–', '–',
                '…', '…',
                '"', '"', '"', '"',
                "'", "'", "'", "'",
            ],
            $text
        );

        // [Bab 1 · Pertemuan 1] Materi/TP -> Bab 1, Pertemuan 1: Materi/TP
        $text = preg_replace(
            '/\[\s*Bab\s+([0-9]+)\s*[·•‧∙]\s*Pertemuan\s+([0-9]+(?:\s*[–—―-]\s*[0-9]+)?)\s*\]\s*[–—―-]?\s*/iu',
            'Bab $1, Pertemuan $2: ',
            $text
        ) ?? $text;

        // [Evaluasi Semester Ganjil] teks -> Evaluasi Semester Ganjil: teks
        $text = preg_replace(
            '/\[\s*(Evaluasi[^\]\n]{0,120}?)\s*\]\s*[–—―-]?\s*/iu',
            '$1: ',
            $text
        ) ?? $text;

        // Kurung siku lain di awal baris/paragraf: [Judul] teks -> Judul: teks
        $text = preg_replace(
            '/(^|>|\n)(\s*)\[\s*([^\]\n]{1,120}?)\s*\]\s*[–—―-]?\s*/u',
            '$1$2$3: ',
            $text
        ) ?? $text;

        // Tanda pisah dan titik tengah yang tersisa.
        $text = preg_replace('/\s+[—―]\s+/u', ' - ', $text) ?? $text;
        $text = preg_replace('/\s*[·•‧∙]\s*/u', ' - ', $text) ?? $text;
        $text = preg_replace('/[–—―−]/u', '-', $text) ?? $text;

        // Tanda baca tipografis -> ASCII.
        $text = str_replace(
            ['“', '”', '„', '‟', '‘', '’', '‚', '‛', '…', '′', '″'],
            ['"', '"', '"', '"', "'", "'", "'", "'", '...', "'", '"'],
            $text
        );

        // Spasi khusus, karakter lebar-nol, dan karakter kontrol.
        $text = preg_replace('/[\x{00A0}\x{1680}\x{2000}-\x{200A}\x{202F}\x{205F}\x{3000}]/u', ' ', $text) ?? $text;
        $text = preg_replace('/[\x{200B}-\x{200D}\x{2060}\x{FEFF}]/u', '', $text) ?? $text;
        $text = preg_replace('/[\x{0000}-\x{0008}\x{000B}\x{000C}\x{000E}-\x{001F}\x{007F}]/u', '', $text) ?? $text;

        // Rapikan spasi berlebih.
        $text = preg_replace('/[ \t]{2,}/u', ' ', $text) ?? $text;
        $text = preg_replace('/ +\n/u', "\n", $text) ?? $text;

        return trim($text);
    }
}
