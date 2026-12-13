const { SlashCommandBuilder: S } = require('discord.js');
const db = require('../db'), U = require('../utils'), MC = require('../lib/mc'), o = U.o;
const kdr = r => (r.kills / Math.max(1, r.deaths)).toFixed(2);
const nameOpts = s => s.addStringOption(o.str('player', 'Minecraft username')).addUserOption(o.user('user', 'Linked Discord user', false));

async function resolve(i) {
  const name = i.options.getString('player'), du = i.options.getUser('user') || i.user;
  const mc = name || U.getUser(i.guild.id, du.id).mc?.name;
  if (!mc) { await U.fail(i, du.id === i.user.id || name ? 'Give a `player` name or link your account with `/link`.' : 'That user has not linked a Minecraft account.'); return null; }
  const rec = db.col('mcstats')[`${i.guild.id}:${mc.toLowerCase()}`];
  if (!rec) { await U.fail(i, `No tracked stats for **${mc}** yet — they appear once the server plugin reports them.`); return null; }
  return { name: rec.name, rec, du };
}
const delta = (r, per) => { const b = (per === 'daily' ? r.daily : r.weekly)?.base; return b ? { kills: r.kills - b.kills, deaths: r.deaths - b.deaths, playtime: r.playtime - b.playtime } : r; };

async function board(i, type) {
  const gid = i.guild.id, pre = gid + ':'; let rows, fmt = v => v.toLocaleString();
  if (type === 'balance') rows = Object.entries(db.col('users')).filter(([k]) => k.startsWith(pre)).map(([k, u]) => ({ n: `<@${k.slice(pre.length)}>`, v: u.bal + u.bank }));
  else if (type === 'level') { rows = Object.entries(db.col('users')).filter(([k]) => k.startsWith(pre)).map(([k, u]) => ({ n: `<@${k.slice(pre.length)}>`, v: u.xp })); fmt = v => `Lvl ${U.levelInfo(v).level} · ${v.toLocaleString()} XP`; }
  else { rows = Object.entries(db.col('mcstats')).filter(([k]) => k.startsWith(pre)).map(([, r]) => ({ n: `**${r.name}**`, v: type === 'kdr' ? +kdr(r) : r[type] || 0 })); if (type === 'playtime') fmt = U.fmtMin; if (type === 'kdr') fmt = v => v.toFixed(2); }
  rows = rows.filter(r => r.v > 0).sort((a, b) => b.v - a.v).slice(0, 10);
  const m = ['🥇', '🥈', '🥉'];
  return i.reply({ embeds: [U.emb(i.guild.id, { title: `🏆 Top ${type}`, description: rows.length ? rows.map((r, n) => `${m[n] || `**${n + 1}.**`} ${r.n} — ${fmt(r.v)}`).join('\n') : 'Nothing to show yet.' })], allowedMentions: { parse: [] } });
}
const stat = (name, desc, key, fmt) => ({ perm: null, data: nameOpts(new S().setName(name).setDescription(desc)),
  async execute(i) { const r = await resolve(i); if (!r) return; i.reply({ embeds: [U.emb(i.guild.id, { title: `${r.name} — ${name}`, thumbnail: MC.head(r.name), description: `**${fmt(r.rec)}**` })] }); } });
const top = (name, type) => ({ perm: null, data: new S().setName(name).setDescription(`Top ${type} leaderboard`), execute: i => board(i, type) });

