<?php
declare(strict_types=1);

require_once __DIR__ . '/_common.php';

tnk_ensure_storage();
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$action = $_GET['action'] ?? '';

if ($method === 'GET' && $action === 'status') {
    $configured = false;
    if (file_exists(TNK_ADMIN_FILE)) {
        $raw = @file_get_contents(TNK_ADMIN_FILE);
        $data = is_string($raw) ? json_decode($raw, true) : null;
        $configured = is_array($data) && !empty($data['email']) && !empty($data['passwordHash']);
    }
    tnk_json_response(200, ['ok' => true, 'configured' => $configured]);
}

if ($method === 'GET' && $action === 'me') {
    $user = tnk_require_auth(['admin', 'staff']);
    tnk_json_response(200, ['ok' => true, 'user' => $user]);
}

if ($method === 'GET' && $action === 'users') {
    $admin = tnk_require_admin();
    $list = [];
    if (file_exists(TNK_ADMIN_FILE)) {
        $cred = json_decode((string)@file_get_contents(TNK_ADMIN_FILE), true);
        if (is_array($cred) && !empty($cred['email'])) {
            $list[] = [
                'id' => 'root-admin',
                'name' => (string)($cred['name'] ?? 'Administrador TNK'),
                'email' => strtolower((string)$cred['email']),
                'role' => 'admin',
                'active' => true,
                'permissions' => tnk_default_admin_permissions(),
                'createdAt' => (string)($cred['createdAt'] ?? ''),
            ];
        }
    }
    foreach (tnk_read_users() as $u) {
        if (!is_array($u) || empty($u['email'])) {
            continue;
        }
        $role = ($u['role'] ?? 'staff') === 'admin' ? 'admin' : 'staff';
        $list[] = [
            'id' => (string)($u['id'] ?? ''),
            'name' => (string)($u['name'] ?? ''),
            'email' => strtolower((string)$u['email']),
            'role' => $role,
            'active' => !empty($u['active']),
            'permissions' => $role === 'admin'
                ? tnk_default_admin_permissions()
                : tnk_sanitize_permissions($u['permissions'] ?? []),
            'createdAt' => (string)($u['createdAt'] ?? ''),
        ];
    }
    tnk_json_response(200, ['ok' => true, 'users' => $list, 'currentUserId' => $admin['id']]);
}

if ($method !== 'POST') {
    tnk_json_response(405, ['ok' => false, 'error' => 'Método não permitido.']);
}

$rawBody = file_get_contents('php://input');
$body = is_string($rawBody) ? json_decode($rawBody, true) : null;
if (!is_array($body)) {
    tnk_json_response(400, ['ok' => false, 'error' => 'Dados inválidos.']);
}

$email = strtolower(tnk_clean_str($body['email'] ?? '', 180));
$password = is_string($body['password'] ?? null) ? $body['password'] : '';

if ($action === 'setup') {
    if (file_exists(TNK_ADMIN_FILE)) {
        $existing = json_decode((string)@file_get_contents(TNK_ADMIN_FILE), true);
        if (is_array($existing) && !empty($existing['passwordHash'])) {
            tnk_json_response(409, ['ok' => false, 'error' => 'Administrador já configurado. Faça login normalmente.']);
        }
    }

    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
        tnk_json_response(400, ['ok' => false, 'error' => 'Informe um e-mail válido.']);
    }
    if (strlen($password) < 8 || strlen($password) > 128) {
        tnk_json_response(400, ['ok' => false, 'error' => 'A senha deve ter entre 8 e 128 caracteres.']);
    }

    $name = tnk_clean_str($body['name'] ?? 'Administrador TNK', 120) ?: 'Administrador TNK';
    $hash = password_hash($password, PASSWORD_DEFAULT);
    $record = [
        'name' => $name,
        'email' => $email,
        'passwordHash' => $hash,
        'createdAt' => gmdate('c'),
    ];

    $fp = @fopen(TNK_ADMIN_FILE, 'cb');
    if (!$fp || !flock($fp, LOCK_EX)) {
        if ($fp) fclose($fp);
        tnk_json_response(500, ['ok' => false, 'error' => 'Não foi possível salvar as credenciais no servidor.']);
    }
    ftruncate($fp, 0);
    rewind($fp);
    fwrite($fp, json_encode($record, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT));
    fflush($fp);
    flock($fp, LOCK_UN);
    fclose($fp);

    $token = tnk_create_token($email, 'admin', $name, 'root-admin');
    tnk_json_response(200, [
        'ok' => true,
        'token' => $token,
        'email' => $email,
        'user' => [
            'id' => 'root-admin',
            'name' => $name,
            'email' => $email,
            'role' => 'admin',
            'active' => true,
            'permissions' => tnk_default_admin_permissions(),
            'createdAt' => $record['createdAt'],
        ],
    ]);
}

