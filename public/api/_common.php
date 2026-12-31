<?php
declare(strict_types=1);

define('TNK_STORAGE_DIR', __DIR__ . '/storage');
define('TNK_VIDEOS_DIR', TNK_STORAGE_DIR . '/videos');
define('TNK_INV_PHOTOS_DIR', TNK_STORAGE_DIR . '/inventory_photos');
define('TNK_INV_PHOTOS_META_FILE', TNK_STORAGE_DIR . '/inventory_photos.json');
define('TNK_QUOTES_FILE', TNK_STORAGE_DIR . '/quotes.json');
define('TNK_INVENTORIES_FILE', TNK_STORAGE_DIR . '/inventories.json');
define('TNK_CONTRACTS_FILE', TNK_STORAGE_DIR . '/inventory_contracts.json');
define('TNK_INTAKES_FILE', TNK_STORAGE_DIR . '/contract_intakes.json');
define('TNK_PROPOSALS_FILE', TNK_STORAGE_DIR . '/proposals.json');
define('TNK_SIGNATURES_FILE', TNK_STORAGE_DIR . '/contract_signatures.json');
define('TNK_ADMIN_FILE', TNK_STORAGE_DIR . '/admin.json');
define('TNK_USERS_FILE', TNK_STORAGE_DIR . '/users.json');
define('TNK_SECRET_FILE', TNK_STORAGE_DIR . '/.secret.json');
define('TNK_MAX_VIDEO_BYTES', 104857600); // 100 MB
define('TNK_MAX_PHOTO_BYTES', 5242880); // 5 MB

