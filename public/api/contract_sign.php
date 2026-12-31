<?php
declare(strict_types=1);

require_once __DIR__ . '/_common.php';

tnk_ensure_storage();

define('TNK_MAX_SIGNATURE_BYTES', 307200); // 300 KB max decoded PNG

function tnk_read_signatures(): array {
    return tnk_read_json_list(TNK_SIGNATURES_FILE);
}

function tnk_write_signatures(array $records): bool {
    return tnk_write_json_list(TNK_SIGNATURES_FILE, $records);
}

function tnk_read_intakes_for_sign(): array {
    return tnk_read_json_list(TNK_INTAKES_FILE);
}

function tnk_digits_only(string $raw): string {
    return preg_replace('/\D/', '', $raw) ?? '';
}

function tnk_validate_signature_png(string $dataUrl): ?string {
    $trimmed = trim($dataUrl);
    if ($trimmed === '') {
        return null;
    }
    $prefix = 'data:image/png;base64,';
    if (strpos($trimmed, $prefix) !== 0) {
        return null;
    }
    $b64 = substr($trimmed, strlen($prefix));
    if ($b64 === '' || strlen($b64) > (TNK_MAX_SIGNATURE_BYTES * 2)) {
        return null;
    }
    $binary = base64_decode($b64, true);
    if ($binary === false || strlen($binary) === 0 || strlen($binary) > TNK_MAX_SIGNATURE_BYTES) {
        return null;
    }
    // Check exact PNG magic header: 89 50 4E 47 0D 0A 1A 0A
    $pngMagic = "\x89PNG\r\n\x1a\n";
    if (substr($binary, 0, 8) !== $pngMagic) {
        return null;
    }
    // Re-encode clean canonical PNG data URL
    return $prefix . base64_encode($binary);
}

function tnk_verification_code_from_hash(string $hashHex): string {
    $clean = strtoupper(substr(preg_replace('/[^a-fA-F0-9]/', '', $hashHex) ?? '', 0, 12));
    if (strlen($clean) < 12) {
        return 'TNK-PENDENTE';
    }
    return substr($clean, 0, 4) . '-' . substr($clean, 4, 4) . '-' . substr($clean, 8, 4);
}

function tnk_client_ip(): string {
    $ip = isset($_SERVER['REMOTE_ADDR']) ? (string)$_SERVER['REMOTE_ADDR'] : 'desconhecido';
    return tnk_clean_str($ip, 64);
}

function tnk_sanitize_custom_clauses($raw): ?array {
    if (!is_array($raw) || count($raw) === 0) {
        return null;
    }
    $result = [];
    $slice = array_slice($raw, 0, 20);
    foreach ($slice as $item) {
        if (!is_array($item)) {
            continue;
        }
        $heading = tnk_clean_str($item['heading'] ?? '', 220);
        $rawParagraphs = isset($item['paragraphs']) && is_array($item['paragraphs'])
            ? array_slice($item['paragraphs'], 0, 40)
            : [];
        $paragraphs = [];
        foreach ($rawParagraphs as $p) {
            if (!is_string($p)) {
                continue;
            }
            $cleaned = tnk_clean_str($p, 4000);
            if ($cleaned !== '') {
                $paragraphs[] = $cleaned;
            }
        }
        if ($heading !== '' || count($paragraphs) > 0) {
            $result[] = [
                'heading' => $heading,
                'paragraphs' => $paragraphs,
            ];
        }
    }
    return count($result) > 0 ? $result : null;
}

