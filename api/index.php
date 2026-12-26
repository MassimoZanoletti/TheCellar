<?php
declare(strict_types=1);

// Compatibile con PHP 7.4+. Il routing usa ?r=... per funzionare senza rewrite.
error_reporting(E_ALL);
ini_set('display_errors', '0');
date_default_timezone_set('Europe/Rome');

const SESSION_COOKIE = 'cellar_session';
const SESSION_DAYS = 90;
const MAX_LOGIN_FAILURES = 5;
const LOCK_MINUTES = 15;
const MAX_PHOTO_BYTES = 900000;
const MAX_DUPLICATES = 24;
const ZONE_SQL = "CASE WHEN w.category = 'spumante' THEN 'spumanti' WHEN w.category = 'passito' THEN 'passiti' "
    . "WHEN w.type = 'rosso' THEN 'rossi' WHEN w.type = 'rosa' THEN 'rosa' ELSE 'bianchi' END";
const ZONES = ['rossi', 'rosa', 'bianchi', 'spumanti', 'passiti'];
const SPECIFICATIONS = ['classico', 'riserva', 'superiore', 'orange', 'nature', 'extra brut', 'brut', 'extra dry', 'dry',
    'demisec', 'abboccato', 'amabile', 'dolce'];
const WINE_COLUMNS = ['purchase_date', 'tasting_date', 'producer', 'name', 'vintage', 'type', 'category',
    'denomination', 'denomination_name', 'alcohol', 'specification', 'grapes', 'awards', 'notes'];

class ApiError extends Exception
{
    public int $status;

    public function __construct(int $status, string $message)
    {
        parent::__construct($message);
        $this->status = $status;
    }
}

function respond($data, int $status = 200): void
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}

function config(): array
{
    static $config = null;
    if ($config === null) {
        $file = __DIR__ . '/config.php';
        if (!is_file($file)) {
            throw new ApiError(500, 'Configurazione mancante: creare api/config.php');
        }
        $config = require $file;
    }
    return $config;
}

function db(): PDO
{
    static $pdo = null;
    if ($pdo === null) {
        $c = config();
        $dsn = sprintf('mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4', $c['db_host'], $c['db_port'], $c['db_name']);
        $pdo = new PDO($dsn, $c['db_user'], $c['db_pass'], [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
        ]);
    }
    return $pdo;
}

function now(): string
{
    return date('Y-m-d H:i:s');
}

function input(): array
{
    $data = json_decode((string) file_get_contents('php://input'), true);
    if (!is_array($data)) {
        throw new ApiError(400, 'Richiesta non valida');
    }
    return $data;
}

