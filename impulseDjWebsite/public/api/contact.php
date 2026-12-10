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

function field(string $key, int $max): string {
    $v = (string)($_POST[$key] ?? '');
    $v = preg_replace('/[\x00-\x1F\x7F]+/u', ' ', $v) ?? '';
    return mb_substr(trim($v), 0, $max);
}

// Keep in sync with src/data/packages.json and src/data/extras.json
$packages = [
    'cabina' => ['name' => 'Cabina', 'price' => 3600, 'lights' => false],
    'cabina-luces' => ['name' => 'Cabina + Luces', 'price' => 4400, 'lights' => true],
    'cabina-audio' => ['name' => 'Cabina + Audio', 'price' => 4600, 'lights' => false],
    'cabina-audio-luces' => ['name' => 'Cabina + Audio + Luces', 'price' => 5400, 'lights' => true],
];
$extras = [
    'luces' => ['name' => 'Luces', 'price' => 800, 'max' => 1],
    'humo' => ['name' => 'Máquina de humo', 'price' => 1200, 'max' => 1],
    'techo' => ['name' => 'Techo plegable 4x4', 'price' => 600, 'max' => 1],
    'lona' => ['name' => 'Lona 3x4 adicional', 'price' => 400, 'max' => 3],
    'transporte' => ['name' => 'Transporte a periferia', 'price' => 500, 'max' => 1],
];

$nombre = field('nombre', 100);
$whatsapp = field('whatsapp', 30);
$digits = preg_replace('/\D+/', '', $whatsapp) ?? '';
$fecha = field('fecha', 10);
$tipo = field('tipo', 100);
$zona = field('zona', 100);
$aforo = field('aforo', 6);
$paqueteId = field('paquete', 40);
$mensaje = mb_substr(trim(preg_replace('/[^\P{C}\n]+/u', '', (string)($_POST['mensaje'] ?? '')) ?? ''), 0, 1000);

if (mb_strlen($nombre) < 2) respond(422, ['ok' => false, 'error' => 'Escribe tu nombre.']);
if (strlen($digits) < 10 || strlen($digits) > 15) respond(422, ['ok' => false, 'error' => 'Revisa tu número de WhatsApp.']);
$parsed = DateTime::createFromFormat('!Y-m-d', $fecha);
$today = (new DateTimeImmutable('today', new DateTimeZone('America/Mexico_City')))->format('Y-m-d');
if (!$parsed || $parsed->format('Y-m-d') !== $fecha || $fecha < $today) {
    respond(422, ['ok' => false, 'error' => 'Elige una fecha válida.']);
}
if ($tipo === '' || $zona === '') respond(422, ['ok' => false, 'error' => 'Completa el tipo de evento y la zona.']);
if ($aforo !== '' && !ctype_digit($aforo)) respond(422, ['ok' => false, 'error' => 'El aforo debe ser un número.']);
if (!isset($packages[$paqueteId])) respond(422, ['ok' => false, 'error' => 'Paquete no válido.']);

$pkg = $packages[$paqueteId];
$total = $pkg['price'];
$extrasLines = [];
foreach ($extras as $id => $e) {
    if ($id === 'luces' && $pkg['lights']) continue;
    $qty = min($e['max'], max(0, (int)($_POST['extra-' . $id] ?? 0)));
    if ($qty > 0) {
        $total += $e['price'] * $qty;
        $extrasLines[] = $e['name'] . ($qty > 1 ? ' x' . $qty : '');
    }
}
$clientTotal = (int)($_POST['total_estimado'] ?? 0);

$hits[] = $now;
@file_put_contents($rlFile, json_encode($hits), LOCK_EX);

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
    'Paquete: ' . $pkg['name'] . ' ($' . number_format($pkg['price']) . ' MXN)',
    'Extras: ' . ($extrasLines ? implode(', ', $extrasLines) : 'Ninguno'),
    'Total estimado (servidor): $' . number_format($total) . ' MXN' . ($clientTotal !== $total ? ' [el navegador envió: ' . $clientTotal . ']' : ''),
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
