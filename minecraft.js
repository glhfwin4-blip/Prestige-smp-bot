const { SlashCommandBuilder: S } = require('discord.js');
const db = require('../db'), U = require('../utils'), MC = require('../lib/mc'), Bridge = require('../lib/bridge'), o = U.o;
const need = async (i, cfg) => { if (!cfg.minecraft.ip) { await U.fail(i, 'The Minecraft server is not configured. An admin must run `/setup minecraft`.'); return false; } return true; };
const findLinked = (gid, name) => Object.entries(db.col('users')).find(([k, u]) => k.startsWith(gid + ':') && u.mc?.name?.toLowerCase() === name.toLowerCase())?.[0].split(':')[1];

const commands = [
  { perm: null, data: new S().setName('link').setDescription('Link your Minecraft account').addStringOption(o.str('username', 'Your Minecraft username', true)),
    async execute(i) {
      const cfg = U.getConfig(i.guild.id), name = i.options.getString('username').trim();
      if (!/^\w{1,16}$/.test(name)) return U.fail(i, 'Invalid Minecraft username.');
      await i.deferReply({ flags: 64 });
      const p = await MC.mojang(name);
      if (!p && cfg.minecraft.premium) return U.fail(i, `No premium Minecraft account named **${name}** was found.`);
      const taken = findLinked(i.guild.id, p?.name || name); if (taken && taken !== i.user.id) return U.fail(i, 'That account is already linked to someone else.');
      if (cfg.minecraft.verify) {
        const code = String(U.rand(100000, 999999));
        db.col('mcpending')[code] = { guild: i.guild.id, user: i.user.id, name: p?.name || name, uuid: p?.id, exp: Date.now() + 10 * 60000 }; db.save();
        return U.ok(i, `Join the Minecraft server and run **/link ${code}** within 10 minutes to finish linking **${p?.name || name}**.`);
      }
      U.getUser(i.guild.id, i.user.id).mc = { name: p?.name || name, uuid: p?.id || null }; db.save();
      U.ok(i, `Linked to Minecraft account **${p?.name || name}**.`);
    } },
  { perm: null, data: new S().setName('unlink').setDescription('Unlink your Minecraft account'),
    async execute(i) { const u = U.getUser(i.guild.id, i.user.id); if (!u.mc) return U.fail(i, 'You have no linked account.'); const n = u.mc.name; u.mc = null; db.save(); U.ok(i, `Unlinked **${n}**.`); } },
  { perm: null, data: new S().setName('player').setDescription('View Minecraft player information').addStringOption(o.str('name', 'Minecraft username')).addUserOption(o.user('user', 'Linked Discord user', false)),
    async execute(i) {
      await i.deferReply();
      let name = i.options.getString('name'); const du = i.options.getUser('user') || i.user;
      if (!name) name = U.getUser(i.guild.id, du.id).mc?.name; if (!name) return U.fail(i, 'Give a username, or link your account with `/link`.');
      const p = await MC.mojang(name), disc = findLinked(i.guild.id, p?.name || name), st = db.col('mcstats')[`${i.guild.id}:${(p?.name || name).toLowerCase()}`];
      if (!p && !st) return U.fail(i, 'Player not found.');
      const f = [{ name: 'UUID', value: `\`${p?.id || st?.uuid || 'unknown'}\``, inline: false }, { name: 'Discord', value: disc ? `<@${disc}>` : 'Not linked', inline: true }, { name: 'Online', value: Bridge.onlinePlayers(i.guild.id).some(n => n.toLowerCase() === name.toLowerCase()) ? '🟢 Yes' : '⚫ No', inline: true }];
      if (st) f.push({ name: 'Playtime', value: U.fmtMin(st.playtime), inline: true }, { name: 'K/D', value: `${st.kills}/${st.deaths}`, inline: true });
      i.editReply({ embeds: [U.emb(i.guild.id, { title: `⛏️ ${p?.name || name}`, thumbnail: MC.head(p?.name || name), image: MC.body(p?.name || name), fields: f })], allowedMentions: { parse: [] } });
    } },
  { perm: null, data: new S().setName('mcstatus').setDescription('Check the Minecraft server status'),
    async execute(i) {
      const cfg = U.getConfig(i.guild.id); if (!await need(i, cfg)) return; await i.deferReply();
      const s = await MC.status(cfg), on = s?.online;
      i.editReply({ embeds: [U.emb(i.guild.id, { title: `${on ? '🟢' : '🔴'} ${cfg.minecraft.ip}`, color: on ? U.COLORS.ok : U.COLORS.err, fields: on ? [{ name: 'Players', value: `${s.players?.online ?? 0}/${s.players?.max ?? '?'}`, inline: true }, { name: 'Version', value: s.version || 'Unknown', inline: true }, { name: 'MOTD', value: (s.motd?.clean || []).join('\n') || '—' }] : [{ name: 'Status', value: s?.error ? 'Could not reach the status API.' : 'Offline' }] })] });
    } },
  { perm: null, data: new S().setName('online').setDescription('Show online players'),
    async execute(i) {
      const cfg = U.getConfig(i.guild.id); if (!await need(i, cfg)) return; await i.deferReply();
      const s = await MC.status(cfg); if (!s?.online) return U.fail(i, 'The server is offline.');
      const list = Bridge.onlinePlayers(i.guild.id).length ? Bridge.onlinePlayers(i.guild.id) : (s.players?.list || []).map(p => p.name);
      i.editReply({ embeds: [U.emb(i.guild.id, { title: `👥 Online (${s.players?.online ?? list.length}/${s.players?.max ?? '?'})`, description: list.length ? list.map(n => `• ${n}`).join('\n').slice(0, 3900) : 'No player names available (the server may hide them).' })] });
    } },
  { perm: null, data: new S().setName('serverinfo').setDescription('Minecraft server information'),
    async execute(i) {
      const cfg = U.getConfig(i.guild.id); if (!await need(i, cfg)) return; await i.deferReply();
      const s = await MC.status(cfg); if (!s?.online) return U.fail(i, 'The server is offline.');
      i.editReply({ embeds: [U.emb(i.guild.id, { title: '🗺️ Server information', fields: [
        { name: 'Address', value: `\`${cfg.minecraft.ip}${cfg.minecraft.port !== 25565 ? ':' + cfg.minecraft.port : ''}\``, inline: true }, { name: 'Version', value: s.version || '?', inline: true }, { name: 'Software', value: s.software || '?', inline: true },
        { name: 'Players', value: `${s.players?.online}/${s.players?.max}`, inline: true }, { name: 'Plugins', value: s.plugins ? `${s.plugins.length}` : 'Hidden', inline: true }, { name: 'MOTD', value: (s.motd?.clean || []).join('\n') || '—' }] })] });
    } },
];
module.exports = { commands };
