const $ = id => document.getElementById(id);
const board = $('board');
const setup = $('setup');
const promotion = $('promotion');
const share = $('share');
const tutorial = $('tutorial');
const tutorialVideo = $('tutorial-video');
const emptyPosition = '8/8/8/8/8/8/8/8 w - - 0 1';
const languageKey = 'customchess.language';
const positionHash = '#fen=';
let language = 'en';
let position = Chess.parse(), selected = -1, flipped = false, history = [];
let generation = 0, aiTimer, moves = [], result = '', promotionMoves = [];
let draft, tool = 6, uncertain = new Set(), sourceImage = null, crop, corner;
let sourceOrientation, sourceTurnEdited;

function localText(key) {
  return translations[language][key] ?? key;
}

function setLocalizedText(id,key = '') {
  const element = $(id);
  element.dataset.i18n = key;
  element.textContent = localText(key);
}

function pieceName(piece) {
  return piece ? translations[language].pieces[piece > 0 ? 'white' : 'black'][Math.abs(piece)-1] : localText('empty');
}

function labelSquare(button,square,p,editing) {
  const warning = editing && uncertain.has(square) ? ', ' + localText('verifyPiece') : '';
  button.setAttribute('aria-label',Chess.name(square) + ', ' + pieceName(p.b[square]) + warning);
}

function labelPieceButton(button) {
  const label = pieceName(Number(button.dataset.labeledPiece));
  button.setAttribute('aria-label',label);
  button.title = label;
}

function applyLanguage(value) {
  language = value === 'ru' ? 'ru' : 'en';
  document.documentElement.lang = language;
  $('language').value = language;
  for (const element of document.querySelectorAll('[data-i18n]')) {
    element.textContent = localText(element.dataset.i18n);
  }
  for (const element of document.querySelectorAll('[data-i18n-label]')) {
    element.setAttribute('aria-label',localText(element.dataset.i18nLabel));
  }
  for (const element of document.querySelectorAll('[data-i18n-title]')) {
    element.title = localText(element.dataset.i18nTitle);
  }
  for (const button of document.querySelectorAll('[data-labeled-piece]')) labelPieceButton(button);
  for (const button of board.children) labelSquare(button,Number(button.dataset.square),position,false);
  for (const button of $('setup-board').children) labelSquare(button,Number(button.dataset.square),draft,true);
  renderStatus();
}

function renderBoard(container, p, reverse, onSquare, editing = false) {
  const focused = document.activeElement?.dataset.square;
  const keepFocus = container.contains(document.activeElement);
  const last = editing ? null : history.at(-1)?.move;
  const targets = new Set(editing ? [] : moves.filter(m => m.from === selected).map(m => m.to));
  const inCheck = editing ? -1 : Chess.check(p) ? p.b.indexOf(p.side*6) : -1;
  const fragment = document.createDocumentFragment();
  for (let i = 0; i < 64; i++) {
    const square = reverse ? 63-i : i;
    const value = p.b[square];
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.square = square;
    button.className = 'square';
    for (const [condition, className] of [
      [(i%8+(i>>3))%2,'dark'],[value,'occupied'],[targets.has(square),'target'],
      [!editing && square === selected,'selected'],[last && (last.from === square || last.to === square),'last'],
      [square === inCheck,'in-check'],[editing && uncertain.has(square),'uncertain']
    ]) if (condition) button.classList.add(className);
    labelSquare(button,square,p,editing);
    button.tabIndex = square === Number(focused) || (!keepFocus && i === 0) ? 0 : -1;
    if (value) button.append(ChessPieces.image(value));
    for (const [condition, type, letter] of [[i >= 56,'file',0],[i%8 === 0,'rank',1]]) {
      if (!condition) continue;
      const span = document.createElement('span');
      span.className = 'coord ' + type;
      span.textContent = Chess.name(square)[letter];
      span.setAttribute('aria-hidden','true');
      button.append(span);
    }
    button.addEventListener('click', () => onSquare(square));
    if (editing) button.addEventListener('contextmenu', event => {
      event.preventDefault();
      placePiece(square,0);
    });
    button.addEventListener('keydown', event => {
      if (editing && ['Backspace','Delete'].includes(event.key)) {
        event.preventDefault();
        placePiece(square,0);
        return;
      }
      const shifts = {ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]};
      if (!shifts[event.key]) return;
      event.preventDefault();
      const [dx,dy] = shifts[event.key], x = i%8+dx, y = (i>>3)+dy;
      if (x < 0 || x > 7 || y < 0 || y > 7) return;
      const next = container.children[y*8+x];
      button.tabIndex = -1;
      next.tabIndex = 0;
      next.focus();
    });
    fragment.append(button);
  }
  container.replaceChildren(fragment);
  if (keepFocus) container.querySelector('[data-square="'+focused+'"]')?.focus({preventScroll:true});
}

