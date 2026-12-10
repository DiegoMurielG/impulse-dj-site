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

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    header('Allow: POST');
    respond(405, ['ok' => false, 'error' => 'Método no permitido.']);
}

$config = is_file(__DIR__ . '/mail-config.php')
    ? require __DIR__ . '/mail-config.php'
    : ['to' => 'impulse.oficial.artist@gmail.com', 'from' => 'no-reply@impulsedmg.com'];

$allowedHosts = ['impulsedmg.com', 'www.impulsedmg.com', 'localhost', '127.0.0.1'];
$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
if ($origin !== '' && !in_array(parse_url($origin, PHP_URL_HOST), $allowedHosts, true)) {
    respond(403, ['ok' => false, 'error' => 'Origen no permitido.']);
}

if (trim((string)($_POST['website'] ?? '')) !== '') {
    respond(200, ['ok' => true]);
}

// pricing.json is generated from src/data/*.json at build time (scripts/generate-pricing.mjs)
$pricing = json_decode((string)@file_get_contents(__DIR__ . '/pricing.json'), true);
if (!is_array($pricing) || !isset($pricing['packages'], $pricing['extras'])) {
    respond(500, ['ok' => false, 'error' => 'Configuración de precios no disponible.']);
}
$packages = $pricing['packages'];
$extras = $pricing['extras'];

$ip = $_SERVER['REMOTE_ADDR'] ?? 'unknown';
$rlFile = sys_get_temp_dir() . '/impulse_rl_' . md5($ip);
$now = time();
$hits = [];
if (is_file($rlFile)) {
    $stored = json_decode((string)file_get_contents($rlFile), true);
    $hits = array_values(array_filter(is_array($stored) ? $stored : [], fn($t) => is_int($t) && $t > $now - 3600));
}
if (count($hits) >= 5) {
    respond(429, ['ok' => false, 'error' => 'Demasiados envíos. Intenta más tarde.']);
}

// Single-line fields: control characters become spaces, whitespace collapses, length is capped.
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
$tipo = field('tipo', 60);
$zona = field('zona', 80);
$aforo = field('aforo', 6);
$paqueteId = field('paquete', 40);

// Message: plain text only. Control chars (except newline) and any HTML are removed.
$rawMsg = (string)($_POST['mensaje'] ?? '');
$rawMsg = preg_replace('/[^\P{C}\n]+/u', '', $rawMsg) ?? '';
$rawMsg = str_replace(['<', '>'], '', strip_tags($rawMsg));
$mensaje = mb_substr(trim($rawMsg), 0, 600);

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
if (!preg_match('/^[\p{L}\p{N} .,\x27’&\/()+\-]{2,60}$/u', $tipo)) {
    respond(422, ['ok' => false, 'error' => 'Revisa el tipo de evento.']);
}
if (!preg_match('/^[\p{L}\p{N} .,\x27’&\/()#+\-]{2,80}$/u', $zona)) {
    respond(422, ['ok' => false, 'error' => 'Revisa la ciudad o zona.']);
}
if ($aforo !== '' && (!preg_match('/^[0-9]{1,5}$/', $aforo) || (int)$aforo < 1 || (int)$aforo > 50000)) {
    respond(422, ['ok' => false, 'error' => 'El aforo debe ser un número entre 1 y 50,000.']);
}
if (!isset($packages[$paqueteId])) respond(422, ['ok' => false, 'error' => 'Paquete no válido.']);

$pkg = $packages[$paqueteId];
$total = $pkg['price'];
$extrasLines = [];
foreach ($extras as $id => $e) {
    if ($id === 'luces' && $pkg['lights']) continue;
    $raw = (string)($_POST['extra-' . $id] ?? '0');
    $qty = ctype_digit($raw) ? min((int)$e['max'], (int)$raw) : 0;
    if ($qty < 1) continue;
    if ($e['price'] !== null && $total !== null) {
        $total += $e['price'] * $qty;
    }
    $extrasLines[] = $e['name'] . ($qty > 1 ? ' x' . $qty : '') . ($e['price'] === null ? ' (por cotizar)' : '');
}
$clientTotal = (int)($_POST['total_estimado'] ?? 0);

$hits[] = $now;
@file_put_contents($rlFile, json_encode($hits), LOCK_EX);

$totalLine = $total === null
    ? 'Por cotizar'
    : '$' . number_format($total) . ' MXN' . ($clientTotal !== $total ? ' [el navegador envió: ' . $clientTotal . ']' : '');

$body = implode("\n", [
    'Nueva solicitud de cotización desde impulsedmg.com',
    '',
    "Nombre: $nombre",
    "WhatsApp: $whatsapp",
    "Fecha: $fecha",
    "Tipo de evento: $tipo",
    "Zona: $zona",
    'Aforo: ' . ($aforo !== '' ? $aforo : 'No indicado'),
    '',
    'Paquete: ' . $pkg['name'] . ($pkg['price'] !== null ? ' ($' . number_format($pkg['price']) . ' MXN)' : ''),
    'Extras: ' . ($extrasLines ? implode(', ', $extrasLines) : 'Ninguno'),
    'Total estimado (servidor): ' . $totalLine,
    '',
    'Mensaje:',
    $mensaje !== '' ? $mensaje : '(sin mensaje)',
    '',
    'IP: ' . $ip,
]);

$subject = '=?UTF-8?B?' . base64_encode('Nueva solicitud de cotización: ' . $nombre) . '?=';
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
