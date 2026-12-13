const U = require('../utils'), M = require('./mod');
const hits = new Map(), raid = new Map(), joins = new Map();
const INVITE = /(discord\.gg|discord(?:app)?\.com\/invite)\/[\w-]+/i, URL_RE = /https?:\/\/([^\s/]+)[^\s]*/gi;

async function check(msg) {
  const cfg = U.getConfig(msg.guild.id), a = cfg.automod; if (!a.enabled || !msg.member || U.isStaff(msg.member)) return false;
  const warn = async (why, del = true) => { if (del) await msg.delete().catch(() => {}); const r = await M.warnUser(msg.guild, msg.author, msg.guild.members.me.user, `[AutoMod] ${why}`, true); msg.channel.send({ content: `<@${msg.author.id}>, ${why} (warning ${r.count})${r.applied ? ` — **${r.applied}**` : ''}.`, allowedMentions: { users: [msg.author.id] } }).then(m => setTimeout(() => m.delete().catch(() => {}), 6000)).catch(() => {}); return true; };
  if (a.invites && INVITE.test(msg.content)) return warn('server invites are not allowed');
  if (a.links) { for (const m of msg.content.matchAll(URL_RE)) { const host = m[1].toLowerCase().replace(/^www\./, ''); if (!a.linkWhitelist.some(d => host === d || host.endsWith('.' + d))) return warn('links are not allowed here'); } }
  if (a.spam) {
    const k = msg.guild.id + ':' + msg.author.id, now = Date.now(), arr = (hits.get(k) || []).filter(t => now - t < a.spamSeconds * 1000); arr.push(now); hits.set(k, arr);
    if (arr.length >= a.spamLimit) {
      hits.delete(k); const recent = (await msg.channel.messages.fetch({ limit: 30 }).catch(() => null))?.filter(m => m.author.id === msg.author.id && now - m.createdTimestamp < a.spamSeconds * 2000);
      if (recent?.size) await msg.channel.bulkDelete(recent, true).catch(() => {});
      await msg.member.timeout(5 * 60000, 'AutoMod: spam').catch(() => {});
      await M.logMod(msg.guild, { action: 'Timeout (AutoMod spam)', target: msg.author, moderator: msg.guild.members.me.user, reason: 'Spamming', duration: '5m', auto: true });
      msg.channel.send(`🛑 <@${msg.author.id}> was timed out for spamming.`).then(m => setTimeout(() => m.delete().catch(() => {}), 6000)).catch(() => {}); return true;
    }
  }
  return false;
}
// returns true if the joining member should be removed (raid mode)
function onJoin(member) {
  const a = U.getConfig(member.guild.id).automod; if (!a.enabled || !a.raid) return false;
  const gid = member.guild.id, now = Date.now(), arr = (joins.get(gid) || []).filter(t => now - t < a.raidSeconds * 1000); arr.push(now); joins.set(gid, arr);
  if (arr.length >= a.raidJoins && !(raid.get(gid) > now)) {
    raid.set(gid, now + 2 * 60000);
    U.sendLog(member.guild, 'moderation', U.emb(gid, { title: '🚨 RAID MODE ACTIVATED', description: `${arr.length} joins in ${a.raidSeconds}s. New members will be removed for 2 minutes.`, color: U.COLORS.err }));
  }
  return raid.get(gid) > now;
}
module.exports = { check, onJoin };
