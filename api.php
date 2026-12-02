<?php
// Guardar como: C:\xampp\htdocs\jaquemate_ai\api.php
header("Access-Control-Allow-Origin: *");
header("Access-Control-Allow-Headers: Content-Type");
header("Access-Control-Allow-Methods: GET, POST, OPTIONS");
header("Content-Type: application/json; charset=UTF-8");

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') { exit(0); }

$pdo = new PDO("mysql:host=localhost;dbname=jaquemate_ai;charset=utf8mb4", "root", "", [
  PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION
]);

$action = $_GET['action'] ?? '';
$body = json_decode(file_get_contents("php://input"), true) ?? [];

if ($action === 'ping') {
  echo json_encode(["ok" => true, "db" => "MySQL XAMPP Conectado"]);
} elseif ($action === 'register') {
  $stmt = $pdo->prepare("INSERT INTO usuarios (username, password_hash) VALUES (?, ?)");
  $stmt->execute([$body['username'], password_hash($body['password'], PASSWORD_DEFAULT)]);
  echo json_encode(["ok" => true]);
} elseif ($action === 'login') {
  $stmt = $pdo->prepare("SELECT * FROM usuarios WHERE username = ?");
  $stmt->execute([$body['username']]);
  $u = $stmt->fetch(PDO::FETCH_ASSOC);
  if ($u && password_verify($body['password'], $u['password_hash'])) {
    echo json_encode(["ok" => true, "user" => $u]);
  } else {
    echo json_encode(["ok" => false, "msg" => "Credenciales inválidas"]);
  }
} elseif ($action === 'save_game') {
  $g = $body['game'];
  $stmt = $pdo->prepare("INSERT INTO partidas (id, username, color_jugador, dificultad, resultado, duracion_seg, precision_pct, estilo_detectado) VALUES (?,?,?,?,?,?,?,?)");
  $stmt->execute([$g['id'], $g['username'], $g['playerColor'], $g['difficulty'], $g['result'], $g['durationSec'], $g['accuracy'], $g['styleDetected']]);
  foreach ($body['moves'] as $m) {
    $ms = $pdo->prepare("INSERT INTO movimientos_dataset (partida_id, username, numero_jugada, color, notacion_san, clasificacion, perdida_centipeones, patron_detectado) VALUES (?,?,?,?,?,?,?,?)");
    $ms->execute([$g['id'], $g['username'], $m['ply'], $m['color'], $m['san'], $m['evalLabel'], $m['cpLoss'] ?? 0, $m['pattern'] ?? 'ninguno']);
  }
  echo json_encode(["ok" => true]);
}
?>