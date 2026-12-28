<?php
declare(strict_types=1);

require_once __DIR__ . '/_common.php';

tnk_ensure_storage();

function tnk_read_intakes(): array {
    if (!file_exists(TNK_INTAKES_FILE)) {
        return [];
    }
    $fp = @fopen(TNK_INTAKES_FILE, 'r');
    if (!$fp) {
        return [];
    }
    @flock($fp, LOCK_SH);
    $raw = stream_get_contents($fp);
    @flock($fp, LOCK_UN);
    fclose($fp);
    $decoded = is_string($raw) ? json_decode($raw, true) : null;
    return is_array($decoded) ? $decoded : [];
}

function tnk_write_intakes(array $intakes): bool {
    $fp = @fopen(TNK_INTAKES_FILE, 'c+');
    if (!$fp) {
        return false;
    }
    if (!@flock($fp, LOCK_EX)) {
        fclose($fp);
        return false;
    }
    ftruncate($fp, 0);
    rewind($fp);
    $written = fwrite($fp, json_encode(array_values($intakes), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT));
    fflush($fp);
    @flock($fp, LOCK_UN);
    fclose($fp);
    return $written !== false;
}

function tnk_valid_cpf_php(string $raw): bool {
    $d = preg_replace('/\D/', '', $raw) ?? '';
    if (strlen($d) !== 11 || preg_match('/^(\d)\1{10}$/', $d)) {
        return false;
    }
    $sum1 = 0;
    for ($i = 0; $i < 9; $i++) {
        $sum1 += ((int)$d[$i]) * (10 - $i);
    }
    $rem1 = ($sum1 * 10) % 11;
    if (($rem1 === 10 ? 0 : $rem1) !== (int)$d[9]) {
        return false;
    }
    $sum2 = 0;
    for ($i = 0; $i < 10; $i++) {
        $sum2 += ((int)$d[$i]) * (11 - $i);
    }
    $rem2 = ($sum2 * 10) % 11;
    return ($rem2 === 10 ? 0 : $rem2) === (int)$d[10];
}

function tnk_format_cpf_php(string $raw): string {
    $d = substr(preg_replace('/\D/', '', $raw) ?? '', 0, 11);
    if (strlen($d) !== 11) return tnk_clean_str($raw, 20);
    return substr($d, 0, 3) . '.' . substr($d, 3, 3) . '.' . substr($d, 6, 3) . '-' . substr($d, 9, 2);
}

function tnk_sanitize_intake_address($raw): array {
    $a = is_array($raw) ? $raw : [];
    $prop = tnk_clean_str($a['propertyType'] ?? 'Casa', 40);
    if (!in_array($prop, ['Casa', 'Apartamento', 'Comercial / Outro'], true)) {
        $prop = 'Casa';
    }
    $stairs = isset($a['stairsFloors']) ? max(0, min(50, (int)$a['stairsFloors'])) : 0;
    return [
        'zip' => tnk_clean_str($a['zip'] ?? '', 12),
        'street' => tnk_clean_str($a['street'] ?? '', 180),
        'number' => tnk_clean_str($a['number'] ?? '', 30),
        'complement' => tnk_clean_str($a['complement'] ?? '', 120),
        'neighborhood' => tnk_clean_str($a['neighborhood'] ?? '', 120),
        'cityState' => tnk_clean_str($a['cityState'] ?? '', 120),
        'propertyType' => $prop,
        'hasElevator' => !empty($a['hasElevator']),
        'stairsFloors' => $stairs,
        'hasAccessRestriction' => !empty($a['hasAccessRestriction']),
        'accessRestrictionNote' => tnk_clean_str($a['accessRestrictionNote'] ?? '', 300),
    ];
}

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$action = $_GET['action'] ?? '';

if ($method === 'GET') {
    // Protected listing: requires authenticated TNK admin or staff token
    tnk_require_auth(['admin', 'staff']);
    $intakes = tnk_read_intakes();
    usort($intakes, static function ($a, $b) {
        return strcmp((string)($b['createdAt'] ?? ''), (string)($a['createdAt'] ?? ''));
    });
    tnk_json_response(200, ['ok' => true, 'intakes' => $intakes]);
}

if ($method !== 'POST') {
    tnk_json_response(405, ['ok' => false, 'error' => 'Método não permitido.']);
}

$rawBody = file_get_contents('php://input');
$body = is_string($rawBody) ? json_decode($rawBody, true) : null;
if (!is_array($body)) {
    tnk_json_response(400, ['ok' => false, 'error' => 'Dados inválidos.']);
}

