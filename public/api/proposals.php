<?php
declare(strict_types=1);

require_once __DIR__ . '/_common.php';

tnk_ensure_storage();

function tnk_read_proposals(): array {
    return tnk_read_json_list(TNK_PROPOSALS_FILE);
}

function tnk_write_proposals(array $items): bool {
    return tnk_write_json_list(TNK_PROPOSALS_FILE, $items);
}

function tnk_sanitize_addon($raw): ?array {
    if (!is_array($raw)) {
        return null;
    }
    $id = preg_replace('/[^A-Za-z0-9_-]/', '', (string)($raw['id'] ?? '')) ?? '';
    if ($id === '') {
        $id = 'addon_' . bin2hex(random_bytes(4));
    }
    $title = tnk_clean_str($raw['title'] ?? '', 120);
    if ($title === '') {
        return null;
    }
    $category = tnk_clean_str($raw['category'] ?? 'outros', 24);
    $allowedCats = ['mao_de_obra', 'desmontagem', 'embalagem', 'seguranca', 'acesso', 'outros'];
    if (!in_array($category, $allowedCats, true)) {
        $category = 'outros';
    }
    $mode = ($raw['mode'] ?? 'toggle') === 'quantity' ? 'quantity' : 'toggle';
    $unitPrice = isset($raw['unitPrice']) && is_numeric($raw['unitPrice']) ? max(0, min(500000, round((float)$raw['unitPrice'], 2))) : 0.0;
    $maxQty = $mode === 'quantity'
        ? (isset($raw['maxQty']) && is_numeric($raw['maxQty']) ? max(1, min(500, (int)$raw['maxQty'])) : 20)
        : 1;
    $defaultQty = isset($raw['defaultQty']) && is_numeric($raw['defaultQty'])
        ? max(0, min($maxQty, (int)$raw['defaultQty']))
        : 0;

    return [
        'id' => $id,
        'title' => $title,
        'description' => tnk_clean_str($raw['description'] ?? '', 300),
        'category' => $category,
        'mode' => $mode,
        'unitLabel' => tnk_clean_str($raw['unitLabel'] ?? ($mode === 'quantity' ? 'unidade' : 'serviço'), 30),
        'unitPrice' => $unitPrice,
        'defaultQty' => $defaultQty,
        'maxQty' => $maxQty,
        'includedInBase' => !empty($raw['includedInBase']),
    ];
}

function tnk_compute_proposal_total_cents(array $proposal, array $rawSelections): array {
    $baseCents = (int)round(max(0, (float)($proposal['basePrice'] ?? 0)) * 100);
    $selMap = [];
    foreach ($rawSelections as $entry) {
        if (!is_array($entry)) continue;
        $id = tnk_clean_str($entry['itemId'] ?? '', 64);
        $qty = isset($entry['quantity']) && is_numeric($entry['quantity']) ? (int)$entry['quantity'] : 0;
        if ($id !== '' && $qty > 0) {
            $selMap[$id] = $qty;
        }
    }

    $addonsCents = 0;
    $sanitizedSelections = [];
    $addons = is_array($proposal['addons'] ?? null) ? $proposal['addons'] : [];
    foreach ($addons as $addon) {
        if (!is_array($addon) || !empty($addon['includedInBase'])) continue;
        $aid = (string)($addon['id'] ?? '');
        if (!isset($selMap[$aid])) continue;
        $maxQty = ($addon['mode'] ?? 'toggle') === 'quantity' ? max(1, (int)($addon['maxQty'] ?? 20)) : 1;
        $qty = ($addon['mode'] ?? 'toggle') === 'quantity' ? max(0, min($maxQty, $selMap[$aid])) : 1;
        if ($qty <= 0) continue;
        $unitCents = (int)round(max(0, (float)($addon['unitPrice'] ?? 0)) * 100);
        $addonsCents += $unitCents * $qty;
        $sanitizedSelections[] = ['itemId' => $aid, 'quantity' => $qty];
    }

    return [
        'total' => round(($baseCents + $addonsCents) / 100, 2),
        'selections' => $sanitizedSelections,
    ];
}

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$action = $_GET['action'] ?? '';

