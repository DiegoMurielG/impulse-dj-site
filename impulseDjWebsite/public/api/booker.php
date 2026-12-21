<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store');

function respond(int $code, array $payload): never {
    http_response_code($code);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE);
    exit;
}

function http_post(string $url, string $body, string $contentType, int $timeout = 4): ?string {
    if (function_exists('curl_init')) {
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_POST => true,
            CURLOPT_POSTFIELDS => $body,
            CURLOPT_HTTPHEADER => ['Content-Type: ' . $contentType],
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT => $timeout,
            CURLOPT_CONNECTTIMEOUT => $timeout,
        ]);
        $out = curl_exec($ch);
        curl_close($ch);
        return is_string($out) ? $out : null;
    }
    $ctx = stream_context_create(['http' => [
        'method' => 'POST',
        'header' => "Content-Type: $contentType\r\n",
        'content' => $body,
        'timeout' => $timeout,
        'ignore_errors' => true,
    ]]);
    $out = @file_get_contents($url, false, $ctx);
    return $out === false ? null : $out;
}

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    respond(405, ['ok' => false, 'error' => 'Método no permitido.']);
}

$loaded = is_file(__DIR__ . '/mail-config.php')
    ? require __DIR__ . '/mail-config.php'
    : ['to' => 'impulse.oficial.artist@gmail.com', 'from' => 'no-reply@impulsedmg.com'];
$config = array_merge([
    'recaptcha_secret' => '',
    'recaptcha_min_score' => 0.5,
], is_array($loaded) ? $loaded : []);

$allowedHosts = ['impulsedmg.com', 'www.impulsedmg.com', 'impulsedmg.uxp.mx', 'www.impulsedmg.uxp.mx', 'localhost', '127.0.0.1'];
$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
if ($origin !== '' && !in_array(parse_url($origin, PHP_URL_HOST), $allowedHosts, true)) {
    respond(403, ['ok' => false, 'error' => 'Origen no permitido.']);
}

if (trim((string)($_POST['website'] ?? '')) !== '') {
    respond(200, ['ok' => true]);
}

if ((string)$config['recaptcha_secret'] !== '') {
    $token = (string)($_POST['recaptcha_token'] ?? '');
    if ($token === '') {
        respond(400, ['ok' => false, 'error' => 'No se pudo verificar que eres una persona. Recarga la página e inténtalo de nuevo.']);
    }
    $raw = http_post(
        'https://www.google.com/recaptcha/api/siteverify',
        http_build_query(['secret' => $config['recaptcha_secret'], 'response' => $token, 'remoteip' => $_SERVER['REMOTE_ADDR'] ?? '']),
        'application/x-www-form-urlencoded'
    );
    $rc = $raw !== null ? json_decode($raw, true) : null;
    if (is_array($rc)) {
        $passed = ($rc['success'] ?? false) === true
            && ($rc['action'] ?? '') === 'booking'
            && in_array((string)($rc['hostname'] ?? ''), $allowedHosts, true)
            && (float)($rc['score'] ?? 0) >= (float)$config['recaptcha_min_score'];
        if (!$passed) {
            respond(403, ['ok' => false, 'error' => 'No pudimos verificar tu solicitud. Intenta de nuevo o escríbenos por WhatsApp.']);
        }
    }
}

$ip = $_SERVER['REMOTE_ADDR'] ?? 'unknown';
$rlFile = sys_get_temp_dir() . '/impulse_rl_bk_' . md5($ip);
$now = time();
$hits = [];
if (is_file($rlFile)) {
    $stored = json_decode((string)file_get_contents($rlFile), true);
    $hits = array_values(array_filter(is_array($stored) ? $stored : [], fn($t) => is_int($t) && $t > $now - 3600));
}
if (count($hits) >= 5) {
    respond(429, ['ok' => false, 'error' => 'Demasiados envíos. Intenta más tarde.']);
}

