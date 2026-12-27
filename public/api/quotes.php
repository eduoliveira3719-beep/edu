<?php
declare(strict_types=1);

require_once __DIR__ . '/_common.php';

tnk_ensure_storage();
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$action = $_GET['action'] ?? '';

if ($method === 'GET') {
    tnk_require_admin();
    $quotes = tnk_read_quotes();
    // Strip internal server-only fields before returning to admin UI
    $publicQuotes = array_map(static function (array $q): array {
        unset($q['editTokenHash'], $q['videoFileName']);
        return $q;
    }, $quotes);
    tnk_json_response(200, ['ok' => true, 'quotes' => $publicQuotes]);
}

if ($method === 'POST' && $action === 'status') {
    tnk_require_admin();
    $rawBody = file_get_contents('php://input');
    $body = is_string($rawBody) ? json_decode($rawBody, true) : null;
    if (!is_array($body)) {
        tnk_json_response(400, ['ok' => false, 'error' => 'Payload inválido.']);
    }

    $quoteId = tnk_clean_str($body['id'] ?? '', 40);
    $newStatus = tnk_clean_str($body['status'] ?? '', 40);
    $allowedStatuses = ['Novo', 'Aguardando Vídeo', 'Vídeo Recebido', 'Enviado no WhatsApp', 'Atendido'];
    if ($quoteId === '' || !in_array($newStatus, $allowedStatuses, true)) {
        tnk_json_response(400, ['ok' => false, 'error' => 'ID ou status inválido.']);
    }

    $quotes = tnk_read_quotes();
    $found = false;
    foreach ($quotes as &$q) {
        if (($q['id'] ?? '') === $quoteId) {
            $q['status'] = $newStatus;
            $found = true;
            break;
        }
    }
    unset($q);

    if (!$found) {
        tnk_json_response(404, ['ok' => false, 'error' => 'Orçamento não encontrado.']);
    }
    if (!tnk_write_quotes($quotes)) {
        tnk_json_response(500, ['ok' => false, 'error' => 'Erro ao atualizar status.']);
    }

    tnk_json_response(200, ['ok' => true]);
}

if ($method !== 'POST') {
    tnk_json_response(405, ['ok' => false, 'error' => 'Método não permitido.']);
}

// Customer submission or update (JSON or multipart/form-data with optional video)
$contentLength = (int)($_SERVER['CONTENT_LENGTH'] ?? 0);
if ($contentLength > 0 && empty($_POST) && empty($_FILES)) {
    $rawCheck = file_get_contents('php://input');
    if ($rawCheck === '' || $rawCheck === false) {
        tnk_json_response(413, ['ok' => false, 'error' => 'O vídeo ultrapassou o limite de tamanho aceito pelo servidor.']);
    }
}

$payloadData = null;
if (!empty($_POST['payload'])) {
    $payloadData = json_decode((string)$_POST['payload'], true);
} else {
    $rawBody = isset($rawCheck) ? $rawCheck : file_get_contents('php://input');
    if (is_string($rawBody) && $rawBody !== '') {
        $payloadData = json_decode($rawBody, true);
    }
}

if (!is_array($payloadData) || empty($payloadData['simulation']) || empty($payloadData['quote'])) {
    tnk_json_response(400, ['ok' => false, 'error' => 'Dados do orçamento inválidos.']);
}

$sim = is_array($payloadData['simulation']) ? $payloadData['simulation'] : [];
$quote = is_array($payloadData['quote']) ? $payloadData['quote'] : [];

$requestedId = tnk_clean_str($payloadData['id'] ?? '', 40);
$editToken = tnk_clean_str($payloadData['editToken'] ?? '', 128);
$requestedStatus = tnk_clean_str($payloadData['status'] ?? '', 40);
$allowedStatuses = ['Novo', 'Aguardando Vídeo', 'Vídeo Recebido', 'Enviado no WhatsApp'];
$safeStatus = in_array($requestedStatus, $allowedStatuses, true) ? $requestedStatus : 'Aguardando Vídeo';

