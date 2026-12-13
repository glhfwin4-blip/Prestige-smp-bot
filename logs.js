const { Events } = require('discord.js');
const U = require('../utils');
const clip = s => (s || '*(no text)*').slice(0, 1000);
module.exports = [
  { name: Events.MessageDelete, async execute(c, m) {
      if (!m.guild || m.author?.bot) return;
      U.sendLog(m.guild, 'message', U.emb(m.guild.id, { title: '🗑️ Message deleted', color: U.COLORS.err, description: `Author: ${m.author ? `<@${m.author.id}>` : 'unknown'} • Channel: <#${m.channelId}>\n${clip(m.content)}${m.attachments?.size ? `\n📎 ${m.attachments.size} attachment(s)` : ''}` }));
    } },
  { name: Events.MessageBulkDelete, async execute(c, msgs, ch) { const g = ch.guild; if (g) U.sendLog(g, 'message', U.emb(g.id, { title: '🧹 Bulk delete', description: `${msgs.size} messages in <#${ch.id}>` })); } },
  { name: Events.MessageUpdate, async execute(c, o, n) {
      if (!n.guild || n.author?.bot || o.content === n.content || o.content == null) return;
      U.sendLog(n.guild, 'message', U.emb(n.guild.id, { title: '✏️ Message edited', color: U.COLORS.warn, description: `<@${n.author.id}> in <#${n.channelId}> — [jump](${n.url})`, fields: [{ name: 'Before', value: clip(o.content) }, { name: 'After', value: clip(n.content) }] }));
    } },
  { name: Events.VoiceStateUpdate, async execute(c, o, n) {
      const g = n.guild, id = n.id; let t;
      if (!o.channelId && n.channelId) t = `🔊 <@${id}> joined <#${n.channelId}>`; else if (o.channelId && !n.channelId) t = `🔇 <@${id}> left <#${o.channelId}>`; else if (o.channelId !== n.channelId) t = `🔁 <@${id}> moved <#${o.channelId}> → <#${n.channelId}>`;
      if (t) U.sendLog(g, 'voice', U.emb(g.id, { description: t }));
    } },
  { name: Events.GuildRoleCreate, execute: (c, r) => U.sendLog(r.guild, 'role', U.emb(r.guild.id, { title: '➕ Role created', description: `<@&${r.id}> (${r.name})` })) },
  { name: Events.GuildRoleDelete, execute: (c, r) => U.sendLog(r.guild, 'role', U.emb(r.guild.id, { title: '➖ Role deleted', description: r.name, color: U.COLORS.err })) },
  { name: Events.GuildRoleUpdate, execute: (c, o, n) => { const d = []; if (o.name !== n.name) d.push(`Name: ${o.name} → ${n.name}`); if (o.color !== n.color) d.push('Colour changed'); if (!o.permissions.equals(n.permissions)) d.push('Permissions changed'); if (d.length) U.sendLog(n.guild, 'role', U.emb(n.guild.id, { title: '🎭 Role updated', description: `<@&${n.id}>\n${d.join('\n')}` })); } },
  { name: Events.ChannelCreate, execute: (c, ch) => ch.guild && U.sendLog(ch.guild, 'channel', U.emb(ch.guild.id, { title: '➕ Channel created', description: `<#${ch.id}> (${ch.name})` })) },
  { name: Events.ChannelDelete, execute: (c, ch) => ch.guild && U.sendLog(ch.guild, 'channel', U.emb(ch.guild.id, { title: '➖ Channel deleted', description: `#${ch.name}`, color: U.COLORS.err })) },
  { name: Events.ChannelUpdate, execute: (c, o, n) => { if (!n.guild) return; const d = []; if (o.name !== n.name) d.push(`Name: ${o.name} → ${n.name}`); if (o.topic !== n.topic) d.push('Topic changed'); if (o.rateLimitPerUser !== n.rateLimitPerUser) d.push(`Slowmode: ${o.rateLimitPerUser}s → ${n.rateLimitPerUser}s`); if (d.length) U.sendLog(n.guild, 'channel', U.emb(n.guild.id, { title: '🔧 Channel updated', description: `<#${n.id}>\n${d.join('\n')}` })); } },
];