function set_session_cookie(string $value, int $expires): void
{
    $https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https';
    $path = rtrim(str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'] ?? '/')), '/') . '/';
    setcookie(SESSION_COOKIE, $value, [
        'expires' => $expires,
        'path' => $path,
        'secure' => $https,
        'httponly' => true,
        'samesite' => 'Strict',
    ]);
}

function is_authenticated(): bool
{
    $token = $_COOKIE[SESSION_COOKIE] ?? '';
    if (!is_string($token) || !preg_match('/^[a-f0-9]{64}$/', $token)) {
        return false;
    }
    $stmt = db()->prepare('SELECT 1 FROM cel_sessions WHERE token_hash = ? AND expires_at > ?');
    $stmt->execute([hash('sha256', $token), now()]);
    return (bool) $stmt->fetchColumn();
}

function login(): void
{
    $data = input();
    $ip = substr((string) ($_SERVER['REMOTE_ADDR'] ?? 'unknown'), 0, 45);
    $pdo = db();
    $threshold = date('Y-m-d H:i:s', time() - LOCK_MINUTES * 60);
    $pdo->prepare('DELETE FROM cel_login_attempts WHERE last_failure < ?')->execute([$threshold]);

    $stmt = $pdo->prepare('SELECT failures FROM cel_login_attempts WHERE ip = ?');
    $stmt->execute([$ip]);
    $failures = (int) $stmt->fetchColumn();
    if ($failures >= MAX_LOGIN_FAILURES) {
        throw new ApiError(429, 'Troppi tentativi. Riprova tra ' . LOCK_MINUTES . ' minuti.');
    }

    $password = $data['password'] ?? '';
    if (!is_string($password) || !password_verify($password, (string) config()['password_hash'])) {
        $pdo->prepare('REPLACE INTO cel_login_attempts (ip, failures, last_failure) VALUES (?, ?, ?)')
            ->execute([$ip, $failures + 1, now()]);
        throw new ApiError(401, 'Password errata');
    }

    $pdo->prepare('DELETE FROM cel_login_attempts WHERE ip = ?')->execute([$ip]);
    $pdo->prepare('DELETE FROM cel_sessions WHERE expires_at <= ?')->execute([now()]);
    $token = bin2hex(random_bytes(32));
    $expires = time() + SESSION_DAYS * 86400;
    $pdo->prepare('INSERT INTO cel_sessions (token_hash, expires_at) VALUES (?, ?)')
        ->execute([hash('sha256', $token), date('Y-m-d H:i:s', $expires)]);
    set_session_cookie($token, $expires);
    respond(['authenticated' => true]);
}

function logout(): void
{
    $token = $_COOKIE[SESSION_COOKIE] ?? '';
    if (is_string($token) && $token !== '') {
        db()->prepare('DELETE FROM cel_sessions WHERE token_hash = ?')->execute([hash('sha256', $token)]);
    }
    set_session_cookie('', time() - 3600);
    respond(['authenticated' => false]);
}

function clean_text(array $data, string $key, int $max, bool $required = false): ?string
{
    $value = $data[$key] ?? null;
    if ($value !== null && !is_scalar($value)) {
        throw new ApiError(422, "Campo non valido: $key");
    }
    $value = trim((string) $value);
    if ($value === '') {
        if ($required) {
            throw new ApiError(422, "Campo obbligatorio: $key");
        }
        return null;
    }
    // Conta i caratteri senza richiedere l'estensione mbstring; false = UTF-8 non valido.
    $length = preg_match_all('/./su', $value);
    if ($length === false) {
        throw new ApiError(422, "Testo non valido: $key");
    }
    if ($length > $max) {
        throw new ApiError(422, "Testo troppo lungo: $key");
    }
    return $value;
}

function clean_date(array $data, string $key): ?string
{
    $value = $data[$key] ?? null;
    if ($value === null || $value === '') {
        return null;
    }
    if (!is_string($value) || !preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $value, $m)
        || !checkdate((int) $m[2], (int) $m[3], (int) $m[1])) {
        throw new ApiError(422, "Data non valida: $key");
    }
    return $value;
}

function clean_tasting_date(array $data): ?string
{
    $date = clean_date($data, 'tasting_date');
    if ($date !== null && $date > date('Y-m-d')) {
        throw new ApiError(422, 'La data di assaggio non può essere futura');
    }
    return $date;
}

function clean_enum(array $data, string $key, array $allowed, ?string $default = null): string
{
    $value = $data[$key] ?? $default;
    if (!is_string($value) || !in_array($value, $allowed, true)) {
        throw new ApiError(422, "Valore non valido: $key");
    }
    return $value;
}

function clean_alcohol(array $data): ?string
{
    $value = $data['alcohol'] ?? null;
    if ($value === null || $value === '') {
        return null;
    }
    $normalized = str_replace(',', '.', trim((string) $value));
    if (!is_numeric($normalized) || (float) $normalized < 0 || (float) $normalized >= 100) {
        throw new ApiError(422, 'Gradazione alcolica non valida');
    }
    return number_format((float) $normalized, 2, '.', '');
}