function computerTurn() {
  const mode = $('mode').value;
  return (mode === 'white' && position.side === -1) || (mode === 'black' && position.side === 1);
}

function runComputer() {
  clearTimeout(aiTimer);
  const token = ++generation;
  if (!computerTurn() || result || setup.open) return;
  aiTimer = setTimeout(() => {
    if (token !== generation || setup.open) return;
    const reply = Chess.bestMove(position,350,history.map(entry => entry.key));
    if (reply) commit(reply);
  },100);
}

function renderStatus() {
  let status;
  if (result === 'mate') {
    status = localText(position.side === 1 ? 'blackWins' : 'whiteWins');
  } else if (result || computerTurn()) {
    status = localText(result || 'thinking');
  } else {
    status = localText(position.side === 1 ? 'whiteToMove' : 'blackToMove');
    if (Chess.check(position)) status += ' · ' + localText('inCheck');
  }
  if ($('status').textContent !== status) $('status').textContent = status;
}

function refresh() {
  moves = Chess.legal(position);
  result = Chess.status(position,moves,history.map(entry => entry.key));
  renderStatus();
  $('undo').disabled = !history.length;
  $('copy-moves').disabled = !history.length;
  setLocalizedText('moves-status');
  renderBoard(board,position,flipped,chooseSquare);
  const list = $('moves');
  list.replaceChildren();
  let row;
  for (const entry of history) {
    if (entry.position.side === 1 || !row) {
      row = document.createElement('li');
      row.value = entry.position.full;
      list.append(row);
      if (entry.position.side === -1) row.append('… ');
    }
    const span = document.createElement('span');
    span.textContent = entry.label;
    row.append(span);
  }
  $('no-moves').hidden = Boolean(history.length);
  list.scrollTop = list.scrollHeight;
}

function moveText() {
  return history.map(({position,label},i) => {
    if (position.side === 1) return position.full + '. ' + label;
    return i === 0 ? position.full + '... ' + label : label;
  }).join(' ');
}

$('copy-moves').addEventListener('click', async () => {
  const text = moveText();
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    window.prompt(localText('copyMoves'),text);
    return;
  }
  if (text === moveText()) setLocalizedText('moves-status','movesCopied');
});

function commit(move) {
  history.push({position, move, key:Chess.key(position,moves), label:Chess.notation(position,move,moves)});
  position = Chess.play(position,move);
  selected = -1;
  refresh();
  runComputer();
}

function chooseSquare(square) {
  if (result || computerTurn()) return;
  const choices = moves.filter(m => m.from === selected && m.to === square);
  if (choices.length > 1) {
    promotionMoves = choices;
    const options = $('promotion-options');
    options.replaceChildren(...choices.map(m => {
      const button = document.createElement('button');
      button.type = 'button';
      const piece = position.side*m.promotion;
      button.append(ChessPieces.image(piece));
      button.dataset.labeledPiece = piece;
      labelPieceButton(button);
      button.addEventListener('click', () => {
        if (!promotionMoves.includes(m)) return;
        promotion.close();
        commit(m);
      });
      return button;
    }));
    promotion.showModal();
    return;
  }
  if (choices.length) { commit(choices[0]); return; }
  selected = selected !== square && position.b[square]*position.side > 0 ? square : -1;
  refresh();
}

