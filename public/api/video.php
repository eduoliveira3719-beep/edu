<?php
declare(strict_types=1);

require_once __DIR__ . '/_common.php';

tnk_require_admin();

$quoteId = tnk_clean_str($_GET['id'] ?? '', 40);
if ($quoteId === '' || !preg_match('/^TNK-[A-Z0-9_-]{3,24}$/i', $quoteId)) {
    tnk_json_response(400, ['ok' => false, 'error' => 'ID inválido.']);
}

$quotes = tnk_read_quotes();
$targetFile = null;
$origName = 'video.mp4';

foreach ($quotes as $q) {
    if (($q['id'] ?? '') === $quoteId && !empty($q['videoFileName'])) {
        $targetFile = basename((string)$q['videoFileName']);
        if (!empty($q['simulation']['videoAttachment']['name'])) {
            $origName = basename((string)$q['simulation']['videoAttachment']['name']);
        }
        break;
    }
}

if (!$targetFile) {
    tnk_json_response(404, ['ok' => false, 'error' => 'Vídeo não encontrado.']);
}

$videosRoot = realpath(TNK_VIDEOS_DIR);
$fullPath = realpath(TNK_VIDEOS_DIR . '/' . $targetFile);
if ($videosRoot === false || $fullPath === false || strpos($fullPath, $videosRoot . DIRECTORY_SEPARATOR) !== 0 || !is_file($fullPath)) {
    tnk_json_response(404, ['ok' => false, 'error' => 'Arquivo de vídeo indisponível.']);
}

$ext = strtolower(pathinfo($fullPath, PATHINFO_EXTENSION));
$mimeMap = [
    'mp4' => 'video/mp4',
    'mov' => 'video/quicktime',
    'webm' => 'video/webm',
    'm4v' => 'video/x-m4v',
    '3gp' => 'video/3gpp',
];
$mime = $mimeMap[$ext] ?? 'application/octet-stream';
$size = filesize($fullPath);
if ($size === false) {
    tnk_json_response(500, ['ok' => false, 'error' => 'Erro ao ler vídeo.']);
}

$safeDownloadName = preg_replace('/[^a-zA-Z0-9._-]/', '_', $origName) ?: 'video.mp4';
header('Content-Type: ' . $mime);
header('Content-Disposition: inline; filename="' . $safeDownloadName . '"');
header('Accept-Ranges: bytes');
header('Cache-Control: private, no-store');

if (!empty($_SERVER['HTTP_RANGE']) && preg_match('/bytes=(\d+)-(\d*)/', (string)$_SERVER['HTTP_RANGE'], $matches)) {
    $start = (int)$matches[1];
    $end = $matches[2] !== '' ? min((int)$matches[2], $size - 1) : ($size - 1);
    if ($start > $end || $start >= $size) {
        http_response_code(416);
        header("Content-Range: bytes */$size");
        exit;
    }
    $length = $end - $start + 1;
    http_response_code(206);
    header("Content-Range: bytes $start-$end/$size");
    header("Content-Length: $length");

    $fp = fopen($fullPath, 'rb');
    if ($fp) {
        fseek($fp, $start);
        $remaining = $length;
        while ($remaining > 0 && !feof($fp)) {
            $chunk = fread($fp, min(8192, $remaining));
            if ($chunk === false) break;
            echo $chunk;
            $remaining -= strlen($chunk);
        }
        fclose($fp);
    }
    exit;
}

header('Content-Length: ' . $size);
readfile($fullPath);
exit;