function clean_specifications(array $data): string
{
    $values = $data['specifications'] ?? [];
    if (!is_array($values)) {
        throw new ApiError(422, 'Specifiche non valide');
    }
    foreach ($values as $value) {
        if (!is_string($value) || !in_array($value, SPECIFICATIONS, true)) {
            throw new ApiError(422, 'Specifiche non valide');
        }
    }
    // Ordine fisso e senza duplicati.
    return implode(',', array_values(array_intersect(SPECIFICATIONS, $values)));
}

function validate_wine(array $d): array
{
    return [
        'purchase_date' => clean_date($d, 'purchase_date'),
        'tasting_date' => clean_tasting_date($d),
        'producer' => clean_text($d, 'producer', 190, true),
        'name' => clean_text($d, 'name', 190, true),
        'vintage' => clean_text($d, 'vintage', 50),
        'type' => clean_enum($d, 'type', ['rosso', 'bianco', 'rosa']),
        'category' => clean_enum($d, 'category', ['fermo', 'spumante', 'passito']),
        'denomination' => clean_text($d, 'denomination', 60),
        'denomination_name' => clean_text($d, 'denomination_name', 190),
        'alcohol' => clean_alcohol($d),
        'specification' => clean_specifications($d),
        'grapes' => clean_text($d, 'grapes', 5000),
        'awards' => clean_text($d, 'awards', 5000),
        'notes' => clean_text($d, 'notes', 10000),
    ];
}

function format_wine(array $row): array
{
    $row['id'] = (int) $row['id'];
    $row['alcohol'] = $row['alcohol'] === null ? null : (float) $row['alcohol'];
    $row['has_photo'] = (bool) $row['has_photo'];
    // Sempre nell'ordine ufficiale, anche per i vini salvati prima di un cambio di sequenza.
    $row['specifications'] = array_values(array_intersect(SPECIFICATIONS, explode(',', $row['specification'])));
    unset($row['specification']);
    return $row;
}

function wine_select(): string
{
    return 'SELECT w.id, w.' . implode(', w.', WINE_COLUMNS) . ', w.updated_at, ' . ZONE_SQL . ' AS zone, '
        . 'CASE WHEN p.wine_id IS NULL THEN 0 ELSE 1 END AS has_photo '
        . 'FROM cel_wines w LEFT JOIN cel_wine_photos p ON p.wine_id = w.id';
}

function find_wine(int $id): array
{
    $stmt = db()->prepare(wine_select() . ' WHERE w.id = ?');
    $stmt->execute([$id]);
    $row = $stmt->fetch();
    if (!$row) {
        throw new ApiError(404, 'Vino non trovato');
    }
    return format_wine($row);
}

function list_wines(): void
{
    $status = $_GET['status'] ?? 'cellar';
    if ($status !== 'cellar' && $status !== 'drunk') {
        throw new ApiError(422, 'Stato non valido');
    }
    $sql = wine_select() . ' WHERE w.tasting_date IS ' . ($status === 'cellar' ? 'NULL' : 'NOT NULL');
    $params = [];
    $zone = $_GET['zone'] ?? '';
    if ($zone !== '') {
        if (!in_array($zone, ZONES, true)) {
            throw new ApiError(422, 'Zona non valida');
        }
        $sql .= ' AND ' . ZONE_SQL . ' = ?';
        $params[] = $zone;
    }
    $sql .= $status === 'cellar' ? ' ORDER BY w.producer, w.name, w.vintage, w.id' : ' ORDER BY w.tasting_date DESC, w.id DESC';
    $stmt = db()->prepare($sql);
    $stmt->execute($params);
    respond(array_map('format_wine', $stmt->fetchAll()));
}

function stats(): void
{
    $counts = array_fill_keys(ZONES, 0);
    $rows = db()->query('SELECT ' . ZONE_SQL . ' AS zone, COUNT(*) AS total FROM cel_wines w WHERE w.tasting_date IS NULL GROUP BY 1')->fetchAll();
    foreach ($rows as $row) {
        $counts[$row['zone']] = (int) $row['total'];
    }
    $drunk = (int) db()->query('SELECT COUNT(*) FROM cel_wines WHERE tasting_date IS NOT NULL')->fetchColumn();
    respond(['zones' => $counts, 'total' => array_sum($counts), 'drunk' => $drunk]);
}

