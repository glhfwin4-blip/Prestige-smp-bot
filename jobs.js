const U = require('../utils'), db = require('../db'), P = require('./polls'), MC = require('./mc'), Bridge = require('./bridge');
function start(client) {
  setInterval(() => { for (const p of Object.values(db.col('polls'))) if (p && typeof p === 'object' && p.endsAt && !p.ended && Date.now() >= p.endsAt) P.end(client, p).catch(() => {}); }, 30000);
  setInterval(async () => {
    const d = new Date();
    for (const g of client.guilds.cache.values()) { const dq = U.getConfig(g.id).dailyQuestion; if (dq.enabled && d.getUTCHours() === dq.hour && dq.last !== U.today()) { dq.last = U.today(); db.save(); require('../commands/community').postQuestion(g).catch(() => {}); } }
  }, 5 * 60000);
  const mcStatus = async () => {
    for (const g of client.guilds.cache.values()) {
      const cfg = U.getConfig(g.id), ch = cfg.channels.mcStatus && g.channels.cache.get(cfg.channels.mcStatus); if (!ch || !cfg.minecraft.ip) continue;
      const s = await MC.status(cfg), name = s?.online ? `🟢 ${s.players?.online ?? 0}/${s.players?.max ?? '?'} online` : '🔴 Server offline';
      if (ch.name !== name) ch.setName(name).catch(() => {});
    }
  };
  setInterval(mcStatus, 10 * 60000); setTimeout(mcStatus, 15000);
}
module.exports = { start };