const commands = [
  { perm: null, data: nameOpts(new S().setName('stats').setDescription('Minecraft player statistics')).addStringOption(o.str('period', 'Time period', false, [{ name: 'All time', value: 'all' }, { name: 'Today', value: 'daily' }, { name: 'This week', value: 'weekly' }])),
    async execute(i) {
      const r = await resolve(i); if (!r) return; const per = i.options.getString('period') || 'all', d = per === 'all' ? r.rec : delta(r.rec, per);
      i.reply({ embeds: [U.emb(i.guild.id, { title: `📊 ${r.name} (${per})`, thumbnail: MC.head(r.name), fields: [
        { name: '⚔️ Kills', value: `${d.kills}`, inline: true }, { name: '💀 Deaths', value: `${d.deaths}`, inline: true }, { name: '📈 KDR', value: kdr(d), inline: true },
        { name: '⏱️ Playtime', value: U.fmtMin(d.playtime), inline: true }, ...(per === 'all' ? [{ name: '💰 Balance', value: `${r.rec.balance || 0}`, inline: true }, { name: 'Last seen', value: `<t:${Math.floor(r.rec.lastSeen / 1000)}:R>`, inline: true }] : [])] })] });
    } },
  stat('kills', 'Total kills', 'kills', r => `${r.kills} kills`), stat('deaths', 'Total deaths', 'deaths', r => `${r.deaths} deaths`),
  stat('kdr', 'Kill/death ratio', 'kdr', r => `${kdr(r)} KDR (${r.kills}K / ${r.deaths}D)`), stat('playtime', 'Total playtime', 'playtime', r => U.fmtMin(r.playtime)),
  { perm: null, data: new S().setName('level').setDescription('Show your server level').addUserOption(o.user('user', 'User', false)),
    async execute(i) { const u = i.options.getUser('user') || i.user, d = U.getUser(i.guild.id, u.id), l = U.levelInfo(d.xp); i.reply({ embeds: [U.emb(i.guild.id, { title: `${u.username}'s level`, description: `**Level ${l.level}** — ${l.cur}/${l.need} XP\nTotal XP: ${d.xp}` })] }); } },
  { perm: null, data: new S().setName('leaderboard').setDescription('Server leaderboards').addStringOption(o.str('type', 'Leaderboard', true, ['kills', 'deaths', 'kdr', 'playtime', 'balance', 'level'])),
    execute: i => board(i, i.options.getString('type')) },
  top('topkills', 'kills'), top('topplaytime', 'playtime'), top('topbalance', 'balance'), top('topdeaths', 'deaths'),
  { perm: null, data: nameOpts(new S().setName('profile').setDescription('Full player profile')),
    async execute(i) {
      const du = i.options.getUser('user') || i.user, u = U.getUser(i.guild.id, du.id), name = i.options.getString('player') || u.mc?.name, r = name && db.col('mcstats')[`${i.guild.id}:${name.toLowerCase()}`], l = U.levelInfo(u.xp);
      i.reply({ embeds: [U.emb(i.guild.id, { title: `👤 ${du.username}'s profile`, thumbnail: name ? MC.head(name) : du.displayAvatarURL(), fields: [
        { name: 'Minecraft', value: name || 'Not linked', inline: true }, { name: 'Level', value: `${l.level} (${u.xp} XP)`, inline: true }, { name: 'Wallet / Bank', value: `${u.bal} / ${u.bank}`, inline: true },
        ...(r ? [{ name: 'K/D', value: `${r.kills}/${r.deaths} (${kdr(r)})`, inline: true }, { name: 'Playtime', value: U.fmtMin(r.playtime), inline: true }] : []), { name: 'Messages', value: `${u.msgs}`, inline: true }] })] });
    } },
  { perm: null, data: nameOpts(new S().setName('history').setDescription('Recent player activity')),
    async execute(i) {
      const name = i.options.getString('player') || U.getUser(i.guild.id, (i.options.getUser('user') || i.user).id).mc?.name;
      if (!name) return U.fail(i, 'Give a player name or link your account.');
      const h = db.col('mchistory')[`${i.guild.id}:${name.toLowerCase()}`] || [];
      i.reply({ embeds: [U.emb(i.guild.id, { title: `🕘 ${name} — history`, description: h.length ? h.slice(-15).reverse().map(x => `<t:${Math.floor(x.t / 1000)}:R> ${x.type === 'join' ? '📥' : x.type === 'quit' ? '📤' : x.type === 'death' ? '💀' : '🏆'} ${x.text}`).join('\n') : 'No activity recorded.' })] });
    } },
];
module.exports = { commands };
