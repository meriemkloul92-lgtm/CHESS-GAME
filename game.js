const $ = id => document.getElementById(id);
const game = new Chess();
const glyph = {p:'♟',n:'♞',b:'♝',r:'♜',q:'♛',k:'♚'};
const value = {p:100,n:320,b:330,r:500,q:900,k:0};
let selected = null, last = null, thinking = false, timer;

const save = (k,v) => { try { localStorage.setItem(k,v); } catch {} };
const load = k => { try { return localStorage.getItem(k); } catch { return null; } };

// --- Machine ---
function evaluate(){ // positive = good for the side to move
  let score = 0;
  game.board().forEach((row,r) => row.forEach((p,c) => {
    if (!p) return;
    let v = value[p.type];
    const center = 7 - Math.abs(3.5-r) - Math.abs(3.5-c);
    if (p.type === 'n' || p.type === 'b') v += center*6;
    if (p.type === 'p') v += center*3 + (p.color === 'w' ? 6-r : r-1)*5;
    score += p.color === game.turn() ? v : -v;
  }));
  return score;
}
const ordered = () => game.moves({verbose:true})
  .sort((a,b) => (value[b.captured]||0) - (value[a.captured]||0));

function search(depth, alpha, beta, deadline){
  if (Date.now() > deadline) throw 'time';
  const moves = ordered();
  if (!moves.length) return game.in_check() ? -100000 - depth : 0;
  if (depth === 0) return evaluate();
  for (const m of moves) {
    game.move(m);
    let score;
    try { score = -search(depth-1, -beta, -alpha, deadline); }
    finally { game.undo(); }
    if (score >= beta) return beta;
    alpha = Math.max(alpha, score);
  }
  return alpha;
}

function bestMove(level){
  const moves = ordered();
  const random = () => moves[Math.floor(Math.random()*moves.length)];
  if (level === 1) return Math.random() < .4 && moves[0].captured ? moves[0] : random();
  const deadline = Date.now() + (level === 2 ? 1500 : 4000);
  let best = random();
  try {
    for (let depth = 1; depth <= level; depth++) { // 2 or 3 plies
      let top = -Infinity, choice;
      for (const m of moves) {
        game.move(m);
        let score;
        try { score = -search(depth-1, -Infinity, -top, deadline); }
        finally { game.undo(); }
        if (score > top) { top = score; choice = m; }
      }
      best = choice;
      moves.splice(moves.indexOf(choice),1); moves.unshift(choice);
    }
  } catch (e) { if (e !== 'time') throw e; }
  return best;
}

// --- Interface ---
const twoPlayers = () => $('mode').value === 'two';
const names = {p:'Pawn',n:'Knight',b:'Bishop',r:'Rook',q:'Queen',k:'King'};
const xy = sq => ['abcdefgh'.indexOf(sq[0]) + .5, 8 - sq[1] + .5];

function showTaken(){
  const taken = {w:[], b:[]};
  game.history({verbose:true}).forEach(m => { if (m.captured) taken[m.color].push(m.captured); });
  for (const [color,id] of [['w','takenBottom'],['b','takenTop']]) {
    const box = $(id), victim = color === 'w' ? 'b' : 'w';
    box.textContent = '';
    taken[color].sort((a,b) => value[b]-value[a]).forEach(t => {
      const s = document.createElement('span');
      s.className = victim; s.textContent = glyph[t] + '\uFE0E';
      box.appendChild(s);
    });
  }
}

function showPath(){
  $('arrow').innerHTML = ''; $('moveText').textContent = '';
  if (!last) return;
  const [x1,y1] = xy(last.from), [x2,y2] = xy(last.to);
  const who = twoPlayers() ? (last.color === 'w' ? 'White' : 'Black') : (last.color === 'w' ? 'You' : 'Machine');
  $('moveText').textContent = who + ': ' + names[last.piece] + ' ' + last.from + ' → ' + last.to +
    (last.captured ? ' (took a ' + names[last.captured] + ')' : '');
  $('arrow').innerHTML = `<defs><marker id="tip" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="3" markerHeight="3" orient="auto"><path d="M0 0L10 5L0 10z" fill="#ff7a00"/></marker></defs>
    <line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#ff7a00" stroke-width=".14" stroke-linecap="round" opacity=".8" marker-end="url(#tip)"/>`;
}

