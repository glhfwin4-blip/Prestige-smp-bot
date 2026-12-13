const { SlashCommandBuilder: S, ActionRowBuilder: Row, ButtonBuilder: B, ButtonStyle: BS, EmbedBuilder, AttachmentBuilder } = require('discord.js');
const db = require('../db'), U = require('../utils'), P = require('../lib/polls'), Cv = require('../lib/canvas'), o = U.o;
const sugRow = (id, up, down) => new Row().addComponents(new B().setCustomId(`sug:up:${id}`).setLabel(`${up}`).setEmoji('👍').setStyle(BS.Success), new B().setCustomId(`sug:down:${id}`).setLabel(`${down}`).setEmoji('👎').setStyle(BS.Danger));
const tally = s => [Object.values(s.votes).filter(v => v === 1).length, Object.values(s.votes).filter(v => v === -1).length];
const SUGCOL = { pending: U.COLORS.warn, approved: U.COLORS.ok, denied: U.COLORS.err, considered: 0x3498db };

async function postQuestion(guild) {
  const cfg = U.getConfig(guild.id), dq = cfg.dailyQuestion, ch = cfg.channels.dailyQuestion && guild.channels.cache.get(cfg.channels.dailyQuestion);
  if (!ch || !dq.questions.length) return false;
  const m = await ch.send({ embeds: [U.emb(guild.id, { title: '❓ Question of the Day', description: `**${U.pick(dq.questions)}**\n\nAnswer in the thread below!` })] });
  m.startThread({ name: 'Question of the Day' }).catch(() => {}); return true;
}

