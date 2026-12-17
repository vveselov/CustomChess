(function () {
  const size = 48;
  const glyphs = ['','♟','♞','♝','♜','♛','♚'];
  const outlines = ['','♙','♘','♗','♖','♕','♔'];
  const profileWidth = 12, profileHeight = 14;
  const surface = document.createElement('canvas');
  surface.width = surface.height = size;
  const ctx = surface.getContext('2d',{willReadFrequently:true});

  function median(values) {
    const sorted = values.sort((a,b) => a-b);
    return sorted[sorted.length >> 1];
  }

  function isRed(r,g,b) {
    return r > g+45 && r > b+35 && g < 135;
  }

  function shape(data) {
    const border = [[],[],[]];
    for (let y = 3; y < size-3; y++) for (let x = 3; x < size-3; x++) {
      if ((x < 7 || x >= size-7) && (y < 7 || y >= size-7)) {
        const offset = (y*size+x)*4;
        for (let c = 0; c < 3; c++) border[c].push(data[offset+c]);
      }
    }
    const background = border.map(median);
    const mask = new Uint8Array(size*size);
    let left = size, right = 0, top = size, bottom = 0, count = 0;
    let light = 0, dark = 0;
    for (let y = 3; y < size-3; y++) for (let x = 3; x < size-3; x++) {
      const i = y*size+x, o = i*4;
      if (isRed(data[o],data[o+1],data[o+2])) continue;
      const distance = Math.hypot(data[o]-background[0],data[o+1]-background[1],data[o+2]-background[2]);
      if (distance < 46) continue;
      mask[i] = 1;
      left = Math.min(left,x); right = Math.max(right,x);
      top = Math.min(top,y); bottom = Math.max(bottom,y);
      count++;
      const brightness = (data[o]+data[o+1]+data[o+2])/3;
      if (brightness > 175) light++;
      if (brightness < 100) dark++;
    }
    const width = right-left+1, height = bottom-top+1;
    if (count < 48 || width < 8 || height < 11) return null;
    const normalized = new Float32Array(20*24);
    // Average a few samples per bin to reduce sensitivity to antialiasing.
    for (let y = 0; y < 24; y++) for (let x = 0; x < 20; x++) {
      for (const dy of [.25,.75]) for (const dx of [.25,.75]) {
        normalized[y*20+x] += .25 * mask[(top+Math.floor((y+dy)*height/24))*size + left+Math.floor((x+dx)*width/20)];
      }
    }
    return { normalized, ratio: width/height, color: (light-dark)/count, count };
  }

  function contour(data) {
    const gray = new Float32Array(size*size);
    const corners = [];
    const margin = 3;
    for (let y = margin; y < size-margin; y++) for (let x = margin; x < size-margin; x++) {
      const i = y*size+x, o = i*4;
      if (isRed(data[o],data[o+1],data[o+2])) { gray[i] = NaN; continue; }
      const light = .2126*data[o] + .7152*data[o+1] + .0722*data[o+2];
      gray[i] = light;
      if ((x < 8 || x >= size-8) && (y < 8 || y >= size-8)) corners.push(light);
    }
    const background = median(corners);
    const ink = new Uint8Array(size*size);
    const bright = Math.max(212,background+23);
    const dark = Math.min(115,background-31);
    for (let y = margin; y < size-margin; y++) for (let x = margin; x < size-margin; x++) {
      const i = y*size+x;
      if (gray[i] <= dark || (gray[i] >= bright && Math.abs(x-size/2) < 20)) ink[i] = 1;
    }

    // Close one-pixel gaps in the outlines before filling the enclosed areas.
    const closed = ink.slice();
    for (let y = margin; y < size-margin; y++) for (let x = margin; x < size-margin; x++) {
      const i = y*size+x;
      if ((ink[i-1] && ink[i+1]) || (ink[i-size] && ink[i+size])) closed[i] = 1;
    }

    const visited = new Uint8Array(size*size);
    const neighbors = [-1,1,-size,size];
    const components = [];
    for (let i = 0; i < closed.length; i++) {
      if (!closed[i] || visited[i]) continue;
      const component = [i];
      visited[i] = 1;
      for (let n = 0; n < component.length; n++) {
        for (const offset of neighbors) {
          const next = component[n]+offset;
          if (!closed[next] || visited[next]) continue;
          visited[next] = 1;
          component.push(next);
        }
      }
      components.push(component);
    }
    components.sort((a,b) => b.length-a.length);
    if (!components.length || components[0].length < 34) return null;
    const mask = new Uint8Array(size*size);
    let left = size, right = 0, top = size, bottom = 0;
    const main = components[0];
    const center = main.reduce((sum,i) => sum+i%size,0)/main.length;
    for (const component of components) {
      if (component.length < 5 || !component.some(i => Math.abs(i%size-center) < 12)) continue;
      for (const i of component) {
        mask[i] = 1;
        left = Math.min(left,i%size); right = Math.max(right,i%size);
        top = Math.min(top,Math.floor(i/size)); bottom = Math.max(bottom,Math.floor(i/size));
      }
    }
    const width = right-left+1, height = bottom-top+1;
    if (width < 10 || height < 15) return null;
    const outside = [0];
    mask[0] = 2;
    for (let n = 0; n < outside.length; n++) {
      for (const offset of neighbors) {
        const next = outside[n]+offset;
        if (mask[next] !== 0) continue;
        mask[next] = 2;
        outside.push(next);
      }
    }
    const whiteLevel = Math.max(207,background+15);
    const baseTop = top+height*.64;
    let fill = 0, whiteFill = 0, baseFill = 0, whiteBase = 0;
    for (let y = top; y <= bottom; y++) for (let x = left; x <= right; x++) {
      const i = y*size+x;
      if (mask[i] === 2) continue;
      fill++;
      if (gray[i] >= whiteLevel) whiteFill++;
      if (y >= baseTop) {
        baseFill++;
        if (gray[i] >= whiteLevel) whiteBase++;
      }
    }
    const rows = new Uint16Array(profileHeight);
    for (let y = 0; y < profileHeight; y++) for (let x = 0; x < profileWidth; x++) {
      let count = 0;
      for (const dy of [.2,.5,.8]) for (const dx of [.2,.5,.8]) {
        const i = (top+Math.floor((y+dy)*height/profileHeight))*size + left+Math.floor((x+dx)*width/profileWidth);
        if (mask[i] !== 2) count++;
      }
      if (count >= 5) rows[y] |= 1 << x;
    }
    return {rows, ratio:width/height, white:whiteFill/fill, whiteBase:baseFill ? whiteBase/baseFill : 0};
  }

  // Coarse contours for the outlined set. Figure color is measured separately
  // because its white and black pieces share the same outer shape.
  const outlinedProfiles = [
    {type:1, ratio:.77, colorSplit:.26, rows:'0f00f00f01f81f81f81f81f83fc7fe7fefffffffff'},
    {type:2, ratio:1,   colorSplit:.17, rows:'0280780781fc1fc7fe7feffffdffefff4ff0ff8ff8'},
    {type:3, ratio:1,   colorSplit:.17, rows:'0600600600f01f81f81f81f81f01f81f80f07fefff'},
    {type:4, ratio:.91, colorSplit:.22, rows:'6667fe7fe3fc3fc3fc3fc3fc3fc3fc7fe7feffffff'},
    {type:5, ratio:1.08,colorSplit:.145, rows:'16834890b94b54a5fe7fe7fe7fc3fc3f83fc3fc3f8'},
    {type:6, ratio:1,   colorSplit:.26, rows:'0000400400607fefffffffff7fe3fc3fc3fc3fc0f0'}
  ].map(p => ({...p,rows:p.rows.match(/.{3}/g).map(row => parseInt(row,16))}));

  function bits(n) {
    let count = 0;
    while (n) {
      n &= n-1;
      count++;
    }
    return count;
  }

  function matchContour(feature) {
    if (!feature) return null;
    const [first,second] = outlinedProfiles.map(profile => {
      let diff = 0, union = 0;
      for (let y = 0; y < profileHeight; y++) {
        diff += bits(feature.rows[y] ^ profile.rows[y]);
        union += bits(feature.rows[y] | profile.rows[y]);
      }
      const distance = diff/union + .35*Math.abs(Math.log(feature.ratio/profile.ratio));
      return {profile,distance};
    }).sort((a,b) => a.distance-b.distance);

    const {profile,distance} = first;
    // The gaps between the queen's crown points expose the background.
    const light = profile.type === 5 ? .65*feature.white+.35*feature.whiteBase : feature.white;
    const color = light-profile.colorSplit;
    const gap = second.distance-distance;
    return {
      piece:(color > 0 ? 1 : -1)*profile.type,
      strong:distance < .23 && gap > .055,
      uncertain:distance > .32 || gap < .045 || Math.abs(color) < .035
    };
  }

  let templates;
  function buildTemplates() {
    templates = [];
    const boardStyle = getComputedStyle(document.documentElement);
    for (const squareColor of ['--light','--dark']) {
      const background = boardStyle.getPropertyValue(squareColor).trim();
      for (const side of [1,-1]) for (let type = 1; type <= 6; type++) {
        ctx.fillStyle = background;
        ctx.fillRect(0,0,size,size);
        ChessPieces.draw(ctx,side*type,2,2,size-4);
        const features = shape(ctx.getImageData(0,0,size,size).data);
        if (features) templates.push({...features,piece:side*type});
      }
    }
    for (const font of ['Segoe UI Symbol','DejaVu Sans','Arial Unicode MS','Noto Sans Symbols 2']) {
      for (let type = 1; type <= 6; type++) for (const variant of [glyphs, outlines]) {
        for (const side of [1,-1]) {
          if (side === -1 && variant === outlines) continue;
          ctx.fillStyle = '#a69577';
          ctx.fillRect(0,0,size,size);
          ctx.font = '41px "'+font+'", "Segoe UI Symbol", serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          if (side === 1 && variant === glyphs) {
            ctx.strokeStyle = '#2d291f';
            ctx.lineWidth = 1.4;
            ctx.strokeText(variant[type],24,24);
          }
          ctx.fillStyle = side === 1 && variant === glyphs ? '#fff7e0' : '#252a22';
          ctx.fillText(variant[type],24,24);
          const features = shape(ctx.getImageData(0,0,size,size).data);
          if (features) templates.push({ ...features, piece: side*type, outlined: variant === outlines });
        }
      }
    }
  }

  function classify(features) {
    const byPiece = new Map();
    for (const t of templates) {
      let overlap = 0, union = 0;
      for (let i = 0; i < features.normalized.length; i++) {
        overlap += Math.min(features.normalized[i],t.normalized[i]);
        union += Math.max(features.normalized[i],t.normalized[i]);
      }
      const colorPenalty = t.outlined
        ? .13 + Math.max(0,features.color)*.25
        : Math.max(0,-Math.sign(t.piece)*features.color)*.65;
      const distance = 1-overlap/union + .31*Math.abs(Math.log(features.ratio/t.ratio)) + colorPenalty;
      byPiece.set(t.piece,Math.min(distance,byPiece.get(t.piece) ?? Infinity));
    }
    const [first,second] = [...byPiece].sort((a,b) => a[1]-b[1]);
    return first && {piece:first[0], uncertain:first[1] > .36 || !second || second[1]-first[1] < .035};
  }

  function blackAtBottom(board) {
    let balance = 0, weight = 0, white = 0, black = 0;
    for (let i = 0; i < 64; i++) {
      const piece = board[i];
      if (!piece) continue;
      const type = Math.abs(piece);
      const value = type === 1 ? 3 : type === 6 ? 2 : 1;
      balance += value*Math.sign(piece)*(3.5-(i>>3));
      weight += value;
      if (piece > 0) white++;
      else black++;
    }
    // Only infer a reversed view when the two colors occupy clearly separated ranks.
    return white >= 2 && black >= 2 && balance > weight;
  }

  function recognize(image,box,flipped) {
    if (!templates) buildTemplates();
    const w = box.w/8, h = box.h/8;
    const cells = [];
    for (let i = 0; i < 64; i++) {
      ctx.clearRect(0,0,size,size);
      ctx.drawImage(image,box.x+i%8*w,box.y+(i>>3)*h,w,h,0,0,size,size);
      const pixels = ctx.getImageData(0,0,size,size).data;
      cells.push({outline:matchContour(contour(pixels)), glyph:shape(pixels)});
    }
    const outlined = cells.flatMap(cell => cell.outline ? [cell.outline] : []);
    const strong = outlined.filter(match => match.strong);
    const types = new Set(strong.map(match => Math.abs(match.piece)));
    // Sparse endgames can have just two piece types. Require both kings
    // and unanimous strong matches before relaxing the diversity check.
    const endgame = strong.length === outlined.length &&
      [6,-6].every(king => strong.filter(match => match.piece === king).length === 1);
    const useOutlines = endgame || (types.size >= 3 && strong.length >= outlined.length*.65);
    const board = Array(64).fill(0), uncertain = [];
    cells.forEach(({outline,glyph},i) => {
      const match = useOutlines ? outline : glyph && classify(glyph);
      if (!match) return;
      board[i] = match.piece;
      if (match.uncertain) uncertain.push(i);
    });
    const reversed = flipped ?? blackAtBottom(board);
    if (reversed) return {board:board.reverse(),uncertain:uncertain.map(i => 63-i),flipped:true};
    return {board,uncertain,flipped:false};
  }

  function initialBox(image) {
    const {width,height} = image;
    const side = Math.min(width,height);
    const box = {x:(width-side)/2,y:(height-side)/2,w:side,h:side};

    // Locate the seven internal grid lines on each axis. Long, repeated
    // edges distinguish the board from labels and individual pieces.
    const n = 384;
    const sample = document.createElement('canvas');
    sample.width = sample.height = n;
    const context = sample.getContext('2d');
    context.drawImage(image,box.x,box.y,side,side,0,0,n,n);
    const pixels = context.getImageData(0,0,n,n).data;
    function grid(stride,cross) {
      const edges = new Float32Array(n);
      for (let i = 1; i < n; i++) {
        for (let j = 0; j < n; j++) {
          const k = 4*(i*stride+j*cross)+1;
          edges[i] += Math.min(80,Math.abs(pixels[k]-pixels[k-4*stride]))/n;
        }
      }
      let best = 0, result;
      for (let length = n; length >= .75*n; length--) {
        for (let start = 0; start <= n-length; start++) {
          let score = 0, hits = 0;
          for (let line = 1; line <= 7; line++) {
            const point = start+line*length/8;
            const i = Math.floor(point);
            const edge = edges[i]+(point-i)*(edges[i+1]-edges[i]);
            score += edge;
            if (edge > 12) hits++;
          }
          if (hits >= 6 && score > best) {
            best = score;
            result = {start,length};
          }
        }
      }
      return result;
    }
    const x = grid(1,n), y = grid(n,1);
    if (!x || !y || Math.abs(x.length-y.length) > 4) return box;
    const scale = side/n;
    return {x:box.x+x.start*scale,y:box.y+y.start*scale,w:x.length*scale,h:y.length*scale};
  }

  window.ChessVision = {recognize,initialBox};
})();
