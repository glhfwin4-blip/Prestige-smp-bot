const { SlashCommandBuilder: S, ModalBuilder, TextInputBuilder: TI, TextInputStyle: TS, ActionRowBuilder: Row, ButtonBuilder: B, ButtonStyle: BS, ChannelType } = require('discord.js');
const db = require('../db'), U = require('../utils'), T = require('../lib/tickets'), o = U.o;
const ticketOf = i => db.col('tickets')[i.channel.id];
const catOpt = o.str('category', 'Ticket category', true); const withAC = x => { catOpt(x); x.setAutocomplete(true); return x; };

async function showModal(i, catId) {
  const cat = U.getConfig(i.guild.id).ticket.categories.find(c => c.id === catId);
  if (!cat) return i.reply({ content: 'That category no longer exists.', flags: 64 });
  return i.showModal(new ModalBuilder().setCustomId(`ticket:modal:${catId}`).setTitle(cat.label.slice(0, 45)).addComponents(
    new Row().addComponents(new TI().setCustomId('subject').setLabel('Subject').setStyle(TS.Short).setMaxLength(100).setRequired(true)),
    new Row().addComponents(new TI().setCustomId('details').setLabel('Describe your issue').setStyle(TS.Paragraph).setMaxLength(1000).setRequired(true))));
}

const commands = [
  { perm: 'staff', data: new S().setName('ticket').setDescription('Ticket tools')
      .addSubcommand(s => s.setName('panel').setDescription('Post the ticket panel (admin)').addChannelOption(o.chan('channel', 'Where to post (default: here)')))
      .addSubcommand(s => s.setName('close').setDescription('Close this ticket').addStringOption(o.str('reason', 'Reason')))
      .addSubcommand(s => s.setName('claim').setDescription('Claim this ticket'))
      .addSubcommand(s => s.setName('add').setDescription('Add a user to this ticket').addUserOption(o.user()))
      .addSubcommand(s => s.setName('remove').setDescription('Remove a user from this ticket').addUserOption(o.user())),
    async execute(i) {
      const sub = i.options.getSubcommand();
      if (sub === 'panel') {
        if (!U.isAdmin(i.member)) return U.fail(i, 'Only admins can post the panel.');
        const ch = i.options.getChannel('channel') || i.channel; await ch.send(T.panelPayload(i.guild)); return U.ok(i, `Panel posted in <#${ch.id}>.`, true);
      }
      const t = ticketOf(i); if (!t || t.closed) return U.fail(i, 'This command only works inside an open ticket.');
      if (!T.canManage(i.member, t)) return U.fail(i, 'Only staff can manage tickets.');
      if (sub === 'close') { await U.ok(i, 'Closing ticket…'); return T.closeTicket(i.channel, i.user, i.options.getString('reason') || 'No reason provided'); }
      if (sub === 'claim') {
        if (t.claimed) return U.fail(i, `Already claimed by <@${t.claimed}>.`);
        t.claimed = i.user.id; db.save(); U.bumpStaff(i.guild.id, i.user.id, 'claims'); return U.ok(i, `<@${i.user.id}> claimed this ticket.`);
      }
      const u = i.options.getUser('user');
      if (sub === 'add') { await i.channel.permissionOverwrites.edit(u, { ViewChannel: true, SendMessages: true, ReadMessageHistory: true, AttachFiles: true }); return U.ok(i, `Added <@${u.id}> to the ticket.`); }
      if (u.id === t.user) return U.fail(i, "You can't remove the ticket owner.");
      await i.channel.permissionOverwrites.delete(u); U.ok(i, `Removed <@${u.id}> from the ticket.`);
    } },
  { perm: 'admin', data: new S().setName('ticketrole').setDescription('Choose which roles can see each ticket category')
      .addSubcommand(s => s.setName('add').setDescription('Allow a role to see a category').addStringOption(withAC).addRoleOption(o.role('role', 'Role', true)))
      .addSubcommand(s => s.setName('remove').setDescription('Remove a role from a category').addStringOption(withAC).addRoleOption(o.role('role', 'Role', true)))
      .addSubcommand(s => s.setName('clear').setDescription('Reset a category to the default staff roles').addStringOption(withAC))
      .addSubcommand(s => s.setName('list').setDescription('Show roles per category')),
    async autocomplete(i) {
      const f = i.options.getFocused().toLowerCase();
      i.respond(U.getConfig(i.guild.id).ticket.categories.filter(c => c.label.toLowerCase().includes(f)).slice(0, 25).map(c => ({ name: c.label, value: c.id })));
    },
    async execute(i) {
      const cfg = U.getConfig(i.guild.id), sub = i.options.getSubcommand();
      if (sub === 'list') return i.reply({ embeds: [U.emb(i.guild.id, { title: 'Ticket category roles', description: cfg.ticket.categories.map(c => `${c.emoji || '🎫'} **${c.label}** — ${c.roles.length ? c.roles.map(r => `<@&${r}>`).join(' ') : '*default staff roles*'}`).join('\n') })], allowedMentions: { parse: [] } });
      const cat = cfg.ticket.categories.find(c => c.id === i.options.getString('category')); if (!cat) return U.fail(i, 'Unknown category.');
      const role = i.options.getRole('role');
      if (sub === 'add') { if (!cat.roles.includes(role.id)) cat.roles.push(role.id); }
      else if (sub === 'remove') cat.roles = cat.roles.filter(r => r !== role.id); else cat.roles = [];
      db.save(); U.dashLog(i, `Ticket roles for **${cat.label}** ${sub} ${role ? `<@&${role.id}>` : ''}`);
      U.ok(i, `**${cat.label}** roles: ${cat.roles.length ? cat.roles.map(r => `<@&${r}>`).join(' ') : 'default staff roles'}`);
    } },
  { perm: 'admin', data: new S().setName('ticketcategory').setDescription('Manage ticket categories')
      .addSubcommand(s => s.setName('add').setDescription('Add a category').addStringOption(o.str('label', 'Name', true)).addStringOption(o.str('emoji', 'Emoji')).addStringOption(o.str('description', 'Short description')))
      .addSubcommand(s => s.setName('remove').setDescription('Remove a category').addStringOption(withAC))
      .addSubcommand(s => s.setName('list').setDescription('List categories')),
    async autocomplete(i) { return commands[1].autocomplete(i); },
    async execute(i) {
      const cfg = U.getConfig(i.guild.id), sub = i.options.getSubcommand(), cats = cfg.ticket.categories;
      if (sub === 'list') return i.reply({ embeds: [U.emb(i.guild.id, { title: 'Ticket categories', description: cats.map(c => `${c.emoji || '🎫'} **${c.label}** (\`${c.id}\`)`).join('\n') })] });
      if (sub === 'add') {
        const label = i.options.getString('label'), id = label.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'cat';
        if (cats.length >= 25 || cats.some(c => c.id === id)) return U.fail(i, 'Max 25 categories, and names must be unique.');
        cats.push({ id, label: label.slice(0, 80), emoji: i.options.getString('emoji') || '🎫', description: i.options.getString('description') || '', roles: [] });
      } else { if (cats.length <= 1) return U.fail(i, 'You need at least one category.'); cfg.ticket.categories = cats.filter(c => c.id !== i.options.getString('category')); }
      db.save(); U.dashLog(i, `Ticket category ${sub}`); U.ok(i, 'Done. Re-post the panel with `/ticket panel` to update it.');
    } },
];

