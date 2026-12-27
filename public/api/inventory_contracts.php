<?php
declare(strict_types=1);

require_once __DIR__ . '/_common.php';

tnk_ensure_storage();
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$action = $_GET['action'] ?? '';

$ALLOWED_CATEGORIES = [
    'Móveis',
    'Eletrodomésticos',
    'Eletrônicos',
    'Caixas',
    'Objetos Decorativos',
    'Utensílios',
    'Outros',
];

$ALLOWED_OCCURRENCE_TYPES = [
    'item_nao_localizado',
    'item_danificado',
    'avaria',
    'quantidade_divergente',
    'outra',
];

$ALLOWED_STATUSES = [
    'rascunho',
    'coleta_em_andamento',
    'em_transporte',
    'entrega_em_andamento',
    'finalizado',
];

function tnk_find_contract_index_by_id(array $contracts, string $id): int {
    foreach ($contracts as $idx => $c) {
        if (($c['id'] ?? '') === $id) {
            return $idx;
        }
    }
    return -1;
}

function tnk_find_contract_index_by_token(array $contracts, string $token): int {
    if (strlen($token) < 16 || !preg_match('/^[A-Za-z0-9_-]{16,128}$/', $token)) {
        return -1;
    }
    foreach ($contracts as $idx => $c) {
        $ct = (string)($c['clientToken'] ?? '');
        if ($ct !== '' && hash_equals($ct, $token)) {
            return $idx;
        }
    }
    return -1;
}

function tnk_format_contract_for_client(array $c): array {
    // Strip internal admin-only metadata while keeping everything client needs
    $copy = $c;
    $copy['hasClientLink'] = !empty($c['clientToken']);
    unset($copy['clientToken']);
    // Only expose client-relevant history entries
    $filteredHistory = [];
    foreach (($c['history'] ?? []) as $h) {
        if (is_array($h) && in_array($h['actorRole'] ?? '', ['client', 'admin', 'staff'], true)) {
            $filteredHistory[] = [
                'id' => (string)($h['id'] ?? ''),
                'action' => (string)($h['action'] ?? ''),
                'actorRole' => (string)($h['actorRole'] ?? ''),
                'actorName' => (string)($h['actorName'] ?? ''),
                'detail' => (string)($h['detail'] ?? ''),
                'timestamp' => (string)($h['timestamp'] ?? ''),
            ];
        }
    }
    $copy['history'] = array_slice($filteredHistory, 0, 50);
    return $copy;
}

function tnk_format_contract_for_staff(array $c): array {
    $copy = $c;
    $copy['hasClientLink'] = !empty($c['clientToken']);
    return $copy;
}

function tnk_sync_units_php(string $desc, int $qty, array $existingUnits = []): array {
    $target = max(1, min(200, $qty));
    $byNum = [];
    foreach ($existingUnits as $eu) {
        if (is_array($eu) && !empty($eu['unitNumber'])) {
            $byNum[(int)$eu['unitNumber']] = $eu;
        }
    }
    $units = [];
    for ($i = 1; $i <= $target; $i++) {
        $label = $target === 1 ? $desc : "{$desc} — Unidade {$i}";
        if (isset($byNum[$i])) {
            $ex = $byNum[$i];
            $units[] = [
                'id' => (string)($ex['id'] ?? ('U-' . $i . '-' . strtoupper(bin2hex(random_bytes(3))))),
                'unitNumber' => $i,
                'label' => $label,
                'collected' => !empty($ex['collected']),
                'collectedAt' => $ex['collectedAt'] ?? null,
                'collectedByName' => $ex['collectedByName'] ?? null,
                'collectedByEmail' => $ex['collectedByEmail'] ?? null,
                'received' => !empty($ex['received']),
                'receivedAt' => $ex['receivedAt'] ?? null,
            ];
        } else {
            $units[] = [
                'id' => 'U-' . $i . '-' . strtoupper(bin2hex(random_bytes(3))),
                'unitNumber' => $i,
                'label' => $label,
                'collected' => false,
                'collectedAt' => null,
                'collectedByName' => null,
                'collectedByEmail' => null,
                'received' => false,
                'receivedAt' => null,
            ];
        }
    }
    return $units;
}

function tnk_sanitize_photo_ids($raw): array {
    if (!is_array($raw)) {
        return [];
    }
    $out = [];
    foreach (array_slice($raw, 0, 12) as $pid) {
        $s = tnk_clean_str($pid, 40);
        if (preg_match('/^PHO-[A-Z0-9]{8,24}$/', $s)) {
            $out[] = $s;
        }
    }
    return array_values(array_unique($out));
}

