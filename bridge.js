// HTTP bridge between the Discord bot and a Minecraft server plugin.
// Every request needs headers:  X-Guild-Id: <discord server id>   X-Secret: <secret from /setup minecraft>
const http = require('http');
const db = require('../db'), U = require('../utils');
const chatQ = {}, online = {};

const queueChat = (gid, author, content) => { (chatQ[gid] ??= []).push({ author, content: content.slice(0, 256) }); if (chatQ[gid].length > 100) chatQ[gid].shift(); };
const queueCommand = (gid, cmd) => { (db.col('mcqueue')[gid] ??= []).push(cmd); db.save(); };
const onlinePlayers = gid => [...(online[gid] || [])];
const hist = (gid, name, type, text) => { const a = (db.col('mchistory')[`${gid}:${name.toLowerCase()}`] ??= []); a.push({ t: Date.now(), type, text }); if (a.length > 60) a.shift(); db.save(); };

function updateStats(gid, players) {
  const store = db.col('mcstats'), day = U.today(), wk = U.weekKey();
  for (const p of players) {
    if (!p.name) continue;
    const r = store[`${gid}:${p.name.toLowerCase()}`] ??= { name: p.name, kills: 0, deaths: 0, playtime: 0, balance: 0, lastSeen: 0 };
    const base = { kills: r.kills, deaths: r.deaths, playtime: r.playtime };
    if (!r.daily || r.daily.date !== day) r.daily = { date: day, base };
    if (!r.weekly || r.weekly.week !== wk) r.weekly = { week: wk, base };
    Object.assign(r, { name: p.name, uuid: p.uuid || r.uuid, kills: +p.kills || 0, deaths: +p.deaths || 0, playtime: +p.playtime || 0, balance: +p.balance || r.balance || 0, lastSeen: Date.now() });
  }
  db.save();
}

function start(client) {
  const port = process.env.BRIDGE_PORT || 3001;
  http.createServer(async (req, res) => {
    const send = (c, o) => { res.writeHead(c, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
    try {
      const gid = req.headers['x-guild-id'], guild = client.guilds.cache.get(gid);
      if (!guild) return send(404, { error: 'unknown guild' });
      const cfg = U.getConfig(gid);
      if (req.headers['x-secret'] !== cfg.minecraft.secret) return send(401, { error: 'bad secret' });
      let body = {};
      if (req.method === 'POST') { let raw = ''; for await (const c of req) { raw += c; if (raw.length > 500000) return send(413, { error: 'too large' }); } body = raw ? JSON.parse(raw) : {}; }
      const path = req.url.split('?')[0], chan = () => cfg.channels.mcChat && guild.channels.cache.get(cfg.channels.mcChat);
      const say = t => chan()?.send({ content: t.slice(0, 1900), allowedMentions: { parse: [] } }).catch(() => {});

      if (path === '/chat' && req.method === 'POST') { say(`🟩 **${body.player}**: ${body.message}`); return send(200, { ok: true }); }
      if (path === '/event' && req.method === 'POST') {
        const { type, player, message } = body, set = online[gid] ??= new Set();
        if (type === 'join') { set.add(player); say(`📥 **${player}** joined the server`); hist(gid, player, 'join', 'Joined'); }
        else if (type === 'quit') { set.delete(player); say(`📤 **${player}** left the server`); hist(gid, player, 'quit', 'Left'); }
        else if (type === 'death') { say(`💀 ${message || player + ' died'}`); hist(gid, player, 'death', message || 'Died'); }
        else if (type === 'advancement') { say(`🏆 **${player}** ${message || 'made an advancement'}`); hist(gid, player, 'advancement', message || 'Advancement'); }
        U.sendLog(guild, 'minecraft', U.emb(gid, { description: `**${type}** — ${player} ${message || ''}` }));
        return send(200, { ok: true });
      }
      if (path === '/stats' && req.method === 'POST') { updateStats(gid, body.players || []); if (body.online) online[gid] = new Set(body.online); return send(200, { ok: true }); }
      if (path === '/verify' && req.method === 'POST') {
        const pend = db.col('mcpending'), p = pend[String(body.code)];
        if (!p || p.guild !== gid || p.name.toLowerCase() !== String(body.player).toLowerCase() || Date.now() > p.exp) return send(200, { ok: false, error: 'Invalid or expired code' });
        U.getUser(gid, p.user).mc = { name: body.player, uuid: body.uuid || p.uuid || null }; delete pend[String(body.code)]; db.save();
        client.users.fetch(p.user).then(u => u.send(`✅ Your Minecraft account **${body.player}** is now linked in **${guild.name}**.`)).catch(() => {});
        return send(200, { ok: true });
      }
      if (path === '/poll') {
        const chat = chatQ[gid] || [], cmds = db.col('mcqueue')[gid] || []; chatQ[gid] = []; db.col('mcqueue')[gid] = []; db.save();
        return send(200, { chat, commands: cmds });
      }
      send(404, { error: 'not found' });
    } catch (e) { send(400, { error: String(e.message) }); }
  }).listen(port, () => console.log(`🔌 Minecraft bridge listening on :${port}`));
}
module.exports = { start, queueChat, queueCommand, onlinePlayers, updateStats };