// Sanitize simulation fields
$cleanSim = [
    'originCity' => tnk_clean_str($sim['originCity'] ?? '', 120),
    'originState' => tnk_clean_str($sim['originState'] ?? '', 10),
    'originZip' => tnk_clean_str($sim['originZip'] ?? '', 20),
    'originAddress' => tnk_clean_str($sim['originAddress'] ?? '', 200),
    'destinationCity' => tnk_clean_str($sim['destinationCity'] ?? '', 120),
    'destinationState' => tnk_clean_str($sim['destinationState'] ?? '', 10),
    'destinationZip' => tnk_clean_str($sim['destinationZip'] ?? '', 20),
    'destinationAddress' => tnk_clean_str($sim['destinationAddress'] ?? '', 200),
    'originPropertyType' => tnk_clean_str($sim['originPropertyType'] ?? 'Casa', 40),
    'destinationPropertyType' => tnk_clean_str($sim['destinationPropertyType'] ?? 'Casa', 40),
    'originHasElevator' => !empty($sim['originHasElevator']),
    'destinationHasElevator' => !empty($sim['destinationHasElevator']),
    'originStairsFlights' => max(0, min(50, (int)($sim['originStairsFlights'] ?? 0))),
    'destinationStairsFlights' => max(0, min(50, (int)($sim['destinationStairsFlights'] ?? 0))),
    'items' => [],
    'needDisassembly' => !empty($sim['needDisassembly']),
    'needAssembly' => !empty($sim['needAssembly']),
    'packingService' => tnk_clean_str($sim['packingService'] ?? 'Nenhuma', 40),
    'packSpecificItems' => is_array($sim['packSpecificItems'] ?? null) ? $sim['packSpecificItems'] : [],
    'preferredDate' => tnk_clean_str($sim['preferredDate'] ?? '', 30),
    'preferredShift' => tnk_clean_str($sim['preferredShift'] ?? 'Manhã', 30),
    'moveType' => 'Exclusiva',
    'clientName' => tnk_clean_str($sim['clientName'] ?? '', 120),
    'clientPhone' => tnk_clean_str($sim['clientPhone'] ?? '', 40),
    'clientNotes' => tnk_clean_str($sim['clientNotes'] ?? '', 2000),
    'videoAttachment' => null,
];

// Sanitize quote summary
$selectedItems = [];
if (!empty($quote['selectedItems']) && is_array($quote['selectedItems'])) {
    foreach (array_slice($quote['selectedItems'], 0, 200) as $it) {
        if (!is_array($it)) continue;
        $selectedItems[] = [
            'id' => tnk_clean_str($it['id'] ?? '', 60),
            'name' => tnk_clean_str($it['name'] ?? '', 120),
            'quantity' => max(0, min(999, (int)($it['quantity'] ?? 0))),
            'volumeM3' => (float)($it['volumeM3'] ?? 0),
        ];
    }
}

$cleanQuote = [
    'distanceKm' => max(0, (float)($quote['distanceKm'] ?? 0)),
    'estimatedTravelHours' => max(0, (float)($quote['estimatedTravelHours'] ?? 0)),
    'estimatedWorkDuration' => tnk_clean_str($quote['estimatedWorkDuration'] ?? '', 120),
    'totalVolumeM3' => max(0, (float)($quote['totalVolumeM3'] ?? 0)),
    'totalWeightKg' => max(0, (float)($quote['totalWeightKg'] ?? 0)),
    'totalItemsCount' => max(0, (int)($quote['totalItemsCount'] ?? 0)),
    'selectedItems' => $selectedItems,
    'recommendedTruck' => [
        'name' => 'Caminhão Baú',
        'description' => tnk_clean_str($quote['recommendedTruck']['description'] ?? 'Baú fechado e equipado para transporte seguro da sua mudança.', 200),
        'capacityM3' => 55,
    ],
    'recommendedCrew' => [
        'drivers' => 1,
        'helpers' => 3,
        'description' => 'Motorista ajudante, ajudantes carregadores e montador de móveis ajudante de carga',
    ],
];

$quotes = tnk_read_quotes();
$existingIndex = -1;
if ($requestedId !== '' && preg_match('/^TNK-[A-Z0-9_-]{3,24}$/i', $requestedId)) {
    foreach ($quotes as $idx => $q) {
        if (($q['id'] ?? '') === $requestedId) {
            if ($editToken === '' || empty($q['editTokenHash']) || !hash_equals((string)$q['editTokenHash'], hash('sha256', $editToken))) {
                tnk_json_response(403, ['ok' => false, 'error' => 'Token de edição inválido.']);
            }
            $existingIndex = $idx;
            break;
        }
    }
}

$quoteId = $existingIndex >= 0 ? $quotes[$existingIndex]['id'] : ('TNK-' . strtoupper(bin2hex(random_bytes(3))));
$returnedEditToken = $existingIndex >= 0 ? $editToken : bin2hex(random_bytes(16));
$editTokenHash = $existingIndex >= 0 ? $quotes[$existingIndex]['editTokenHash'] : hash('sha256', $returnedEditToken);