function tnk_canonical_contract_hash(array $record): string {
    $payload = [
        'contractNumber' => (string)($record['contractNumber'] ?? ''),
        'protocol' => (string)($record['protocol'] ?? ''),
        'totalValue' => $record['totalValue'],
        'intake' => $record['intake'] ?? [],
        'customClauses' => $record['customClauses'] ?? null,
        'customNotes' => $record['customNotes'] ?? null,
    ];
    return hash('sha256', (string)json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
}

function tnk_public_sign_view(array $record): array {
    $evidence = null;
    if (!empty($record['evidence']) && is_array($record['evidence'])) {
        $evidence = [
            'signedAt' => (string)($record['evidence']['signedAt'] ?? ''),
            'signerName' => (string)($record['evidence']['signerName'] ?? ''),
            'signerCpf' => (string)($record['evidence']['signerCpf'] ?? ''),
            'ip' => (string)($record['evidence']['ip'] ?? ''),
            'userAgent' => (string)($record['evidence']['userAgent'] ?? ''),
            'documentHash' => (string)($record['evidence']['documentHash'] ?? ''),
            'verificationCode' => (string)($record['evidence']['verificationCode'] ?? ''),
            'signatureDataUrl' => (string)($record['evidence']['signatureDataUrl'] ?? ''),
        ];
    }

    return [
        'id' => (string)($record['id'] ?? ''),
        'intakeId' => $record['intakeId'] ?? null,
        'protocol' => (string)($record['protocol'] ?? ''),
        'contractNumber' => (string)($record['contractNumber'] ?? ''),
        'totalValue' => $record['totalValue'],
        'publicToken' => (string)($record['publicToken'] ?? ''),
        'status' => ($record['status'] ?? 'aguardando_assinatura') === 'assinado' ? 'assinado' : 'aguardando_assinatura',
        'intake' => is_array($record['intake'] ?? null) ? $record['intake'] : [],
        'customClauses' => isset($record['customClauses']) && is_array($record['customClauses']) ? $record['customClauses'] : null,
        'customNotes' => array_key_exists('customNotes', $record) && is_string($record['customNotes']) ? $record['customNotes'] : null,
        'evidence' => $evidence,
        'createdAt' => (string)($record['createdAt'] ?? ''),
        'updatedAt' => (string)($record['updatedAt'] ?? ''),
    ];
}

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$action = isset($_GET['action']) ? (string)$_GET['action'] : '';

/* ========================= GET: PUBLIC BY TOKEN OR PROTECTED LIST ========================= */
if ($method === 'GET') {
    $publicToken = isset($_GET['token']) ? trim((string)$_GET['token']) : '';
    if ($publicToken !== '') {
        if (!preg_match('/^[A-Fa-f0-9_-]{16,96}$/', $publicToken)) {
            tnk_json_response(404, ['ok' => false, 'error' => 'Link de assinatura inválido.']);
        }
        $records = tnk_read_signatures();
        foreach ($records as $rec) {
            if (!is_array($rec) || empty($rec['publicToken'])) {
                continue;
            }
            if (hash_equals((string)$rec['publicToken'], $publicToken)) {
                tnk_json_response(200, ['ok' => true, 'record' => tnk_public_sign_view($rec)]);
            }
        }
        tnk_json_response(404, ['ok' => false, 'error' => 'Contrato para assinatura não encontrado ou expirado.']);
    }

    // Protected list for TNK admin / staff
    tnk_require_auth(['admin', 'staff']);
    $filterIntakeId = isset($_GET['intakeId']) ? tnk_clean_str($_GET['intakeId'], 64) : '';
    $records = tnk_read_signatures();
    if ($filterIntakeId !== '') {
        $filtered = [];
        foreach ($records as $rec) {
            if (is_array($rec) && (string)($rec['intakeId'] ?? '') === $filterIntakeId) {
                $filtered[] = $rec;
            }
        }
        $records = $filtered;
    }
    usort($records, static function ($a, $b) {
        return strcmp((string)($b['createdAt'] ?? ''), (string)($a['createdAt'] ?? ''));
    });
    tnk_json_response(200, ['ok' => true, 'records' => $records]);
}

if ($method !== 'POST') {
    tnk_json_response(405, ['ok' => false, 'error' => 'Método não permitido.']);
}

$rawBody = file_get_contents('php://input');
$body = is_string($rawBody) ? json_decode($rawBody, true) : null;
if (!is_array($body)) {
    tnk_json_response(400, ['ok' => false, 'error' => 'Dados inválidos.']);
}

/* ========================= PUBLIC: SIGN CONTRACT ========================= */
if ($action === 'sign') {
    $token = trim((string)($body['token'] ?? ''));
    if ($token === '' || !preg_match('/^[A-Fa-f0-9_-]{16,96}$/', $token)) {
        tnk_json_response(400, ['ok' => false, 'error' => 'Link de assinatura inválido.']);
    }

    $acceptedTerms = !empty($body['acceptedTerms']);
    if (!$acceptedTerms) {
        tnk_json_response(400, ['ok' => false, 'error' => 'Confirme que leu e concorda com todas as cláusulas do contrato.']);
    }

    $signerCpfInput = tnk_digits_only(tnk_clean_str($body['cpfConfirmation'] ?? '', 30));
    if (strlen($signerCpfInput) !== 11) {
        tnk_json_response(400, ['ok' => false, 'error' => 'Digite os 11 números do seu CPF para confirmar a identidade.']);
    }

    $rawSignature = isset($body['signatureDataUrl']) && is_string($body['signatureDataUrl'])
        ? $body['signatureDataUrl']
        : '';
    $cleanSignature = tnk_validate_signature_png($rawSignature);
    if ($cleanSignature === null) {
        tnk_json_response(400, ['ok' => false, 'error' => 'Assinatura inválida ou vazia. Desenhe sua assinatura no quadro antes de confirmar.']);
    }

    $records = tnk_read_signatures();
    $foundIdx = -1;
    foreach ($records as $idx => $rec) {
        if (!is_array($rec) || empty($rec['publicToken'])) {
            continue;
        }
        if (hash_equals((string)$rec['publicToken'], $token)) {
            $foundIdx = $idx;
            break;
        }
    }

    if ($foundIdx < 0) {
        tnk_json_response(404, ['ok' => false, 'error' => 'Contrato para assinatura não encontrado.']);
    }

    $target = $records[$foundIdx];
    if (($target['status'] ?? '') === 'assinado') {
        tnk_json_response(409, [
            'ok' => false,
            'error' => 'Este contrato já foi assinado eletronicamente e não pode ser alterado.',
            'record' => tnk_public_sign_view($target),
        ]);
    }

    // Server-authoritative CPF verification against stored contract snapshot
    $storedCpfDigits = tnk_digits_only((string)($target['intake']['clientCpf'] ?? ''));
    if (strlen($storedCpfDigits) !== 11 || !hash_equals($storedCpfDigits, $signerCpfInput)) {
        tnk_json_response(403, ['ok' => false, 'error' => 'O CPF digitado não confere com o CPF do contratante neste contrato.']);
    }

    $signedAt = gmdate('c');
    $ip = tnk_client_ip();
    $userAgent = tnk_clean_str(isset($_SERVER['HTTP_USER_AGENT']) ? (string)$_SERVER['HTTP_USER_AGENT'] : '', 240);
    $contractHash = tnk_canonical_contract_hash($target);
    $verificationCode = tnk_verification_code_from_hash(
        hash('sha256', $contractHash . '|' . $signedAt . '|' . $storedCpfDigits)
    );

    $records[$foundIdx]['status'] = 'assinado';
    $records[$foundIdx]['evidence'] = [
        'signedAt' => $signedAt,
        'signerName' => (string)($target['intake']['clientName'] ?? ''),
        'signerCpf' => (string)($target['intake']['clientCpf'] ?? ''),
        'ip' => $ip,
        'userAgent' => $userAgent,
        'documentHash' => $contractHash,
        'verificationCode' => $verificationCode,
        'signatureDataUrl' => $cleanSignature,
    ];
    $records[$foundIdx]['updatedAt'] = $signedAt;

    if (!tnk_write_signatures($records)) {
        tnk_json_response(500, ['ok' => false, 'error' => 'Não foi possível registrar a assinatura no servidor.']);
    }

    tnk_json_response(200, [
        'ok' => true,
        'record' => tnk_public_sign_view($records[$foundIdx]),
    ]);
}

/* ========================= ADMIN / STAFF: CREATE SIGNATURE LINK ========================= */
if ($action === 'create') {
    tnk_require_auth(['admin', 'staff']);
    $intakeId = tnk_clean_str($body['intakeId'] ?? '', 64);
    if ($intakeId === '') {
        tnk_json_response(400, ['ok' => false, 'error' => 'Fechamento não informado.']);
    }

    // Load authoritative intake directly from server storage
    $intakes = tnk_read_intakes_for_sign();
    $sourceIntake = null;
    foreach ($intakes as $it) {
        if (is_array($it) && (string)($it['id'] ?? '') === $intakeId) {
            $sourceIntake = $it;
            break;
        }
    }

    if ($sourceIntake === null) {
        tnk_json_response(404, ['ok' => false, 'error' => 'Dados de fechamento não encontrados no servidor.']);
    }

    $contractNumber = tnk_clean_str(
        isset($body['contractNumber']) && is_string($body['contractNumber']) && trim($body['contractNumber']) !== ''
            ? $body['contractNumber']
            : ($sourceIntake['contractNumber'] ?? ''),
        40
    );
    if ($contractNumber === '') {
        $contractNumber = date('Y') . '-' . substr(strtoupper(bin2hex(random_bytes(2))), 0, 4);
    }

    $totalValue = null;
    if (array_key_exists('totalValue', $body)) {
        if (is_numeric($body['totalValue']) && (float)$body['totalValue'] > 0 && (float)$body['totalValue'] <= 1000000) {
            $totalValue = round((float)$body['totalValue'], 2);
        }
    } elseif (isset($sourceIntake['agreedTotalValue']) && is_numeric($sourceIntake['agreedTotalValue']) && (float)$sourceIntake['agreedTotalValue'] > 0) {
        $totalValue = round((float)$sourceIntake['agreedTotalValue'], 2);
    }

    $hasCustomClauses = array_key_exists('customClauses', $body);
    $customClauses = $hasCustomClauses ? tnk_sanitize_custom_clauses($body['customClauses']) : null;
    $hasCustomNotes = array_key_exists('customNotes', $body);
    $customNotes = $hasCustomNotes && is_string($body['customNotes']) ? tnk_clean_str($body['customNotes'], 3000) : null;

    $forceNew = !empty($body['forceNew']);
    $records = tnk_read_signatures();

    // Reuse existing unsigned link for the same intake unless forceNew requested; update snapshot values
    if (!$forceNew) {
        foreach ($records as $idx => $rec) {
            if (!is_array($rec)) {
                continue;
            }
            if ((string)($rec['intakeId'] ?? '') === $intakeId && ($rec['status'] ?? '') === 'aguardando_assinatura') {
                $records[$idx]['contractNumber'] = $contractNumber;
                $records[$idx]['totalValue'] = $totalValue;
                $records[$idx]['intake'] = $sourceIntake;
                if ($hasCustomClauses) {
                    $records[$idx]['customClauses'] = $customClauses;
                }
                if ($hasCustomNotes) {
                    $records[$idx]['customNotes'] = $customNotes;
                }
                $records[$idx]['updatedAt'] = gmdate('c');
                if (!tnk_write_signatures($records)) {
                    tnk_json_response(500, ['ok' => false, 'error' => 'Erro ao atualizar link de assinatura.']);
                }
                tnk_json_response(200, ['ok' => true, 'record' => $records[$idx], 'reused' => true]);
            }
        }
    }

    $now = gmdate('c');
    $record = [
        'id' => 'SIG-' . strtoupper(bin2hex(random_bytes(6))),
        'intakeId' => $intakeId,
        'protocol' => (string)($sourceIntake['protocol'] ?? ''),
        'contractNumber' => $contractNumber,
        'totalValue' => $totalValue,
        'publicToken' => tnk_generate_secure_token(),
        'status' => 'aguardando_assinatura',
        'intake' => $sourceIntake,
        'customClauses' => $customClauses,
        'customNotes' => $customNotes,
        'evidence' => null,
        'createdAt' => $now,
        'updatedAt' => $now,
    ];

    array_unshift($records, $record);
    if (!tnk_write_signatures($records)) {
        tnk_json_response(500, ['ok' => false, 'error' => 'Não foi possível criar o link de assinatura no servidor.']);
    }

    tnk_json_response(201, ['ok' => true, 'record' => $record, 'reused' => false]);
}

/* ========================= ADMIN / STAFF: UPDATE CLAUSES (UNSIGNED ONLY) ========================= */
if ($action === 'update_clauses') {
    tnk_require_auth(['admin', 'staff']);
    $id = tnk_clean_str($body['id'] ?? '', 64);
    if ($id === '') {
        tnk_json_response(400, ['ok' => false, 'error' => 'ID inválido.']);
    }

    $records = tnk_read_signatures();
    $foundIdx = -1;
    foreach ($records as $idx => $rec) {
        if (is_array($rec) && (string)($rec['id'] ?? '') === $id) {
            $foundIdx = $idx;
            break;
        }
    }
    if ($foundIdx < 0) {
        tnk_json_response(404, ['ok' => false, 'error' => 'Link de assinatura não encontrado.']);
    }
    if (($records[$foundIdx]['status'] ?? '') === 'assinado') {
        tnk_json_response(409, ['ok' => false, 'error' => 'Este contrato já foi assinado e as cláusulas não podem mais ser alteradas.']);
    }

    if (array_key_exists('customClauses', $body)) {
        $records[$foundIdx]['customClauses'] = tnk_sanitize_custom_clauses($body['customClauses']);
    }
    if (array_key_exists('customNotes', $body)) {
        $records[$foundIdx]['customNotes'] = is_string($body['customNotes'])
            ? tnk_clean_str($body['customNotes'], 3000)
            : null;
    }
    if (isset($body['contractNumber']) && is_string($body['contractNumber']) && trim($body['contractNumber']) !== '') {
        $records[$foundIdx]['contractNumber'] = tnk_clean_str($body['contractNumber'], 40);
    }
    if (array_key_exists('totalValue', $body)) {
        if ($body['totalValue'] === null || $body['totalValue'] === '') {
            $records[$foundIdx]['totalValue'] = null;
        } elseif (is_numeric($body['totalValue']) && (float)$body['totalValue'] > 0 && (float)$body['totalValue'] <= 1000000) {
            $records[$foundIdx]['totalValue'] = round((float)$body['totalValue'], 2);
        }
    }
    $records[$foundIdx]['updatedAt'] = gmdate('c');

    if (!tnk_write_signatures($records)) {
        tnk_json_response(500, ['ok' => false, 'error' => 'Erro ao salvar ajustes das cláusulas.']);
    }

    tnk_json_response(200, ['ok' => true, 'record' => $records[$foundIdx]]);
}

/* ========================= ADMIN ONLY: DELETE ========================= */
if ($action === 'delete') {
    tnk_require_auth(['admin']);
    $id = tnk_clean_str($body['id'] ?? '', 64);
    if ($id === '') {
        tnk_json_response(400, ['ok' => false, 'error' => 'ID inválido.']);
    }
    $records = tnk_read_signatures();
    $filtered = [];
    foreach ($records as $rec) {
        if (is_array($rec) && (string)($rec['id'] ?? '') !== $id) {
            $filtered[] = $rec;
        }
    }
    if (count($filtered) === count($records)) {
        tnk_json_response(404, ['ok' => false, 'error' => 'Registro de assinatura não encontrado.']);
    }
    if (!tnk_write_signatures($filtered)) {
        tnk_json_response(500, ['ok' => false, 'error' => 'Erro ao remover registro.']);
    }
    tnk_json_response(200, ['ok' => true]);
}

tnk_json_response(400, ['ok' => false, 'error' => 'Ação inválida.']);