if ($method === 'GET') {
    $clientToken = tnk_clean_str($_GET['token'] ?? '', 128);
    if ($clientToken !== '') {
        $contracts = tnk_read_contracts();
        $idx = tnk_find_contract_index_by_token($contracts, $clientToken);
        if ($idx < 0) {
            tnk_json_response(404, ['ok' => false, 'error' => 'Link inválido ou contrato não encontrado.']);
        }
        tnk_json_response(200, ['ok' => true, 'contract' => tnk_format_contract_for_client($contracts[$idx])]);
    }

    // Admin / Staff read endpoints
    tnk_require_auth(['admin', 'staff']);
    $contracts = tnk_read_contracts();

    $contractId = tnk_clean_str($_GET['id'] ?? '', 40);
    if ($contractId !== '') {
        $idx = tnk_find_contract_index_by_id($contracts, $contractId);
        if ($idx < 0) {
            tnk_json_response(404, ['ok' => false, 'error' => 'Contrato não encontrado.']);
        }
        tnk_json_response(200, ['ok' => true, 'contract' => tnk_format_contract_for_staff($contracts[$idx])]);
    }

    $list = array_map('tnk_format_contract_for_staff', $contracts);
    usort($list, static fn(array $a, array $b): int => strcmp((string)($b['updatedAt'] ?? ''), (string)($a['updatedAt'] ?? '')));
    tnk_json_response(200, ['ok' => true, 'contracts' => $list]);
}

if ($method !== 'POST') {
    tnk_json_response(405, ['ok' => false, 'error' => 'Método não permitido.']);
}

$rawBody = file_get_contents('php://input');
$body = is_string($rawBody) ? json_decode($rawBody, true) : null;
if (!is_array($body)) {
    tnk_json_response(400, ['ok' => false, 'error' => 'Dados inválidos.']);
}

/* ============================================================================
 * CLIENT ACTIONS (Strictly token-scoped & server-side delivery-gate validated)
 * ==========================================================================*/

if ($action === 'confirm_unit') {
    $clientToken = tnk_clean_str($body['token'] ?? '', 128);
    $itemId = tnk_clean_str($body['itemId'] ?? '', 64);
    $unitId = tnk_clean_str($body['unitId'] ?? '', 64);
    $received = !empty($body['received']);

    $contracts = tnk_read_contracts();
    $idx = tnk_find_contract_index_by_token($contracts, $clientToken);
    if ($idx < 0) {
        tnk_json_response(404, ['ok' => false, 'error' => 'Link inválido ou contrato não encontrado.']);
    }

    $contract = &$contracts[$idx];
    if (($contract['status'] ?? '') === 'finalizado') {
        tnk_json_response(409, ['ok' => false, 'error' => 'A conferência já foi finalizada. Solicite reabertura à equipe TNK.']);
    }
    if (empty($contract['deliveryReleased'])) {
        tnk_json_response(403, ['ok' => false, 'error' => 'A conferência de entrega ainda não foi liberada pela equipe TNK.']);
    }

    $foundUnit = false;
    $unitLabel = '';
    $now = gmdate('c');
    foreach ($contract['items'] as &$group) {
        if (($group['id'] ?? '') !== $itemId) {
            continue;
        }
        foreach ($group['units'] as &$unit) {
            if (($unit['id'] ?? '') === $unitId) {
                if (empty($unit['collected'])) {
                    tnk_json_response(400, ['ok' => false, 'error' => 'Este item ainda não consta como coletado pela TNK.']);
                }
                $unit['received'] = $received;
                $unit['receivedAt'] = $received ? $now : null;
                $unitLabel = (string)($unit['label'] ?? '');
                $foundUnit = true;
                break 2;
            }
        }
        unset($unit);
    }
    unset($group);

    if (!$foundUnit) {
        tnk_json_response(404, ['ok' => false, 'error' => 'Unidade não encontrada neste inventário.']);
    }

    $contract['updatedAt'] = $now;
    tnk_append_history(
        $contract,
        $received ? 'Unidade confirmada como recebida' : 'Confirmação de recebimento desmarcada',
        'client',
        (string)($contract['clientName'] ?? 'Cliente'),
        $unitLabel
    );

    if (!tnk_write_contracts($contracts)) {
        tnk_json_response(500, ['ok' => false, 'error' => 'Erro ao salvar confirmação no servidor.']);
    }
    tnk_json_response(200, ['ok' => true, 'contract' => tnk_format_contract_for_client($contract)]);
}

