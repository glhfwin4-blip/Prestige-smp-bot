const U = require('../utils'), db = require('../db');

async function logMod(guild, { action, target, moderator, reason, duration, auto }) {
  const arr = (db.col('modlogs')[guild.id] ??= []);
  const rec = { id: arr.length ? arr[arr.length - 1].id + 1 : 1, action, target: target.id, mod: moderator.id, reason: reason || 'No reason', duration: duration || null, date: Date.now(), auto: !!auto };
  arr.push(rec); if (arr.length > 3000) arr.shift(); db.save();
  if (!auto && moderator.id !== guild.client.user.id) U.bumpStaff(guild.id, moderator.id, 'actions');
  const e = U.emb(guild.id, { title: `🔨 ${action}`, color: U.COLORS.err, fields: [
    { name: 'Target', value: `${target.username} (${target.id})`, inline: true },
    { name: 'Moderator', value: `<@${moderator.id}>`, inline: true },
    ...(duration ? [{ name: 'Duration', value: duration, inline: true }] : []),
    { name: 'Reason', value: String(reason || 'No reason').slice(0, 1000) }] });
  await U.sendLog(guild, 'moderation', e); return rec;
}
const dm = (user, guild, verb, reason) => user.send({ embeds: [U.emb(guild.id, { title: `You were ${verb} in ${guild.name}`, description: `**Reason:** ${reason}`, color: U.COLORS.err })] }).catch(() => {});

// Adds a warning and applies automatic escalation (configurable in cfg.automod.escalation).
async function warnUser(guild, user, mod, reason, auto = false) {
  const arr = (db.col('warnings')[`${guild.id}:${user.id}`] ??= []);
  arr.push({ id: Date.now().toString(36), reason, mod: mod.id, date: Date.now() }); db.save();
  await logMod(guild, { action: 'Warn', target: user, moderator: mod, reason, auto });
  await dm(user, guild, `warned (warning #${arr.length})`, reason);
  const act = U.getConfig(guild.id).automod.escalation[arr.length]; let applied = null;
  if (act) {
    const m = await guild.members.fetch(user.id).catch(() => null), why = `Automatic escalation (${arr.length} warnings)`;
    if (act === 'timeout' && m?.moderatable) { await m.timeout(36e5, why); applied = 'timed out for 1 hour'; }
    else if (act === 'kick' && m?.kickable) { await dm(user, guild, 'kicked', why); await m.kick(why); applied = 'kicked'; }
    else if (act === 'ban' && (!m || m.bannable)) { await dm(user, guild, 'banned', why); await guild.members.ban(user.id, { reason: why }); applied = 'banned'; }
    if (applied) await logMod(guild, { action: `Escalation: ${applied}`, target: user, moderator: guild.members.me.user, reason: why, auto: true });
  }
  return { count: arr.length, applied };
}
module.exports = { logMod, warnUser, dm };