function field(string $key, int $max): string {
    $v = (string)($_POST[$key] ?? '');
    $v = preg_replace('/[\x00-\x1F\x7F]+/u', ' ', $v) ?? '';
    $v = preg_replace('/\s+/u', ' ', $v) ?? '';
    return mb_substr(trim($v), 0, $max);
}

$nombre = field('nombre', 80);
$whatsapp = field('whatsapp', 20);
$digits = preg_replace('/\D+/', '', $whatsapp) ?? '';
$fecha = field('fecha', 10);
$generoId = field('genero', 20);
$direccion = field('direccion', 120);

$rawMsg = (string)($_POST['mensaje'] ?? '');
$rawMsg = preg_replace('/[^\P{C}\n]+/u', '', $rawMsg) ?? '';
$rawMsg = str_replace(['<', '>'], '', strip_tags($rawMsg));
$mensaje = mb_substr(trim($rawMsg), 0, 600);

$generos = ['techno' => 'Techno', 'reggaeton' => 'Reggaetón'];

if (!preg_match('/^[\p{L}\p{M}][\p{L}\p{M} \x27’.\-]{1,79}$/u', $nombre)) {
    respond(422, ['ok' => false, 'error' => 'Escribe tu nombre (solo letras).']);
}
if (!preg_match('/^[0-9+() \-]{10,20}$/', $whatsapp) || strlen($digits) < 10 || strlen($digits) > 15) {
    respond(422, ['ok' => false, 'error' => 'Revisa tu número de WhatsApp.']);
}

$tz = new DateTimeZone('America/Mexico_City');
$parsed = DateTime::createFromFormat('!Y-m-d', $fecha);
$today = (new DateTimeImmutable('today', $tz))->format('Y-m-d');
$maxDate = (new DateTimeImmutable('today', $tz))->modify('+3 years')->format('Y-m-d');
if (!$parsed || $parsed->format('Y-m-d') !== $fecha || $fecha < $today || $fecha > $maxDate) {
    respond(422, ['ok' => false, 'error' => 'Elige una fecha válida.']);
}
if (!isset($generos[$generoId])) {
    respond(422, ['ok' => false, 'error' => 'Elige techno o reggaetón.']);
}
if (!preg_match('/^[\p{L}\p{N} .,\x27’&\/()#+\-]{4,120}$/u', $direccion)) {
    respond(422, ['ok' => false, 'error' => 'Revisa la dirección del venue.']);
}

$origen = [];
foreach (['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'fbclid', 'gclid'] as $k) {
    $v = field($k, 100);
    if ($v !== '') $origen[] = "$k=$v";
}

$hits[] = $now;
@file_put_contents($rlFile, json_encode($hits), LOCK_EX);

$body = implode("\n", [
    'Nueva solicitud de booking (bookers) desde impulsedmg.uxp.mx',
    '',
    "Nombre: $nombre",
    "WhatsApp: $whatsapp",
    "Fecha de booking: $fecha",
    'Género: ' . $generos[$generoId],
    "Venue: $direccion",
    '',
    'Mensaje:',
    $mensaje !== '' ? $mensaje : '(sin mensaje)',
    '',
    'Origen: ' . ($origen ? implode(' | ', $origen) : 'Directo / sin campaña'),
    'IP: ' . $ip,
]);

$subject = '=?UTF-8?B?' . base64_encode('Nueva solicitud de booker: ' . $nombre) . '?=';
$headers = [
    'From' => $config['from'],
    'MIME-Version' => '1.0',
    'Content-Type' => 'text/plain; charset=UTF-8',
    'X-Mailer' => 'PHP/' . PHP_VERSION,
];

if (!mail($config['to'], $subject, $body, $headers, '-f' . $config['from'])) {
    respond(500, ['ok' => false, 'error' => 'No se pudo enviar el correo.']);
}

respond(200, ['ok' => true]);
