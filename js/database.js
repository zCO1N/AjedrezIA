/* =========================================================================
   database.js — CAPA DE DATOS
   Conector XAMPP MySQL + IndexedDB + LocalStorage
   ========================================================================= */

/* ----- Scripts listos para XAMPP (se muestran en el modal "XAMPP / MySQL") ----- */
const XAMPP_SQL_SCRIPT = `-- Ejecutar en phpMyAdmin (http://localhost/phpmyadmin)
CREATE DATABASE IF NOT EXISTS jaquemate_ai CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE jaquemate_ai;

CREATE TABLE IF NOT EXISTS usuarios (
  id INT AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(50) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  color_preferido CHAR(1) DEFAULT 'w',
  dificultad INT DEFAULT 2,
  tono_asistente VARCHAR(20) DEFAULT 'sarcastic',
  estilo_detectado VARCHAR(40) DEFAULT 'Equilibrado',
  partidas_jugadas INT DEFAULT 0,
  victorias INT DEFAULT 0,
  derrotas INT DEFAULT 0,
  buenas_jugadas INT DEFAULT 0,
  imprecisiones INT DEFAULT 0,
  errores INT DEFAULT 0,
  errores_graves INT DEFAULT 0,
  creado_en TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS partidas (
  id VARCHAR(64) PRIMARY KEY,
  username VARCHAR(50) NOT NULL,
  color_jugador CHAR(1) NOT NULL,
  dificultad INT NOT NULL,
  resultado VARCHAR(20) NOT NULL,
  duracion_seg INT NOT NULL,
  precision_pct INT NOT NULL,
  estilo_detectado VARCHAR(40),
  fecha_registro DATETIME DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (username) REFERENCES usuarios(username) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS movimientos_dataset (
  id INT AUTO_INCREMENT PRIMARY KEY,
  partida_id VARCHAR(64) NOT NULL,
  username VARCHAR(50) NOT NULL,
  numero_jugada INT NOT NULL,
  color CHAR(1) NOT NULL,
  notacion_san VARCHAR(16) NOT NULL,
  clasificacion VARCHAR(25) NOT NULL,
  perdida_centipeones INT DEFAULT 0,
  patron_detectado VARCHAR(40) DEFAULT 'ninguno',
  FOREIGN KEY (partida_id) REFERENCES partidas(id) ON DELETE CASCADE
);`;

const XAMPP_PHP_SCRIPT = `<?php
// Guardar como: C:\\xampp\\htdocs\\jaquemate_ai\\api.php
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
?>`;

/* ----- Constantes ----- */
const DB_NAME = 'JaqueMateAI_DB_v3';
const BACKUP_KEY = 'jaquemate_ai_backup_v3';
const SESSION_KEY = 'jaquemate_ai_user_v3';
const API_URL_KEY = 'jaquemate_ai_xampp_url';

const DEFAULT_STATS = {
  gamesPlayed: 0,
  wins: 0,
  losses: 0,
  draws: 0,
  goodMoves: 0,
  inaccuracies: 0,
  mistakes: 0,
  blunders: 0,
  totalMovesAnalyzed: 0,
  patterns: {
    undefended: 0,
    centerNeglect: 0,
    earlyQueen: 0,
    kingSafety: 0,
    missedTactics: 0
  },
  styleMetrics: {
    capturesMade: 0,
    checksGiven: 0,
    passiveMoves: 0,
    playstyle: 'Equilibrado'
  }
};

/* ----- Clase principal de base de datos ----- */
class HybridDatabase {
  constructor() {
    this.db = null;
    this.xamppConnected = false;
    this.apiUrl = localStorage.getItem(API_URL_KEY) || 'http://localhost/jaquemate_ai/api.php';
    this.store = {
      users: {},
      games: [],
      moves: []
    };
  }

  async init() {
    this.loadLocalBackup();
    try {
      await this.openIndexedDB();
      await this.syncFromIndexedDB();
    } catch (e) {}

    if (!this.store.users['jugador_demo']) {
      this.store.users['jugador_demo'] = {
        username: 'jugador_demo',
        password: '123',
        preferences: { color: 'w', difficulty: 2, tone: 'sarcastic' },
        stats: JSON.parse(JSON.stringify(DEFAULT_STATS))
      };
      this.saveLocalBackup();
    }

    await this.pingXampp();
  }

