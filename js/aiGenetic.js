/* =========================================================================
   aiGenetic.js — IA ADAPTATIVA (evaluación, minimax, pesos genéticos)
   + FRASES VARIADAS SIN REPETICIÓN
   ========================================================================= */

const PIECE_VALUES = { P: 100, N: 320, B: 330, R: 500, Q: 900, K: 0 };

const PST = {
  P: [[0,0,0,0,0,0,0,0],[50,50,50,50,50,50,50,50],[10,10,20,30,30,20,10,10],[5,5,10,25,25,10,5,5],[0,0,0,20,20,0,0,0],[5,-5,-10,0,0,-10,-5,5],[5,10,10,-20,-20,10,10,5],[0,0,0,0,0,0,0,0]],
  N: [[-50,-40,-30,-30,-30,-30,-40,-50],[-40,-20,0,0,0,0,-20,-40],[-30,0,10,15,15,10,0,-30],[-30,5,15,20,20,15,5,-30],[-30,0,15,20,20,15,0,-30],[-30,5,10,15,15,10,5,-30],[-40,-20,0,5,5,0,-20,-40],[-50,-40,-30,-30,-30,-30,-40,-50]],
  B: [[-20,-10,-10,-10,-10,-10,-10,-20],[-10,0,0,0,0,0,0,-10],[-10,0,5,10,10,5,0,-10],[-10,5,5,10,10,5,5,-10],[-10,0,10,10,10,10,0,-10],[-10,10,10,10,10,10,10,-10],[-10,5,0,0,0,0,5,-10],[-20,-10,-10,-10,-10,-10,-10,-20]],
  R: [[0,0,0,0,0,0,0,0],[5,10,10,10,10,10,10,5],[-5,0,0,0,0,0,0,-5],[-5,0,0,0,0,0,0,-5],[-5,0,0,0,0,0,0,-5],[-5,0,0,0,0,0,0,-5],[-5,0,0,0,0,0,0,-5],[0,0,0,5,5,0,0,0]],
  Q: [[-20,-10,-10,-5,-5,-10,-10,-20],[-10,0,0,0,0,0,0,-10],[-10,0,5,5,5,5,0,-10],[-5,0,5,5,5,5,0,-5],[0,0,5,5,5,5,0,-5],[-10,5,5,5,5,5,0,-10],[-10,0,5,0,0,0,0,-10],[-20,-10,-10,-5,-5,-10,-10,-20]],
  K: [[-30,-40,-40,-50,-50,-40,-40,-30],[-30,-40,-40,-50,-50,-40,-40,-30],[-30,-40,-40,-50,-50,-40,-40,-30],[-30,-40,-40,-50,-50,-40,-40,-30],[-20,-30,-30,-40,-40,-30,-30,-20],[-10,-20,-20,-20,-20,-20,-20,-10],[20,20,0,0,0,0,20,20],[20,30,10,0,0,10,30,20]]
};

function detectPlayerStyle(stats) {
  const m = stats.styleMetrics || { capturesMade: 0, checksGiven: 0, passiveMoves: 0 };
  const p = stats.patterns || {};
  const total = Math.max(1, stats.totalMovesAnalyzed || 1);
  const aggressionRate = (m.capturesMade + m.checksGiven) / total;

  if (p.earlyQueen >= 2 || aggressionRate > 0.34) {
    return { code: 'aggressive', label: 'Ofensivo / Arriesgado', desc: 'Alta tasa de capturas y jaques. La IA refuerza seguridad del rey.' };
  }
  if (p.kingSafety >= 2 || p.undefended >= 3) {
    return { code: 'tactical_vuln', label: 'En Desarrollo Táctico', desc: 'Frecuentes piezas sin defensa. La IA presiona piezas sueltas.' };
  }
  if (m.passiveMoves / total > 0.78 && total >= 12) {
    return { code: 'positional', label: 'Posicional / Cauteloso', desc: 'Juego lento y sólido. La IA prioriza dominio central.' };
  }
  return { code: 'balanced', label: 'Equilibrado', desc: 'Balance entre desarrollo, centro y táctica.' };
}

function computeAdaptedWeights(stats, difficulty) {
  const style = detectPlayerStyle(stats);
  const weights = {
    material: 1.0,
    position: difficulty >= 3 ? 1.25 : 1.0,
    kingSafety: 1.15,
    centerControl: 1.1,
    undefendedPenalty: 1.15
  };
  if (style.code === 'aggressive') { weights.kingSafety = 1.45; weights.undefendedPenalty = 1.35; }
  else if (style.code === 'tactical_vuln') { weights.undefendedPenalty = 1.55; weights.material = 1.12; }
  else if (style.code === 'positional') { weights.centerControl = 1.45; weights.position = 1.35; }
  return weights;
}

function evaluatePosition(engine, weights) {
  let score = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = engine.board[r][c];
      if (!p) continue;
      const sign = p.c === 'w' ? 1 : -1;
      const pstRow = p.c === 'w' ? r : (7 - r);
      score += sign * PIECE_VALUES[p.t] * weights.material;
      score += sign * PST[p.t][pstRow][c] * weights.position;
      if ((r === 3 || r === 4) && (c === 3 || c === 4)) score += sign * 22 * weights.centerControl;
      if (p.t !== 'K') {
        const opp = p.c === 'w' ? 'b' : 'w';
        if (engine.isSquareAttacked(r, c, opp) && !engine.isSquareAttacked(r, c, p.c)) {
          score -= sign * 45 * weights.undefendedPenalty;
        }
      }
    }
  }
  const wK = engine.findKing('w');
  if (wK && wK.r === 7 && (wK.c === 6 || wK.c === 2)) score += 35 * weights.kingSafety;
  const bK = engine.findKing('b');
  if (bK && bK.r === 0 && (bK.c === 6 || bK.c === 2)) score -= 35 * weights.kingSafety;
  return score;
}

