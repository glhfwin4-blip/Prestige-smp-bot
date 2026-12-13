const { Events } = require('discord.js');
const U = require('../utils'), db = require('../db');
async function handle(client, reaction) {
  if (reaction.partial) await reaction.fetch().catch(() => {}); if (reaction.message.partial) await reaction.message.fetch().catch(() => {});
  const msg = reaction.message; if (!msg.guild) return;
  const cfg = U.getConfig(msg.guild.id), sb = cfg.starboard, ch = cfg.channels.starboard && msg.guild.channels.cache.get(cfg.channels.starboard);
  if (!ch || msg.channelId === ch.id || (reaction.emoji.name !== sb.emoji && reaction.emoji.toString() !== sb.emoji)) return;
  const users = await reaction.users.fetch().catch(() => null); const n = users ? users.filter(u => u.id !== msg.author?.id && !u.bot).size : reaction.count;
  const stars = db.col('stars'), rec = stars[msg.id], payload = { content: `${sb.emoji} **${n}** | <#${msg.channelId}>`, embeds: [U.emb(msg.guild.id, { description: (msg.content || '').slice(0, 2000) + `\n\n[Jump to message](${msg.url})`, author: { name: msg.author?.username || 'Unknown', iconURL: msg.author?.displayAvatarURL() }, image: msg.attachments.first()?.url, color: 0xFFAC33 })] };
  if (rec) { const m = await ch.messages.fetch(rec).catch(() => null); if (m) return m.edit(payload).catch(() => {}); }
  if (n >= sb.threshold) { const m = await ch.send(payload).catch(() => null); if (m) { stars[msg.id] = m.id; db.save(); } }
}
module.exports = [{ name: Events.MessageReactionAdd, execute: (c, r) => handle(c, r) }, { name: Events.MessageReactionRemove, execute: (c, r) => handle(c, r) }];