  async pingXampp() {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 1400);
      const res = await fetch(`${this.apiUrl}?action=ping`, { signal: controller.signal });
      clearTimeout(timer);
      const data = await res.json();
      this.xamppConnected = Boolean(data && data.ok);
    } catch (e) {
      this.xamppConnected = false;
    }
    const dot = document.getElementById('db-status-dot');
    if (dot) {
      dot.className = this.xamppConnected ? 'db-dot' : 'db-dot offline';
      dot.title = this.xamppConnected
        ? 'Conectado a MySQL XAMPP'
        : 'Modo Local Activo (XAMPP desconectado)';
    }
    return this.xamppConnected;
  }

  openIndexedDB() {
    return new Promise((resolve, reject) => {
      if (!window.indexedDB) return reject();
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains('users')) db.createObjectStore('users', { keyPath: 'username' });
        if (!db.objectStoreNames.contains('games')) db.createObjectStore('games', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('moves')) db.createObjectStore('moves', { keyPath: 'moveId' });
      };
      req.onsuccess = (e) => { this.db = e.target.result; resolve(); };
      req.onerror = () => reject();
    });
  }

  readAllStore(name) {
    return new Promise((resolve) => {
      if (!this.db) return resolve([]);
      try {
        const tx = this.db.transaction(name, 'readonly');
        const req = tx.objectStore(name).getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => resolve([]);
      } catch (e) { resolve([]); }
    });
  }

  putRecord(name, rec) {
    return new Promise((resolve) => {
      if (!this.db) return resolve();
      try {
        const tx = this.db.transaction(name, 'readwrite');
        tx.objectStore(name).put(rec);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch (e) { resolve(); }
    });
  }

  async syncFromIndexedDB() {
    const users = await this.readAllStore('users');
    const games = await this.readAllStore('games');
    const moves = await this.readAllStore('moves');
    users.forEach(u => { this.store.users[u.username] = u; });
    if (games.length) this.store.games = games;
    if (moves.length) this.store.moves = moves;
    this.saveLocalBackup();
  }

  loadLocalBackup() {
    try {
      const raw = localStorage.getItem(BACKUP_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.users) this.store = parsed;
      }
    } catch (e) {}
  }

  saveLocalBackup() {
    try { localStorage.setItem(BACKUP_KEY, JSON.stringify(this.store)); } catch (e) {}
  }

  listUsernames() {
    return Object.keys(this.store.users);
  }

  async registerUser(username, password) {
    const clean = username.trim().toLowerCase();
    if (!clean || !password.trim()) return { ok: false, msg: 'Completa usuario y contraseña.' };
    if (this.store.users[clean]) return { ok: false, msg: 'El usuario ya existe.' };

    const userObj = {
      username: clean,
      password: password.trim(),
      preferences: { color: 'w', difficulty: 2, tone: 'sarcastic' },
      stats: JSON.parse(JSON.stringify(DEFAULT_STATS))
    };
    this.store.users[clean] = userObj;
    await this.putRecord('users', userObj);
    this.saveLocalBackup();

    if (this.xamppConnected) {
      fetch(`${this.apiUrl}?action=register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: clean, password: password.trim() })
      }).catch(() => {});
    }
    return { ok: true, username: clean };
  }

  async loginUser(username, password) {
    const clean = username.trim().toLowerCase();
    const user = this.store.users[clean];
    if (!user) return { ok: false, msg: 'Usuario no encontrado.' };
    if (user.password !== password.trim()) return { ok: false, msg: 'Contraseña incorrecta.' };
    return { ok: true, username: clean };
  }

  getUser(username) {
    if (!this.store.users[username]) {
      this.store.users[username] = {
        username,
        password: '123',
        preferences: { color: 'w', difficulty: 2, tone: 'sarcastic' },
        stats: JSON.parse(JSON.stringify(DEFAULT_STATS))
      };
    }
    return this.store.users[username];
  }

  getStats(username) {
    const u = this.getUser(username);
    if (!u.stats) u.stats = JSON.parse(JSON.stringify(DEFAULT_STATS));
    return u.stats;
  }

  async saveStats(username, stats) {
    const u = this.getUser(username);
    u.stats = stats;
    await this.putRecord('users', u);
    this.saveLocalBackup();
  }

  getPreferences(username) {
    return this.getUser(username).preferences || { color: 'w', difficulty: 2, tone: 'sarcastic' };
  }

  async savePreferences(username, prefs) {
    const u = this.getUser(username);
    u.preferences = { ...u.preferences, ...prefs };
    await this.putRecord('users', u);
    this.saveLocalBackup();
  }

  async saveCompletedGame(gameRecord, moveRecords) {
    this.store.games.unshift(gameRecord);
    await this.putRecord('games', gameRecord);
    for (const m of moveRecords) {
      this.store.moves.push(m);
      await this.putRecord('moves', m);
    }
    this.saveLocalBackup();

    if (this.xamppConnected) {
      fetch(`${this.apiUrl}?action=save_game`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ game: gameRecord, moves: moveRecords })
      }).catch(() => {});
    }
  }

  getGamesByUser(username) {
    return this.store.games
      .filter(g => g.username === username)
      .sort((a, b) => b.timestamp - a.timestamp);
  }

  getMovesByGame(gameId) {
    return this.store.moves
      .filter(m => m.gameId === gameId)
      .sort((a, b) => a.ply - b.ply);
  }

  async clearUserHistory(username) {
    const ids = new Set(this.getGamesByUser(username).map(g => g.id));
    this.store.games = this.store.games.filter(g => g.username !== username);
    this.store.moves = this.store.moves.filter(m => !ids.has(m.gameId));
    const u = this.getUser(username);
    u.stats = JSON.parse(JSON.stringify(DEFAULT_STATS));
    await this.putRecord('users', u);
    this.saveLocalBackup();
  }
}

/* ----- Instancia global y sesión actual ----- */
const dbClient = new HybridDatabase();
let currentUser = localStorage.getItem(SESSION_KEY) || 'jugador_demo';