function tnk_json_response(int $status, array $payload): void {
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store, no-cache, must-revalidate');
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function tnk_write_deny_htaccess(string $dir): void {
    $htaccess = $dir . '/.htaccess';
    if (!file_exists($htaccess)) {
        @file_put_contents(
            $htaccess,
            "<IfModule mod_authz_core.c>\n  Require all denied\n</IfModule>\n<IfModule !mod_authz_core.c>\n  Order allow,deny\n  Deny from all\n</IfModule>\n"
        );
    }
}

function tnk_ensure_storage(): void {
    foreach ([TNK_STORAGE_DIR, TNK_VIDEOS_DIR, TNK_INV_PHOTOS_DIR] as $dir) {
        if (!is_dir($dir)) {
            @mkdir($dir, 0755, true);
        }
        tnk_write_deny_htaccess($dir);
    }
}

function tnk_get_secret(): string {
    tnk_ensure_storage();
    if (file_exists(TNK_SECRET_FILE)) {
        $raw = @file_get_contents(TNK_SECRET_FILE);
        $decoded = is_string($raw) ? json_decode($raw, true) : null;
        if (is_array($decoded) && !empty($decoded['key']) && is_string($decoded['key'])) {
            return $decoded['key'];
        }
    }
    $key = bin2hex(random_bytes(32));
    @file_put_contents(TNK_SECRET_FILE, json_encode(['key' => $key]), LOCK_EX);
    return $key;
}

function tnk_base64url_encode(string $data): string {
    return rtrim(strtr(base64_encode($data), '+/', '-_'), '=');
}

function tnk_base64url_decode(string $data): string {
    $remainder = strlen($data) % 4;
    if ($remainder) {
        $data .= str_repeat('=', 4 - $remainder);
    }
    $decoded = base64_decode(strtr($data, '-_', '+/'), true);
    return $decoded === false ? '' : $decoded;
}

function tnk_default_admin_permissions(): array {
    return [
        'canCreateContracts' => true,
        'canEditItems' => true,
        'canToggleCollection' => true,
        'canUncheckCollection' => true,
        'canReleaseDelivery' => true,
        'canManageOccurrences' => true,
        'canReopenContract' => true,
    ];
}

function tnk_sanitize_permissions($raw): array {
    $arr = is_array($raw) ? $raw : [];
    return [
        'canCreateContracts' => !empty($arr['canCreateContracts']),
        'canEditItems' => !empty($arr['canEditItems']),
        'canToggleCollection' => !empty($arr['canToggleCollection']),
        'canUncheckCollection' => !empty($arr['canUncheckCollection']),
        'canReleaseDelivery' => !empty($arr['canReleaseDelivery']),
        'canManageOccurrences' => !empty($arr['canManageOccurrences']),
        'canReopenContract' => !empty($arr['canReopenContract']),
    ];
}

function tnk_create_token(string $email, string $role = 'admin', string $name = 'Administrador TNK', string $userId = 'root-admin'): string {
    $secret = tnk_get_secret();
    $payload = json_encode([
        'uid' => $userId,
        'email' => $email,
        'name' => $name,
        'role' => $role,
        'iat' => time(),
        'exp' => time() + (12 * 3600),
    ], JSON_UNESCAPED_UNICODE);
    $encoded = tnk_base64url_encode((string)$payload);
    $sig = hash_hmac('sha256', $encoded, $secret);
    return $encoded . '.' . $sig;
}

function tnk_verify_token(string $token): ?array {
    $parts = explode('.', trim($token));
    if (count($parts) !== 2) {
        return null;
    }
    [$encoded, $sig] = $parts;
    if ($encoded === '' || $sig === '') {
        return null;
    }
    $secret = tnk_get_secret();
    $expected = hash_hmac('sha256', $encoded, $secret);
    if (!hash_equals($expected, $sig)) {
        return null;
    }
    $rawPayload = tnk_base64url_decode($encoded);
    $payload = json_decode($rawPayload, true);
    if (!is_array($payload) || empty($payload['email']) || empty($payload['exp'])) {
        return null;
    }
    if ((int)$payload['exp'] < time()) {
        return null;
    }
    return $payload;
}

function tnk_get_bearer_token(): string {
    $candidates = [];
    if (!empty($_SERVER['HTTP_AUTHORIZATION'])) {
        $candidates[] = (string)$_SERVER['HTTP_AUTHORIZATION'];
    }
    if (!empty($_SERVER['REDIRECT_HTTP_AUTHORIZATION'])) {
        $candidates[] = (string)$_SERVER['REDIRECT_HTTP_AUTHORIZATION'];
    }
    if (!empty($_SERVER['HTTP_X_ADMIN_TOKEN'])) {
        return trim((string)$_SERVER['HTTP_X_ADMIN_TOKEN']);
    }
    if (function_exists('getallheaders')) {
        $headers = getallheaders();
        if (is_array($headers)) {
            foreach ($headers as $k => $v) {
                $lk = strtolower((string)$k);
                if ($lk === 'authorization') {
                    $candidates[] = (string)$v;
                } elseif ($lk === 'x-admin-token' && trim((string)$v) !== '') {
                    return trim((string)$v);
                }
            }
        }
    }
    foreach ($candidates as $header) {
        if (preg_match('/^Bearer\s+(.+)$/i', trim($header), $m)) {
            return trim($m[1]);
        }
    }
    return '';
}

function tnk_read_json_list(string $filePath): array {
    tnk_ensure_storage();
    if (!file_exists($filePath)) {
        return [];
    }
    $fp = @fopen($filePath, 'rb');
    if (!$fp) {
        return [];
    }
    flock($fp, LOCK_SH);
    $raw = stream_get_contents($fp);
    flock($fp, LOCK_UN);
    fclose($fp);

    $decoded = is_string($raw) ? json_decode($raw, true) : null;
    return is_array($decoded) ? $decoded : [];
}

function tnk_write_json_list(string $filePath, array $items): bool {
    tnk_ensure_storage();
    $fp = @fopen($filePath, 'cb');
    if (!$fp) {
        return false;
    }
    if (!flock($fp, LOCK_EX)) {
        fclose($fp);
        return false;
    }
    ftruncate($fp, 0);
    rewind($fp);
    $bytes = fwrite($fp, json_encode(array_values($items), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT));
    fflush($fp);
    flock($fp, LOCK_UN);
    fclose($fp);
    return $bytes !== false;
}

function tnk_read_quotes(): array {
    return tnk_read_json_list(TNK_QUOTES_FILE);
}

function tnk_write_quotes(array $quotes): bool {
    return tnk_write_json_list(TNK_QUOTES_FILE, $quotes);
}

function tnk_read_inventories(): array {
    return tnk_read_json_list(TNK_INVENTORIES_FILE);
}

function tnk_write_inventories(array $inventories): bool {
    return tnk_write_json_list(TNK_INVENTORIES_FILE, $inventories);
}

function tnk_read_contracts(): array {
    return tnk_read_json_list(TNK_CONTRACTS_FILE);
}

function tnk_write_contracts(array $contracts): bool {
    return tnk_write_json_list(TNK_CONTRACTS_FILE, $contracts);
}

function tnk_read_users(): array {
    return tnk_read_json_list(TNK_USERS_FILE);
}

function tnk_write_users(array $users): bool {
    return tnk_write_json_list(TNK_USERS_FILE, $users);
}

function tnk_read_photo_meta(): array {
    return tnk_read_json_list(TNK_INV_PHOTOS_META_FILE);
}

function tnk_write_photo_meta(array $items): bool {
    return tnk_write_json_list(TNK_INV_PHOTOS_META_FILE, $items);
}

function tnk_resolve_user_from_token(string $token): ?array {
    if ($token === '') {
        return null;
    }
    $payload = tnk_verify_token($token);
    if (!$payload) {
        return null;
    }
    $email = strtolower((string)($payload['email'] ?? ''));
    if ($email === '') {
        return null;
    }

    // Legacy root admin check
    if (file_exists(TNK_ADMIN_FILE)) {
        $adminCred = json_decode((string)@file_get_contents(TNK_ADMIN_FILE), true);
        if (is_array($adminCred) && !empty($adminCred['email']) && hash_equals(strtolower((string)$adminCred['email']), $email)) {
            return [
                'id' => 'root-admin',
                'name' => (string)($adminCred['name'] ?? 'Administrador TNK'),
                'email' => $email,
                'role' => 'admin',
                'active' => true,
                'permissions' => tnk_default_admin_permissions(),
                'createdAt' => (string)($adminCred['createdAt'] ?? gmdate('c')),
            ];
        }
    }

    // Multi-user staff/admin check
    $users = tnk_read_users();
    foreach ($users as $u) {
        if (!is_array($u) || empty($u['email'])) {
            continue;
        }
        if (hash_equals(strtolower((string)$u['email']), $email)) {
            if (empty($u['active'])) {
                return null;
            }
            $role = ($u['role'] ?? 'staff') === 'admin' ? 'admin' : 'staff';
            return [
                'id' => (string)($u['id'] ?? ''),
                'name' => (string)($u['name'] ?? $email),
                'email' => $email,
                'role' => $role,
                'active' => true,
                'permissions' => $role === 'admin'
                    ? tnk_default_admin_permissions()
                    : tnk_sanitize_permissions($u['permissions'] ?? []),
                'createdAt' => (string)($u['createdAt'] ?? ''),
            ];
        }
    }

    return null;
}

function tnk_require_auth(array $allowedRoles = ['admin', 'staff']): array {
    $token = tnk_get_bearer_token();
    $user = tnk_resolve_user_from_token($token);
    if (!$user) {
        tnk_json_response(401, ['ok' => false, 'error' => 'Sessão inválida ou expirada. Faça login novamente.']);
    }
    if (!in_array($user['role'], $allowedRoles, true)) {
        tnk_json_response(403, ['ok' => false, 'error' => 'Permissão insuficiente para esta operação.']);
    }
    return $user;
}

function tnk_require_admin(): array {
    return tnk_require_auth(['admin']);
}

function tnk_has_permission(array $user, string $permission): bool {
    if (($user['role'] ?? '') === 'admin') {
        return true;
    }
    return !empty($user['permissions'][$permission]);
}

function tnk_require_permission(array $user, string $permission): void {
    if (!tnk_has_permission($user, $permission)) {
        tnk_json_response(403, ['ok' => false, 'error' => 'Seu usuário não possui permissão para realizar esta ação.']);
    }
}

function tnk_generate_secure_token(): string {
    return bin2hex(random_bytes(24)); // 48 hex chars (192 bits of entropy)
}

function tnk_append_history(array &$contract, string $action, string $actorRole, string $actorName, string $detail): void {
    if (!isset($contract['history']) || !is_array($contract['history'])) {
        $contract['history'] = [];
    }
    array_unshift($contract['history'], [
        'id' => 'HIS-' . strtoupper(bin2hex(random_bytes(4))),
        'action' => $action,
        'actorRole' => $actorRole,
        'actorName' => tnk_clean_str($actorName, 120),
        'detail' => tnk_clean_str($detail, 500),
        'timestamp' => gmdate('c'),
    ]);
    // Keep up to 300 most recent history entries for storage health
    if (count($contract['history']) > 300) {
        $contract['history'] = array_slice($contract['history'], 0, 300);
    }
}

function tnk_clean_str($val, int $maxLen = 200): string {
    if (!is_string($val)) {
        return '';
    }
    $trimmed = trim($val);
    if (function_exists('mb_substr')) {
        return mb_substr($trimmed, 0, $maxLen, 'UTF-8');
    }
    return substr($trimmed, 0, $maxLen);
}