function start(p, titleKey) {
  position = p;
  history = [];
  selected = -1;
  $('link-error').hidden = true;
  if (titleKey !== 'shared' && location.hash.startsWith(positionHash)) {
    window.history.replaceState(null,'',location.pathname+location.search);
  }
  setLocalizedText('board-title',titleKey);
  if ($('mode').value !== 'solo') flipped = $('mode').value === 'black';
  refresh();
  runComputer();
}

$('flip').addEventListener('click', () => { flipped = !flipped; refresh(); });
$('reset').addEventListener('click', () => start(Chess.parse(),'newGame'));
$('mode').addEventListener('change', () => {
  if ($('mode').value !== 'solo') flipped = $('mode').value === 'black';
  selected = -1;
  refresh();
  runComputer();
});
$('undo').addEventListener('click', () => {
  if (!history.length) return;
  position = history.pop().position;
  if (computerTurn() && history.length) position = history.pop().position;
  selected = -1;
  refresh();
  runComputer();
});

function placePiece(square,piece) {
  if (draft.b[square] !== piece) {
    draft.b[square] = piece;
    draft.rights = '';
    draft.ep = -1;
    draft.half = 0;
  }
  uncertain.delete(square);
  setLocalizedText('setup-error');
  renderSetup();
}

function renderSetup() {
  renderBoard($('setup-board'),draft,false,square => placePiece(square,tool),true);
  $('turn').value = draft.side === 1 ? 'w' : 'b';
  $('fen').value = Chess.fen(draft);
}

function selectPiece(value) {
  tool = value;
  for (const button of $('palette').querySelectorAll('button')) {
    button.setAttribute('aria-pressed',Number(button.dataset.piece) === tool);
  }
}

for (const side of [1,-1]) {
  for (const type of [6,5,4,3,2,1]) {
    const value = side*type;
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.piece = value;
    button.append(ChessPieces.image(value));
    button.dataset.labeledPiece = value;
    button.addEventListener('click', () => selectPiece(value));
    $(side > 0 ? 'white-pieces' : 'black-pieces').append(button);
  }
}
$('erase').dataset.piece = 0;
$('erase').addEventListener('click', () => selectPiece(0));

function openSetup(image) {
  clearTimeout(aiTimer);
  generation++;
  sourceImage = image;
  corner = null;
  sourceOrientation = undefined;
  sourceTurnEdited = false;
  setLocalizedText('setup-title',image ? 'reviewImport' : 'manualTitle');
  $('source').hidden = !image;
  $('copy-current').hidden = Boolean(image);
  $('source-flip').checked = false;
  setLocalizedText('setup-error');
  setLocalizedText('scan-status','placePiece');
  uncertain.clear();
  selectPiece(6);
  draft = Chess.parse(emptyPosition);
  renderSetup();
  if (!setup.open) setup.showModal();
  if (image) {
    crop = ChessVision.initialBox(image);
    drawPreview();
    scan();
  }
}

function drawPreview() {
  const canvas = $('preview');
  const scale = Math.min(1,570/sourceImage.width,380/sourceImage.height);
  canvas.width = Math.max(1,Math.round(sourceImage.width*scale));
  canvas.height = Math.max(1,Math.round(sourceImage.height*scale));
  const x = canvas.width/sourceImage.width, y = canvas.height/sourceImage.height;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(sourceImage,0,0,canvas.width,canvas.height);
  ctx.strokeStyle = '#ffbd48';
  ctx.lineWidth = 2;
  ctx.strokeRect(crop.x*x,crop.y*y,crop.w*x,crop.h*y);
  ctx.beginPath();
  ctx.lineWidth = .65;
  for (let i = 1; i < 8; i++) {
    ctx.moveTo((crop.x+i*crop.w/8)*x,crop.y*y);
    ctx.lineTo((crop.x+i*crop.w/8)*x,(crop.y+crop.h)*y);
    ctx.moveTo(crop.x*x,(crop.y+i*crop.h/8)*y);
    ctx.lineTo((crop.x+crop.w)*x,(crop.y+i*crop.h/8)*y);
  }
  ctx.stroke();
  if (corner) {
    ctx.fillStyle = '#ffbd48';
    ctx.fillRect(corner.x*x-3,corner.y*y-3,6,6);
  }
}

