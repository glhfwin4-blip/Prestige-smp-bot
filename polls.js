const { ActionRowBuilder: Row, ButtonBuilder: B, ButtonStyle: BS } = require('discord.js');
const db = require('../db'), U = require('../utils');
function render(p) {
  const total = Object.keys(p.votes).length, counts = p.options.map((_, i) => Object.values(p.votes).filter(v => v === i).length);
  const lines = p.options.map((o, i) => { const pct = total ? Math.round(counts[i] / total * 100) : 0, f = Math.round(pct / 10); return `**${i + 1}. ${o}**\n${'█'.repeat(f)}${'░'.repeat(10 - f)} ${pct}% (${counts[i]})`; });
  const e = U.emb(p.guild, { title: `📊 ${p.question}`, description: lines.join('\n\n'), footer: `Poll #${p.id} • ${total} vote(s) • ${p.ended ? 'Ended' : 'Open'}` });
  if (p.endsAt && !p.ended) e.addFields({ name: 'Ends', value: `<t:${Math.floor(p.endsAt / 1000)}:R>` });
  const components = []; if (!p.ended) { const row = new Row(); p.options.forEach((_, i) => row.addComponents(new B().setCustomId(`poll:${p.id}:${i}`).setLabel(`${i + 1}`).setStyle(BS.Primary))); components.push(row); }
  return { embeds: [e], components };
}
async function end(client, p) {
  p.ended = true; db.save();
  const ch = client.guilds.cache.get(p.guild)?.channels.cache.get(p.channel), m = await ch?.messages.fetch(p.message).catch(() => null);
  await m?.edit(render(p)).catch(() => {});
}
module.exports = { render, end };