/* ========================= GET ========================= */
if ($method === 'GET') {
    $token = tnk_clean_str($_GET['token'] ?? '', 96);
    if ($token !== '') {
        // Public lookup by unguessable link token
        $proposals = tnk_read_proposals();
        foreach ($proposals as $idx => $p) {
            if (is_array($p) && !empty($p['publicToken']) && hash_equals((string)$p['publicToken'], $token)) {
                if (($p['status'] ?? 'enviada') === 'enviada') {
                    $proposals[$idx]['status'] = 'visualizada';
                    $proposals[$idx]['updatedAt'] = gmdate('c');
                    tnk_write_proposals($proposals);
                    $p = $proposals[$idx];
                }
                tnk_json_response(200, ['ok' => true, 'proposal' => $p]);
            }
        }
        tnk_json_response(404, ['ok' => false, 'error' => 'Proposta não encontrada ou expirada.']);
    }

    // Protected listing for TNK team
    tnk_require_auth(['admin', 'staff']);
    $proposals = tnk_read_proposals();
    usort($proposals, static function ($a, $b) {
        return strcmp((string)($b['createdAt'] ?? ''), (string)($a['createdAt'] ?? ''));
    });
    tnk_json_response(200, ['ok' => true, 'proposals' => $proposals]);
}

if ($method !== 'POST') {
    tnk_json_response(405, ['ok' => false, 'error' => 'Método não permitido.']);
}

$rawBody = file_get_contents('php://input');
$body = is_string($rawBody) ? json_decode($rawBody, true) : null;
if (!is_array($body)) {
    tnk_json_response(400, ['ok' => false, 'error' => 'Dados inválidos.']);
}

/* ========================= PUBLIC ACCEPT ========================= */
if ($action === 'accept') {
    $token = tnk_clean_str($body['token'] ?? '', 96);
    if ($token === '') {
        tnk_json_response(400, ['ok' => false, 'error' => 'Token inválido.']);
    }
    $proposals = tnk_read_proposals();
    $foundIdx = -1;
    foreach ($proposals as $idx => $p) {
        if (is_array($p) && !empty($p['publicToken']) && hash_equals((string)$p['publicToken'], $token)) {
            $foundIdx = $idx;
            break;
        }
    }
    if ($foundIdx < 0) {
        tnk_json_response(404, ['ok' => false, 'error' => 'Proposta não encontrada.']);
    }

    $rawSelections = is_array($body['selections'] ?? null) ? $body['selections'] : [];
    $computed = tnk_compute_proposal_total_cents($proposals[$foundIdx], $rawSelections);
    $clientNote = tnk_clean_str($body['notes'] ?? '', 1000);
    $now = gmdate('c');

    $proposals[$foundIdx]['status'] = 'aceita';
    $proposals[$foundIdx]['acceptedAt'] = $now;
    $proposals[$foundIdx]['acceptedSelections'] = $computed['selections'];
    $proposals[$foundIdx]['acceptedTotal'] = $computed['total'];
    $proposals[$foundIdx]['acceptedNotes'] = $clientNote;
    $proposals[$foundIdx]['updatedAt'] = $now;

    if (!tnk_write_proposals($proposals)) {
        tnk_json_response(500, ['ok' => false, 'error' => 'Não foi possível salvar sua escolha.']);
    }

    tnk_json_response(200, ['ok' => true, 'proposal' => $proposals[$foundIdx]]);
}