function scan() {
  const output = ChessVision.recognize(sourceImage,crop,sourceOrientation);
  $('source-flip').checked = output.flipped;
  draft = {...draft,b:output.board,rights:'',ep:-1,half:0,full:1};
  if (!sourceTurnEdited) {
    draft.side = 1;
    if ([6,-6].every(king => draft.b.filter(piece => piece === king).length === 1) &&
        Chess.check(draft,-1) && !Chess.check(draft,1)) draft.side = -1;
  }
  uncertain = new Set(output.uncertain);
  setLocalizedText('setup-error');
  const reviewKey = uncertain.size ? 'reviewUncertain' : 'reviewPosition';
  setLocalizedText('scan-status',output.board.some(Boolean) ? reviewKey : 'noPieces');
  renderSetup();
}

$('preview').addEventListener('click', event => {
  const rect = $('preview').getBoundingClientRect();
  const point = {x:(event.clientX-rect.left)*sourceImage.width/rect.width,
    y:(event.clientY-rect.top)*sourceImage.height/rect.height};
  if (!corner) { corner = point; drawPreview(); return; }
  const w = Math.abs(point.x-corner.x), h = Math.abs(point.y-corner.y);
  if (w >= 32 && h >= 32) {
    crop = {x:Math.min(point.x,corner.x),y:Math.min(point.y,corner.y),w,h};
    scan();
  } else setLocalizedText('setup-error','selectCorners');
  corner = null;
  drawPreview();
});

let imageRequest = 0;
async function loadImage(file) {
  if (!file) return;
  const request = ++imageRequest;
  const url = URL.createObjectURL(file);
  const image = new Image();
  try {
    image.src = url;
    await image.decode();
    if (request === imageRequest) openSetup(image);
  } catch {
    if (request === imageRequest) {
      openSetup(null);
      setLocalizedText('setup-error','invalidImage');
    }
  } finally {
    URL.revokeObjectURL(url);
  }
}

$('image').addEventListener('change', event => {
  loadImage(event.target.files[0]);
  event.target.value = '';
});
$('drop').addEventListener('dragover', event => { event.preventDefault(); $('drop').classList.add('drag'); });
$('drop').addEventListener('dragleave', () => $('drop').classList.remove('drag'));
$('drop').addEventListener('drop', event => {
  event.preventDefault();
  $('drop').classList.remove('drag');
  loadImage(event.dataTransfer.files[0]);
});
$('edit').addEventListener('click', () => openSetup(null));
$('scan').addEventListener('click', scan);
$('source-flip').addEventListener('change', event => {
  sourceOrientation = event.target.checked;
  scan();
});
$('turn').addEventListener('change', event => {
  sourceTurnEdited = true;
  draft.side = event.target.value === 'w' ? 1 : -1;
  if (draft.ep >= 0 && (draft.ep >> 3) !== (draft.side === 1 ? 2 : 5)) draft.ep = -1;
  setLocalizedText('setup-error');
  renderSetup();
});
$('copy-current').addEventListener('click', () => {
  draft = Chess.parse(Chess.fen(position));
  uncertain.clear();
  setLocalizedText('setup-error');
  renderSetup();
});
$('clear').addEventListener('click', () => {
  draft = {...Chess.parse(emptyPosition),side:draft.side};
  uncertain.clear();
  setLocalizedText('setup-error');
  renderSetup();
});
$('apply-fen').addEventListener('click', () => {
  try {
    draft = Chess.parse($('fen').value);
    uncertain.clear();
    setLocalizedText('setup-error');
    renderSetup();
  } catch (error) { setLocalizedText('setup-error',error.code || error.message); }
});

