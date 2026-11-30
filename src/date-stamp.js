const segments = [
  [.16, .08, .84, .08], [.92, .16, .92, .43], [.92, .57, .92, .84],
  [.16, .92, .84, .92], [.08, .57, .08, .84], [.08, .16, .08, .43],
  [.16, .50, .84, .50],
];
const digits = ['012345', '12', '01643', '01623', '5612', '05623', '056432', '012', '0123456', '012356'];

export function drawDateStamp(context, date, left, top, width, height) {
  if (!/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(date) || Math.min(width, height) < 20) return;
  const [day, month, year] = date.split('/');
  const characters = `${day.padStart(2, '0')}.${month.padStart(2, '0')}.${year.slice(-2)}`;
  const unit = Math.min(width, height);
  const glyphHeight = unit * .043;
  const glyphWidth = glyphHeight * .57;
  const gap = glyphWidth * .34;
  const padding = unit * .035;
  const stampWidth = characters.length * (glyphWidth + gap) - gap;
  const stampTop = top + height - padding - glyphHeight;
  let x = left + width - padding - stampWidth;

  context.save();
  context.beginPath();
  for (const character of characters) {
    if (character === '.') {
      context.moveTo(x + glyphWidth * .43, stampTop + glyphHeight * .88);
      context.lineTo(x + glyphWidth * .57, stampTop + glyphHeight * .88);
    } else {
      for (const index of digits[Number(character)]) {
        const [x1, y1, x2, y2] = segments[index];
        context.moveTo(x + x1 * glyphWidth, stampTop + y1 * glyphHeight);
        context.lineTo(x + x2 * glyphWidth, stampTop + y2 * glyphHeight);
      }
    }
    x += glyphWidth + gap;
  }
  context.lineCap = 'round';
  context.lineWidth = glyphHeight * .16;
  context.strokeStyle = '#28160ed9';
  context.stroke();
  context.lineWidth = glyphHeight * .095;
  context.strokeStyle = '#ffc278';
  context.shadowColor = '#fa721c';
  context.shadowBlur = glyphHeight * .19;
  context.stroke();
  context.restore();
}