/* ========================= PUBLIC SUBMIT ========================= */
if ($action === 'submit' || $action === '') {
    $clientName = tnk_clean_str($body['clientName'] ?? '', 160);
    $clientCpfRaw = tnk_clean_str($body['clientCpf'] ?? '', 24);
    $clientWhatsapp = tnk_clean_str($body['clientWhatsapp'] ?? '', 32);
    $clientEmail = tnk_clean_str($body['clientEmail'] ?? '', 160);
    $witnessName = tnk_clean_str($body['witnessName'] ?? '', 160);
    $witnessCpfRaw = tnk_clean_str($body['witnessCpf'] ?? '', 24);
    $sameAddress = !empty($body['sameAddressAsCollection']);
    $residentialAddress = tnk_clean_str($body['residentialAddress'] ?? '', 300);

    $collection = tnk_sanitize_intake_address($body['collection'] ?? []);
    $delivery = tnk_sanitize_intake_address($body['delivery'] ?? []);
    $collectionDate = tnk_clean_str($body['collectionDate'] ?? '', 20);
    $deliveryDate = tnk_clean_str($body['deliveryDate'] ?? '', 20);
    $deliveryDateTbd = !empty($body['deliveryDateTbd']);

    $moveType = tnk_clean_str($body['moveType'] ?? 'Exclusiva', 20);
    if (!in_array($moveType, ['Exclusiva', 'Compartilhada'], true)) {
        $moveType = 'Exclusiva';
    }

    $itemsList = tnk_clean_str($body['itemsList'] ?? '', 4000);
    $disassemblyItems = tnk_clean_str($body['disassemblyItems'] ?? '', 1500);
    $paymentMethod = tnk_clean_str($body['paymentMethod'] ?? 'pix_40_60', 32);
    if (!in_array($paymentMethod, ['pix_40_60', 'cartao_12x', 'outro_combinado'], true)) {
        $paymentMethod = 'pix_40_60';
    }
    $generalNotes = tnk_clean_str($body['generalNotes'] ?? '', 2000);
    $lgpdAccepted = !empty($body['lgpdAccepted']);

    $agreedTotalValue = null;
    if (isset($body['agreedTotalValue']) && is_numeric($body['agreedTotalValue'])) {
        $val = (float)$body['agreedTotalValue'];
        if ($val > 0 && $val <= 1000000) {
            $agreedTotalValue = round($val, 2);
        }
    }

    if (strlen($clientName) < 3) {
        tnk_json_response(400, ['ok' => false, 'error' => 'Informe seu nome completo.']);
    }
    if (!tnk_valid_cpf_php($clientCpfRaw)) {
        tnk_json_response(400, ['ok' => false, 'error' => 'Informe um CPF válido.']);
    }
    if ($witnessCpfRaw !== '' && !tnk_valid_cpf_php($witnessCpfRaw)) {
        tnk_json_response(400, ['ok' => false, 'error' => 'O CPF da testemunha informado é inválido.']);
    }
    if (strlen(preg_replace('/\D/', '', $clientWhatsapp) ?? '') < 10) {
        tnk_json_response(400, ['ok' => false, 'error' => 'Informe um WhatsApp válido com DDD.']);
    }
    if ($collection['street'] === '' || $collection['cityState'] === '') {
        tnk_json_response(400, ['ok' => false, 'error' => 'Preencha o endereço e cidade de coleta.']);
    }
    if ($delivery['street'] === '' || $delivery['cityState'] === '') {
        tnk_json_response(400, ['ok' => false, 'error' => 'Preencha o endereço e cidade de entrega.']);
    }
    if ($collectionDate === '') {
        tnk_json_response(400, ['ok' => false, 'error' => 'Informe a data prevista da coleta.']);
    }
    if (strlen($itemsList) < 3) {
        tnk_json_response(400, ['ok' => false, 'error' => 'Descreva os principais itens da mudança.']);
    }
    if (!$lgpdAccepted) {
        tnk_json_response(400, ['ok' => false, 'error' => 'Confirme a autorização de uso dos dados para emissão do contrato.']);
    }

    $intakes = tnk_read_intakes();
    $year = date('Y');
    $seq = count($intakes) + 1;
    $protocol = sprintf('FECHA-%s-%04d', $year, $seq);
    $now = gmdate('c');

    $record = [
        'id' => 'INT-' . bin2hex(random_bytes(8)),
        'protocol' => $protocol,
        'contractNumber' => sprintf('%04d%s', $seq, $year),
        'status' => 'pendente',
        'clientName' => $clientName,
        'clientCpf' => tnk_format_cpf_php($clientCpfRaw),
        'clientWhatsapp' => $clientWhatsapp,
        'clientEmail' => $clientEmail,
        'witnessName' => $witnessName,
        'witnessCpf' => $witnessCpfRaw !== '' ? tnk_format_cpf_php($witnessCpfRaw) : '',
        'sameAddressAsCollection' => $sameAddress,
        'residentialAddress' => $sameAddress ? '' : $residentialAddress,
        'collection' => $collection,
        'collectionDate' => $collectionDate,
        'delivery' => $delivery,
        'deliveryDate' => $deliveryDateTbd ? '' : $deliveryDate,
        'deliveryDateTbd' => $deliveryDateTbd,
        'moveType' => $moveType,
        'itemsList' => $itemsList,
        'disassemblyItems' => $disassemblyItems,
        'agreedTotalValue' => $agreedTotalValue,
        'paymentMethod' => $paymentMethod,
        'generalNotes' => $generalNotes,
        'lgpdAccepted' => true,
        'linkedInventoryId' => null,
        'createdAt' => $now,
        'updatedAt' => $now,
    ];

    array_unshift($intakes, $record);
    if (!tnk_write_intakes($intakes)) {
        tnk_json_response(500, ['ok' => false, 'error' => 'Não foi possível salvar os dados no servidor.']);
    }

    // Do not echo sensitive CPF back unnecessarily; return confirmation protocol
    tnk_json_response(201, [
        'ok' => true,
        'id' => $record['id'],
        'protocol' => $record['protocol'],
        'createdAt' => $now,
    ]);
}