if ($action === 'login') {
    // 1. Check root admin account
    if (file_exists(TNK_ADMIN_FILE)) {
        $cred = json_decode((string)@file_get_contents(TNK_ADMIN_FILE), true);
        if (is_array($cred) && !empty($cred['email']) && !empty($cred['passwordHash'])) {
            if (hash_equals(strtolower((string)$cred['email']), $email) && password_verify($password, (string)$cred['passwordHash'])) {
                $name = (string)($cred['name'] ?? 'Administrador TNK');
                $token = tnk_create_token($email, 'admin', $name, 'root-admin');
                tnk_json_response(200, [
                    'ok' => true,
                    'token' => $token,
                    'email' => $email,
                    'user' => [
                        'id' => 'root-admin',
                        'name' => $name,
                        'email' => $email,
                        'role' => 'admin',
                        'active' => true,
                        'permissions' => tnk_default_admin_permissions(),
                        'createdAt' => (string)($cred['createdAt'] ?? ''),
                    ],
                ]);
            }
        }
    } else {
        tnk_json_response(400, ['ok' => false, 'error' => 'Administrador ainda não configurado.']);
    }

    // 2. Check Equipe TNK / additional admin accounts
    foreach (tnk_read_users() as $u) {
        if (!is_array($u) || empty($u['email']) || empty($u['passwordHash'])) {
            continue;
        }
        if (hash_equals(strtolower((string)$u['email']), $email) && password_verify($password, (string)$u['passwordHash'])) {
            if (empty($u['active'])) {
                tnk_json_response(403, ['ok' => false, 'error' => 'Este usuário está desativado. Procure o administrador TNK.']);
            }
            $role = ($u['role'] ?? 'staff') === 'admin' ? 'admin' : 'staff';
            $name = (string)($u['name'] ?? $email);
            $uid = (string)($u['id'] ?? '');
            $perms = $role === 'admin' ? tnk_default_admin_permissions() : tnk_sanitize_permissions($u['permissions'] ?? []);
            $token = tnk_create_token($email, $role, $name, $uid);
            tnk_json_response(200, [
                'ok' => true,
                'token' => $token,
                'email' => $email,
                'user' => [
                    'id' => $uid,
                    'name' => $name,
                    'email' => $email,
                    'role' => $role,
                    'active' => true,
                    'permissions' => $perms,
                    'createdAt' => (string)($u['createdAt'] ?? ''),
                ],
            ]);
        }
    }

    tnk_json_response(401, ['ok' => false, 'error' => 'E-mail ou senha incorretos.']);
}

// RBAC user management actions (admin only)
tnk_require_admin();

