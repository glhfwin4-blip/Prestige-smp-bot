const { SlashCommandBuilder: S, ActionRowBuilder: Row, ButtonBuilder: B, ButtonStyle: BS } = require('discord.js');
const db = require('../db'), U = require('../utils'), T = require('../lib/tickets'), Bridge = require('../lib/bridge'), o = U.o;
const price = (p, code) => Math.max(0, +(p.price * (1 - (p.sale || 0) / 100) * (1 - (code?.percent || 0) / 100)).toFixed(2));
const prodAC = async i => { const f = i.options.getFocused().toLowerCase(); i.respond(Object.values(U.getConfig(i.guild.id).store.products).filter(p => p.name.toLowerCase().includes(f)).slice(0, 25).map(p => ({ name: p.name, value: p.id }))); };
const orders = () => db.col('orders');
const mine = (i, uid) => Object.values(orders()).filter(x => x && x.guild === i.guild.id && x.user === uid);
const orderRow = (id, st) => new Row().addComponents(
  new B().setCustomId(`store:verify:${id}`).setLabel('Verify payment').setEmoji('💳').setStyle(BS.Success).setDisabled(st !== 'pending'),
  new B().setCustomId(`store:deliver:${id}`).setLabel('Mark delivered').setEmoji('📦').setStyle(BS.Primary).setDisabled(st !== 'paid'),
  new B().setCustomId(`store:cancel:${id}`).setLabel('Cancel').setStyle(BS.Danger).setDisabled(st === 'delivered' || st === 'cancelled'));
const line = x => `**#${x.id}** ${x.productName} — \`${x.status}\` — $${x.price}`;
const hist = (x, t) => { x.history.push({ t: Date.now(), text: t }); db.save(); };

async function deliver(client, guild, x) {
  const p = U.getConfig(guild.id).store.products[x.product];
  if (p?.command) Bridge.queueCommand(guild.id, p.command.replace(/\{player\}/g, x.mc));
  if (p?.role) { const m = await guild.members.fetch(x.user).catch(() => null); await m?.roles.add(p.role).catch(() => {}); }
  x.status = 'delivered'; hist(x, 'Delivered'); client.users.fetch(x.user).then(u => u.send(`📦 Your order **#${x.id}** (${x.productName}) was delivered in **${guild.name}**. Enjoy!`)).catch(() => {});
}
async function refreshMsg(i, x) { const ch = i.guild.channels.cache.get(x.channel), m = ch && await ch.messages.fetch(x.message).catch(() => null); m?.edit({ components: [orderRow(x.id, x.status)] }).catch(() => {}); }