function create_wine(): void
{
    $wine = validate_wine(input());
    $columns = array_merge(array_keys($wine), ['created_at', 'updated_at']);
    $values = array_merge(array_values($wine), [now(), now()]);
    $sql = 'INSERT INTO cel_wines (' . implode(', ', $columns) . ') VALUES (' . implode(', ', array_fill(0, count($columns), '?')) . ')';
    db()->prepare($sql)->execute($values);
    respond(find_wine((int) db()->lastInsertId()), 201);
}

function update_wine(int $id): void
{
    find_wine($id);
    $wine = validate_wine(input());
    $set = implode(', ', array_map(static function (string $c): string { return "$c = ?"; }, array_keys($wine)));
    $values = array_merge(array_values($wine), [now(), $id]);
    db()->prepare("UPDATE cel_wines SET $set, updated_at = ? WHERE id = ?")->execute($values);
    respond(find_wine($id));
}

function duplicate_wine(int $id): void
{
    find_wine($id);
    $data = input();
    $copies = $data['copies'] ?? null;
    if (!is_int($copies) || $copies < 1 || $copies > MAX_DUPLICATES) {
        throw new ApiError(422, 'Indica un numero di bottiglie da 1 a ' . MAX_DUPLICATES);
    }
    $purchaseDate = clean_date($data, 'purchase_date');

    // Le copie sono bottiglie nuove: stanno in cantina anche se l'originale è stato bevuto.
    $columns = implode(', ', array_diff(WINE_COLUMNS, ['purchase_date', 'tasting_date']));
    $pdo = db();
    $wine = $pdo->prepare("INSERT INTO cel_wines (purchase_date, tasting_date, $columns, created_at, updated_at) "
        . "SELECT ?, NULL, $columns, ?, ? FROM cel_wines WHERE id = ?");
    $photo = $pdo->prepare('INSERT INTO cel_wine_photos (wine_id, mime, data) SELECT ?, mime, data FROM cel_wine_photos WHERE wine_id = ?');
    $timestamp = now();

    $pdo->beginTransaction();
    try {
        for ($i = 0; $i < $copies; $i++) {
            $wine->execute([$purchaseDate, $timestamp, $timestamp, $id]);
            $photo->execute([(int) $pdo->lastInsertId(), $id]);
        }
        $pdo->commit();
    } catch (Throwable $e) {
        $pdo->rollBack();
        throw $e;
    }
    respond(['created' => $copies], 201);
}

function set_tasting(int $id, ?string $date): void
{
    find_wine($id);
    db()->prepare('UPDATE cel_wines SET tasting_date = ?, updated_at = ? WHERE id = ?')->execute([$date, now(), $id]);
    respond(find_wine($id));
}

function delete_wine(int $id): void
{
    find_wine($id);
    $pdo = db();
    $pdo->beginTransaction();
    $pdo->prepare('DELETE FROM cel_wine_photos WHERE wine_id = ?')->execute([$id]);
    $pdo->prepare('DELETE FROM cel_wines WHERE id = ?')->execute([$id]);
    $pdo->commit();
    respond(['deleted' => true]);
}

function get_photo(int $id): void
{
    $stmt = db()->prepare('SELECT mime, data FROM cel_wine_photos WHERE wine_id = ?');
    $stmt->execute([$id]);
    $photo = $stmt->fetch();
    if (!$photo) {
        throw new ApiError(404, 'Foto non trovata');
    }
    header('Content-Type: ' . $photo['mime']);
    header('Cache-Control: private, max-age=604800');
    echo $photo['data'];
    exit;
}

