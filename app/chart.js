// drawHistory — lazy-loaded price-history line chart (canvas, no library).
// hist is [[date, price], ...] in date order.
export function drawHistory(canvas, hist) {
  const ctx = canvas.getContext("2d");
  const W = canvas.width, H = canvas.height, padL = 46, padR = 40, padT = 14, padB = 24;
  const prices = hist.map((h) => h[1]);
  let lo = Math.min(...prices), hi = Math.max(...prices);
  if (hi === lo) { hi = lo + 1; }
  const span = hi - lo, pad = span * 0.12;
  lo -= pad; hi += pad;
  const X = (i) => padL + (i / (hist.length - 1)) * (W - padL - padR);
  const Y = (p) => padT + (1 - (p - lo) / (hi - lo)) * (H - padT - padB);
  ctx.clearRect(0, 0, W, H);
  ctx.strokeStyle = "#e3e7ee"; ctx.lineWidth = 1;
  ctx.fillStyle = "#5b6472"; ctx.font = "12px system-ui, sans-serif";
  for (let g = 0; g <= 3; g++) {
    const v = lo + ((hi - lo) * g) / 3, y = Y(v);
    ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(W - padR, y); ctx.stroke();
    ctx.fillText("$" + Math.round(v), 4, y + 4);
  }
  ctx.strokeStyle = "#0b5fff"; ctx.lineWidth = 2.5; ctx.beginPath();
  hist.forEach((h, i) => { if (i === 0) ctx.moveTo(X(i), Y(h[1])); else ctx.lineTo(X(i), Y(h[1])); });
  ctx.stroke();
  hist.forEach((h, i) => {
    ctx.beginPath(); ctx.arc(X(i), Y(h[1]), 4, 0, Math.PI * 2);
    ctx.fillStyle = i === hist.length - 1 ? "#0a7a3d" : "#0b5fff"; ctx.fill();
    ctx.fillStyle = "#1c2333"; ctx.font = "bold 12px system-ui, sans-serif";
    const lx = Math.max(padL, Math.min(W - 52, X(i) - 14));
    const ly = Y(h[1]) - 9 < 12 ? Y(h[1]) + 18 : Y(h[1]) - 9;
    ctx.fillText("$" + h[1], lx, ly);
    ctx.fillStyle = "#5b6472"; ctx.font = "11px system-ui, sans-serif";
    // Last date label is right-aligned to the canvas edge so it never clips.
    if (i === hist.length - 1) { ctx.textAlign = "right"; ctx.fillText(h[0].slice(5), W - 6, H - 7); }
    else { ctx.textAlign = "center"; ctx.fillText(h[0].slice(5), X(i), H - 7); }
    ctx.textAlign = "left";
  });
}