const commands = [
  { perm: null, data: new S().setName('store').setDescription('Server store')
      .addSubcommand(s => s.setName('catalogue').setDescription('Browse products'))
      .addSubcommand(s => s.setName('buy').setDescription('Buy a product').addStringOption(x => o.str('product', 'Product', true)(x).setAutocomplete(true)).addStringOption(o.str('minecraft_username', 'Your in-game name', true)).addStringOption(o.str('discount_code', 'Discount code')))
      .addSubcommand(s => s.setName('add').setDescription('Add/update a product (admin)').addStringOption(o.str('id', 'Unique id', true)).addStringOption(o.str('name', 'Name', true)).addNumberOption(x => x.setName('price').setDescription('Price').setRequired(true).setMinValue(0)).addStringOption(o.str('description', 'Description')).addStringOption(o.str('command', 'Console command on delivery, use {player}')).addRoleOption(o.role('role', 'Discord role to grant on delivery')))
      .addSubcommand(s => s.setName('remove').setDescription('Remove a product (admin)').addStringOption(x => o.str('product', 'Product', true)(x).setAutocomplete(true)))
      .addSubcommand(s => s.setName('payment').setDescription('Set payment instructions shown in order tickets (admin)').addStringOption(o.str('text', 'Instructions', true))),
    autocomplete: prodAC,
    async execute(i) {
      const cfg = U.getConfig(i.guild.id), st = cfg.store, sub = i.options.getSubcommand(), gid = i.guild.id;
      if (['add', 'remove', 'payment'].includes(sub) && !U.isAdmin(i.member)) return U.fail(i, 'Admins only.');
      if (sub === 'catalogue') { const ps = Object.values(st.products); return i.reply({ embeds: [U.emb(gid, { title: '🛍️ Store', description: ps.length ? ps.map(p => `**${p.name}** (\`${p.id}\`) — ${p.sale ? `~~$${p.price}~~ **$${price(p)}** 🔥 ${p.sale}% off` : `**$${p.price}**`}\n${p.description || ''}`).join('\n\n') : 'No products yet.', footer: 'Buy with /store buy' })] }); }
      if (sub === 'add') { const id = i.options.getString('id').toLowerCase(); st.products[id] = { ...(st.products[id] || {}), id, name: i.options.getString('name'), price: i.options.getNumber('price'), description: i.options.getString('description') || '', command: i.options.getString('command') || null, role: i.options.getRole('role')?.id || null }; db.save(); return U.ok(i, `Product **${st.products[id].name}** saved.`); }
      if (sub === 'remove') { delete st.products[i.options.getString('product')]; db.save(); return U.ok(i, 'Product removed.'); }
      if (sub === 'payment') { st.payment = i.options.getString('text'); db.save(); return U.ok(i, 'Payment instructions updated.'); }
      const p = st.products[i.options.getString('product')]; if (!p) return U.fail(i, 'Product not found.');
      const code = i.options.getString('discount_code')?.toUpperCase(), dc = code && st.codes[code];
      if (code && (!dc || (dc.exp && Date.now() > dc.exp) || (dc.uses != null && dc.used >= dc.uses))) return U.fail(i, 'That discount code is invalid or expired.');
      await i.deferReply({ flags: 64 });
      const counter = orders().counter = (orders().counter || 0) + 1, final = price(p, dc), x = { id: counter, guild: gid, user: i.user.id, mc: i.options.getString('minecraft_username'), product: p.id, productName: p.name, price: final, code: dc ? code : null, status: 'pending', history: [] };
      const r = await T.openTicket(i.guild, i.user, { id: 'store', label: 'Store Order', emoji: '🛍️', roles: [] }, { subject: `Order #${counter} — ${p.name}`, fields: [{ name: 'Product', value: p.name, inline: true }, { name: 'Price', value: `$${final}${dc ? ` (code ${code})` : ''}`, inline: true }, { name: 'Minecraft', value: x.mc, inline: true }, { name: 'Payment', value: st.payment }] });
      if (r.error) return U.fail(i, r.error);
      if (dc) { dc.used = (dc.used || 0) + 1; } x.channel = r.channel.id; const m = await r.channel.send({ content: '**Staff:** verify payment below once received.', components: [orderRow(counter, 'pending')] }); x.message = m.id;
      orders()[counter] = x; hist(x, 'Order placed'); U.sendLog(i.guild, 'ticket', U.emb(gid, { title: '🛍️ New order', description: line(x) + `\nby <@${i.user.id}> → <#${r.channel.id}>` })); U.ok(i, `Order **#${counter}** created: <#${r.channel.id}>`);
    } },
  { perm: null, data: new S().setName('order').setDescription('Orders')
      .addSubcommand(s => s.setName('history').setDescription('Your purchase history').addUserOption(o.user('user', 'User (staff only)', false)))
      .addSubcommand(s => s.setName('info').setDescription('Order details & delivery tracking').addIntegerOption(o.int('id', 'Order ID', true, 1)))
      .addSubcommand(s => s.setName('list').setDescription('List orders (staff)').addStringOption(o.str('status', 'Filter', false, ['pending', 'paid', 'delivered', 'cancelled']))),
    async execute(i) {
      const sub = i.options.getSubcommand(), gid = i.guild.id;
      if (sub === 'history') { const u = i.options.getUser('user') || i.user; if (u.id !== i.user.id && !U.isStaff(i.member)) return U.fail(i, 'Staff only.'); const l = mine(i, u.id); return i.reply({ flags: 64, embeds: [U.emb(gid, { title: `🧾 ${u.username}'s purchases`, description: l.length ? l.slice(-15).map(line).join('\n') : 'No purchases.' })] }); }
      if (sub === 'list') { if (!U.isStaff(i.member)) return U.fail(i, 'Staff only.'); const s = i.options.getString('status'), l = Object.values(orders()).filter(x => x?.guild === gid && (!s || x.status === s)); return i.reply({ flags: 64, embeds: [U.emb(gid, { title: '📋 Orders', description: l.length ? l.slice(-20).map(x => `${line(x)} — <@${x.user}>`).join('\n') : 'None.' })] }); }
      const x = orders()[i.options.getInteger('id')]; if (!x || x.guild !== gid || (x.user !== i.user.id && !U.isStaff(i.member))) return U.fail(i, 'Order not found.');
      i.reply({ flags: 64, embeds: [U.emb(gid, { title: `Order #${x.id} — ${x.productName}`, fields: [{ name: 'Status', value: x.status, inline: true }, { name: 'Price', value: `$${x.price}`, inline: true }, { name: 'Minecraft', value: x.mc, inline: true }, { name: 'Timeline', value: x.history.map(h => `<t:${Math.floor(h.t / 1000)}:f> — ${h.text}`).join('\n') }] })] });
    } },
  { perm: 'admin', data: new S().setName('discount').setDescription('Discount codes')
      .addSubcommand(s => s.setName('create').setDescription('Create a code').addStringOption(o.str('code', 'Code', true)).addIntegerOption(o.int('percent', 'Percent off', true, 1, 100)).addIntegerOption(o.int('uses', 'Max uses', false, 1)).addIntegerOption(o.int('days', 'Valid for N days', false, 1)))
      .addSubcommand(s => s.setName('delete').setDescription('Delete a code').addStringOption(o.str('code', 'Code', true)))
      .addSubcommand(s => s.setName('list').setDescription('List codes')),
    async execute(i) {
      const c = U.getConfig(i.guild.id).store.codes, sub = i.options.getSubcommand();
      if (sub === 'list') return i.reply({ flags: 64, embeds: [U.emb(i.guild.id, { title: 'Discount codes', description: Object.entries(c).map(([k, v]) => `\`${k}\` — ${v.percent}% • ${v.used || 0}/${v.uses ?? '∞'} used${v.exp ? ` • expires <t:${Math.floor(v.exp / 1000)}:R>` : ''}`).join('\n') || 'None.' })] });
      const k = i.options.getString('code').toUpperCase();
      if (sub === 'delete') { delete c[k]; db.save(); return U.ok(i, 'Code deleted.'); }
      c[k] = { percent: i.options.getInteger('percent'), uses: i.options.getInteger('uses'), used: 0, exp: i.options.getInteger('days') ? Date.now() + i.options.getInteger('days') * 864e5 : null }; db.save(); U.ok(i, `Code \`${k}\` created (${c[k].percent}% off).`);
    } },
  { perm: 'admin', data: new S().setName('sale').setDescription('Run a sale on a product')
      .addSubcommand(s => s.setName('start').setDescription('Start a sale and announce it').addStringOption(x => o.str('product', 'Product', true)(x).setAutocomplete(true)).addIntegerOption(o.int('percent', 'Percent off', true, 1, 99)).addStringOption(o.str('message', 'Extra announcement text')))
      .addSubcommand(s => s.setName('end').setDescription('End a sale').addStringOption(x => o.str('product', 'Product', true)(x).setAutocomplete(true))),
    autocomplete: prodAC,
    async execute(i) {
      const cfg = U.getConfig(i.guild.id), p = cfg.store.products[i.options.getString('product')]; if (!p) return U.fail(i, 'Product not found.');
      if (i.options.getSubcommand() === 'end') { p.sale = 0; db.save(); return U.ok(i, `Sale ended for **${p.name}**.`); }
      p.sale = i.options.getInteger('percent'); db.save();
      const ch = cfg.channels.sales && i.guild.channels.cache.get(cfg.channels.sales); await ch?.send({ content: '@everyone', embeds: [U.emb(i.guild.id, { title: `🔥 SALE: ${p.name}`, description: `**${p.sale}% OFF!** ~~$${p.price}~~ → **$${price(p)}**\n${i.options.getString('message') || ''}\n\nUse \`/store buy\` to grab it!`, color: U.COLORS.warn })], allowedMentions: { parse: ['everyone'] } });
      U.ok(i, `Sale started${ch ? ' and announced' : ' (set a sales channel with /setup channels to announce)'}.`);
    } },
];