/* ========================= ADMIN / STAFF ACTIONS ========================= */

if ($action === 'update') {
    tnk_require_auth(['admin', 'staff']);
    $id = tnk_clean_str($body['id'] ?? '', 64);
    if ($id === '') {
        tnk_json_response(400, ['ok' => false, 'error' => 'ID inválido.']);
    }
    $intakes = tnk_read_intakes();
    $foundIdx = -1;
    foreach ($intakes as $idx => $item) {
        if (($item['id'] ?? '') === $id) {
            $foundIdx = $idx;
            break;
        }
    }
    if ($foundIdx < 0) {
        tnk_json_response(404, ['ok' => false, 'error' => 'Fechamento não encontrado.']);
    }

    if (isset($body['status'])) {
        $status = tnk_clean_str($body['status'], 30);
        if (in_array($status, ['pendente', 'contrato_gerado', 'convertido'], true)) {
            $intakes[$foundIdx]['status'] = $status;
        }
    }
    if (isset($body['contractNumber'])) {
        $intakes[$foundIdx]['contractNumber'] = tnk_clean_str($body['contractNumber'], 40);
    }
    if (array_key_exists('agreedTotalValue', $body)) {
        if ($body['agreedTotalValue'] === null || $body['agreedTotalValue'] === '') {
            $intakes[$foundIdx]['agreedTotalValue'] = null;
        } elseif (is_numeric($body['agreedTotalValue']) && (float)$body['agreedTotalValue'] > 0) {
            $intakes[$foundIdx]['agreedTotalValue'] = round((float)$body['agreedTotalValue'], 2);
        }
    }
    if (isset($body['itemsList'])) {
        $intakes[$foundIdx]['itemsList'] = tnk_clean_str($body['itemsList'], 4000);
    }
    if (isset($body['disassemblyItems'])) {
        $intakes[$foundIdx]['disassemblyItems'] = tnk_clean_str($body['disassemblyItems'], 1500);
    }
    if (isset($body['linkedInventoryId'])) {
        $intakes[$foundIdx]['linkedInventoryId'] = tnk_clean_str($body['linkedInventoryId'], 64);
    }
    $intakes[$foundIdx]['updatedAt'] = gmdate('c');

    if (!tnk_write_intakes($intakes)) {
        tnk_json_response(500, ['ok' => false, 'error' => 'Erro ao atualizar fechamento.']);
    }

    tnk_json_response(200, ['ok' => true, 'intake' => $intakes[$foundIdx]]);
}

if ($action === 'delete') {
    tnk_require_auth(['admin']);
    $id = tnk_clean_str($body['id'] ?? '', 64);
    $intakes = tnk_read_intakes();
    $filtered = array_values(array_filter($intakes, static fn($item) => ($item['id'] ?? '') !== $id));
    if (count($filtered) === count($intakes)) {
        tnk_json_response(404, ['ok' => false, 'error' => 'Registro não encontrado.']);
    }
    if (!tnk_write_intakes($filtered)) {
        tnk_json_response(500, ['ok' => false, 'error' => 'Erro ao remover registro.']);
    }
    tnk_json_response(200, ['ok' => true]);
}

tnk_json_response(400, ['ok' => false, 'error' => 'Ação inválida.']);