if ($action === 'create_user') {
    $name = tnk_clean_str($body['name'] ?? '', 120);
    $role = ($body['role'] ?? 'staff') === 'admin' ? 'admin' : 'staff';
    if ($name === '' || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
        tnk_json_response(400, ['ok' => false, 'error' => 'Informe nome e e-mail válidos.']);
    }
    if (strlen($password) < 8 || strlen($password) > 128) {
        tnk_json_response(400, ['ok' => false, 'error' => 'A senha deve ter entre 8 e 128 caracteres.']);
    }

    if (file_exists(TNK_ADMIN_FILE)) {
        $root = json_decode((string)@file_get_contents(TNK_ADMIN_FILE), true);
        if (is_array($root) && !empty($root['email']) && hash_equals(strtolower((string)$root['email']), $email)) {
            tnk_json_response(409, ['ok' => false, 'error' => 'Este e-mail já está em uso pelo administrador principal.']);
        }
    }

    $users = tnk_read_users();
    foreach ($users as $existing) {
        if (strtolower((string)($existing['email'] ?? '')) === $email) {
            tnk_json_response(409, ['ok' => false, 'error' => 'Já existe um membro cadastrado com este e-mail.']);
        }
    }

    $newUser = [
        'id' => 'USR-' . strtoupper(bin2hex(random_bytes(4))),
        'name' => $name,
        'email' => $email,
        'passwordHash' => password_hash($password, PASSWORD_DEFAULT),
        'role' => $role,
        'active' => true,
        'permissions' => $role === 'admin'
            ? tnk_default_admin_permissions()
            : tnk_sanitize_permissions($body['permissions'] ?? []),
        'createdAt' => gmdate('c'),
    ];

    $users[] = $newUser;
    if (!tnk_write_users($users)) {
        tnk_json_response(500, ['ok' => false, 'error' => 'Não foi possível salvar o usuário.']);
    }

    unset($newUser['passwordHash']);
    tnk_json_response(200, ['ok' => true, 'user' => $newUser]);
}

if ($action === 'update_user') {
    $userId = tnk_clean_str($body['id'] ?? '', 40);
    if ($userId === '' || $userId === 'root-admin') {
        tnk_json_response(400, ['ok' => false, 'error' => 'Usuário inválido para atualização.']);
    }

    $users = tnk_read_users();
    $found = -1;
    foreach ($users as $idx => $u) {
        if (($u['id'] ?? '') === $userId) {
            $found = $idx;
            break;
        }
    }
    if ($found < 0) {
        tnk_json_response(404, ['ok' => false, 'error' => 'Usuário não encontrado.']);
    }

    if (isset($body['name'])) {
        $n = tnk_clean_str($body['name'], 120);
        if ($n !== '') $users[$found]['name'] = $n;
    }
    if (isset($body['role'])) {
        $users[$found]['role'] = $body['role'] === 'admin' ? 'admin' : 'staff';
    }
    if (isset($body['active'])) {
        $users[$found]['active'] = !empty($body['active']);
    }
    if (isset($body['permissions'])) {
        $users[$found]['permissions'] = $users[$found]['role'] === 'admin'
            ? tnk_default_admin_permissions()
            : tnk_sanitize_permissions($body['permissions']);
    }
    if ($password !== '') {
        if (strlen($password) < 8 || strlen($password) > 128) {
            tnk_json_response(400, ['ok' => false, 'error' => 'A nova senha deve ter entre 8 e 128 caracteres.']);
        }
        $users[$found]['passwordHash'] = password_hash($password, PASSWORD_DEFAULT);
    }

    if (!tnk_write_users($users)) {
        tnk_json_response(500, ['ok' => false, 'error' => 'Erro ao atualizar usuário.']);
    }

    $safe = $users[$found];
    unset($safe['passwordHash']);
    tnk_json_response(200, ['ok' => true, 'user' => $safe]);
}

if ($action === 'delete_user') {
    $userId = tnk_clean_str($body['id'] ?? '', 40);
    if ($userId === '' || $userId === 'root-admin') {
        tnk_json_response(400, ['ok' => false, 'error' => 'O administrador principal não pode ser removido.']);
    }
    $users = tnk_read_users();
    $filtered = array_values(array_filter($users, static fn($u) => ($u['id'] ?? '') !== $userId));
    if (count($filtered) === count($users)) {
        tnk_json_response(404, ['ok' => false, 'error' => 'Usuário não encontrado.']);
    }
    if (!tnk_write_users($filtered)) {
        tnk_json_response(500, ['ok' => false, 'error' => 'Erro ao remover usuário.']);
    }
    tnk_json_response(200, ['ok' => true]);
}

tnk_json_response(400, ['ok' => false, 'error' => 'Ação inválida.']);
