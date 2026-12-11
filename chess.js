(function (root) {
  const TYPES = 'pnbrqk';
  const VALUES = [0, 100, 320, 330, 500, 900, 0];
  const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  const KNIGHT = [[1,2],[2,1],[2,-1],[1,-2],[-1,-2],[-2,-1],[-2,1],[-1,2]];
  const DIAGONAL = [[1,1],[1,-1],[-1,1],[-1,-1]];
  const STRAIGHT = [[1,0],[-1,0],[0,1],[0,-1]];
  const AROUND = [...DIAGONAL, ...STRAIGHT];
  const inside = (x,y) => x >= 0 && x < 8 && y >= 0 && y < 8;
  const name = i => i < 0 ? '-' : 'abcdefgh'[i % 8] + (8 - (i >> 3));
  const index = s => s === '-' ? -1 : 'abcdefgh'.indexOf(s[0]) + (8 - Number(s[1])) * 8;
  const inputError = (code,message) => Object.assign(new Error(message),{code});

  function parse(fen = START) {
    const fields = fen.trim().split(/\s+/);
    const [placement, turn, rights = '-', target = '-', half = '0', full = '1'] = fields;
    const rows = placement.split('/');
    if (fields.length > 6 || rows.length !== 8 || !/^[wb]$/.test(turn) || !/^(?:K?Q?k?q?|-)$/.test(rights) ||
        !/^(?:[a-h][36]|-)$/.test(target) || !/^\d+$/.test(half) || !/^[1-9]\d*$/.test(full) ||
        !Number.isSafeInteger(Number(half)) || !Number.isSafeInteger(Number(full))) {
      throw inputError('invalidFen','Invalid FEN.');
    }
    const b = rows.flatMap(row => {
      if (!/^[1-8pnbrqkPNBRQK]+$/.test(row)) throw inputError('invalidRank','Invalid rank in FEN.');
      const expanded = [...row].flatMap(c => /[1-8]/.test(c) ? Array(Number(c)).fill(0) :
        [(c === c.toUpperCase() ? 1 : -1) * (TYPES.indexOf(c.toLowerCase()) + 1)]);
      if (expanded.length !== 8) throw inputError('rankLength','Each rank must contain eight squares.');
      return expanded;
    });
    return { b, side: turn === 'w' ? 1 : -1, rights: rights.replace('-', ''), ep: index(target), half: Number(half), full: Number(full) };
  }

  function fen(p) {
    const rows = [];
    for (let y = 0; y < 8; y++) {
      const row = p.b.slice(y * 8, y * 8 + 8).map(n => n ? (n > 0 ? TYPES[n-1].toUpperCase() : TYPES[-n-1]) : '0');
      rows.push(row.join('').replace(/0+/g, s => s.length));
    }
    return [rows.join('/'), p.side === 1 ? 'w' : 'b', p.rights || '-', name(p.ep), p.half, p.full].join(' ');
  }

  function attacked(b, i, side) {
    const x = i % 8, y = i >> 3;
    for (const dx of [-1,1]) {
      if (inside(x+dx,y+side) && b[i+dx+8*side] === side) return true;
    }
    for (const [dx,dy] of KNIGHT) {
      if (inside(x+dx,y+dy) && b[i+dx+8*dy] === side*2) return true;
    }
    for (const [dx,dy] of AROUND) {
      for (let n = 1; inside(x+dx*n,y+dy*n); n++) {
        const piece = b[i+n*(dx+8*dy)] * side;
        if (!piece) continue;
        if (piece === 5 || (piece === 6 && n === 1) || piece === (dx && dy ? 3 : 4)) return true;
        break;
      }
    }
    return false;
  }

  const check = (p, side = p.side) => attacked(p.b, p.b.indexOf(side*6), -side);

  function validate(p) {
    for (const side of [1,-1]) {
      if (p.b.filter(n => n === side*6).length !== 1) throw inputError('kings','Place exactly one king of each color.');
      if (p.b.filter(n => n === side).length > 8 || p.b.filter(n => n*side > 0).length > 16) throw inputError('tooManyPieces','Too many pieces of one color.');
    }
    if ([...p.b.slice(0,8), ...p.b.slice(56)].some(n => Math.abs(n) === 1)) throw inputError('pawnRank','Pawns cannot occupy the first or eighth rank.');
    if (check(p, -p.side)) throw inputError('wrongTurn','The side that just moved is in check. Verify the position and the side to move.');
    for (const [right, king, rook, side] of [['K',60,63,1],['Q',60,56,1],['k',4,7,-1],['q',4,0,-1]]) {
      if (p.rights.includes(right) && (p.b[king] !== side*6 || p.b[rook] !== side*4)) throw inputError('castling','The castling rights do not match the placement of the kings and rooks.');
    }
    if (p.ep >= 0 && (p.b[p.ep] || p.b[p.ep+8*p.side] !== -p.side || p.b[p.ep-8*p.side] ||
        (p.ep >> 3) !== (p.side === 1 ? 2 : 5))) throw inputError('enPassant','Invalid en passant square.');
  }

  function pseudo(p) {
    const {b, side} = p;
    const moves = [];
    const add = (from,to,extra = {}) => moves.push({from,to,...extra});
    for (let i = 0; i < 64; i++) {
      const type = b[i]*side;
      if (type <= 0) continue;
      const x = i % 8, y = i >> 3;
      if (type === 1) {
        const row = y-side;
        if (!inside(x,row)) continue;
        const pawn = (to, extra) => {
          if (row === 0 || row === 7) for (const promotion of [5,4,3,2]) add(i,to,{promotion});
          else add(i,to,extra);
        };
        if (!b[i-8*side]) {
          pawn(i-8*side);
          if (y === (side === 1 ? 6 : 1) && !b[i-16*side]) add(i,i-16*side,{double:true});
        }
        for (const dx of [-1,1]) {
          if (!inside(x+dx,row)) continue;
          const to = i-8*side+dx;
          if (b[to]*side < 0 && b[to]*side > -6) pawn(to);
          if (to === p.ep && !b[to] && b[to+8*side] === -side) pawn(to,{passant:true});
        }
        continue;
      }
      const directions = type === 2 ? KNIGHT : type === 3 ? DIAGONAL : type === 4 ? STRAIGHT : AROUND;
      for (const [dx,dy] of directions) {
        for (let n = 1; inside(x+dx*n,y+dy*n); n++) {
          const to = i+n*(dx+dy*8);
          if (b[to]*side > 0) break;
          if (b[to]*side !== -6) add(i,to);
          if (b[to] || type === 2 || type === 6) break;
        }
      }
      if (type === 6 && i === (side === 1 ? 60 : 4) && !check(p)) {
        const transits = b.slice();
        transits[i] = 0;
        for (const [right, delta, rook] of [[side === 1 ? 'K' : 'k',1,i+3],[side === 1 ? 'Q' : 'q',-1,i-4]]) {
          if (p.rights.includes(right) && b[rook] === side*4 && !b[i+delta] && !b[i+2*delta] &&
              (delta === 1 || !b[i-3]) && !attacked(transits,i+delta,-side)) add(i,i+2*delta,{rook});
        }
      }
    }
    return moves;
  }

  function play(p, m) {
    const {from,to} = m;
    const b = p.b.slice(), side = p.side, piece = b[from], capture = b[to] || m.passant;
    b[from] = 0;
    b[to] = m.promotion ? side*m.promotion : piece;
    if (m.passant) b[to+8*side] = 0;
    if (m.rook !== undefined) {
      b[(from+to)/2] = b[m.rook];
      b[m.rook] = 0;
    }
    let rights = p.rights;
    if (piece === 6) rights = rights.replace(/[KQ]/g,'');
    if (piece === -6) rights = rights.replace(/[kq]/g,'');
    for (const [square,right] of [[0,'q'],[7,'k'],[56,'Q'],[63,'K']]) {
      if (from === square || to === square) rights = rights.replace(right,'');
    }
    return { b, side: -side, rights, ep: m.double ? (from+to)/2 : -1,
      half: Math.abs(piece) === 1 || capture ? 0 : p.half+1, full: p.full + (side === -1 ? 1 : 0) };
  }

  const legal = p => pseudo(p).filter(m => !check(play(p,m),p.side));
  const key = (p,moves = legal(p)) => fen(moves.some(m => m.passant) ? p : {...p,ep:-1}).split(' ').slice(0,4).join(' ');

  function materialDraw(p) {
    const pieces = p.b.flatMap((n,i) => n && Math.abs(n) !== 6 ? [{type:Math.abs(n), color:(i%8+(i>>3))%2}] : []);
    return !pieces.length || (pieces.length === 1 && [2,3].includes(pieces[0].type)) ||
      pieces.every(n => n.type === 3 && n.color === pieces[0].color);
  }

  function status(p,moves = legal(p),previous = []) {
    if (!moves.length) return check(p) ? 'mate' : 'stalemate';
    if (materialDraw(p)) return 'material';
    if (p.half >= 100) return 'fifty';
    if (previous.filter(k => k === key(p,moves)).length >= 2) return 'repeat';
    return '';
  }

  function notation(p,m,moves = legal(p)) {
    const type = Math.abs(p.b[m.from]);
    const capture = p.b[m.to] || m.passant;
    let label = '';
    if (m.rook !== undefined) label = m.to > m.from ? 'O-O' : 'O-O-O';
    else {
      if (type !== 1) {
        label = TYPES[type-1].toUpperCase();
        const peers = moves.filter(candidate => candidate.from !== m.from && candidate.to === m.to && p.b[candidate.from] === p.b[m.from]);
        if (peers.length) {
          const sameFile = peers.some(candidate => candidate.from % 8 === m.from % 8);
          const sameRank = peers.some(candidate => (candidate.from >> 3) === (m.from >> 3));
          label += sameFile && sameRank ? name(m.from) : name(m.from)[sameFile ? 1 : 0];
        }
      } else if (capture) label = name(m.from)[0];
      label += (capture ? 'x' : '') + name(m.to) + (m.promotion ? '=' + TYPES[m.promotion-1].toUpperCase() : '');
    }
    const next = play(p,m);
    if (check(next)) label += legal(next).length ? '+' : '#';
    return label;
  }

  function bestMove(p, budget = 450, previous = []) {
    const deadline = Date.now()+budget;
    const timeout = Symbol();
    let nodes = 0;
    const occurrences = new Map();
    for (const k of previous) occurrences.set(k,(occurrences.get(k) || 0)+1);
    const order = (p,m) => 10*VALUES[Math.abs(p.b[m.to])] + (m.passant ? 1000 : 0) +
      (m.promotion ? VALUES[m.promotion] : 0) - VALUES[Math.abs(p.b[m.from])];
    function search(p, depth, alpha, beta, ply) {
      if (++nodes % 64 === 0 && Date.now() >= deadline) throw timeout;
      const moves = legal(p);
      if (!moves.length) return check(p) ? -30000+ply : 0;
      if (p.half >= 100 || materialDraw(p)) return 0;
      const k = key(p,moves), seen = occurrences.get(k) || 0;
      if (seen >= 2) return 0;
      if (!depth) return p.side * p.b.reduce((score,n,i) => {
        if (!n) return score;
        const type = Math.abs(n), side = Math.sign(n);
        const center = 7 - Math.abs(i%8-3.5) - Math.abs((i>>3)-3.5);
        const advance = side === 1 ? 6-(i>>3) : (i>>3)-1;
        return score + side*(VALUES[type] + (type === 1 ? advance*9+center : type === 6 ? -center*2 : center*5));
      },0);
      occurrences.set(k,seen+1);
      let best = -Infinity;
      for (const m of moves.sort((a,b) => order(p,b)-order(p,a))) {
        best = Math.max(best,-search(play(p,m),depth-1,-beta,-alpha,ply+1));
        alpha = Math.max(alpha,best);
        if (alpha >= beta) break;
      }
      if (seen) occurrences.set(k,seen);
      else occurrences.delete(k);
      return best;
    }
    const moves = legal(p).sort((a,b) => order(p,b)-order(p,a));
    if (!moves.length) return null;
    let result = moves[0];
    const rootKey = key(p,moves);
    occurrences.set(rootKey,(occurrences.get(rootKey) || 0)+1);
    try {
      for (let depth = 1; depth <= 5; depth++) {
        let candidate = result, score = -Infinity;
        const ordered = [result,...moves.filter(m => m !== result)];
        for (const m of ordered) {
          const value = -search(play(p,m),depth-1,-Infinity,-score,1);
          if (value > score) { score = value; candidate = m; }
        }
        result = candidate;
        if (score > 29000 || Date.now() >= deadline) break;
      }
    } catch (error) {
      if (error !== timeout) throw error;
    }
    return result;
  }

  const api = {START, name, parse, fen, check, validate, legal, play, notation, key, status, bestMove};
  if (typeof module !== 'undefined') module.exports = api;
  else root.Chess = api;
})(globalThis);
