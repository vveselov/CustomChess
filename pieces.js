(function () {
  // Each piece uses a 48 × 48 drawing area and the same base at y = 42.
  const artwork = [
    {
      silhouette: 'M12 42v-4c0-3 3-5 6-6l2-6a6 6 0 1 1 8 0l2 6c3 1 6 3 6 6v4Z',
      detail: 'M18 33h12 M12 38h24'
    },
    {
      silhouette: 'M10 42v-5c0-6 4-10 10-15l-7 2-5-4 9-10 5-2V4l6 5 4-3 2 6c4 5 4 13 4 21v9Z',
      detail: 'M10 38h28 M30 13c4 6 4 13 4 20 M14 19l1 .5',
      eye: [20,14]
    },
    {
      silhouette: 'M9 42v-4c0-3 4-5 9-6l2-4c-4-1-6-4-6-8 0-5 5-10 10-13 5 3 10 8 10 13 0 4-2 7-6 8l2 4c5 1 9 3 9 6v4Z',
      detail: 'M9 38h30 M18 33h12 M20 27h8 M25 20l5-6'
    },
    {
      silhouette: 'M9 42v-5l4-4 2-15-4-4V8h7v4h3V8h6v4h3V8h7v6l-4 4 2 15 4 4v5Z',
      detail: 'M11 14h26 M15 19h18 M13 33h22 M9 38h30'
    },
    {
      silhouette: 'M9 42v-5l4-4 2-5-5-14a2.5 2.5 0 1 1 4-2l6 9 2-13a2.5 2.5 0 1 1 4 0l2 13 6-9a2.5 2.5 0 1 1 4 2l-5 14 2 5 4 4v5Z',
      detail: 'M15 28c6-2 12-2 18 0 M13 34h22 M9 38h30'
    },
    {
      silhouette: 'M9 42v-5l4-4 3-7c-4-1-7-4-7-8 0-4 3-6 7-6 3 0 5 1 6 3V9h-4V6h4V3h4v3h4v3h-4v6c1-2 3-3 6-3 4 0 7 2 7 6 0 4-3 7-7 8l3 7 4 4v5Z',
      detail: 'M24 17v9 M16 27h16 M13 34h22 M9 38h30'
    }
  ].map(({silhouette,detail,eye}) => ({silhouette:new Path2D(silhouette),detail:new Path2D(detail),eye}));

  const colors = {
    white: {fill:'#fff2d7', edge:'#342d23', detail:'#6e5d46'},
    black: {fill:'#282c25', edge:'#181b16', detail:'#a7a48c'}
  };

  const resolution = 192;
  const sprites = new Map();

  function sprite(piece) {
    const cached = sprites.get(piece);
    if (cached) return cached;

    const {silhouette,detail,eye} = artwork[Math.abs(piece)-1];
    const palette = colors[piece > 0 ? 'white' : 'black'];
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = resolution;
    const ctx = canvas.getContext('2d');
    ctx.scale(resolution/48,resolution/48);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.fillStyle = palette.fill;
    ctx.strokeStyle = palette.edge;
    ctx.lineWidth = 1.65;
    ctx.fill(silhouette);
    ctx.stroke(silhouette);
    ctx.strokeStyle = palette.detail;
    ctx.lineWidth = 1.2;
    ctx.stroke(detail);
    if (eye) {
      ctx.beginPath();
      ctx.arc(eye[0],eye[1],1,0,2*Math.PI);
      ctx.fillStyle = palette.detail;
      ctx.fill();
    }
    const result = {canvas,source:canvas.toDataURL('image/png')};
    sprites.set(piece,result);
    return result;
  }

  function draw(ctx,piece,x,y,size) {
    ctx.drawImage(sprite(piece).canvas,x,y,size,size);
  }

  function image(piece) {
    const img = document.createElement('img');
    img.className = 'piece';
    img.width = img.height = resolution;
    img.alt = '';
    img.draggable = false;
    img.src = sprite(piece).source;
    return img;
  }

  window.ChessPieces = {draw,image};
})();
