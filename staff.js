const { SlashCommandBuilder: S, ModalBuilder, TextInputBuilder: TI, TextInputStyle: TS, ActionRowBuilder: Row, ButtonBuilder: B, ButtonStyle: BS } = require('discord.js');
const db = require('../db'), U = require('../utils'), o = U.o;
const HIGHER = ['promote', 'demote', 'warn', 'note', 'notes', 'quota-set', 'announce', 'role-add', 'role-remove'];
const avg = a => a?.length ? (a.reduce((x, y) => x + y, 0) / a.length).toFixed(2) : 'N/A';
const sc = s => (s.weeks[U.weekKey()] || 0);
const reqRow = (kind, id, a = 'Approve', d = 'Deny') => new Row().addComponents(new B().setCustomId(`${kind}:yes:${id}`).setLabel(a).setStyle(BS.Success), new B().setCustomId(`${kind}:no:${id}`).setLabel(d).setStyle(BS.Danger));

const commands = [
  { perm: null, data: new S().setName('apply').setDescription('Apply for staff'),
    async execute(i) {
      if (!U.getConfig(i.guild.id).channels.applications) return U.fail(i, 'Staff applications are not set up yet.');
      const pend = Object.values(db.col('apps')).find(a => a.guild === i.guild.id && a.user === i.user.id && a.status === 'pending');
      if (pend) return U.fail(i, 'You already have a pending application.');
      const f = (id, l, st = TS.Short) => new Row().addComponents(new TI().setCustomId(id).setLabel(l).setStyle(st).setRequired(true).setMaxLength(st === TS.Short ? 100 : 800));
      i.showModal(new ModalBuilder().setCustomId('staffapp:modal').setTitle('Staff Application').addComponents(f('age', 'Age'), f('tz', 'Timezone'), f('exp', 'Previous experience', TS.Paragraph), f('why', 'Why do you want to join staff?', TS.Paragraph)));
    } },
  { perm: 'staff', data: new S().setName('staff').setDescription('Staff management')
      .addSubcommand(s => s.setName('promote').setDescription('Promote a staff member').addUserOption(o.user()).addRoleOption(o.role('role', 'New role', true)).addStringOption(o.str('reason', 'Reason')))
      .addSubcommand(s => s.setName('demote').setDescription('Demote a staff member').addUserOption(o.user()).addRoleOption(o.role('role', 'Role to remove', true)).addStringOption(o.str('reason', 'Reason')))
      .addSubcommand(s => s.setName('warn').setDescription('Warn a staff member').addUserOption(o.user()).addStringOption(o.str('reason', 'Reason', true)))
      .addSubcommand(s => s.setName('note').setDescription('Add a private staff note').addUserOption(o.user()).addStringOption(o.str('note', 'Note', true)))
      .addSubcommand(s => s.setName('notes').setDescription('View notes and warnings for a staff member').addUserOption(o.user()))
      .addSubcommand(s => s.setName('stats').setDescription('Staff performance statistics').addUserOption(o.user('user', 'Staff member', false)))
      .addSubcommand(s => s.setName('leaderboard').setDescription('Staff activity leaderboard'))
      .addSubcommand(s => s.setName('quota-set').setDescription('Set weekly activity quota').addIntegerOption(o.int('amount', 'Weekly actions required', true, 0, 1000)))
      .addSubcommand(s => s.setName('quota-check').setDescription('Check who met this week\'s quota'))
      .addSubcommand(s => s.setName('leave').setDescription('Request staff leave').addStringOption(o.str('from', 'Start date (e.g. 2026-12-20)', true)).addStringOption(o.str('until', 'End date', true)).addStringOption(o.str('reason', 'Reason', true)))
      .addSubcommand(s => s.setName('announce').setDescription('Send a staff announcement').addStringOption(o.str('message', 'Announcement', true)).addBooleanOption(o.bool('ping', 'Ping staff roles')))
      .addSubcommand(s => s.setName('role-add').setDescription('Give a staff role').addUserOption(o.user()).addRoleOption(o.role('role', 'Role', true)))
      .addSubcommand(s => s.setName('role-remove').setDescription('Remove a staff role').addUserOption(o.user()).addRoleOption(o.role('role', 'Role', true))),
    async execute(i) {
      const sub = i.options.getSubcommand(), cfg = U.getConfig(i.guild.id), gid = i.guild.id;
      if (HIGHER.includes(sub) && !U.isHigher(i.member)) return U.fail(i, 'Only higher-ups/admins can use this.');
      const log = (t, d) => U.sendLog(i.guild, 'staff', U.emb(gid, { title: t, description: d }));
      if (['promote', 'demote', 'role-add', 'role-remove'].includes(sub)) {
        const m = i.options.getMember('user'), role = i.options.getRole('role'); if (!m) return U.fail(i, 'Member not found.');
        if (role.position >= i.member.roles.highest.position && i.user.id !== i.guild.ownerId) return U.fail(i, "That role is above your highest role.");
        if (!role.editable) return U.fail(i, "I can't manage that role (it's above my role).");
        const add = sub === 'promote' || sub === 'role-add'; await (add ? m.roles.add(role) : m.roles.remove(role));
        const r = i.options.getString('reason') || 'No reason given';
        if (sub === 'promote' || sub === 'demote') {
          const e = U.emb(gid, { title: add ? '📈 Staff promotion' : '📉 Staff demotion', description: `<@${m.id}> ${add ? 'promoted to' : 'demoted from'} <@&${role.id}>\n**Reason:** ${r}`, color: add ? U.COLORS.ok : U.COLORS.err });
          const ch = cfg.channels.staffAnnounce && i.guild.channels.cache.get(cfg.channels.staffAnnounce); ch?.send({ embeds: [e], allowedMentions: { parse: [] } });
        }
        log('Staff role change', `<@${i.user.id}> ${sub} <@${m.id}> → <@&${role.id}>`); return U.ok(i, `${sub} applied to **${m.user.username}** (${role.name}).`);
      }
      if (sub === 'warn' || sub === 'note') {
        const u = i.options.getUser('user'), w = db.col('staffwarns')[`${gid}:${u.id}`] ??= [];
        w.push({ type: sub, text: i.options.getString(sub === 'warn' ? 'reason' : 'note'), by: i.user.id, date: Date.now() }); db.save();
        if (sub === 'warn') u.send({ embeds: [U.emb(gid, { title: `Staff warning — ${i.guild.name}`, description: w[w.length - 1].text, color: U.COLORS.warn })] }).catch(() => {});
        log(`Staff ${sub}`, `<@${i.user.id}> → <@${u.id}>: ${w[w.length - 1].text}`); return U.ok(i, `Staff ${sub} recorded for **${u.username}**.`, true);
      }
      if (sub === 'notes') {
        const u = i.options.getUser('user'), w = db.col('staffwarns')[`${gid}:${u.id}`] || [];
        return i.reply({ flags: 64, embeds: [U.emb(gid, { title: `Staff record: ${u.username}`, description: w.length ? w.slice(-15).map(x => `${x.type === 'warn' ? '⚠️' : '📝'} ${x.text} — <@${x.by}> <t:${Math.floor(x.date / 1000)}:d>`).join('\n') : 'Nothing on record.' })] });
      }
      if (sub === 'stats') {
        const u = i.options.getUser('user') || i.user, s = db.col('staffstats')[`${gid}:${u.id}`];
        if (!s) return U.fail(i, 'No activity recorded for that user yet.');
        return i.reply({ embeds: [U.emb(gid, { title: `Staff stats: ${u.username}`, thumbnail: u.displayAvatarURL(), fields: [
          { name: 'Mod actions', value: `${s.actions}`, inline: true }, { name: 'Tickets closed', value: `${s.tickets}`, inline: true }, { name: 'Tickets claimed', value: `${s.claims}`, inline: true },
          { name: 'Messages', value: `${s.messages}`, inline: true }, { name: 'Avg rating', value: avg(s.ratings), inline: true }, { name: 'This week', value: `${sc(s)}/${cfg.staff.quota}`, inline: true },
          { name: 'Last active', value: s.last ? `<t:${Math.floor(s.last / 1000)}:R>` : 'Never' }] })] });
      }
      if (sub === 'leaderboard') {
        const rows = Object.entries(db.col('staffstats')).filter(([k]) => k.startsWith(gid + ':')).map(([k, s]) => ({ id: k.split(':')[1], score: s.actions + s.tickets * 2 + s.claims, s })).sort((a, b) => b.score - a.score).slice(0, 10);
        return i.reply({ embeds: [U.emb(gid, { title: '🏆 Staff leaderboard', description: rows.length ? rows.map((r, n) => `**${n + 1}.** <@${r.id}> — ${r.score} pts (⭐ ${avg(r.s.ratings)})`).join('\n') : 'No data yet.' })], allowedMentions: { parse: [] } });
      }
      if (sub === 'quota-set') { cfg.staff.quota = i.options.getInteger('amount'); db.save(); U.dashLog(i, `Staff quota set to ${cfg.staff.quota}`); return U.ok(i, `Weekly quota set to **${cfg.staff.quota}**.`); }
      if (sub === 'quota-check') {
        await i.guild.members.fetch();
        const staff = i.guild.members.cache.filter(m => !m.user.bot && U.isStaff(m)), st = db.col('staffstats');
        const rows = staff.map(m => ({ id: m.id, n: sc(st[`${gid}:${m.id}`] || { weeks: {} }) })), met = rows.filter(r => r.n >= cfg.staff.quota), miss = rows.filter(r => r.n < cfg.staff.quota);
        return i.reply({ embeds: [U.emb(gid, { title: `Quota check (${cfg.staff.quota}/week)`, fields: [{ name: `✅ Met (${met.length})`, value: met.map(r => `<@${r.id}> ${r.n}`).join('\n').slice(0, 1000) || 'None' }, { name: `❌ Missed (${miss.length})`, value: miss.map(r => `<@${r.id}> ${r.n}`).join('\n').slice(0, 1000) || 'None' }] })], allowedMentions: { parse: [] } });
      }
      if (sub === 'leave') {
        const ch = cfg.channels.staffLeave && i.guild.channels.cache.get(cfg.channels.staffLeave); if (!ch) return U.fail(i, 'Staff leave channel is not configured (`/setup channels`).');
        const id = (db.col('leaves').counter = (db.col('leaves').counter || 0) + 1), rec = db.col('leaves')[id] = { guild: gid, user: i.user.id, from: i.options.getString('from'), until: i.options.getString('until'), reason: i.options.getString('reason'), status: 'pending' }; db.save();
        await ch.send({ embeds: [U.emb(gid, { title: `🏖️ Leave request #${id}`, fields: [{ name: 'Staff', value: `<@${i.user.id}>` }, { name: 'From → Until', value: `${rec.from} → ${rec.until}` }, { name: 'Reason', value: rec.reason }] })], components: [reqRow('staffleave', id)] });
        return U.ok(i, 'Leave request submitted.', true);
      }
      if (sub === 'announce') {
        const ch = cfg.channels.staffAnnounce && i.guild.channels.cache.get(cfg.channels.staffAnnounce); if (!ch) return U.fail(i, 'Staff announcement channel is not configured.');
        const ping = i.options.getBoolean('ping') ? [...cfg.roles.staff, ...cfg.roles.mod, ...cfg.roles.higherup] : [];
        await ch.send({ content: ping.map(r => `<@&${r}>`).join(' ') || undefined, embeds: [U.emb(gid, { title: '📢 Staff announcement', description: i.options.getString('message'), footer: `From ${i.user.username}` })], allowedMentions: { roles: ping } });
        return U.ok(i, 'Announcement sent.', true);
      }
    } },
];

