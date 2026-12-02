/* =========================================================================
   features.js — FUNCIONALIDADES EXTRA
   Dataset táctico, sonidos, aperturas guía, modales, notificaciones,
   historial, replay y exportación CSV
   ========================================================================= */

/* ----- Dataset táctico inicial de entrenamiento y evaluación ----- */
const TACTICAL_DATASET = [
  { id: 'DS-001', apertura: 'Apertura Italiana', secuencia: '1.e4 e5 2.Cf3 Cc6 3.Ac4', categoria: 'Desarrollo Clásico', pesoAptitud: 0.92 },
  { id: 'DS-002', apertura: 'Gambito de Dama', secuencia: '1.d4 d5 2.c4 e6 3.Cc3', categoria: 'Control del Centro', pesoAptitud: 0.95 },
  { id: 'DS-003', apertura: 'Defensa Siciliana', secuencia: '1.e4 c5 2.Cf3 d6 3.d4', categoria: 'Contraataque Asimétrico', pesoAptitud: 0.89 },
  { id: 'DS-004', apertura: 'Ruy López (Española)', secuencia: '1.e4 e5 2.Cf3 Cc6 3.Ab5', categoria: 'Presión Posicional', pesoAptitud: 0.94 },
  { id: 'DS-005', apertura: 'Error de Dama Prematura', secuencia: '1.e4 e5 2.Dh5 Cc6 3.Ac4 g6', categoria: 'Patrón: Dama Prematura', pesoAptitud: 0.35 },
  { id: 'DS-006', apertura: 'Enroque Temprano Seguro', secuencia: '1.e4 e5 2.Cf3 Cc6 3.Ac4 Cf6 4.O-O', categoria: 'Seguridad del Rey', pesoAptitud: 0.96 }
];

/* ----- Sintetizador de sonido Web Audio (madera, captura, jaque, fin) ----- */
class ChessAudio {
  static play(type) {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);

      const now = ctx.currentTime;
      if (type === 'move') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(190, now);
        osc.frequency.exponentialRampToValueAtTime(95, now + 0.08);
        gain.gain.setValueAtTime(0.18, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
        osc.start(now);
        osc.stop(now + 0.09);
      } else if (type === 'capture') {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(260, now);
        osc.frequency.exponentialRampToValueAtTime(70, now + 0.14);
        gain.gain.setValueAtTime(0.22, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
        osc.start(now);
        osc.stop(now + 0.15);
      } else if (type === 'check') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(520, now);
        osc.frequency.setValueAtTime(660, now + 0.09);
        gain.gain.setValueAtTime(0.2, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
        osc.start(now);
        osc.stop(now + 0.24);
      } else if (type === 'gameover') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(330, now);
        osc.frequency.setValueAtTime(440, now + 0.12);
        osc.frequency.setValueAtTime(554, now + 0.24);
        gain.gain.setValueAtTime(0.2, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
        osc.start(now);
        osc.stop(now + 0.45);
      }
    } catch (e) {}
  }
}

/* ----- Aperturas guía (modo práctica) ----- */
const OPENING_GUIDES = {
  italiana: ['e4', 'e5', 'Cf3', 'Cc6', 'Ac4'],
  gambito: ['d4', 'd5', 'c4', 'e6', 'Cc3'],
  siciliana: ['e4', 'c5', 'Cf3', 'd6', 'd4']
};

/* ----- Etiquetas de patrones ----- */
const PATTERN_LABELS = {
  undefended: 'Piezas sin defender',
  centerNeglect: 'Descuido del centro',
  earlyQueen: 'Salida prematura de Dama',
  kingSafety: 'Falta de seguridad del Rey',
  missedTactics: 'Oportunidades tácticas perdidas'
};

/* ----- Modal de mensajes ----- */
function showMessageModal(title, body, buttons = [{ text: 'Aceptar', primary: true }]) {
  return new Promise((resolve) => {
    const backdrop = document.getElementById('msg-modal');
    document.getElementById('msg-modal-title').textContent = title;
    document.getElementById('msg-modal-body').textContent = body;
    const actions = document.getElementById('msg-modal-actions');
    actions.innerHTML = '';
    buttons.forEach((b, idx) => {
      const btn = document.createElement('button');
      btn.textContent = b.text;
      if (b.primary) btn.className = 'btn-primary';
      btn.onclick = () => {
        backdrop.classList.remove('open');
        resolve(idx);
      };
      actions.appendChild(btn);
    });
    backdrop.classList.add('open');
  });
}

/* ----- Notificación: solo etiqueta + insulto o halago ----- */
let toastTimeout = null;

function showToastOnlyPhrase(category, badgeText, phrase) {
  if (!phrase || assistantTone === 'off') return;
  const toast = document.getElementById('ai-toast');
  document.getElementById('toast-badge').textContent = badgeText;
  document.getElementById('toast-message').textContent = phrase;
  toast.className = `ai-toast ${category} visible`;
  if (toastTimeout) clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => {
    toast.classList.remove('visible');
  }, 5000);
}

