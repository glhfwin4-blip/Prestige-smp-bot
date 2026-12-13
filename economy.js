const { SlashCommandBuilder: S } = require('discord.js');
const db = require('../db'), U = require('../utils'), o = U.o;
const cur = i => U.getConfig(i.guild.id).economy.currency;
const cd = (u, key, ms) => { const left = (u.cd[key] || 0) + ms - Date.now(); if (left > 0) return left; u.cd[key] = Date.now(); return 0; };
const wait = (i, left) => U.fail(i, `Slow down! Try again in **${U.fmtDur(left)}**.`);
const elog = (i, t) => U.sendLog(i.guild, 'economy', U.emb(i.guild.id, { description: t }));
const shopItem = (cfg, q) => cfg.economy.shop.find(x => x.id === q.toLowerCase() || x.name.toLowerCase() === q.toLowerCase());
const itemAC = async i => { const f = i.options.getFocused().toLowerCase(); i.respond(U.getConfig(i.guild.id).economy.shop.filter(x => x.name.toLowerCase().includes(f)).slice(0, 25).map(x => ({ name: x.name, value: x.id }))); };
const JOBS = ['mined diamonds', 'farmed wheat', 'fought a creeper', 'traded with villagers', 'built a house', 'fished at the pier', 'explored a mineshaft'];