/* ========================= ADMIN / STAFF CREATE & UPDATE ========================= */
if ($action === 'create' || $action === 'update') {
    tnk_require_auth(['admin', 'staff']);
    $clientName = tnk_clean_str($body['clientName'] ?? '', 160);
    $clientWhatsapp = tnk_clean_str($body['clientWhatsapp'] ?? '', 32);
    $originCity = tnk_clean_str($body['originCity'] ?? '', 120);
    $destinationCity = tnk_clean_str($body['destinationCity'] ?? '', 120);
    $moveType = ($body['moveType'] ?? 'Exclusiva') === 'Compartilhada' ? 'Compartilhada' : 'Exclusiva';
    $estimatedDate = tnk_clean_str($body['estimatedDate'] ?? '', 20);
    $estimatedDateTbd = !empty($body['estimatedDateTbd']);
    $validityDays = isset($body['validityDays']) && is_numeric($body['validityDays'])
        ? max(1, min(90, (int)$body['validityDays']))
        : 7;
    $basePrice = isset($body['basePrice']) && is_numeric($body['basePrice'])
        ? max(0, min(1000000, round((float)$body['basePrice'], 2)))
        : 0.0;
    $baseSummary = tnk_clean_str($body['baseSummary'] ?? '', 2000);
    $notes = tnk_clean_str($body['notes'] ?? '', 1500);

    if (strlen($clientName) < 2) {
        tnk_json_response(400, ['ok' => false, 'error' => 'Informe o nome do cliente.']);
    }
    if ($originCity === '' || $destinationCity === '') {
        tnk_json_response(400, ['ok' => false, 'error' => 'Informe cidade de origem e destino.']);
    }
    if ($basePrice <= 0) {
        tnk_json_response(400, ['ok' => false, 'error' => 'Informe um valor base maior que zero.']);
    }

    $rawAddons = is_array($body['addons'] ?? null) ? $body['addons'] : [];
    $addons = [];
    foreach ($rawAddons as $ra) {
        $clean = tnk_sanitize_addon($ra);
        if ($clean !== null) {
            $addons[] = $clean;
        }
    }

    $proposals = tnk_read_proposals();
    $now = gmdate('c');

    if ($action === 'create') {
        $year = date('Y');
        $maxSeq = 0;
        foreach ($proposals as $p) {
            if (is_array($p) && preg_match('/^PROP-\d{4}-(\d+)$/', (string)($p['code'] ?? ''), $m)) {
                $maxSeq = max($maxSeq, (int)$m[1]);
            }
        }
        $seq = $maxSeq + 1;
        $record = [
            'id' => 'PRP-' . bin2hex(random_bytes(8)),
            'code' => sprintf('PROP-%s-%04d', $year, $seq),
            'publicToken' => bin2hex(random_bytes(16)),
            'clientName' => $clientName,
            'clientWhatsapp' => $clientWhatsapp,
            'originCity' => $originCity,
            'destinationCity' => $destinationCity,
            'moveType' => $moveType,
            'estimatedDate' => $estimatedDateTbd ? '' : $estimatedDate,
            'estimatedDateTbd' => $estimatedDateTbd,
            'validityDays' => $validityDays,
            'basePrice' => $basePrice,
            'baseSummary' => $baseSummary,
            'notes' => $notes,
            'addons' => $addons,
            'status' => 'enviada',
            'acceptedAt' => null,
            'acceptedSelections' => [],
            'acceptedTotal' => null,
            'acceptedNotes' => '',
            'createdAt' => $now,
            'updatedAt' => $now,
        ];
        array_unshift($proposals, $record);
        if (!tnk_write_proposals($proposals)) {
            tnk_json_response(500, ['ok' => false, 'error' => 'Não foi possível salvar a proposta.']);
        }
        tnk_json_response(201, ['ok' => true, 'proposal' => $record]);
    }

    // Update existing proposal
    $id = tnk_clean_str($body['id'] ?? '', 64);
    $foundIdx = -1;
    foreach ($proposals as $idx => $p) {
        if (is_array($p) && ($p['id'] ?? '') === $id) {
            $foundIdx = $idx;
            break;
        }
    }
    if ($foundIdx < 0) {
        tnk_json_response(404, ['ok' => false, 'error' => 'Proposta não encontrada.']);
    }

    $proposals[$foundIdx]['clientName'] = $clientName;
    $proposals[$foundIdx]['clientWhatsapp'] = $clientWhatsapp;
    $proposals[$foundIdx]['originCity'] = $originCity;
    $proposals[$foundIdx]['destinationCity'] = $destinationCity;
    $proposals[$foundIdx]['moveType'] = $moveType;
    $proposals[$foundIdx]['estimatedDate'] = $estimatedDateTbd ? '' : $estimatedDate;
    $proposals[$foundIdx]['estimatedDateTbd'] = $estimatedDateTbd;
    $proposals[$foundIdx]['validityDays'] = $validityDays;
    $proposals[$foundIdx]['basePrice'] = $basePrice;
    $proposals[$foundIdx]['baseSummary'] = $baseSummary;
    $proposals[$foundIdx]['notes'] = $notes;
    $proposals[$foundIdx]['addons'] = $addons;
    $proposals[$foundIdx]['updatedAt'] = $now;

    if (!tnk_write_proposals($proposals)) {
        tnk_json_response(500, ['ok' => false, 'error' => 'Não foi possível atualizar a proposta.']);
    }
    tnk_json_response(200, ['ok' => true, 'proposal' => $proposals[$foundIdx]]);
}

/* ========================= ADMIN DELETE ========================= */
if ($action === 'delete') {
    tnk_require_auth(['admin']);
    $id = tnk_clean_str($body['id'] ?? '', 64);
    $proposals = tnk_read_proposals();
    $filtered = array_values(array_filter($proposals, static fn($p) => is_array($p) && ($p['id'] ?? '') !== $id));
    if (count($filtered) === count($proposals)) {
        tnk_json_response(404, ['ok' => false, 'error' => 'Proposta não encontrada.']);
    }
    if (!tnk_write_proposals($filtered)) {
        tnk_json_response(500, ['ok' => false, 'error' => 'Erro ao remover proposta.']);
    }
    tnk_json_response(200, ['ok' => true]);
}

tnk_json_response(400, ['ok' => false, 'error' => 'Ação inválida.']);