if ($action === 'client_occurrence') {
    $clientToken = tnk_clean_str($body['token'] ?? '', 128);
    $type = tnk_clean_str($body['type'] ?? '', 40);
    $description = tnk_clean_str($body['description'] ?? '', 1000);
    $itemId = tnk_clean_str($body['itemId'] ?? '', 64);
    $unitId = tnk_clean_str($body['unitId'] ?? '', 64);
    $photoIds = tnk_sanitize_photo_ids($body['photoIds'] ?? []);

    if (!in_array($type, $ALLOWED_OCCURRENCE_TYPES, true)) {
        tnk_json_response(400, ['ok' => false, 'error' => 'Tipo de ocorrência inválido.']);
    }
    if (strlen($description) < 4) {
        tnk_json_response(400, ['ok' => false, 'error' => 'Descreva a ocorrência com mais detalhes.']);
    }

    $contracts = tnk_read_contracts();
    $idx = tnk_find_contract_index_by_token($contracts, $clientToken);
    if ($idx < 0) {
        tnk_json_response(404, ['ok' => false, 'error' => 'Link inválido ou contrato não encontrado.']);
    }

    $contract = &$contracts[$idx];
    if (($contract['status'] ?? '') === 'finalizado') {
        tnk_json_response(409, ['ok' => false, 'error' => 'Contrato finalizado. Entre em contato com a TNK pelo WhatsApp para abrir uma solicitação posterior.']);
    }

    $itemLabel = 'Ocorrência geral';
    foreach (($contract['items'] ?? []) as $group) {
        if ($itemId !== '' && ($group['id'] ?? '') === $itemId) {
            $itemLabel = (string)($group['description'] ?? 'Item');
            foreach (($group['units'] ?? []) as $unit) {
                if ($unitId !== '' && ($unit['id'] ?? '') === $unitId) {
                    $itemLabel = (string)($unit['label'] ?? $itemLabel);
                    break;
                }
            }
            break;
        }
    }

    $now = gmdate('c');
    $occ = [
        'id' => 'OCC-' . strtoupper(bin2hex(random_bytes(4))),
        'type' => $type,
        'itemId' => $itemId !== '' ? $itemId : null,
        'unitId' => $unitId !== '' ? $unitId : null,
        'itemLabel' => $itemLabel,
        'description' => $description,
        'photoIds' => $photoIds,
        'reportedByRole' => 'client',
        'reportedByName' => (string)($contract['clientName'] ?? 'Cliente'),
        'status' => 'aberta',
        'resolutionNote' => null,
        'createdAt' => $now,
        'updatedAt' => $now,
    ];
    if (!isset($contract['occurrences']) || !is_array($contract['occurrences'])) {
        $contract['occurrences'] = [];
    }
    array_unshift($contract['occurrences'], $occ);
    $contract['updatedAt'] = $now;
    tnk_append_history($contract, 'Ocorrência registrada pelo cliente', 'client', (string)$contract['clientName'], "{$itemLabel} — {$description}");

    if (!tnk_write_contracts($contracts)) {
        tnk_json_response(500, ['ok' => false, 'error' => 'Não foi possível registrar a ocorrência.']);
    }
    tnk_json_response(200, ['ok' => true, 'contract' => tnk_format_contract_for_client($contract), 'occurrence' => $occ]);
}

if ($action === 'finalize_client') {
    $clientToken = tnk_clean_str($body['token'] ?? '', 128);
    $confirmedByName = tnk_clean_str($body['confirmedByName'] ?? '', 140);
    if (strlen($confirmedByName) < 3) {
        tnk_json_response(400, ['ok' => false, 'error' => 'Informe seu nome completo para confirmar a finalização da conferência.']);
    }

    $contracts = tnk_read_contracts();
    $idx = tnk_find_contract_index_by_token($contracts, $clientToken);
    if ($idx < 0) {
        tnk_json_response(404, ['ok' => false, 'error' => 'Link inválido ou contrato não encontrado.']);
    }

    $contract = &$contracts[$idx];
    if (($contract['status'] ?? '') === 'finalizado') {
        tnk_json_response(409, ['ok' => false, 'error' => 'A conferência já foi finalizada anteriormente.']);
    }
    if (empty($contract['deliveryReleased'])) {
        tnk_json_response(403, ['ok' => false, 'error' => 'A conferência de entrega ainda não foi liberada pela equipe TNK.']);
    }

    $now = gmdate('c');
    $contract['status'] = 'finalizado';
    $contract['finalizedAt'] = $now;
    $contract['finalizedByName'] = $confirmedByName;
    $contract['nonWaiverAccepted'] = true;
    $contract['updatedAt'] = $now;
    tnk_append_history(
        $contract,
        'Conferência finalizada pelo cliente',
        'client',
        $confirmedByName,
        'Confirmação eletrônica registrada sem renúncia a direitos sobre avarias ou ocorrências.'
    );

    if (!tnk_write_contracts($contracts)) {
        tnk_json_response(500, ['ok' => false, 'error' => 'Erro ao finalizar a conferência.']);
    }
    tnk_json_response(200, ['ok' => true, 'contract' => tnk_format_contract_for_client($contract)]);
}