const commands = [
  { data: new S().setName('suggest').setDescription('Submit a suggestion').addStringOption(o.str('suggestion', 'Your suggestion', true)),
    async execute(i) {
      const cfg = U.getConfig(i.guild.id), ch = cfg.channels.suggestions && i.guild.channels.cache.get(cfg.channels.suggestions); if (!ch) return U.fail(i, 'The suggestions channel is not configured.');
      const store = db.col('suggestions'), id = store.counter = (store.counter || 0) + 1, s = store[id] = { id, guild: i.guild.id, author: i.user.id, text: i.options.getString('suggestion'), votes: {}, status: 'pending' };
      const m = await ch.send({ embeds: [U.emb(i.guild.id, { title: `💡 Suggestion #${id}`, description: s.text, author: { name: i.user.username, iconURL: i.user.displayAvatarURL() }, color: SUGCOL.pending, fields: [{ name: 'Status', value: 'Pending' }] })], components: [sugRow(id, 0, 0)] });
      s.channel = ch.id; s.message = m.id; db.save(); U.ok(i, `Suggestion **#${id}** posted in <#${ch.id}>.`, true);
    } },
  { perm: 'mod', data: new S().setName('suggestion').setDescription('Review a suggestion')
      .addSubcommand(s => s.setName('review').setDescription('Set a suggestion status').addIntegerOption(o.int('id', 'Suggestion ID', true, 1)).addStringOption(o.str('status', 'Decision', true, ['approved', 'denied', 'considered'])).addStringOption(o.str('reason', 'Reason'))),
    async execute(i) {
      const s = db.col('suggestions')[i.options.getInteger('id')]; if (!s || s.guild !== i.guild.id) return U.fail(i, 'Suggestion not found.');
      s.status = i.options.getString('status'); const r = i.options.getString('reason'); db.save();
      const m = await i.guild.channels.cache.get(s.channel)?.messages.fetch(s.message).catch(() => null);
      if (m) { const e = EmbedBuilder.from(m.embeds[0]).setColor(SUGCOL[s.status]).setFields({ name: `Status: ${s.status[0].toUpperCase() + s.status.slice(1)}`, value: `${r || 'No reason given'}\n— ${i.user.username}` }); await m.edit({ embeds: [e] }); }
      i.client.users.fetch(s.author).then(u => u.send(`Your suggestion #${s.id} in **${i.guild.name}** was **${s.status}**.${r ? `\nReason: ${r}` : ''}`)).catch(() => {});
      U.ok(i, `Suggestion #${s.id} marked **${s.status}**.`);
    } },
  { perm: null, data: new S().setName('poll').setDescription('Polls')
      .addSubcommand(s => s.setName('create').setDescription('Create a poll').addStringOption(o.str('question', 'Question', true)).addStringOption(o.str('options', 'Options separated by commas (2-5)', true)).addStringOption(o.str('duration', 'e.g. 1h, 1d (optional)')))
      .addSubcommand(s => s.setName('end').setDescription('End a poll').addIntegerOption(o.int('id', 'Poll ID', true, 1))),
    async execute(i) {
      if (!U.isStaff(i.member)) return U.fail(i, 'Only staff can manage polls.');
      const store = db.col('polls');
      if (i.options.getSubcommand() === 'end') { const p = store[i.options.getInteger('id')]; if (!p || p.guild !== i.guild.id || p.ended) return U.fail(i, 'Poll not found or already ended.'); await P.end(i.client, p); return U.ok(i, 'Poll ended.'); }
      const opts = i.options.getString('options').split(',').map(s => s.trim()).filter(Boolean).slice(0, 5); if (opts.length < 2) return U.fail(i, 'Give at least 2 comma-separated options.');
      const dur = i.options.getString('duration') ? U.parseDuration(i.options.getString('duration')) : null; if (i.options.getString('duration') && !dur) return U.fail(i, 'Invalid duration.');
      const cfg = U.getConfig(i.guild.id), ch = (cfg.channels.polls && i.guild.channels.cache.get(cfg.channels.polls)) || i.channel;
      const id = store.counter = (store.counter || 0) + 1, p = store[id] = { id, guild: i.guild.id, question: i.options.getString('question'), options: opts, votes: {}, endsAt: dur ? Date.now() + dur : null, ended: false };
      const m = await ch.send(P.render(p)); p.channel = ch.id; p.message = m.id; db.save(); U.ok(i, `Poll #${id} created in <#${ch.id}>.`, true);
    } },
  { perm: null, data: new S().setName('serverstats').setDescription('Server statistics'),
    async execute(i) {
      const g = i.guild; await g.members.fetch().catch(() => {}); const bots = g.members.cache.filter(m => m.user.bot).size, t = Object.values(db.col('tickets')).filter(x => x.guild === g.id);
      i.reply({ embeds: [U.emb(g.id, { title: `📈 ${g.name}`, thumbnail: g.iconURL(), fields: [
        { name: 'Members', value: `${g.memberCount} (${g.memberCount - bots} humans, ${bots} bots)`, inline: true }, { name: 'Channels', value: `${g.channels.cache.size}`, inline: true }, { name: 'Roles', value: `${g.roles.cache.size}`, inline: true },
        { name: 'Boosts', value: `${g.premiumSubscriptionCount || 0} (tier ${g.premiumTier})`, inline: true }, { name: 'Tickets', value: `${t.filter(x => !x.closed).length} open / ${t.length} total`, inline: true }, { name: 'Created', value: `<t:${Math.floor(g.createdTimestamp / 1000)}:R>`, inline: true }] })] });
    } },
  { perm: null, data: new S().setName('rank').setDescription('Show your rank card').addUserOption(o.user('user', 'User', false)),
    async execute(i) {
      await i.deferReply(); const u = i.options.getUser('user') || i.user, d = U.getUser(i.guild.id, u.id), l = U.levelInfo(d.xp);
      const all = Object.entries(db.col('users')).filter(([k]) => k.startsWith(i.guild.id + ':')).sort((a, b) => b[1].xp - a[1].xp), rank = all.findIndex(([k]) => k.endsWith(':' + u.id)) + 1;
      const buf = await Cv.rankCard({ user: u, level: l.level, cur: l.cur, need: l.need, rank, total: d.xp });
      if (buf) return i.editReply({ files: [new AttachmentBuilder(buf, { name: 'rank.png' })] });
      i.editReply({ embeds: [U.emb(i.guild.id, { title: `${u.username}'s rank`, thumbnail: u.displayAvatarURL(), description: `**Rank #${rank}** • Level ${l.level}\n${l.cur}/${l.need} XP (${d.xp} total)` })] });
    } },
  { perm: 'mod', data: new S().setName('dailyquestion').setDescription('Daily question system')
      .addSubcommand(s => s.setName('add').setDescription('Add a question').addStringOption(o.str('question', 'Question', true)))
      .addSubcommand(s => s.setName('list').setDescription('List questions'))
      .addSubcommand(s => s.setName('post').setDescription('Post a question now'))
      .addSubcommand(s => s.setName('toggle').setDescription('Enable/disable automatic daily posting').addIntegerOption(o.int('hour', 'Hour (UTC, 0-23)', false, 0, 23))),
    async execute(i) {
      const cfg = U.getConfig(i.guild.id), dq = cfg.dailyQuestion, sub = i.options.getSubcommand();
      if (sub === 'add') { dq.questions.push(i.options.getString('question')); db.save(); return U.ok(i, `Added (${dq.questions.length} total).`); }
      if (sub === 'list') return i.reply({ flags: 64, embeds: [U.emb(i.guild.id, { title: 'Daily questions', description: dq.questions.map((q, n) => `${n + 1}. ${q}`).join('\n').slice(0, 4000) })] });
      if (sub === 'post') return (await postQuestion(i.guild)) ? U.ok(i, 'Posted.', true) : U.fail(i, 'Set a daily-question channel first (`/setup channels`).');
      dq.enabled = !dq.enabled; if (i.options.getInteger('hour') != null) dq.hour = i.options.getInteger('hour'); db.save(); U.ok(i, `Daily question is now **${dq.enabled ? 'enabled' : 'disabled'}** (posts at ${dq.hour}:00 UTC).`);
    } },
  { perm: 'admin', data: new S().setName('embed').setDescription('Send a custom embed')
      .addStringOption(o.str('description', 'Embed text (use \\n for new lines)', true)).addStringOption(o.str('title', 'Title')).addStringOption(o.str('color', 'Hex colour, e.g. #ff0000')).addStringOption(o.str('image', 'Image URL')).addStringOption(o.str('footer', 'Footer')).addChannelOption(o.chan('channel', 'Channel (default: here)')),
    async execute(i) {
      const col = i.options.getString('color'), e = new EmbedBuilder().setDescription(i.options.getString('description').replace(/\\n/g, '\n')).setColor(/^#?[0-9a-f]{6}$/i.test(col || '') ? col.replace('#', '') && parseInt(col.replace('#', ''), 16) : U.getConfig(i.guild.id).color);
      const t = i.options.getString('title'), im = i.options.getString('image'), f = i.options.getString('footer'); if (t) e.setTitle(t); if (/^https?:\/\//.test(im || '')) e.setImage(im); if (f) e.setFooter({ text: f });
      const ch = i.options.getChannel('channel') || i.channel; await ch.send({ embeds: [e] }); U.ok(i, 'Embed sent.', true);
    } },
];

const components = {
  sug: async (i, [dir, id]) => {
    const s = db.col('suggestions')[id]; if (!s) return i.reply({ content: 'Suggestion not found.', flags: 64 });
    if (s.status !== 'pending') return i.reply({ content: 'Voting is closed.', flags: 64 });
    const v = dir === 'up' ? 1 : -1; if (s.votes[i.user.id] === v) delete s.votes[i.user.id]; else s.votes[i.user.id] = v; db.save();
    const [u, d] = tally(s); i.update({ components: [sugRow(id, u, d)] });
  },
  poll: async (i, [id, idx]) => {
    const p = db.col('polls')[id]; if (!p || p.ended) return i.reply({ content: 'This poll has ended.', flags: 64 });
    p.votes[i.user.id] = +idx; db.save(); i.update(P.render(p));
  },
};
module.exports = { commands, components, postQuestion };