function save_photo(int $id): void
{
    find_wine($id);
    $file = $_FILES['photo'] ?? null;
    if (!is_array($file) || !is_string($file['tmp_name'] ?? null) || ($file['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK
        || !is_uploaded_file($file['tmp_name'])) {
        throw new ApiError(422, 'Caricamento foto non riuscito');
    }
    if ($file['size'] > MAX_PHOTO_BYTES) {
        throw new ApiError(413, 'Foto troppo grande');
    }
    $info = getimagesize($file['tmp_name']);
    $mime = is_array($info) ? ($info['mime'] ?? '') : '';
    if (!in_array($mime, ['image/jpeg', 'image/png', 'image/webp'], true)) {
        throw new ApiError(422, 'Formato foto non supportato');
    }
    $stmt = db()->prepare('REPLACE INTO cel_wine_photos (wine_id, mime, data) VALUES (?, ?, ?)');
    $stmt->bindValue(1, $id, PDO::PARAM_INT);
    $stmt->bindValue(2, $mime);
    $stmt->bindValue(3, file_get_contents($file['tmp_name']), PDO::PARAM_LOB);
    $stmt->execute();
    db()->prepare('UPDATE cel_wines SET updated_at = ? WHERE id = ?')->execute([now(), $id]);
    respond(find_wine($id));
}

function delete_photo(int $id): void
{
    find_wine($id);
    db()->prepare('DELETE FROM cel_wine_photos WHERE wine_id = ?')->execute([$id]);
    db()->prepare('UPDATE cel_wines SET updated_at = ? WHERE id = ?')->execute([now(), $id]);
    respond(find_wine($id));
}

function route(): void
{
    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
    $route = trim((string) ($_GET['r'] ?? ''), '/');
    $parts = $route === '' ? [] : explode('/', $route);

    // Le scritture richiedono un header che un sito esterno non può inviare senza preflight.
    if ($method === 'POST' && ($_SERVER['HTTP_X_REQUESTED_WITH'] ?? '') !== 'TheCellar') {
        throw new ApiError(403, 'Richiesta non consentita');
    }

    if ($method === 'POST' && $route === 'auth/login') {
        login();
    }
    if ($method === 'POST' && $route === 'auth/logout') {
        logout();
    }
    if ($method === 'GET' && $route === 'auth/me') {
        respond(['authenticated' => is_authenticated()]);
    }

    if (!is_authenticated()) {
        throw new ApiError(401, 'Accesso richiesto');
    }

    if ($route === 'stats' && $method === 'GET') {
        stats();
    }
    if ($route === 'wines') {
        if ($method === 'GET') {
            list_wines();
        }
        if ($method === 'POST') {
            create_wine();
        }
    }

    if (($parts[0] ?? '') === 'wines' && isset($parts[1]) && ctype_digit($parts[1])) {
        $id = (int) $parts[1];
        $action = implode('/', array_slice($parts, 2));
        if ($method === 'GET' && $action === '') {
            respond(find_wine($id));
        }
        if ($method === 'GET' && $action === 'photo') {
            get_photo($id);
        }
        if ($method === 'POST') {
            switch ($action) {
                case '':
                    update_wine($id);
                    break;
                case 'duplicate':
                    duplicate_wine($id);
                    break;
                case 'drink':
                    $date = clean_tasting_date(input());
                    if ($date === null) {
                        throw new ApiError(422, 'Indica la data di assaggio');
                    }
                    set_tasting($id, $date);
                    break;
                case 'restore':
                    set_tasting($id, null);
                    break;
                case 'delete':
                    delete_wine($id);
                    break;
                case 'photo':
                    save_photo($id);
                    break;
                case 'photo/delete':
                    delete_photo($id);
                    break;
            }
        }
    }

    throw new ApiError(404, 'Risorsa non trovata');
}

header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store');

try {
    route();
} catch (ApiError $e) {
    respond(['error' => $e->getMessage()], $e->status);
} catch (Throwable $e) {
    error_log('TheCellar: ' . $e->getMessage());
    respond(['error' => 'Errore del server'], 500);
}