/* ============================================================================
 * AUTHENTICATED ADMIN / STAFF ACTIONS
 * ==========================================================================*/

$user = tnk_require_auth(['admin', 'staff']);
$actorRole = $user['role'];
$actorName = $user['name'];

if ($action === 'create') {
    tnk_require_permission($user, 'canCreateContracts');
    $clientName = tnk_clean_str($body['clientName'] ?? '', 140);
    $contractNumber = tnk_clean_str($body['contractNumber'] ?? '', 60);
    $originCity = tnk_clean_str($body['originCity'] ?? '', 120);
    $destinationCity = tnk_clean_str($body['destinationCity'] ?? '', 120);
    $collectionDate = tnk_clean_str($body['collectionDate'] ?? '', 30);

    if ($clientName === '' || $contractNumber === '' || $originCity === '' || $destinationCity === '') {
        tnk_json_response(400, ['ok' => false, 'error' => 'Preencha cliente, número do contrato, origem e destino.']);
    }

    $now = gmdate('c');
    $contract = [
        'id' => 'CTR-' . strtoupper(bin2hex(random_bytes(5))),
        'contractNumber' => $contractNumber,
        'clientToken' => null,
        'hasClientLink' => false,
        'clientName' => $clientName,
        'clientWhatsapp' => tnk_clean_str($body['clientWhatsapp'] ?? '', 30),
        'originCity' => $originCity,
        'originAddress' => tnk_clean_str($body['originAddress'] ?? '', 240),
        'destinationCity' => $destinationCity,
        'destinationAddress' => tnk_clean_str($body['destinationAddress'] ?? '', 240),
        'collectionDate' => $collectionDate,
        'expectedDeliveryDate' => tnk_clean_str($body['expectedDeliveryDate'] ?? '', 30),
        'notes' => tnk_clean_str($body['notes'] ?? '', 1000),
        'status' => 'coleta_em_andamento',
        'deliveryReleased' => false,
        'deliveryReleasedAt' => null,
        'deliveryReleasedBy' => null,
        'items' => [],
        'occurrences' => [],
        'history' => [],
        'finalizedAt' => null,
        'finalizedByName' => null,
        'nonWaiverAccepted' => false,
        'createdAt' => $now,
        'updatedAt' => $now,
    ];

    tnk_append_history($contract, 'Contrato criado', $actorRole, $actorName, "Contrato {$contractNumber} — {$clientName}");

    $contracts = tnk_read_contracts();
    array_unshift($contracts, $contract);
    if (!tnk_write_contracts($contracts)) {
        tnk_json_response(500, ['ok' => false, 'error' => 'Erro ao salvar contrato no servidor.']);
    }
    tnk_json_response(200, ['ok' => true, 'contract' => tnk_format_contract_for_staff($contract)]);
}

if ($action === 'update_contract') {
    tnk_require_permission($user, 'canCreateContracts');
    $id = tnk_clean_str($body['id'] ?? '', 40);
    $contracts = tnk_read_contracts();
    $idx = tnk_find_contract_index_by_id($contracts, $id);
    if ($idx < 0) tnk_json_response(404, ['ok' => false, 'error' => 'Contrato não encontrado.']);
    if (($contracts[$idx]['status'] ?? '') === 'finalizado') {
        tnk_json_response(409, ['ok' => false, 'error' => 'Contrato finalizado. Reabra antes de editar.']);
    }

    $c = &$contracts[$idx];
    $c['clientName'] = tnk_clean_str($body['clientName'] ?? $c['clientName'], 140);
    $c['contractNumber'] = tnk_clean_str($body['contractNumber'] ?? $c['contractNumber'], 60);
    $c['clientWhatsapp'] = tnk_clean_str($body['clientWhatsapp'] ?? $c['clientWhatsapp'], 30);
    $c['originCity'] = tnk_clean_str($body['originCity'] ?? $c['originCity'], 120);
    $c['originAddress'] = tnk_clean_str($body['originAddress'] ?? $c['originAddress'], 240);
    $c['destinationCity'] = tnk_clean_str($body['destinationCity'] ?? $c['destinationCity'], 120);
    $c['destinationAddress'] = tnk_clean_str($body['destinationAddress'] ?? $c['destinationAddress'], 240);
    $c['collectionDate'] = tnk_clean_str($body['collectionDate'] ?? $c['collectionDate'], 30);
    $c['expectedDeliveryDate'] = tnk_clean_str($body['expectedDeliveryDate'] ?? $c['expectedDeliveryDate'], 30);
    $c['notes'] = tnk_clean_str($body['notes'] ?? $c['notes'], 1000);
    $c['updatedAt'] = gmdate('c');
    tnk_append_history($c, 'Dados do contrato atualizados', $actorRole, $actorName, "Contrato {$c['contractNumber']}");

    if (!tnk_write_contracts($contracts)) tnk_json_response(500, ['ok' => false, 'error' => 'Erro ao atualizar contrato.']);
    tnk_json_response(200, ['ok' => true, 'contract' => tnk_format_contract_for_staff($c)]);
}

