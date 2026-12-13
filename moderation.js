const { SlashCommandBuilder: S } = require('discord.js');
const db = require('../db'), U = require('../utils'), M = require('../lib/mod'), o = U.o;
const R = o.str('reason', 'Reason');
const reason = i => i.options.getString('reason') || 'No reason provided';
const hier = (i, t) => t.id === i.user.id ? "You can't do that to yourself." : t.id === i.guild.ownerId ? "You can't target the server owner."
  : (i.user.id !== i.guild.ownerId && t.roles.highest.position >= i.member.roles.highest.position) ? 'That member has an equal or higher role than you.' : null;
const base = (n, d) => new S().setName(n).setDescription(d);

const commands = [
  { perm: 'mod', data: base('ban', 'Ban a member').addUserOption(o.user()).addStringOption(R).addIntegerOption(o.int('delete_days', 'Days of messages to delete (0-7)', false, 0, 7)),
    async execute(i) {
      const u = i.options.getUser('user'), r = reason(i), m = i.options.getMember('user');
      if (m) { const e = hier(i, m) || (!m.bannable && "I can't ban that member (my role is too low)."); if (e) return U.fail(i, e); }
      await M.dm(u, i.guild, 'banned', r);
      await i.guild.members.ban(u, { reason: `${i.user.username}: ${r}`, deleteMessageSeconds: (i.options.getInteger('delete_days') || 0) * 86400 });
      await M.logMod(i.guild, { action: 'Ban', target: u, moderator: i.user, reason: r });
      U.ok(i, `**${u.username}** was banned. Reason: ${r}`);
    } },
  { perm: 'mod', data: base('unban', 'Unban a user').addStringOption(o.str('user_id', 'ID of the user to unban', true)).addStringOption(R),
    async execute(i) {
      const id = i.options.getString('user_id').trim(), r = reason(i);
      const u = await i.guild.members.unban(id, `${i.user.username}: ${r}`).catch(() => null);
      if (!u) return U.fail(i, 'That user is not banned (or the ID is invalid).');
      await M.logMod(i.guild, { action: 'Unban', target: u, moderator: i.user, reason: r }); U.ok(i, `**${u.username}** was unbanned.`);
    } },
  { perm: 'mod', data: base('kick', 'Kick a member').addUserOption(o.user()).addStringOption(R),
    async execute(i) {
      const m = i.options.getMember('user'), r = reason(i); if (!m) return U.fail(i, 'That user is not in the server.');
      const e = hier(i, m) || (!m.kickable && "I can't kick that member."); if (e) return U.fail(i, e);
      await M.dm(m.user, i.guild, 'kicked', r); await m.kick(`${i.user.username}: ${r}`);
      await M.logMod(i.guild, { action: 'Kick', target: m.user, moderator: i.user, reason: r }); U.ok(i, `**${m.user.username}** was kicked.`);
    } },
  { perm: 'mod', data: base('timeout', 'Timeout a member').addUserOption(o.user()).addStringOption(o.str('duration', 'e.g. 10m, 2h, 1d (max 28d)', true)).addStringOption(R),
    async execute(i) {
      const m = i.options.getMember('user'), r = reason(i), ms = U.parseDuration(i.options.getString('duration'));
      if (!m) return U.fail(i, 'That user is not in the server.');
      if (!ms || ms > 28 * 864e5) return U.fail(i, 'Invalid duration. Use e.g. `10m`, `2h`, `1d` (max 28d).');
      const e = hier(i, m) || (!m.moderatable && "I can't timeout that member."); if (e) return U.fail(i, e);
      await m.timeout(ms, `${i.user.username}: ${r}`); await M.dm(m.user, i.guild, `timed out for ${U.fmtDur(ms)}`, r);
      await M.logMod(i.guild, { action: 'Timeout', target: m.user, moderator: i.user, reason: r, duration: U.fmtDur(ms) }); U.ok(i, `**${m.user.username}** timed out for ${U.fmtDur(ms)}.`);
    } },
  { perm: 'mod', data: base('untimeout', 'Remove a timeout').addUserOption(o.user()).addStringOption(R),
    async execute(i) {
      const m = i.options.getMember('user'); if (!m?.communicationDisabledUntil) return U.fail(i, 'That member is not timed out.');
      await m.timeout(null, reason(i)); await M.logMod(i.guild, { action: 'Untimeout', target: m.user, moderator: i.user, reason: reason(i) }); U.ok(i, `Removed timeout from **${m.user.username}**.`);
    } },
  { perm: 'mod', data: base('warn', 'Warn a member').addUserOption(o.user()).addStringOption(o.str('reason', 'Reason', true)),
    async execute(i) {
      const u = i.options.getUser('user'); if (u.bot) return U.fail(i, "You can't warn bots.");
      const r = await M.warnUser(i.guild, u, i.user, i.options.getString('reason'));
      U.ok(i, `**${u.username}** warned (total: ${r.count}).${r.applied ? ` Auto-escalation: **${r.applied}**.` : ''}`);
    } },
  { perm: 'mod', data: base('warnings', "View a member's warnings").addUserOption(o.user()),
    async execute(i) {
      const u = i.options.getUser('user'), w = db.col('warnings')[`${i.guild.id}:${u.id}`] || [];
      i.reply({ embeds: [U.emb(i.guild.id, { title: `Warnings for ${u.username}`, description: w.length ? w.slice(-15).map((x, n) => `**${n + 1}.** ${x.reason} — <@${x.mod}> <t:${Math.floor(x.date / 1000)}:R> \`${x.id}\``).join('\n') : 'No warnings.', footer: `${w.length} total` })] });
    } },
  { perm: 'mod', data: base('clearwarnings', 'Clear warnings for a member').addUserOption(o.user()).addStringOption(o.str('id', 'Only remove this warning ID')),
    async execute(i) {
      const u = i.options.getUser('user'), k = `${i.guild.id}:${u.id}`, id = i.options.getString('id'), w = db.col('warnings');
      if (id) w[k] = (w[k] || []).filter(x => x.id !== id); else delete w[k]; db.save();
      await M.logMod(i.guild, { action: 'Warnings cleared', target: u, moderator: i.user, reason: id ? `Removed ${id}` : 'All cleared' }); U.ok(i, `Warnings cleared for **${u.username}**.`);
    } },
  { perm: 'mod', data: base('clear', 'Delete recent messages').addIntegerOption(o.int('amount', 'How many (1-100)', true, 1, 100)),
    async execute(i) {
      const d = await i.channel.bulkDelete(i.options.getInteger('amount'), true).catch(() => null);
      if (!d) return U.fail(i, 'Could not delete messages (older than 14 days or missing permission).');
      U.sendLog(i.guild, 'moderation', U.emb(i.guild.id, { title: '🧹 Messages cleared', description: `${d.size} in <#${i.channel.id}> by <@${i.user.id}>` }));
      U.bumpStaff(i.guild.id, i.user.id, 'actions'); U.ok(i, `Deleted **${d.size}** messages.`, true);
    } },
  { perm: 'mod', data: base('purge', 'Delete messages with filters').addIntegerOption(o.int('amount', 'Messages to delete (1-100)', true, 1, 100)).addUserOption(o.user('user', 'Only from this user', false)).addStringOption(o.str('contains', 'Only containing this text')).addBooleanOption(o.bool('bots', 'Only bot messages')),
    async execute(i) {
      await i.deferReply({ flags: 64 });
      const u = i.options.getUser('user'), c = i.options.getString('contains')?.toLowerCase(), b = i.options.getBoolean('bots');
      let msgs = [...(await i.channel.messages.fetch({ limit: 100 })).values()];
      msgs = msgs.filter(m => (!u || m.author.id === u.id) && (!c || m.content.toLowerCase().includes(c)) && (!b || m.author.bot)).slice(0, i.options.getInteger('amount'));
      const d = await i.channel.bulkDelete(msgs, true).catch(() => null);
      if (!d) return U.fail(i, 'Could not delete messages.');
      U.sendLog(i.guild, 'moderation', U.emb(i.guild.id, { title: '🧹 Purge', description: `${d.size} messages in <#${i.channel.id}> by <@${i.user.id}>` }));
      U.bumpStaff(i.guild.id, i.user.id, 'actions'); U.ok(i, `Purged **${d.size}** messages.`);
    } },
  { perm: 'mod', data: base('slowmode', 'Set channel slowmode').addIntegerOption(o.int('seconds', '0 to disable (max 21600)', true, 0, 21600)).addChannelOption(o.chan('channel', 'Channel (default: this one)')),
    async execute(i) {
      const ch = i.options.getChannel('channel') || i.channel, s = i.options.getInteger('seconds');
      await ch.setRateLimitPerUser(s, `By ${i.user.username}`); U.ok(i, s ? `Slowmode in <#${ch.id}> set to **${s}s**.` : `Slowmode disabled in <#${ch.id}>.`);
    } },
  { perm: 'mod', data: base('lock', 'Lock a channel').addChannelOption(o.chan('channel', 'Channel (default: this one)')).addStringOption(R),
    async execute(i) {
      const ch = i.options.getChannel('channel') || i.channel;
      await ch.permissionOverwrites.edit(i.guild.roles.everyone, { SendMessages: false }, { reason: reason(i) });
      await ch.send({ embeds: [U.emb(i.guild.id, { description: `🔒 This channel has been locked. ${reason(i)}`, color: U.COLORS.err })] }).catch(() => {});
      M.logMod(i.guild, { action: 'Lock', target: i.user, moderator: i.user, reason: `#${ch.name}: ${reason(i)}` }); U.ok(i, `Locked <#${ch.id}>.`);
    } },
  { perm: 'mod', data: base('unlock', 'Unlock a channel').addChannelOption(o.chan('channel', 'Channel (default: this one)')),
    async execute(i) {
      const ch = i.options.getChannel('channel') || i.channel;
      await ch.permissionOverwrites.edit(i.guild.roles.everyone, { SendMessages: null });
      await ch.send({ embeds: [U.emb(i.guild.id, { description: '🔓 This channel has been unlocked.', color: U.COLORS.ok })] }).catch(() => {}); U.ok(i, `Unlocked <#${ch.id}>.`);
    } },
  { perm: 'mod', data: base('nick', "Change a member's nickname").addUserOption(o.user()).addStringOption(o.str('nickname', 'New nickname (empty to reset)')),
    async execute(i) {
      const m = i.options.getMember('user'); if (!m) return U.fail(i, 'Member not found.');
      const e = hier(i, m) || (!m.manageable && "I can't change that member's nickname."); if (e && m.id !== i.user.id) return U.fail(i, e);
      await m.setNickname(i.options.getString('nickname') || null, `By ${i.user.username}`); U.ok(i, `Nickname updated for **${m.user.username}**.`);
    } },
];
module.exports = { commands };
