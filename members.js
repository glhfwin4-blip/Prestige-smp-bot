const { Events } = require('discord.js');
const U = require('../utils'), Auto = require('../lib/automod'), W = require('../lib/canvas');
module.exports = [
  { name: Events.GuildMemberAdd, async execute(client, m) {
      const cfg = U.getConfig(m.guild.id);
      U.sendLog(m.guild, 'member', U.emb(m.guild.id, { title: '📥 Member joined', color: U.COLORS.ok, thumbnail: m.user.displayAvatarURL(), description: `<@${m.id}> (${m.user.username})\nAccount created <t:${Math.floor(m.user.createdTimestamp / 1000)}:R> • Member #${m.guild.memberCount}` }));
      if (Auto.onJoin(m)) { await m.send('This server is temporarily in raid-protection mode. Please try joining again in a few minutes.').catch(() => {}); return m.kick('Anti-raid protection').catch(() => {}); }
      for (const r of cfg.roles.autorole) m.roles.add(r).catch(() => {});
      const ch = cfg.welcome.enabled && cfg.channels.welcome && m.guild.channels.cache.get(cfg.channels.welcome); if (!ch) return;
      const img = cfg.welcome.image && await W.welcomeImage(m, m.guild.memberCount);
      ch.send({ content: U.tpl(cfg.messages.welcome, { user: `<@${m.id}>`, username: m.user.username, server: m.guild.name, count: m.guild.memberCount }), files: img ? [{ attachment: img, name: 'welcome.png' }] : [], allowedMentions: { users: [m.id] } }).catch(() => {});
    } },
  { name: Events.GuildMemberRemove, async execute(client, m) {
      const cfg = U.getConfig(m.guild.id);
      U.sendLog(m.guild, 'member', U.emb(m.guild.id, { title: '📤 Member left', color: U.COLORS.err, description: `<@${m.id}> (${m.user.username})\nJoined ${m.joinedTimestamp ? `<t:${Math.floor(m.joinedTimestamp / 1000)}:R>` : 'unknown'}` }));
      const ch = cfg.welcome.enabled && cfg.channels.goodbye && m.guild.channels.cache.get(cfg.channels.goodbye);
      ch?.send({ content: U.tpl(cfg.messages.goodbye, { user: m.user.username, username: m.user.username, server: m.guild.name, count: m.guild.memberCount }), allowedMentions: { parse: [] } }).catch(() => {});
    } },
  { name: Events.GuildMemberUpdate, async execute(client, o, n) {
      const add = n.roles.cache.filter(r => !o.roles.cache.has(r.id)), rem = o.roles.cache.filter(r => !n.roles.cache.has(r.id));
      if (add.size || rem.size) U.sendLog(n.guild, 'role', U.emb(n.guild.id, { title: '🎭 Member roles updated', description: `<@${n.id}>\n${add.map(r => `➕ <@&${r.id}>`).join(' ')} ${rem.map(r => `➖ <@&${r.id}>`).join(' ')}` }));
    } },
];