if ($action === 'upsert_item') {
    tnk_require_permission($user, 'canEditItems');
    $contractId = tnk_clean_str($body['contractId'] ?? '', 40);
    $itemData = is_array($body['item'] ?? null) ? $body['item'] : [];
    $description = tnk_clean_str($itemData['description'] ?? '', 200);
    $category = tnk_clean_str($itemData['category'] ?? 'Outros', 40);
    if (!in_array($category, $ALLOWED_CATEGORIES, true)) $category = 'Outros';
    $quantity = max(1, min(200, (int)($itemData['quantity'] ?? 1)));
    $conditionNote = tnk_clean_str($itemData['conditionNote'] ?? 'Bom estado de conservação', 400);
    $notes = tnk_clean_str($itemData['notes'] ?? '', 600);
    $photoIds = tnk_sanitize_photo_ids($itemData['photoIds'] ?? []);

    if ($description === '') {
        tnk_json_response(400, ['ok' => false, 'error' => 'Informe a descrição do item.']);
    }

    $contracts = tnk_read_contracts();
    $idx = tnk_find_contract_index_by_id($contracts, $contractId);
    if ($idx < 0) tnk_json_response(404, ['ok' => false, 'error' => 'Contrato não encontrado.']);
    $c = &$contracts[$idx];
    if (($c['status'] ?? '') === 'finalizado') {
        tnk_json_response(409, ['ok' => false, 'error' => 'Contrato finalizado. Reabra antes de alterar itens.']);
    }

    $now = gmdate('c');
    $itemId = tnk_clean_str($itemData['id'] ?? '', 64);
    $existingIdx = -1;
    foreach ($c['items'] as $k => $it) {
        if ($itemId !== '' && ($it['id'] ?? '') === $itemId) {
            $existingIdx = $k;
            break;
        }
    }

    if ($existingIdx >= 0) {
        $prev = $c['items'][$existingIdx];
        $c['items'][$existingIdx] = [
            'id' => (string)$prev['id'],
            'itemNumber' => (int)($prev['itemNumber'] ?? ($existingIdx + 1)),
            'description' => $description,
            'category' => $category,
            'quantity' => $quantity,
            'conditionNote' => $conditionNote,
            'notes' => $notes,
            'photoIds' => $photoIds,
            'units' => tnk_sync_units_php($description, $quantity, is_array($prev['units'] ?? null) ? $prev['units'] : []),
            'createdAt' => (string)($prev['createdAt'] ?? $now),
            'updatedAt' => $now,
        ];
        tnk_append_history($c, 'Item editado', $actorRole, $actorName, "{$description} ({$quantity} un.)");
    } else {
        $maxNum = 0;
        foreach ($c['items'] as $it) {
            $maxNum = max($maxNum, (int)($it['itemNumber'] ?? 0));
        }
        $c['items'][] = [
            'id' => 'GRP-' . strtoupper(bin2hex(random_bytes(4))),
            'itemNumber' => $maxNum + 1,
            'description' => $description,
            'category' => $category,
            'quantity' => $quantity,
            'conditionNote' => $conditionNote,
            'notes' => $notes,
            'photoIds' => $photoIds,
            'units' => tnk_sync_units_php($description, $quantity, []),
            'createdAt' => $now,
            'updatedAt' => $now,
        ];
        tnk_append_history($c, 'Item cadastrado', $actorRole, $actorName, "{$description} ({$quantity} un.) — {$category}");
    }

    $c['updatedAt'] = $now;
    if (!tnk_write_contracts($contracts)) tnk_json_response(500, ['ok' => false, 'error' => 'Erro ao salvar item.']);
    tnk_json_response(200, ['ok' => true, 'contract' => tnk_format_contract_for_staff($c)]);
}