const components = {
  ticket: async (i, [action, ...a]) => {
    if (action === 'open') return showModal(i, a[0]);
    if (action === 'select') return showModal(i, i.values[0]);
    if (action === 'modal') {
      await i.deferReply({ flags: 64 });
      const cat = U.getConfig(i.guild.id).ticket.categories.find(c => c.id === a[0]); if (!cat) return U.fail(i, 'That category no longer exists.');
      const r = await T.openTicket(i.guild, i.user, cat, { subject: i.fields.getTextInputValue('subject'), details: i.fields.getTextInputValue('details') });
      return r.error ? U.fail(i, r.error) : U.ok(i, `Your ticket is open: <#${r.channel.id}>`);
    }
    if (action === 'rate') {
      const [gid, num, n] = a, t = Object.values(db.col('tickets')).find(x => x.guild === gid && x.num === +num);
      if (!t || t.rating) return i.update({ components: [] });
      t.rating = +n; db.save();
      if (t.claimed) { const s = db.col('staffstats')[`${gid}:${t.claimed}`]; if (s) { s.ratings.push(+n); db.save(); } }
      const g = i.client.guilds.cache.get(gid);
      if (g) U.sendLog(g, 'ticket', U.emb(gid, { title: '⭐ Ticket rated', description: `Ticket #${num} rated **${n}/5** by <@${t.user}>${t.claimed ? ` (handled by <@${t.claimed}>)` : ''}` }));
      return i.update({ components: [], content: `Thanks for your feedback — you rated **${n}/5** ⭐` });
    }
    const t = ticketOf(i); if (!t || t.closed) return i.reply({ content: 'This ticket is not active.', flags: 64 });
    if (action === 'claim') {
      if (!T.canManage(i.member, t)) return i.reply({ content: 'Only staff can claim tickets.', flags: 64 });
      if (t.user === i.user.id) return i.reply({ content: "You can't claim your own ticket.", flags: 64 });
      t.claimed = i.user.id; db.save(); U.bumpStaff(i.guild.id, i.user.id, 'claims');
      await i.update({ components: [T.ticketRow(i.member.displayName)] });
      i.channel.send({ embeds: [U.emb(i.guild.id, { description: `🙋 <@${i.user.id}> has claimed this ticket.`, color: U.COLORS.ok })] });
      return U.sendLog(i.guild, 'ticket', U.emb(i.guild.id, { title: '🙋 Ticket claimed', description: `<#${i.channel.id}> claimed by <@${i.user.id}>` }));
    }
    if (action === 'close') {
      if (!T.canManage(i.member, t) && i.user.id !== t.user) return i.reply({ content: 'You cannot close this ticket.', flags: 64 });
      return i.reply({ content: 'Close this ticket?', flags: 64, components: [new Row().addComponents(new B().setCustomId('ticket:confirm').setLabel('Confirm close').setStyle(BS.Danger))] });
    }
    if (action === 'confirm') { await i.update({ content: 'Closing…', components: [] }); return T.closeTicket(i.channel, i.user, 'Closed via button'); }
  },
};
module.exports = { commands, components };
