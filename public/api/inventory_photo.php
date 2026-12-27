<?php
declare(strict_types=1);

require_once __DIR__ . '/_common.php';

tnk_ensure_storage();
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

function tnk_find_contract_by_token(array $contracts, string $token): ?array {
    if (strlen($token) < 16) {
        return null;
    }
    foreach ($contracts as $c) {
        $ct = (string)($c['clientToken'] ?? '');
        if ($ct !== '' && hash_equals($ct, $token)) {
            return $c;
        }
    }
    return null;
}

if ($method === 'GET') {
    $photoId = tnk_clean_str($_GET['id'] ?? '', 64);
    if ($photoId === '' || !preg_match('/^PHO-[A-Z0-9]{8,24}$/', $photoId)) {
        tnk_json_response(400, ['ok' => false, 'error' => 'ID de foto inválido.']);
    }

    $meta = tnk_read_photo_meta();
    $entry = null;
    foreach ($meta as $m) {
        if (($m['id'] ?? '') === $photoId) {
            $entry = $m;
            break;
        }
    }
    if (!$entry || empty($entry['fileName']) || empty($entry['contractId'])) {
        tnk_json_response(404, ['ok' => false, 'error' => 'Fotografia não encontrada.']);
    }

    // Authorize: either authenticated Admin/Staff OR matching clientToken for the photo's contract
    $authorized = false;
    $bearer = tnk_get_bearer_token();
    if ($bearer !== '' && tnk_resolve_user_from_token($bearer)) {
        $authorized = true;
    } else {
        $clientToken = tnk_clean_str($_GET['token'] ?? '', 128);
        $contract = tnk_find_contract_by_token(tnk_read_contracts(), $clientToken);
        if ($contract && ($contract['id'] ?? '') === ($entry['contractId'] ?? '')) {
            $authorized = true;
        }
    }

    if (!$authorized) {
        tnk_json_response(403, ['ok' => false, 'error' => 'Acesso negado a esta fotografia.']);
    }

    $root = realpath(TNK_INV_PHOTOS_DIR);
    $filePath = realpath(TNK_INV_PHOTOS_DIR . '/' . basename((string)$entry['fileName']));
    if ($root === false || $filePath === false || strpos($filePath, $root . DIRECTORY_SEPARATOR) !== 0 || !is_file($filePath)) {
        tnk_json_response(404, ['ok' => false, 'error' => 'Arquivo de imagem indisponível.']);
    }

    $mime = (string)($entry['mime'] ?? 'image/jpeg');
    $allowedMimes = ['image/jpeg', 'image/png', 'image/webp'];
    if (!in_array($mime, $allowedMimes, true)) {
        $mime = 'application/octet-stream';
    }

    header('Content-Type: ' . $mime);
    header('Cache-Control: private, max-age=300');
    header('X-Content-Type-Options: nosniff');
    readfile($filePath);
    exit;
}

if ($method !== 'POST') {
    tnk_json_response(405, ['ok' => false, 'error' => 'Método não permitido.']);
}

if (empty($_FILES['photo']) || !is_array($_FILES['photo'])) {
    tnk_json_response(400, ['ok' => false, 'error' => 'Nenhuma imagem enviada.']);
}

$file = $_FILES['photo'];
if (($file['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
    tnk_json_response(400, ['ok' => false, 'error' => 'Falha no upload da imagem.']);
}
if ((int)($file['size'] ?? 0) <= 0 || (int)$file['size'] > TNK_MAX_PHOTO_BYTES) {
    tnk_json_response(400, ['ok' => false, 'error' => 'A imagem deve ter no máximo 5 MB.']);
}

$contractId = tnk_clean_str($_POST['contractId'] ?? '', 40);
$clientToken = tnk_clean_str($_POST['clientToken'] ?? '', 128);
$contracts = tnk_read_contracts();

$authorized = false;
$bearer = tnk_get_bearer_token();
if ($bearer !== '') {
    $user = tnk_resolve_user_from_token($bearer);
    if ($user) {
        foreach ($contracts as $c) {
            if (($c['id'] ?? '') === $contractId) {
                $authorized = true;
                break;
            }
        }
    }
} elseif ($clientToken !== '') {
    $matched = tnk_find_contract_by_token($contracts, $clientToken);
    if ($matched && ($matched['status'] ?? '') !== 'finalizado') {
        $contractId = (string)$matched['id'];
        $authorized = true;
    }
}

if (!$authorized || $contractId === '') {
    tnk_json_response(403, ['ok' => false, 'error' => 'Não autorizado a enviar foto para este contrato.']);
}

$tmpName = (string)($file['tmp_name'] ?? '');
$finfo = new finfo(FILEINFO_MIME_TYPE);
$mime = $finfo->file($tmpName);
$extMap = [
    'image/jpeg' => 'jpg',
    'image/png' => 'png',
    'image/webp' => 'webp',
];
if (!is_string($mime) || !isset($extMap[$mime])) {
    tnk_json_response(400, ['ok' => false, 'error' => 'Formato inválido. Envie apenas JPG, PNG ou WebP.']);
}

$photoId = 'PHO-' . strtoupper(bin2hex(random_bytes(6)));
$fileName = $photoId . '.' . $extMap[$mime];
$destPath = TNK_INV_PHOTOS_DIR . '/' . $fileName;

if (!move_uploaded_file($tmpName, $destPath)) {
    tnk_json_response(500, ['ok' => false, 'error' => 'Não foi possível salvar a imagem no servidor.']);
}

$meta = tnk_read_photo_meta();
$meta[] = [
    'id' => $photoId,
    'contractId' => $contractId,
    'fileName' => $fileName,
    'mime' => $mime,
    'size' => (int)$file['size'],
    'createdAt' => gmdate('c'),
];
if (!tnk_write_photo_meta($meta)) {
    @unlink($destPath);
    tnk_json_response(500, ['ok' => false, 'error' => 'Erro ao registrar metadados da foto.']);
}

tnk_json_response(200, [
    'ok' => true,
    'photoId' => $photoId,
    'url' => '/api/inventory_photo.php?id=' . $photoId,
]);
