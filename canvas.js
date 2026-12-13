// Rank cards & welcome images. Falls back (returns null) if canvas or system fonts are unavailable.
let C; try { C = require('@napi-rs/canvas'); } catch {}
const rr = (c, x, y, w, h, r) => { c.beginPath(); c.roundRect(x, y, w, h, r); };
async function avatar(c, url, x, y, s) { const img = await C.loadImage(url); c.save(); c.beginPath(); c.arc(x + s / 2, y + s / 2, s / 2, 0, Math.PI * 2); c.clip(); c.drawImage(img, x, y, s, s); c.restore(); }
async function rankCard({ user, level, cur, need, rank, total }) {
  if (!C) return null;
  try {
    const cv = C.createCanvas(800, 240), c = cv.getContext('2d');
    c.fillStyle = '#1e1f22'; rr(c, 0, 0, 800, 240, 24); c.fill();
    await avatar(c, user.displayAvatarURL({ extension: 'png', size: 256 }), 30, 45, 150);
    c.fillStyle = '#fff'; c.font = 'bold 34px sans-serif'; c.fillText(user.username.slice(0, 20), 210, 90);
    c.fillStyle = '#b5bac1'; c.font = '24px sans-serif'; c.fillText(`Rank #${rank}   •   Level ${level}`, 210, 130);
    c.fillStyle = '#383a40'; rr(c, 210, 160, 550, 34, 17); c.fill();
    c.fillStyle = '#5865F2'; rr(c, 210, 160, Math.max(34, 550 * cur / need), 34, 17); c.fill();
    c.fillStyle = '#fff'; c.font = '18px sans-serif'; c.fillText(`${cur} / ${need} XP  (${total} total)`, 220, 183);
    return cv.toBuffer('image/png');
  } catch { return null; }
}
async function welcomeImage(member, count) {
  if (!C) return null;
  try {
    const cv = C.createCanvas(800, 280), c = cv.getContext('2d'), g = c.createLinearGradient(0, 0, 800, 280);
    g.addColorStop(0, '#5865F2'); g.addColorStop(1, '#1e1f22'); c.fillStyle = g; rr(c, 0, 0, 800, 280, 24); c.fill();
    await avatar(c, member.user.displayAvatarURL({ extension: 'png', size: 256 }), 325, 25, 150);
    c.fillStyle = '#fff'; c.textAlign = 'center'; c.font = 'bold 40px sans-serif'; c.fillText('WELCOME', 400, 215);
    c.font = '28px sans-serif'; c.fillText(member.user.username.slice(0, 24), 400, 250); c.font = '18px sans-serif'; c.fillText(`Member #${count}`, 400, 272);
    return cv.toBuffer('image/png');
  } catch { return null; }
}
module.exports = { rankCard, welcomeImage };