if ($action === 'delete_item') {
    tnk_require_permission($user, 'canEditItems');
    $contractId = tnk_clean_str($body['contractId'] ?? '', 40);
    $itemId = tnk_clean_str($body['itemId'] ?? '', 64);

    $contracts = tnk_read_contracts();
    $idx = tnk_find_contract_index_by_id($contracts, $contractId);
    if ($idx < 0) tnk_json_response(404, ['ok' => false, 'error' => 'Contrato não encontrado.']);
    $c = &$contracts[$idx];
    if (($c['status'] ?? '') === 'finalizado') {
        tnk_json_response(409, ['ok' => false, 'error' => 'Contrato finalizado.']);
    }

    $removedName = '';
    $kept = [];
    foreach ($c['items'] as $it) {
        if (($it['id'] ?? '') === $itemId) {
            $removedName = (string)($it['description'] ?? '');
            continue;
        }
        $kept[] = $it;
    }
    if ($removedName === '') tnk_json_response(404, ['ok' => false, 'error' => 'Item não encontrado.']);
    $c['items'] = $kept;
    $c['updatedAt'] = gmdate('c');
    tnk_append_history($c, 'Item removido', $actorRole, $actorName, $removedName);

    if (!tnk_write_contracts($contracts)) tnk_json_response(500, ['ok' => false, 'error' => 'Erro ao remover item.']);
    tnk_json_response(200, ['ok' => true, 'contract' => tnk_format_contract_for_staff($c)]);
}

if ($action === 'toggle_unit_collected') {
    tnk_require_permission($user, 'canToggleCollection');
    $contractId = tnk_clean_str($body['contractId'] ?? '', 40);
    $itemId = tnk_clean_str($body['itemId'] ?? '', 64);
    $unitId = tnk_clean_str($body['unitId'] ?? '', 64);
    $collected = !empty($body['collected']);

    if (!$collected) {
        tnk_require_permission($user, 'canUncheckCollection');
    }

    $contracts = tnk_read_contracts();
    $idx = tnk_find_contract_index_by_id($contracts, $contractId);
    if ($idx < 0) tnk_json_response(404, ['ok' => false, 'error' => 'Contrato não encontrado.']);
    $c = &$contracts[$idx];
    if (($c['status'] ?? '') === 'finalizado') {
        tnk_json_response(409, ['ok' => false, 'error' => 'Contrato finalizado.']);
    }

    $now = gmdate('c');
    $found = false;
    $unitLabel = '';
    foreach ($c['items'] as &$group) {
        if (($group['id'] ?? '') !== $itemId) continue;
        foreach ($group['units'] as &$unit) {
            if (($unit['id'] ?? '') === $unitId) {
                $unit['collected'] = $collected;
                $unit['collectedAt'] = $collected ? $now : null;
                $unit['collectedByName'] = $collected ? $actorName : null;
                $unit['collectedByEmail'] = $collected ? $user['email'] : null;
                if (!$collected) {
                    $unit['received'] = false;
                    $unit['receivedAt'] = null;
                }
                $unitLabel = (string)($unit['label'] ?? '');
                $found = true;
                break 2;
            }
        }
        unset($unit);
    }
    unset($group);

    if (!$found) tnk_json_response(404, ['ok' => false, 'error' => 'Unidade não encontrada.']);
    $c['updatedAt'] = $now;
    tnk_append_history(
        $c,
        $collected ? 'Coletado e colocado no caminhão' : 'Coleta desmarcada (autorizada)',
        $actorRole,
        $actorName,
        $unitLabel
    );

    if (!tnk_write_contracts($contracts)) tnk_json_response(500, ['ok' => false, 'error' => 'Erro ao atualizar coleta.']);
    tnk_json_response(200, ['ok' => true, 'contract' => tnk_format_contract_for_staff($c)]);
}

if ($action === 'generate_link') {
    tnk_require_permission($user, 'canCreateContracts');
    $contractId = tnk_clean_str($body['contractId'] ?? '', 40);
    $regenerate = !empty($body['regenerate']);

    $contracts = tnk_read_contracts();
    $idx = tnk_find_contract_index_by_id($contracts, $contractId);
    if ($idx < 0) tnk_json_response(404, ['ok' => false, 'error' => 'Contrato não encontrado.']);
    $c = &$contracts[$idx];

    if (empty($c['clientToken']) || $regenerate) {
        $c['clientToken'] = tnk_generate_secure_token();
        $c['hasClientLink'] = true;
        $c['updatedAt'] = gmdate('c');
        tnk_append_history(
            $c,
            $regenerate ? 'Link do cliente regenerado' : 'Link exclusivo do cliente gerado',
            $actorRole,
            $actorName,
            $regenerate ? 'O link anterior foi invalidado por segurança.' : 'Link seguro de acesso individual criado.'
        );
        if (!tnk_write_contracts($contracts)) tnk_json_response(500, ['ok' => false, 'error' => 'Erro ao gerar link seguro.']);
    }

    tnk_json_response(200, ['ok' => true, 'contract' => tnk_format_contract_for_staff($c)]);
}