/* ----- Utilidades ----- */
function formatDuration(sec) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function copyToClipboardFallback(text) {
  const ta = document.createElement('textarea');
  ta.value = text;
  document.body.appendChild(ta);
  ta.select();
  try { document.execCommand('copy'); } catch (e) {}
  document.body.removeChild(ta);
}

/* ----- Pestaña Historial ----- */
function renderHistoryTab() {
  const games = dbClient.getGamesByUser(currentUser);
  const listEl = document.getElementById('history-list');
  document.getElementById('history-count-label').textContent = `${games.length} partida(s)`;
  listEl.innerHTML = '';

  if (games.length === 0) {
    listEl.innerHTML = '<p style="color:#64748b; font-size:0.71rem;">Aún no hay partidas guardadas para este usuario.</p>';
    return;
  }

  games.forEach((g) => {
    const card = document.createElement('div');
    card.className = 'history-card';
    card.innerHTML = `
      <div class="history-card-top">
        <span>${g.result} (${g.playerColor === 'w' ? 'Blancas' : 'Negras'})</span>
        <span>${g.accuracy}%</span>
      </div>
      <div style="color:#475569; font-size:0.67rem;">${g.dateLabel} · ${formatDuration(g.durationSec)}</div>
      <div class="history-actions">
        <button data-replay-id="${g.id}">Ver jugadas</button>
      </div>
    `;
    card.querySelector('[data-replay-id]').addEventListener('click', () => openGameReplay(g.id));
    listEl.appendChild(card);
  });
}

/* ----- Pestaña Dataset ----- */
function renderDatasetTab() {
  const listEl = document.getElementById('dataset-list');
  const userMovesCount = dbClient.store.moves.filter(m => m.username === currentUser).length;

  let html = `
    <div class="dataset-card" style="background:#eff6ff; border-color:#bfdbfe;">
      <strong>Jugadas etiquetadas de ${currentUser}: ${userMovesCount}</strong>
      <span>Incluye notación SAN, clasificación, pérdida en centipeones y patrón táctico.</span>
    </div>
  `;

  TACTICAL_DATASET.forEach(item => {
    html += `
      <div class="dataset-card">
        <strong>${item.id}: ${item.apertura}</strong>
        <div>Secuencia: <code>${item.secuencia}</code></div>
        <div>Categoría: ${item.categoria} · Aptitud: ${item.pesoAptitud}</div>
      </div>
    `;
  });

  listEl.innerHTML = html;
}

function exportDatasetCSV() {
  const userMoves = dbClient.store.moves.filter(m => m.username === currentUser);
  const headers = ['partida_id', 'usuario', 'numero_jugada', 'color', 'notacion_san', 'clasificacion', 'perdida_centipeones', 'patron_detectado'];
  const rows = [headers.join(',')];
  for (const m of userMoves) {
    rows.push([
      m.gameId,
      m.username,
      m.ply,
      m.color,
      `"${m.san}"`,
      `"${m.evalLabel}"`,
      m.cpLoss || 0,
      m.pattern || 'ninguno'
    ].join(','));
  }
  const blob = new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `dataset_ajedrez_${currentUser}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

/* ----- Replay de partidas guardadas ----- */
let currentReplayMoves = [];
let currentReplayIndex = 0;

function updateReplayStepUI() {
  const label = document.getElementById('replay-step-label');
  const movesBox = document.getElementById('replay-moves-container');
  label.textContent = `Jugada ${currentReplayIndex} / ${currentReplayMoves.length}`;

  movesBox.innerHTML = currentReplayMoves.length
    ? currentReplayMoves.map((m, idx) => {
        const activeStyle = (idx + 1 === currentReplayIndex)
          ? 'background:#dbeafe; font-weight:700; padding:2px 4px; border-radius:3px;'
          : 'padding:2px 4px;';
        return `<div style="${activeStyle}"><strong>${m.ply}.</strong> (${m.color === 'w' ? 'Blancas' : 'Negras'}) <strong>${m.san}</strong> — ${m.evalLabel}</div>`;
      }).join('')
    : 'Sin movimientos registrados.';
}

function openGameReplay(gameId) {
  const game = dbClient.getGamesByUser(currentUser).find(g => g.id === gameId);
  if (!game) return;
  currentReplayMoves = dbClient.getMovesByGame(gameId);
  currentReplayIndex = currentReplayMoves.length;

  document.getElementById('replay-title').textContent = `${game.result} (${game.dateLabel})`;
  document.getElementById('replay-meta').textContent =
    `${game.playerColor === 'w' ? 'Blancas' : 'Negras'} · Precisión: ${game.accuracy}% · ${formatDuration(game.durationSec)}`;

  updateReplayStepUI();
  document.getElementById('replay-modal').classList.add('open');
}