const components = {
  store: async (i, [action, id]) => {
    if (!U.isStaff(i.member)) return i.reply({ content: 'Staff only.', flags: 64 });
    const x = orders()[id]; if (!x) return i.reply({ content: 'Order not found.', flags: 64 });
    if (action === 'verify' && x.status === 'pending') { x.status = 'paid'; hist(x, `Payment verified by ${i.user.username}`); U.bumpStaff(i.guild.id, i.user.id, 'actions'); i.client.users.fetch(x.user).then(u => u.send(`💳 Payment for order **#${x.id}** was verified. Delivery is next!`)).catch(() => {}); }
    else if (action === 'deliver' && x.status === 'paid') { await deliver(i.client, i.guild, x); U.bumpStaff(i.guild.id, i.user.id, 'actions'); }
    else if (action === 'cancel' && x.status !== 'delivered') { x.status = 'cancelled'; hist(x, `Cancelled by ${i.user.username}`); }
    else return i.reply({ content: 'That action is not available right now.', flags: 64 });
    await i.update({ components: [orderRow(x.id, x.status)] }); i.channel.send({ embeds: [U.emb(i.guild.id, { description: `Order **#${x.id}** → **${x.status}** (by <@${i.user.id}>)` })] });
    U.sendLog(i.guild, 'ticket', U.emb(i.guild.id, { title: '🛍️ Order update', description: line(x) }));
  },
};
module.exports = { commands, components };