const commands = [
  { data: new S().setName('balance').setDescription('Check your balance').addUserOption(o.user('user', 'User', false)),
    async execute(i) { const u = i.options.getUser('user') || i.user, d = U.getUser(i.guild.id, u.id), c = cur(i);
      i.reply({ embeds: [U.emb(i.guild.id, { title: `${u.username}'s balance`, fields: [{ name: 'Wallet', value: `${c} ${d.bal.toLocaleString()}`, inline: true }, { name: 'Bank', value: `${c} ${d.bank.toLocaleString()}`, inline: true }, { name: 'Net worth', value: `${c} ${(d.bal + d.bank).toLocaleString()}`, inline: true }] })] }); } },
  { data: new S().setName('pay').setDescription('Pay another member').addUserOption(o.user()).addStringOption(o.str('amount', 'Amount (number, half, all)', true)),
    async execute(i) {
      const t = i.options.getUser('user'); if (t.bot || t.id === i.user.id) return U.fail(i, 'Pick another (human) member.');
      const a = U.getUser(i.guild.id, i.user.id), n = U.parseAmount(i.options.getString('amount'), a.bal);
      if (!n || n < 1) return U.fail(i, 'Invalid amount.'); if (n > a.bal) return U.fail(i, "You don't have that much in your wallet.");
      a.bal -= n; U.getUser(i.guild.id, t.id).bal += n; db.save(); elog(i, `💸 <@${i.user.id}> paid <@${t.id}> ${n}`); U.ok(i, `Paid **${cur(i)} ${n.toLocaleString()}** to <@${t.id}>.`);
    } },
  { data: new S().setName('daily').setDescription('Claim your daily reward'),
    async execute(i) {
      const u = U.getUser(i.guild.id, i.user.id), cfg = U.getConfig(i.guild.id), left = cd(u, 'daily', 864e5); if (left) return wait(i, left);
      u.streak = (Date.now() - (u.lastDaily || 0) < 1728e5) ? u.streak + 1 : 1; u.lastDaily = Date.now();
      const r = cfg.economy.daily + Math.min(u.streak, 30) * 50; u.bal += r; db.save(); U.ok(i, `You claimed **${cur(i)} ${r.toLocaleString()}**! 🔥 Streak: **${u.streak}** day(s).`);
    } },
  { data: new S().setName('weekly').setDescription('Claim your weekly reward'),
    async execute(i) { const u = U.getUser(i.guild.id, i.user.id), left = cd(u, 'weekly', 6048e5); if (left) return wait(i, left); const r = U.getConfig(i.guild.id).economy.weekly; u.bal += r; db.save(); U.ok(i, `You claimed your weekly **${cur(i)} ${r.toLocaleString()}**!`); } },
  { data: new S().setName('work').setDescription('Work for some coins'),
    async execute(i) { const u = U.getUser(i.guild.id, i.user.id), left = cd(u, 'work', 36e5); if (left) return wait(i, left); const r = U.rand(100, 400); u.bal += r; U.dailyProg(u).works++; db.save(); U.ok(i, `You ${U.pick(JOBS)} and earned **${cur(i)} ${r}**.`); } },
  { data: new S().setName('beg').setDescription('Beg for coins'),
    async execute(i) { const u = U.getUser(i.guild.id, i.user.id), left = cd(u, 'beg', 6e4); if (left) return wait(i, left);
      if (Math.random() < 0.4) return U.fail(i, 'Nobody gave you anything. 😔'); const r = U.rand(10, 80); u.bal += r; db.save(); U.ok(i, `A kind villager gave you **${cur(i)} ${r}**.`); } },
  { data: new S().setName('deposit').setDescription('Deposit coins into the bank').addStringOption(o.str('amount', 'Amount (number, half, all)', true)),
    async execute(i) { const u = U.getUser(i.guild.id, i.user.id), n = U.parseAmount(i.options.getString('amount'), u.bal); if (!n || n < 1 || n > u.bal) return U.fail(i, 'Invalid amount.'); u.bal -= n; u.bank += n; db.save(); U.ok(i, `Deposited **${cur(i)} ${n.toLocaleString()}**.`); } },
  { data: new S().setName('withdraw').setDescription('Withdraw coins from the bank').addStringOption(o.str('amount', 'Amount (number, half, all)', true)),
    async execute(i) { const u = U.getUser(i.guild.id, i.user.id), n = U.parseAmount(i.options.getString('amount'), u.bank); if (!n || n < 1 || n > u.bank) return U.fail(i, 'Invalid amount.'); u.bank -= n; u.bal += n; db.save(); U.ok(i, `Withdrew **${cur(i)} ${n.toLocaleString()}**.`); } },
  { data: new S().setName('shop').setDescription('View the shop or buy an item').addStringOption(x => o.str('item', 'Item to buy')(x).setAutocomplete(true)).addIntegerOption(o.int('quantity', 'Quantity', false, 1, 100)), autocomplete: itemAC,
    async execute(i) {
      const cfg = U.getConfig(i.guild.id), q = i.options.getString('item'), c = cur(i);
      if (!q) return i.reply({ embeds: [U.emb(i.guild.id, { title: '🛒 Shop', description: cfg.economy.shop.map(x => `${x.emoji || '📦'} **${x.name}** (\`${x.id}\`) — ${c} ${x.price.toLocaleString()}`).join('\n') || 'The shop is empty.', footer: 'Buy with /shop item:<name> • Sell with /sell' })] });
      const it = shopItem(cfg, q); if (!it) return U.fail(i, 'Item not found.');
      const n = i.options.getInteger('quantity') || 1, u = U.getUser(i.guild.id, i.user.id), cost = it.price * n;
      if (u.bal < cost) return U.fail(i, `You need **${c} ${cost.toLocaleString()}** but only have ${c} ${u.bal.toLocaleString()}.`);
      u.bal -= cost; u.inv[it.id] = (u.inv[it.id] || 0) + n; db.save(); elog(i, `🛒 <@${i.user.id}> bought ${n}× ${it.name} for ${cost}`); U.ok(i, `Bought **${n}× ${it.name}** for ${c} ${cost.toLocaleString()}.`);
    } },
  { data: new S().setName('inventory').setDescription('View your inventory').addUserOption(o.user('user', 'User', false)),
    async execute(i) {
      const u = i.options.getUser('user') || i.user, d = U.getUser(i.guild.id, u.id), shop = U.getConfig(i.guild.id).economy.shop;
      const lines = Object.entries(d.inv).filter(([, n]) => n > 0).map(([id, n]) => { const x = shop.find(s => s.id === id); return `${x?.emoji || '📦'} **${x?.name || id}** × ${n}`; });
      i.reply({ embeds: [U.emb(i.guild.id, { title: `🎒 ${u.username}'s inventory`, description: lines.join('\n') || 'Empty.' })] });
    } },
  { data: new S().setName('sell').setDescription('Sell an item (60% of shop price)').addStringOption(x => o.str('item', 'Item', true)(x).setAutocomplete(true)).addIntegerOption(o.int('quantity', 'Quantity (default 1)', false, 1, 1000)), autocomplete: itemAC,
    async execute(i) {
      const it = shopItem(U.getConfig(i.guild.id), i.options.getString('item')); if (!it) return U.fail(i, 'Item not found.');
      const u = U.getUser(i.guild.id, i.user.id), n = i.options.getInteger('quantity') || 1; if ((u.inv[it.id] || 0) < n) return U.fail(i, "You don't have that many.");
      const gain = Math.floor(it.price * 0.6) * n; u.inv[it.id] -= n; u.bal += gain; db.save(); U.ok(i, `Sold **${n}× ${it.name}** for ${cur(i)} ${gain.toLocaleString()}.`);
    } },
  { perm: 'admin', data: new S().setName('economy').setDescription('Economy administration')
      .addSubcommand(s => s.setName('give').setDescription('Give coins').addUserOption(o.user()).addIntegerOption(o.int('amount', 'Amount', true, 1)))
      .addSubcommand(s => s.setName('take').setDescription('Take coins').addUserOption(o.user()).addIntegerOption(o.int('amount', 'Amount', true, 1)))
      .addSubcommand(s => s.setName('set').setDescription('Set wallet balance').addUserOption(o.user()).addIntegerOption(o.int('amount', 'Amount', true, 0)))
      .addSubcommand(s => s.setName('additem').setDescription('Add/update a shop item').addStringOption(o.str('id', 'Unique id', true)).addStringOption(o.str('name', 'Display name', true)).addIntegerOption(o.int('price', 'Price', true, 1)).addStringOption(o.str('emoji', 'Emoji')))
      .addSubcommand(s => s.setName('removeitem').setDescription('Remove a shop item').addStringOption(x => o.str('item', 'Item', true)(x).setAutocomplete(true))),
    autocomplete: itemAC,
    async execute(i) {
      const sub = i.options.getSubcommand(), cfg = U.getConfig(i.guild.id);
      if (sub === 'additem') { const id = i.options.getString('id').toLowerCase(), it = { id, name: i.options.getString('name'), price: i.options.getInteger('price'), emoji: i.options.getString('emoji') || '📦' }; const k = cfg.economy.shop.findIndex(x => x.id === id); k >= 0 ? cfg.economy.shop[k] = it : cfg.economy.shop.push(it); db.save(); return U.ok(i, `Shop item **${it.name}** saved.`); }
      if (sub === 'removeitem') { cfg.economy.shop = cfg.economy.shop.filter(x => x.id !== i.options.getString('item')); db.save(); return U.ok(i, 'Item removed.'); }
      const t = i.options.getUser('user'), u = U.getUser(i.guild.id, t.id), n = i.options.getInteger('amount');
      if (sub === 'give') u.bal += n; else if (sub === 'take') u.bal = Math.max(0, u.bal - n); else u.bal = n; db.save();
      elog(i, `🛠️ <@${i.user.id}> used economy ${sub} ${n} on <@${t.id}>`); U.ok(i, `Done. <@${t.id}> now has ${cur(i)} ${u.bal.toLocaleString()}.`);
    } },
];
module.exports = { commands };