if ($action === 'set_status') {
    tnk_require_permission($user, 'canToggleCollection');
    $contractId = tnk_clean_str($body['contractId'] ?? '', 40);
    $newStatus = tnk_clean_str($body['status'] ?? '', 40);
    if (!in_array($newStatus, $ALLOWED_STATUSES, true)) {
        tnk_json_response(400, ['ok' => false, 'error' => 'Status inválido.']);
    }
    if ($newStatus === 'entrega_em_andamento') {
        tnk_require_permission($user, 'canReleaseDelivery');
    }

    $contracts = tnk_read_contracts();
    $idx = tnk_find_contract_index_by_id($contracts, $contractId);
    if ($idx < 0) tnk_json_response(404, ['ok' => false, 'error' => 'Contrato não encontrado.']);
    $c = &$contracts[$idx];
    $c['status'] = $newStatus;
    if ($newStatus === 'entrega_em_andamento') {
        $c['deliveryReleased'] = true;
        $c['deliveryReleasedAt'] = $c['deliveryReleasedAt'] ?: gmdate('c');
        $c['deliveryReleasedBy'] = $actorName;
    }
    $c['updatedAt'] = gmdate('c');
    tnk_append_history($c, 'Status da mudança alterado', $actorRole, $actorName, "Novo status: {$newStatus}");

    if (!tnk_write_contracts($contracts)) tnk_json_response(500, ['ok' => false, 'error' => 'Erro ao atualizar status.']);
    tnk_json_response(200, ['ok' => true, 'contract' => tnk_format_contract_for_staff($c)]);
}

if ($action === 'release_delivery') {
    tnk_require_permission($user, 'canReleaseDelivery');
    $contractId = tnk_clean_str($body['contractId'] ?? '', 40);
    $contracts = tnk_read_contracts();
    $idx = tnk_find_contract_index_by_id($contracts, $contractId);
    if ($idx < 0) tnk_json_response(404, ['ok' => false, 'error' => 'Contrato não encontrado.']);
    $c = &$contracts[$idx];

    $now = gmdate('c');
    $c['deliveryReleased'] = true;
    $c['deliveryReleasedAt'] = $now;
    $c['deliveryReleasedBy'] = $actorName;
    if (($c['status'] ?? '') !== 'finalizado') {
        $c['status'] = 'entrega_em_andamento';
    }
    $c['updatedAt'] = $now;
    tnk_append_history($c, 'Conferência de entrega liberada', $actorRole, $actorName, 'O cliente já pode marcar os itens recebidos no mesmo link.');

    if (!tnk_write_contracts($contracts)) tnk_json_response(500, ['ok' => false, 'error' => 'Erro ao liberar entrega.']);
    tnk_json_response(200, ['ok' => true, 'contract' => tnk_format_contract_for_staff($c)]);
}

