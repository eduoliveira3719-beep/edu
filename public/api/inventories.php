<?php
declare(strict_types=1);

require_once __DIR__ . '/_common.php';

tnk_ensure_storage();
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$action = $_GET['action'] ?? '';
$queryCode = strtoupper(tnk_clean_str($_GET['code'] ?? '', 40));

function tnk_generate_exclusive_code(array $existingInventories): string {
    $alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    $maxIndex = strlen($alphabet) - 1;
    for ($attempt = 0; $attempt < 15; $attempt++) {
        $raw = '';
        for ($i = 0; $i < 12; $i++) {
            $raw .= $alphabet[random_int(0, $maxIndex)];
        }
        $code = substr($raw, 0, 4) . '-' . substr($raw, 4, 4) . '-' . substr($raw, 8, 4);
        $duplicate = false;
        foreach ($existingInventories as $inv) {
            if (strtoupper((string)($inv['code'] ?? '')) === $code) {
                $duplicate = true;
                break;
            }
        }
        if (!$duplicate) {
            return $code;
        }
    }
    return strtoupper(bin2hex(random_bytes(6)));
}

function tnk_sanitize_inventory_items($rawItems, array $existingItems = []): array {
    if (!is_array($rawItems)) {
        return [];
    }

    $existingById = [];
    foreach ($existingItems as $ex) {
        if (!empty($ex['id'])) {
            $existingById[(string)$ex['id']] = $ex;
        }
    }

    $clean = [];
    $fallbackNumber = 1;
    foreach (array_slice($rawItems, 0, 500) as $entry) {
        if (!is_array($entry)) {
            continue;
        }

        $description = tnk_clean_str($entry['description'] ?? '', 240);
        if ($description === '') {
            continue;
        }

        $itemId = tnk_clean_str($entry['id'] ?? '', 64);
        if ($itemId === '' || !preg_match('/^[a-zA-Z0-9_-]{3,64}$/', $itemId)) {
            $itemId = 'ITEM-' . strtoupper(bin2hex(random_bytes(4)));
        }

        $prev = $existingById[$itemId] ?? null;
        $itemNumber = (int)($entry['itemNumber'] ?? 0);
        if ($itemNumber <= 0) {
            $itemNumber = $fallbackNumber;
        }
        $fallbackNumber = max($fallbackNumber + 1, $itemNumber + 1);

        $collected = !empty($entry['collected']);
        $collectedAt = null;
        if ($collected) {
            if ($prev && !empty($prev['collected']) && !empty($prev['collectedAt'])) {
                $collectedAt = (string)$prev['collectedAt'];
            } else {
                $collectedAt = gmdate('c');
            }
        }

        // Preserve client receipt confirmation strictly from server record (crew cannot alter client confirmation)
        $received = $prev ? !empty($prev['received']) : false;
        $receivedAt = $prev && !empty($prev['receivedAt']) ? (string)$prev['receivedAt'] : null;

        $clean[] = [
            'id' => $itemId,
            'itemNumber' => max(1, min(9999, $itemNumber)),
            'description' => $description,
            'collected' => $collected,
            'collectedAt' => $collectedAt,
            'conditionNote' => tnk_clean_str($entry['conditionNote'] ?? '', 600),
            'received' => $received,
            'receivedAt' => $receivedAt,
        ];
    }

    usort($clean, static function (array $a, array $b): int {
        return $a['itemNumber'] <=> $b['itemNumber'];
    });

    return $clean;
}

if ($method === 'GET') {
    // Public customer lookup by exclusive code
    if ($queryCode !== '') {
        if (!preg_match('/^[A-Z0-9-]{8,40}$/', $queryCode)) {
            tnk_json_response(404, ['ok' => false, 'error' => 'Inventário não encontrado.']);
        }
        $inventories = tnk_read_inventories();
        foreach ($inventories as $inv) {
            if (strtoupper((string)($inv['code'] ?? '')) === $queryCode) {
                tnk_json_response(200, ['ok' => true, 'inventory' => $inv]);
            }
        }
        tnk_json_response(404, ['ok' => false, 'error' => 'Inventário não encontrado ou link inválido.']);
    }

    // Admin list of all inventories
    tnk_require_admin();
    $inventories = tnk_read_inventories();
    tnk_json_response(200, ['ok' => true, 'inventories' => $inventories]);
}

if ($method !== 'POST') {
    tnk_json_response(405, ['ok' => false, 'error' => 'Método não permitido.']);
}

$rawBody = file_get_contents('php://input');
$body = is_string($rawBody) ? json_decode($rawBody, true) : null;
if (!is_array($body)) {
    tnk_json_response(400, ['ok' => false, 'error' => 'Dados inválidos.']);
}