function minimax(engine, depth, alpha, beta, maximizingWhite, weights) {
  const over = engine.getGameOverState();
  if (over) {
    if (over.type === 'checkmate') return { score: over.winner === 'w' ? (99999 + depth) : (-99999 - depth), move: null };
    return { score: 0, move: null };
  }
  if (depth === 0) return { score: evaluatePosition(engine, weights), move: null };

  const moves = engine.getLegalMoves(engine.turn);
  moves.sort((a, b) => (b.captured ? PIECE_VALUES[b.captured.t] : 0) - (a.captured ? PIECE_VALUES[a.captured.t] : 0));

  let bestMove = moves[0];
  if (maximizingWhite) {
    let maxEval = -Infinity;
    for (const m of moves) {
      const snap = engine.cloneState();
      engine.applyRawMove(m);
      const res = minimax(engine, depth - 1, alpha, beta, false, weights);
      engine.restoreState(snap);
      if (res.score > maxEval) { maxEval = res.score; bestMove = m; }
      alpha = Math.max(alpha, res.score);
      if (beta <= alpha) break;
    }
    return { score: maxEval, move: bestMove };
  } else {
    let minEval = Infinity;
    for (const m of moves) {
      const snap = engine.cloneState();
      engine.applyRawMove(m);
      const res = minimax(engine, depth - 1, alpha, beta, true, weights);
      engine.restoreState(snap);
      if (res.score < minEval) { minEval = res.score; bestMove = m; }
      beta = Math.min(beta, res.score);
      if (beta <= alpha) break;
    }
    return { score: minEval, move: bestMove };
  }
}

/* ----- Frases del asistente (sin repetición) ----- */
const PHRASE_POOLS = {
  sarcastic: {
    good: [
      "«¡Muy bien! Viste la amenaza antes que tu rival.»",
      "«Milagro en el tablero: hiciste una jugada con sentido.»",
      "«Nada mal... casi parece que sí sabes jugar.»",
      "«Esa sí estuvo decente, no te vayas a confiar.»",
      "«Vaya, hoy sí desayunaste estrategia.»",
      "«Hasta un reloj roto da la hora dos veces al día.»"
    ],
    inaccuracy: [
      "«Mmm... pudiste jugar algo bastante mejor.»",
      "«Jugada tibia: ni ganas ventaja ni asustas a nadie.»",
      "«¿Seguro que esa era la casilla ideal? Yo digo que no.»",
      "«Parece que lanzaste una moneda antes de mover.»",
      "«No es un desastre, pero tampoco es para aplaudir.»"
    ],
    mistake: [
      "«¿Y esa pieza qué te hizo? La acabas de regalar.»",
      "«Estúpido, ¿qué habéis hecho? Le diste ventaja gratis.»",
      "«¿Estás jugando ajedrez o repartiendo regalos?»",
      "«Gran estrategia... si tu objetivo es perder rápido.»",
      "«Tus piezas acaban de pedir asilo político.»"
    ],
    blunder: [
      "«Estúpido, ¿qué habéis hecho? ¡Regalaste media partida!»",
      "«¿Y esa pieza qué te hizo? Ni el rival esperaba ese regalo.»",
      "«¡Tragedia en 8x8! Acabas de tirar la partida.»",
      "«Si querías rendirte había un botón arriba, no hacía falta eso.»",
      "«Eso dolió más que pisar un Lego descalzo.»"
    ]
  },
  friendly: {
    good: [
      "«¡Excelente jugada! Mantienes el control del tablero.»",
      "«¡Muy bien! Gran visión táctica.»",
      "«¡Buen movimiento! Desarrollas con propósito.»"
    ],
    inaccuracy: [
      "«Buen intento, había una casilla un poco más activa.»",
      "«Jugada aceptable, revisa si puedes ganar más espacio.»"
    ],
    mistake: [
      "«¡Cuidado! Esa jugada cede ventaja al oponente.»",
      "«Revisa bien las amenazas antes de soltar la pieza.»"
    ],
    blunder: [
      "«¡Atención! Dejaste una pieza importante expuesta.»",
      "«¡Ups! Ese movimiento compromete tu posición.»"
    ]
  },
  neutral: {
    good: [
      "«Movimiento óptimo: mejora tu evaluación.»",
      "«Buena continuación acorde al plan de la partida.»"
    ],
    inaccuracy: [
      "«Imprecisión leve en la posición.»",
      "«Existen alternativas con mayor dinamismo.»"
    ],
    mistake: [
      "«Error táctico: pérdida de ventaja.»",
      "«Movimiento subóptimo que debilita tu estructura.»"
    ],
    blunder: [
      "«Equivocación grave: pérdida crítica de material.»",
      "«Error decisivo que compromete la partida.»"
    ]
  }
};

const usedPhrasesTracker = {};

function pickNonRepeatingPhrase(tone, category) {
  if (tone === 'off') return '';
  const bank = PHRASE_POOLS[tone]?.[category] || PHRASE_POOLS.neutral[category];
  const key = `${tone}_${category}`;
  if (!usedPhrasesTracker[key]) usedPhrasesTracker[key] = [];
  let available = bank.filter(p => !usedPhrasesTracker[key].includes(p));
  if (available.length === 0) {
    usedPhrasesTracker[key] = [];
    available = [...bank];
  }
  const chosen = available[Math.floor(Math.random() * available.length)];
  usedPhrasesTracker[key].push(chosen);
  return chosen;
}