const components = {
  staffapp: async (i, [action, id]) => {
    const cfg = U.getConfig(i.guild.id);
    if (action === 'modal') {
      const f = x => i.fields.getTextInputValue(x), n = (db.col('apps').counter = (db.col('apps').counter || 0) + 1);
      db.col('apps')[n] = { guild: i.guild.id, user: i.user.id, status: 'pending' }; db.save();
      const ch = i.guild.channels.cache.get(cfg.channels.applications); if (!ch) return i.reply({ content: 'Applications channel missing.', flags: 64 });
      await ch.send({ embeds: [U.emb(i.guild.id, { title: `📝 Staff application #${n}`, thumbnail: i.user.displayAvatarURL(), fields: [{ name: 'Applicant', value: `<@${i.user.id}> (${i.user.username})` }, { name: 'Age', value: f('age'), inline: true }, { name: 'Timezone', value: f('tz'), inline: true }, { name: 'Experience', value: f('exp') }, { name: 'Why', value: f('why') }] })], components: [reqRow('staffapp', n, 'Accept', 'Decline')], allowedMentions: { parse: [] } });
      return i.reply({ content: '✅ Application submitted! You will be notified of the result.', flags: 64 });
    }
    if (!U.isHigher(i.member)) return i.reply({ content: 'Only higher-ups can review applications.', flags: 64 });
    const a = db.col('apps')[id]; if (!a || a.status !== 'pending') return i.reply({ content: 'Already handled.', flags: 64 });
    a.status = action === 'yes' ? 'accepted' : 'declined'; a.by = i.user.id; db.save();
    const m = await i.guild.members.fetch(a.user).catch(() => null), role = cfg.roles.staff[0];
    if (action === 'yes' && m && role) await m.roles.add(role).catch(() => {});
    i.client.users.fetch(a.user).then(u => u.send({ embeds: [U.emb(i.guild.id, { title: `Your staff application was ${a.status}`, description: action === 'yes' ? `Congratulations! Welcome to the team at **${i.guild.name}**.` : `Thanks for applying to **${i.guild.name}**. You are welcome to apply again later.`, color: action === 'yes' ? U.COLORS.ok : U.COLORS.err })] })).catch(() => {});
    const e = new (require('discord.js').EmbedBuilder)(i.message.embeds[0]).setColor(action === 'yes' ? U.COLORS.ok : U.COLORS.err).setFooter({ text: `${a.status} by ${i.user.username}` });
    U.sendLog(i.guild, 'staff', U.emb(i.guild.id, { title: `Application ${a.status}`, description: `<@${a.user}> — by <@${i.user.id}>` }));
    return i.update({ embeds: [e], components: [] });
  },
  staffleave: async (i, [action, id]) => {
    if (!U.isHigher(i.member)) return i.reply({ content: 'Only higher-ups can review leave requests.', flags: 64 });
    const l = db.col('leaves')[id]; if (!l || l.status !== 'pending') return i.reply({ content: 'Already handled.', flags: 64 });
    l.status = action === 'yes' ? 'approved' : 'denied'; db.save();
    i.client.users.fetch(l.user).then(u => u.send(`Your staff leave request (#${id}) was **${l.status}**.`)).catch(() => {});
    const e = new (require('discord.js').EmbedBuilder)(i.message.embeds[0]).setColor(action === 'yes' ? U.COLORS.ok : U.COLORS.err).setFooter({ text: `${l.status} by ${i.user.username}` });
    return i.update({ embeds: [e], components: [] });
  },
};
module.exports = { commands, components };