if ($action === 'staff_occurrence') {
    tnk_require_permission($user, 'canManageOccurrences');
    $contractId = tnk_clean_str($body['contractId'] ?? '', 40);
    $type = tnk_clean_str($body['type'] ?? '', 40);
    $description = tnk_clean_str($body['description'] ?? '', 1000);
    $itemId = tnk_clean_str($body['itemId'] ?? '', 64);
    $unitId = tnk_clean_str($body['unitId'] ?? '', 64);
    $photoIds = tnk_sanitize_photo_ids($body['photoIds'] ?? []);

    if (!in_array($type, $ALLOWED_OCCURRENCE_TYPES, true) || strlen($description) < 4) {
        tnk_json_response(400, ['ok' => false, 'error' => 'Informe tipo e descrição válidos.']);
    }

    $contracts = tnk_read_contracts();
    $idx = tnk_find_contract_index_by_id($contracts, $contractId);
    if ($idx < 0) tnk_json_response(404, ['ok' => false, 'error' => 'Contrato não encontrado.']);
    $c = &$contracts[$idx];

    $itemLabel = 'Ocorrência geral';
    foreach (($c['items'] ?? []) as $group) {
        if ($itemId !== '' && ($group['id'] ?? '') === $itemId) {
            $itemLabel = (string)($group['description'] ?? 'Item');
            foreach (($group['units'] ?? []) as $unit) {
                if ($unitId !== '' && ($unit['id'] ?? '') === $unitId) {
                    $itemLabel = (string)($unit['label'] ?? $itemLabel);
                    break;
                }
            }
            break;
        }
    }

    $now = gmdate('c');
    $occ = [
        'id' => 'OCC-' . strtoupper(bin2hex(random_bytes(4))),
        'type' => $type,
        'itemId' => $itemId !== '' ? $itemId : null,
        'unitId' => $unitId !== '' ? $unitId : null,
        'itemLabel' => $itemLabel,
        'description' => $description,
        'photoIds' => $photoIds,
        'reportedByRole' => $actorRole,
        'reportedByName' => $actorName,
        'status' => 'aberta',
        'resolutionNote' => null,
        'createdAt' => $now,
        'updatedAt' => $now,
    ];
    array_unshift($c['occurrences'], $occ);
    $c['updatedAt'] = $now;
    tnk_append_history($c, 'Ocorrência registrada pela equipe', $actorRole, $actorName, "{$itemLabel} — {$description}");

    if (!tnk_write_contracts($contracts)) tnk_json_response(500, ['ok' => false, 'error' => 'Erro ao salvar ocorrência.']);
    tnk_json_response(200, ['ok' => true, 'contract' => tnk_format_contract_for_staff($c)]);
}

if ($action === 'update_occurrence') {
    tnk_require_permission($user, 'canManageOccurrences');
    $contractId = tnk_clean_str($body['contractId'] ?? '', 40);
    $occId = tnk_clean_str($body['occurrenceId'] ?? '', 40);
    $status = tnk_clean_str($body['status'] ?? 'aberta', 30);
    $resolutionNote = tnk_clean_str($body['resolutionNote'] ?? '', 800);
    if (!in_array($status, ['aberta', 'em_analise', 'resolvida'], true)) {
        tnk_json_response(400, ['ok' => false, 'error' => 'Status de ocorrência inválido.']);
    }

    $contracts = tnk_read_contracts();
    $idx = tnk_find_contract_index_by_id($contracts, $contractId);
    if ($idx < 0) tnk_json_response(404, ['ok' => false, 'error' => 'Contrato não encontrado.']);
    $c = &$contracts[$idx];

    $found = false;
    $now = gmdate('c');
    foreach ($c['occurrences'] as &$occ) {
        if (($occ['id'] ?? '') === $occId) {
            $occ['status'] = $status;
            $occ['resolutionNote'] = $resolutionNote;
            $occ['updatedAt'] = $now;
            $found = true;
            break;
        }
    }
    unset($occ);
    if (!$found) tnk_json_response(404, ['ok' => false, 'error' => 'Ocorrência não encontrada.']);
    $c['updatedAt'] = $now;
    tnk_append_history($c, 'Tratativa de ocorrência atualizada', $actorRole, $actorName, "Status: {$status}" . ($resolutionNote ? " — {$resolutionNote}" : ''));

    if (!tnk_write_contracts($contracts)) tnk_json_response(500, ['ok' => false, 'error' => 'Erro ao atualizar ocorrência.']);
    tnk_json_response(200, ['ok' => true, 'contract' => tnk_format_contract_for_staff($c)]);
}

if ($action === 'reopen') {
    tnk_require_permission($user, 'canReopenContract');
    $contractId = tnk_clean_str($body['contractId'] ?? '', 40);
    $contracts = tnk_read_contracts();
    $idx = tnk_find_contract_index_by_id($contracts, $contractId);
    if ($idx < 0) tnk_json_response(404, ['ok' => false, 'error' => 'Contrato não encontrado.']);
    $c = &$contracts[$idx];

    $now = gmdate('c');
    $c['status'] = !empty($c['deliveryReleased']) ? 'entrega_em_andamento' : 'coleta_em_andamento';
    $c['finalizedAt'] = null;
    $c['finalizedByName'] = null;
    $c['updatedAt'] = $now;
    tnk_append_history($c, 'Contrato reaberto pela administração', $actorRole, $actorName, 'Conferência e edições liberadas novamente.');

    if (!tnk_write_contracts($contracts)) tnk_json_response(500, ['ok' => false, 'error' => 'Erro ao reabrir contrato.']);
    tnk_json_response(200, ['ok' => true, 'contract' => tnk_format_contract_for_staff($c)]);
}

tnk_json_response(400, ['ok' => false, 'error' => 'Ação inválida.']);