function setupPosition() {
  const next = Chess.parse($('fen').value);
  Chess.validate(next);
  return next;
}

$('setup-form').addEventListener('submit', event => {
  event.preventDefault();
  try {
    const next = setupPosition();
    setup.close();
    start(next,sourceImage ? 'imported' : 'custom');
  } catch (error) { setLocalizedText('setup-error',error.code || error.message); }
});

function sharePosition(p) {
  const base = location.protocol === 'file:' ? document.querySelector('link[rel=canonical]').href : location.href;
  const url = new URL(base);
  url.search = '';
  url.hash = positionHash + encodeURIComponent(Chess.fen(p));
  const field = $('share-url');
  field.value = url.href;
  setLocalizedText('share-status');
  share.showModal();
  field.focus();
  field.select();
}

function loadSharedPosition() {
  $('link-error').hidden = true;
  if (!location.hash.startsWith(positionHash)) return false;
  let next;
  try {
    next = Chess.parse(decodeURIComponent(location.hash.slice(positionHash.length)));
    Chess.validate(next);
  } catch {
    $('link-error').hidden = false;
    setLocalizedText('link-error','invalidLink');
    return false;
  }
  for (const dialog of [tutorial,share,promotion,setup]) if (dialog.open) dialog.close();
  $('mode').value = 'solo';
  start(next,'shared');
  return true;
}

$('share-board').addEventListener('click', () => sharePosition(position));
$('share-setup').addEventListener('click', () => {
  try {
    sharePosition(setupPosition());
    setLocalizedText('setup-error');
  } catch (error) { setLocalizedText('setup-error',error.code || error.message); }
});
$('copy-link').addEventListener('click', async () => {
  const field = $('share-url');
  const url = field.value;
  let message = 'linkCopied';
  try {
    await navigator.clipboard.writeText(url);
  } catch {
    message = 'copyManually';
  }
  if (!share.open || field.value !== url) return;
  if (message === 'copyManually') {
    field.focus();
    field.select();
  }
  setLocalizedText('share-status',message);
});
share.querySelector('.close').addEventListener('click', () => share.close());

function setTutorialLanguage(value) {
  const file = 'media/tutorial-' + value + '.mp4';
  $('tutorial-language').value = value;
  if (tutorialVideo.getAttribute('src') === file) return;
  tutorialVideo.src = file;
  $('tutorial-file').href = file;
  const captions = document.createElement('track');
  captions.kind = 'captions';
  captions.src = 'media/tutorial-' + value + '.vtt';
  captions.srclang = value;
  captions.label = value === 'ru' ? 'Русский' : 'English';
  tutorialVideo.replaceChildren(captions);
}

$('tutorial-open').addEventListener('click', () => {
  setTutorialLanguage(language);
  tutorial.showModal();
});
$('tutorial-language').addEventListener('change', event => setTutorialLanguage(event.target.value));
tutorial.querySelector('.close').addEventListener('click', () => tutorial.close());
tutorial.addEventListener('close', () => tutorialVideo.pause());
window.addEventListener('hashchange',loadSharedPosition);
setup.querySelector('.close').addEventListener('click', () => setup.close());
setup.addEventListener('close', runComputer);
promotion.querySelector('.close').addEventListener('click', () => promotion.close());
promotion.addEventListener('close', () => { promotionMoves = []; });

let savedLanguage;
try { savedLanguage = localStorage.getItem(languageKey); } catch { /* The page may block storage. */ }
applyLanguage(savedLanguage);
$('language').addEventListener('change', event => {
  applyLanguage(event.target.value);
  try { localStorage.setItem(languageKey,language); } catch { /* Keep the current choice for this visit. */ }
});
if (!loadSharedPosition()) refresh();