// Public customer actions (strictly scoped by valid exclusive code, lock checks & field restrictions)
if ($action === 'confirm_item') {
    $code = strtoupper(tnk_clean_str($body['code'] ?? $queryCode, 40));
    $itemId = tnk_clean_str($body['itemId'] ?? '', 64);
    if ($code === '' || !preg_match('/^[A-Z0-9-]{8,40}$/', $code) || $itemId === '') {
        tnk_json_response(400, ['ok' => false, 'error' => 'Parâmetros inválidos para confirmação.']);
    }

    $received = !empty($body['received']);
    $inventories = tnk_read_inventories();
    $targetIdx = -1;
    foreach ($inventories as $idx => $inv) {
        if (strtoupper((string)($inv['code'] ?? '')) === $code) {
            $targetIdx = $idx;
            break;
        }
    }

    if ($targetIdx < 0) {
        tnk_json_response(404, ['ok' => false, 'error' => 'Inventário não encontrado.']);
    }

    if (($inventories[$targetIdx]['status'] ?? 'em_andamento') === 'finalizado') {
        tnk_json_response(409, ['ok' => false, 'error' => 'Este inventário já foi finalizado e não permite alterações sem reabertura administrativa.']);
    }

    $itemFound = false;
    $now = gmdate('c');
    foreach ($inventories[$targetIdx]['items'] as &$item) {
        if (($item['id'] ?? '') === $itemId) {
            $item['received'] = $received;
            $item['receivedAt'] = $received ? $now : null;
            $itemFound = true;
            break;
        }
    }
    unset($item);

    if (!$itemFound) {
        tnk_json_response(404, ['ok' => false, 'error' => 'Item não encontrado neste inventário.']);
    }

    $inventories[$targetIdx]['updatedAt'] = $now;
    if (!tnk_write_inventories($inventories)) {
        tnk_json_response(500, ['ok' => false, 'error' => 'Não foi possível salvar a confirmação no servidor.']);
    }

    tnk_json_response(200, ['ok' => true, 'inventory' => $inventories[$targetIdx]]);
}

if ($action === 'finalize') {
    $code = strtoupper(tnk_clean_str($body['code'] ?? $queryCode, 40));
    $confirmedByName = tnk_clean_str($body['confirmedByName'] ?? '', 140);

    if ($code === '' || !preg_match('/^[A-Z0-9-]{8,40}$/', $code)) {
        tnk_json_response(400, ['ok' => false, 'error' => 'Código de inventário inválido.']);
    }
    if (strlen($confirmedByName) < 3) {
        tnk_json_response(400, ['ok' => false, 'error' => 'Informe seu nome completo para confirmar a conclusão da entrega.']);
    }

    $inventories = tnk_read_inventories();
    $targetIdx = -1;
    foreach ($inventories as $idx => $inv) {
        if (strtoupper((string)($inv['code'] ?? '')) === $code) {
            $targetIdx = $idx;
            break;
        }
    }

    if ($targetIdx < 0) {
        tnk_json_response(404, ['ok' => false, 'error' => 'Inventário não encontrado.']);
    }

    if (($inventories[$targetIdx]['status'] ?? 'em_andamento') === 'finalizado') {
        tnk_json_response(409, ['ok' => false, 'error' => 'Este inventário já foi finalizado anteriormente.']);
    }

    $items = is_array($inventories[$targetIdx]['items'] ?? null) ? $inventories[$targetIdx]['items'] : [];
    if (count($items) === 0) {
        tnk_json_response(400, ['ok' => false, 'error' => 'Não é possível finalizar um inventário sem itens cadastrados.']);
    }

    foreach ($items as $item) {
        if (empty($item['received'])) {
            tnk_json_response(400, ['ok' => false, 'error' => 'Todos os itens devem ser marcados como recebidos antes de finalizar.']);
        }
    }

    $now = gmdate('c');
    $inventories[$targetIdx]['status'] = 'finalizado';
    $inventories[$targetIdx]['finalizedAt'] = $now;
    $inventories[$targetIdx]['finalizedByName'] = $confirmedByName;
    $inventories[$targetIdx]['updatedAt'] = $now;

    if (!tnk_write_inventories($inventories)) {
        tnk_json_response(500, ['ok' => false, 'error' => 'Não foi possível concluir o inventário no servidor.']);
    }

    tnk_json_response(200, ['ok' => true, 'inventory' => $inventories[$targetIdx]]);
}

// All remaining actions require TNK Admin authentication
tnk_require_admin();

