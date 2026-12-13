import {CanvasTexture, SRGBColorSpace} from 'three';

// One coffer per ceiling module. Surrounding mouldings repeat seamlessly.
export function cofferedCeiling() {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const map = new CanvasTexture(canvas);
  map.name = 'Romanian ivory and gilt coffered ceiling';
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  paintCoffers(ctx, size);
  return map;
}

function paintCoffers(ctx, size) {
  const fill = (color, x, y, w, h) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };
  const border = (color, inset, width) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.strokeRect(inset, inset, size - 2 * inset, size - 2 * inset);
  };
  fill('#c6a682', 0, 0, size, size);
  fill('#aa7956', 25, 25, 462, 462);
  fill('#e9d7b7', 48, 48, 416, 416);
  const plaster = ctx.createRadialGradient?.(256, 256, 65, 256, 256, 285);
  if (!plaster?.addColorStop) return;
  plaster.addColorStop(0, '#eee0c2');
  plaster.addColorStop(.78, '#dfc9a6');
  plaster.addColorStop(1, '#b99a70');
  fill(plaster, 67, 67, 378, 378);
  for (const [tint, inset, width] of [
    ['#e9cf9e', 5, 3], ['#8c5932', 10, 3], ['#f9e1a5', 13, 3],
    ['#edc47b', 26, 4], ['#694a31', 31, 5], ['#f0dab1', 45, 5],
    ['#925d35', 57, 3], ['#d9ad62', 62, 9], ['#fff0c8', 67, 2],
    ['#bb8c54', 83, 2], ['#f5e4bf', 88, 4], ['#c7a474', 92, 2],
  ]) border(tint, inset, width);

  const ellipse = (x, y, rx, ry, color, angle = 0) => {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, angle, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  };
  for (let side = 0; side < 4; side++) {
    ctx.save();
    ctx.translate(256, 256);
    ctx.rotate(side * Math.PI / 2);
    ctx.translate(-256, -256);
    // Shell moulding with a fine beaded gold edge.
    for (let x = 38; x < 480; x += 18) {
      ellipse(x, 35, 8, 10, '#825532');
      ellipse(x - 1, 34, 7, 8, '#ead4aa');
      ellipse(x - 2, 32, 5, 5, '#fbefcb');
      ellipse(x + 1, 47, 2.5, 2.4, '#f9df9e');
    }
    for (let x = 68; x < 445; x += 10) {
      ellipse(x, 62, 5, 2.8, '#956539', -.55);
      ellipse(x - .8, 60.7, 4.5, 1.5, '#fbdf9c', -.55);
    }
    ctx.restore();
  }
  // A fluted plaster medallion with a gilt centre.
  ellipse(256, 257, 77, 77, '#967047');
  ellipse(256, 256, 74, 74, '#edcb92');
  ellipse(256, 256, 69, 69, '#f1dfb9');
  for (let i = 0; i < 40; i++) {
    const a = i * Math.PI / 20;
    const x = 256 + Math.cos(a) * 48, y = 256 + Math.sin(a) * 48;
    ellipse(x + 1, y + 1, 17, 1.9, '#b27b48', a);
    ellipse(x, y, 16, 1.4, '#fff0ca', a);
  }
  for (const [x, y, radius] of [[256,256,23], [104,104,20], [104,408,20], [408,104,20], [408,408,20]]) {
    ellipse(x, y + 2, radius + 2, radius + 2, '#98704a');
    for (let i = 0; i < 9; i++) {
      const a = i * Math.PI * 2 / 9;
      const px = x + Math.cos(a) * radius * .6, py = y + Math.sin(a) * radius * .6;
      ellipse(px, py, radius * .54, radius * .25, '#c28e4e', a);
      ellipse(px - 1, py - 1, radius * .46, radius * .19, '#f5dfac', a);
    }
    ellipse(x, y, radius * .33, radius * .33, '#995f31');
    ellipse(x - 1, y - 1, radius * .24, radius * .24, '#ffe0a1');
  }
}