$videoFileName = $existingIndex >= 0 ? ($quotes[$existingIndex]['videoFileName'] ?? null) : null;
$videoAttachment = $existingIndex >= 0 ? ($quotes[$existingIndex]['simulation']['videoAttachment'] ?? null) : null;

// Handle optional uploaded video
if (!empty($_FILES['video']) && is_array($_FILES['video'])) {
    $file = $_FILES['video'];
    $errCode = (int)($file['error'] ?? UPLOAD_ERR_NO_FILE);

    if ($errCode !== UPLOAD_ERR_NO_FILE) {
        if ($errCode === UPLOAD_ERR_INI_SIZE || $errCode === UPLOAD_ERR_FORM_SIZE) {
            tnk_json_response(413, ['ok' => false, 'error' => 'O vídeo ultrapassou o limite máximo de envio do servidor.']);
        }
        if ($errCode !== UPLOAD_ERR_OK) {
            tnk_json_response(400, ['ok' => false, 'error' => 'Falha ao enviar o vídeo. Código: ' . $errCode]);
        }

        $size = (int)($file['size'] ?? 0);
        if ($size <= 0 || $size > TNK_MAX_VIDEO_BYTES) {
            tnk_json_response(413, ['ok' => false, 'error' => 'Vídeo muito grande (máximo 100 MB).']);
        }

        $tmpPath = (string)($file['tmp_name'] ?? '');
        $origName = basename(tnk_clean_str($file['name'] ?? 'video.mp4', 180));
        $ext = strtolower(pathinfo($origName, PATHINFO_EXTENSION));
        $allowedExts = ['mp4', 'mov', 'webm', 'm4v', '3gp', 'mkv'];

        $detectedMime = '';
        if (function_exists('finfo_open') && $tmpPath !== '') {
            $finfo = finfo_open(FILEINFO_MIME_TYPE);
            if ($finfo) {
                $detectedMime = (string)finfo_file($finfo, $tmpPath);
                finfo_close($finfo);
            }
        }
        $allowedMimes = ['video/mp4', 'video/quicktime', 'video/webm', 'video/x-m4v', 'video/3gpp', 'video/x-matroska', 'application/octet-stream'];

        if (!in_array($ext, $allowedExts, true) || ($detectedMime !== '' && !in_array($detectedMime, $allowedMimes, true) && strpos($detectedMime, 'video/') !== 0)) {
            tnk_json_response(400, ['ok' => false, 'error' => 'Formato de vídeo não suportado. Use MP4, MOV ou WebM.']);
        }

        $safeFileName = $quoteId . '_' . bin2hex(random_bytes(4)) . '.' . $ext;
        $destPath = TNK_VIDEOS_DIR . '/' . $safeFileName;
        if (!move_uploaded_file($tmpPath, $destPath)) {
            tnk_json_response(500, ['ok' => false, 'error' => 'Não foi possível salvar o vídeo no servidor.']);
        }

        // Delete old video file if replacing
        if (is_string($videoFileName) && $videoFileName !== '') {
            $oldPath = TNK_VIDEOS_DIR . '/' . basename($videoFileName);
            if (is_file($oldPath)) {
                @unlink($oldPath);
            }
        }

        $videoFileName = $safeFileName;
        $videoAttachment = [
            'name' => $origName,
            'size' => $size,
            'url' => '/api/video.php?id=' . rawurlencode($quoteId),
            'uploadedAt' => gmdate('c'),
        ];
        $safeStatus = 'Vídeo Recebido';
    }
}

$cleanSim['videoAttachment'] = $videoAttachment;

$record = [
    'id' => $quoteId,
    'createdAt' => $existingIndex >= 0 ? ($quotes[$existingIndex]['createdAt'] ?? gmdate('c')) : gmdate('c'),
    'simulation' => $cleanSim,
    'quote' => $cleanQuote,
    'status' => $videoAttachment && $safeStatus !== 'Atendido' ? 'Vídeo Recebido' : $safeStatus,
    'editTokenHash' => $editTokenHash,
    'videoFileName' => $videoFileName,
];

if ($existingIndex >= 0) {
    $quotes[$existingIndex] = $record;
} else {
    array_unshift($quotes, $record);
}

if (!tnk_write_quotes($quotes)) {
    tnk_json_response(500, ['ok' => false, 'error' => 'Erro ao gravar orçamento no servidor.']);
}

$publicRecord = $record;
unset($publicRecord['editTokenHash'], $publicRecord['videoFileName']);

tnk_json_response(200, [
    'ok' => true,
    'id' => $quoteId,
    'editToken' => $returnedEditToken,
    'record' => $publicRecord,
]);