if ($action === 'create') {
    $clientName = tnk_clean_str($body['clientName'] ?? '', 140);
    $originCity = tnk_clean_str($body['originCity'] ?? '', 120);
    $destinationCity = tnk_clean_str($body['destinationCity'] ?? '', 120);
    $collectionDate = tnk_clean_str($body['collectionDate'] ?? '', 30);

    if ($clientName === '' || $originCity === '' || $destinationCity === '' || $collectionDate === '') {
        tnk_json_response(400, ['ok' => false, 'error' => 'Preencha cliente, origem, destino e data da coleta.']);
    }

    $inventories = tnk_read_inventories();
    $code = tnk_generate_exclusive_code($inventories);
    $now = gmdate('c');
    $items = tnk_sanitize_inventory_items($body['items'] ?? []);

    $newInventory = [
        'id' => 'INV-' . strtoupper(bin2hex(random_bytes(4))),
        'code' => $code,
        'clientName' => $clientName,
        'originCity' => $originCity,
        'destinationCity' => $destinationCity,
        'collectionDate' => $collectionDate,
        'status' => 'em_andamento',
        'items' => $items,
        'createdAt' => $now,
        'updatedAt' => $now,
        'finalizedAt' => null,
        'finalizedByName' => null,
        'reopenedAt' => null,
    ];

    array_unshift($inventories, $newInventory);
    if (!tnk_write_inventories($inventories)) {
        tnk_json_response(500, ['ok' => false, 'error' => 'Não foi possível salvar o inventário no servidor.']);
    }

    tnk_json_response(200, ['ok' => true, 'inventory' => $newInventory]);
}

if ($action === 'update') {
    $invId = tnk_clean_str($body['id'] ?? '', 40);
    if ($invId === '') {
        tnk_json_response(400, ['ok' => false, 'error' => 'ID do inventário não informado.']);
    }

    $inventories = tnk_read_inventories();
    $targetIdx = -1;
    foreach ($inventories as $idx => $inv) {
        if (($inv['id'] ?? '') === $invId) {
            $targetIdx = $idx;
            break;
        }
    }

    if ($targetIdx < 0) {
        tnk_json_response(404, ['ok' => false, 'error' => 'Inventário não encontrado.']);
    }

    if (($inventories[$targetIdx]['status'] ?? 'em_andamento') === 'finalizado') {
        tnk_json_response(409, ['ok' => false, 'error' => 'Inventário finalizado. Reabra pela administração antes de editar.']);
    }

    $clientName = tnk_clean_str($body['clientName'] ?? $inventories[$targetIdx]['clientName'], 140);
    $originCity = tnk_clean_str($body['originCity'] ?? $inventories[$targetIdx]['originCity'], 120);
    $destinationCity = tnk_clean_str($body['destinationCity'] ?? $inventories[$targetIdx]['destinationCity'], 120);
    $collectionDate = tnk_clean_str($body['collectionDate'] ?? $inventories[$targetIdx]['collectionDate'], 30);

    if ($clientName === '' || $originCity === '' || $destinationCity === '' || $collectionDate === '') {
        tnk_json_response(400, ['ok' => false, 'error' => 'Dados principais do inventário não podem ficar vazios.']);
    }

    $existingItems = is_array($inventories[$targetIdx]['items'] ?? null) ? $inventories[$targetIdx]['items'] : [];
    $updatedItems = tnk_sanitize_inventory_items($body['items'] ?? $existingItems, $existingItems);

    $inventories[$targetIdx]['clientName'] = $clientName;
    $inventories[$targetIdx]['originCity'] = $originCity;
    $inventories[$targetIdx]['destinationCity'] = $destinationCity;
    $inventories[$targetIdx]['collectionDate'] = $collectionDate;
    $inventories[$targetIdx]['items'] = $updatedItems;
    $inventories[$targetIdx]['updatedAt'] = gmdate('c');

    if (!tnk_write_inventories($inventories)) {
        tnk_json_response(500, ['ok' => false, 'error' => 'Não foi possível atualizar o inventário no servidor.']);
    }

    tnk_json_response(200, ['ok' => true, 'inventory' => $inventories[$targetIdx]]);
}

if ($action === 'reopen') {
    $invId = tnk_clean_str($body['id'] ?? '', 40);
    if ($invId === '') {
        tnk_json_response(400, ['ok' => false, 'error' => 'ID do inventário não informado.']);
    }

    $inventories = tnk_read_inventories();
    $targetIdx = -1;
    foreach ($inventories as $idx => $inv) {
        if (($inv['id'] ?? '') === $invId) {
            $targetIdx = $idx;
            break;
        }
    }

    if ($targetIdx < 0) {
        tnk_json_response(404, ['ok' => false, 'error' => 'Inventário não encontrado.']);
    }

    $now = gmdate('c');
    $inventories[$targetIdx]['status'] = 'em_andamento';
    $inventories[$targetIdx]['finalizedAt'] = null;
    $inventories[$targetIdx]['reopenedAt'] = $now;
    $inventories[$targetIdx]['updatedAt'] = $now;

    if (!tnk_write_inventories($inventories)) {
        tnk_json_response(500, ['ok' => false, 'error' => 'Não foi possível reabrir o inventário.']);
    }

    tnk_json_response(200, ['ok' => true, 'inventory' => $inventories[$targetIdx]]);
}

tnk_json_response(400, ['ok' => false, 'error' => 'Ação inválida.']);