function slide(){
  if (!last) return;
  const cell = $('board').firstChild.offsetWidth, [x1,y1] = xy(last.from), [x2,y2] = xy(last.to);
  const square = $('board').querySelector(`[data-sq="${last.to}"] i`);
  if (square && square.animate) square.animate(
    [{transform:`translate(${(x1-x2)*cell}px,${(y1-y2)*cell}px)`},{transform:'none'}], {duration:600, easing:'ease-in-out'});
}

function warn(){
  const mate = game.in_checkmate();
  if (!mate && !game.in_check() && !game.game_over()) return;
  const loser = game.turn() === 'w' ? 'White' : 'Black';
  $('alertText').textContent = mate
    ? 'Checkmate! ' + (twoPlayers() ? (loser === 'White' ? 'Black' : 'White') + ' wins 🏆' : (loser === 'White' ? 'The machine wins 🤖' : 'You win 🏆'))
    : game.game_over() ? 'Draw 🤝' : '⚠️ Check! ' + loser + ' king is in danger';
  $('alert').style.display = 'grid';
  if (navigator.vibrate) navigator.vibrate(mate ? [200,100,200] : 150);
}
$('ok').onclick = () => $('alert').style.display = 'none';
function status(){
  const side = game.turn() === 'w' ? 'White' : 'Black';
  if (game.in_checkmate()) return 'Checkmate 🏁';
  if (game.game_over()) return 'Draw 🤝';
  if (thinking) return 'The machine is thinking…';
  const turn = twoPlayers() ? side + '’s turn' : 'Your turn (white)';
  return game.in_check() ? '⚠️ Check! ' + turn : turn;
}

function draw(){
  const hints = selected ? game.moves({square:selected,verbose:true}).map(m => m.to) : [];
  $('board').textContent = '';
  game.board().forEach((row,r) => row.forEach((p,c) => {
    const name = 'abcdefgh'[c] + (8-r);
    const b = document.createElement('button');
    b.className = 'sq' + ((r+c)%2 ? ' d' : '') + (p ? ' '+p.color : '');
    b.dataset.sq = name;
    if (p) { const i = document.createElement('i'); i.style.cssText = 'font-style:normal;display:block;position:relative;z-index:1'; i.textContent = glyph[p.type] + '\uFE0E'; b.appendChild(i); }
    b.setAttribute('aria-label', name + (p ? ' ' + p.color + p.type : ''));
    if (name === selected) b.classList.add('sel');
    if (last && (name === last.from || name === last.to)) b.classList.add('last');
    if (hints.includes(name)) b.classList.add('hint');
    if (p && p.type === 'k' && p.color === game.turn() && game.in_check()) b.classList.add('check');
    b.onclick = () => tap(name, p);
    $('board').appendChild(b);
  }));
  $('status').textContent = status();
  showTaken(); showPath();
  save('game', game.pgn());
}

function tap(name, piece){
  if (thinking || (!twoPlayers() && game.turn() !== 'w') || game.game_over()) return;
  if (piece && piece.color === game.turn()) { selected = name; return draw(); }
  if (!selected) return;
  const move = game.move({from:selected, to:name, promotion:'q'}); // pawns become queens
  selected = null;
  if (!move) return draw();
  last = move;
  if (twoPlayers()) { draw(); slide(); warn(); } else reply();
}

function reply(){
  if (game.game_over()) { draw(); slide(); return warn(); }
  thinking = true; draw(); slide();
  timer = setTimeout(() => {
    const m = bestMove(+$('level').value);
    thinking = false;
    last = game.move(m);
    draw(); slide(); warn();
  }, 700);
}

function reset(){ clearTimeout(timer); thinking = false; selected = last = null; $('alert').style.display = 'none'; }
$('new').onclick = () => { reset(); game.reset(); draw(); };
$('undo').onclick = () => {
  reset();
  do { if (!game.undo()) break; } while (!twoPlayers() && game.turn() !== 'w');
  draw();
};
function setTheme(t){ document.documentElement.dataset.theme = t; $('theme').value = t; save('theme',t); }
$('theme').onchange = e => setTheme(e.target.value);
$('level').onchange = e => save('level', e.target.value);

$('mode').onchange = e => { save('mode', e.target.value); reset(); game.reset(); draw(); };
$('mode').value = load('mode') || 'ai';
setTheme(load('theme') || 'man');
$('level').value = load('level') || '1';
if (load('game')) game.load_pgn(load('game'));
if (!twoPlayers() && game.turn() === 'b') reply(); else draw();
