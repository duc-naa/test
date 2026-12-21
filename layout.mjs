function matchesColor({ data, width, height }, x, y, color, tolerance) {
  const px = Math.round(x);
  const py = Math.round(y);
  if (px < 0 || px >= width || py < 0 || py >= height) return false;
  const offset = (py * width + px) * 4;
  return color.every((channel, index) => Math.abs(data[offset + index] - channel) <= tolerance);
}

export function findLoginLayout(frame) {
  const { width, height } = frame;
  const pixelMatches = (x, y, color, tolerance) => matchesColor(frame, x, y, color, tolerance);
  const borders = [];
  const borderColor = [126, 114, 126];
  const minX = Math.floor(width * .18);
  const maxX = Math.ceil(width * .82);
  for (let y = Math.floor(height * .12); y < height * .86; y++) {
    let start = minX;
    for (let x = minX; x <= maxX; x++) {
      if (x < maxX && pixelMatches(x, y, borderColor, 15)) continue;
      const span = x - start;
      if (span >= 48 && span <= width * .48 && Math.abs(start + span / 2 - width / 2) < width * .09) {
        borders.push({ left: start, y, span });
      }
      start = x + 1;
    }
  }
  const close = (first, second) =>
    Math.abs(first.left - second.left) <= 3 && Math.abs(first.span - second.span) <= 5;
  const fields = [];
  for (const top of borders) {
    const bottom = borders.find(line => close(top, line)
      && line.y - top.y >= top.span * .10 && line.y - top.y <= top.span * .20);
    if (!bottom) continue;
    const y = (top.y + bottom.y) / 2;
    if (pixelMatches(top.left + top.span * .92, bottom.y - 3, [12, 11, 12], 19)) {
      fields.push({ ...top, y });
    }
  }
  for (const username of fields) {
    const password = fields.find(field => close(username, field)
      && field.y - username.y >= username.span * .23 && field.y - username.y <= username.span * .35);
    if (!password) continue;
    const { left, span } = username;
    const submitY = password.y + span * .277;
    const registerX = left + span * .97;
    if (!pixelMatches(left + span * .42, submitY, [158, 109, 64], 34)
      || !pixelMatches(registerX, submitY, [82, 49, 136], 24)) continue;
    const field = ({ y }) => ({
      x: left + span * .35,
      y,
      sample: {
        x: left + span * .015,
        y: y - span * .049,
        width: span * .93,
        height: span * .098
      }
    });
    return {
      username: field(username),
      password: field(password),
      submit: { x: left + span * .20, y: submitY }
    };
  }
  return null;
}

export function findEnterButton(frame) {
  const { width, height } = frame;
  const gold = [237, 194, 97];
  const copper = [157, 109, 64];
  const grey = [136, 125, 140];
  const hasGold = (x, y) => matchesColor(frame, x, y, gold, 16);
  const selectBottom = Math.floor(height * .91);
  for (let y = Math.floor(height * .06); y < height * .35; y += 1) {
    let start = 0;
    for (let x = 0; x <= width; x += 1) {
      if (hasGold(x, y)) continue;
      const left = start;
      const span = x - left;
      start = x + 1;
      if (span < width * .12 || span > width * .40) continue;

      // The selected card has matching gold edges at its top and bottom.
      let cardBottom = Math.floor(y + height * .34);
      for (; cardBottom < selectBottom; cardBottom += 1) {
        if ([.03, .24, .5, .76, .97].every(fraction => hasGold(left + span * fraction, cardBottom))) break;
      }
      if (cardBottom >= selectBottom) continue;

      const center = width / 2;
      const logout = width - span * .24;
      const buttonSamples = [
        [center - span * .25, copper], [center + span * .25, copper],
        [logout - span * .12, grey], [logout + span * .12, grey]
      ];
      let bandStart = 0;
      for (let row = Math.max(cardBottom + 2, Math.floor(height * .82)); row < height - 2; row += 1) {
        const matching = buttonSamples.every(([sampleX, color]) => matchesColor(frame, sampleX, row, color, 23));
        if (matching && !bandStart) bandStart = row;
        if (!matching && bandStart) {
          if (row - bandStart >= Math.max(4, span * .025)) return { x: center, y: (bandStart + row - 1) / 2 };
          bandStart = 0;
        }
      }
    }
  }
  return null;
}

export function contentChanged(before, after) {
  if (before.width !== after.width || before.height !== after.height) return true;
  const columns = new Set();
  let changedPixels = 0;
  for (let offset = 0; offset < before.data.length; offset += 4) {
    if (Math.abs(before.data[offset] - after.data[offset]) < 46
      && Math.abs(before.data[offset + 1] - after.data[offset + 1]) < 46
      && Math.abs(before.data[offset + 2] - after.data[offset + 2]) < 46) continue;
    changedPixels += 1;
    columns.add((offset / 4) % before.width);
    if (columns.size >= 4 && changedPixels >= 9) return true;
  }
  return false;
}
