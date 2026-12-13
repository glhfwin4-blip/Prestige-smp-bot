const { SlashCommandBuilder: S, ActionRowBuilder: Row, ButtonBuilder: B, ButtonStyle: BS } = require('discord.js');
const db = require('../db'), U = require('../utils'), o = U.o;
const cur = i => U.getConfig(i.guild.id).economy.currency;
const active = new Set();
const played = (i) => { const u = U.getUser(i.guild.id, i.user.id); U.dailyProg(u).games++; return u; };

const GENERAL = [
  { q: 'What is the capital of France?', a: ['Paris', 'Lyon', 'Rome', 'Madrid'] }, { q: 'How many continents are there?', a: ['7', '5', '6', '8'] },
  { q: 'Which planet is the Red Planet?', a: ['Mars', 'Venus', 'Jupiter', 'Mercury'] }, { q: 'What is H2O?', a: ['Water', 'Salt', 'Oxygen', 'Hydrogen'] },
  { q: 'How many sides does a hexagon have?', a: ['6', '5', '7', '8'] }, { q: 'Largest ocean on Earth?', a: ['Pacific', 'Atlantic', 'Indian', 'Arctic'] },
  { q: 'Who painted the Mona Lisa?', a: ['Leonardo da Vinci', 'Picasso', 'Van Gogh', 'Michelangelo'] }, { q: 'What is 12 × 12?', a: ['144', '124', '122', '154'] },
];
const MC = [
  { q: 'What do you need to craft a Nether portal frame?', a: ['Obsidian', 'Bedrock', 'Netherrack', 'Glowstone'] }, { q: 'Which mob drops Ender Pearls?', a: ['Enderman', 'Creeper', 'Blaze', 'Ghast'] },
  { q: 'What drops from a Creeper when killed by a Skeleton?', a: ['Music disc', 'Diamond', 'Gunpowder only', 'Emerald'] }, { q: 'How many eyes of ender fill an End portal frame?', a: ['12', '8', '10', '16'] },
  { q: 'Which ore is needed to make an Ancient Debris smelt into netherite scrap?', a: ['Ancient Debris', 'Gold Ore', 'Quartz Ore', 'Iron Ore'] }, { q: 'What is the maximum level of Sharpness (Java)?', a: ['V', 'III', 'IV', 'X'] },
  { q: 'Which block can Silk Touch NOT help you mine as itself in survival?', a: ['Bedrock', 'Glass', 'Ice', 'Stone'] }, { q: 'What item revives you when you would die?', a: ['Totem of Undying', 'Golden Apple', 'Ender Pearl', 'Elytra'] },
  { q: 'Which boss is summoned with soul sand and wither skeleton skulls?', a: ['Wither', 'Ender Dragon', 'Warden', 'Elder Guardian'] }, { q: 'What do you use to tame a wolf?', a: ['Bones', 'Meat', 'Wheat', 'Fish'] },
  { q: 'Which dimension has Ghasts?', a: ['The Nether', 'The End', 'Overworld', 'Deep Dark'] }, { q: 'What mob is afraid of cats?', a: ['Creeper', 'Zombie', 'Skeleton', 'Spider'] },
];
const WORDS = ['creeper', 'diamond', 'obsidian', 'netherite', 'enderman', 'redstone', 'pickaxe', 'villager', 'skeleton', 'zombie', 'portal', 'beacon', 'anvil', 'trident', 'elytra', 'lantern'];
const CHALLENGES = [{ key: 'msgs', goal: 25, desc: 'Send 25 messages in the server' }, { key: 'games', goal: 3, desc: 'Play 3 mini-games' }, { key: 'works', goal: 2, desc: 'Use /work twice' }];
const todays = () => CHALLENGES[Math.floor(Date.now() / 864e5) % CHALLENGES.length];

async function askTrivia(i, bank, title) {
  const q = U.pick(bank), opts = U.shuffle(q.a), reward = 150;
  const row = new Row().addComponents(opts.map((t, n) => new B().setCustomId(`tv${n}`).setLabel(t.slice(0, 80)).setStyle(BS.Primary)));
  await i.reply({ embeds: [U.emb(i.guild.id, { title, description: `**${q.q}**\n\n⏱️ 15 seconds — win ${cur(i)} ${reward}!` })], components: [row] });
  const msg = await i.fetchReply(), u = played(i);
  try {
    const b = await msg.awaitMessageComponent({ filter: x => x.user.id === i.user.id, time: 15000 }), win = opts[+b.customId.slice(2)] === q.a[0];
    if (win) u.bal += reward; db.save();
    await b.update({ embeds: [U.emb(i.guild.id, { title, description: win ? `✅ Correct! **${q.a[0]}**\nYou won ${cur(i)} ${reward}.` : `❌ Wrong! The answer was **${q.a[0]}**.`, color: win ? U.COLORS.ok : U.COLORS.err })], components: [] });
  } catch { i.editReply({ embeds: [U.emb(i.guild.id, { title, description: `⏰ Time's up! The answer was **${q.a[0]}**.`, color: U.COLORS.err })], components: [] }); }
}

function betOf(i, u) { const b = i.options.getInteger('bet') || 0; if (b > u.bal) return { err: `You only have ${cur(i)} ${u.bal}.` }; return { bet: b }; }

async function duel(i) {
  const t = i.options.getUser('opponent'); if (t.bot || t.id === i.user.id) return U.fail(i, 'Pick another human to duel.');
  const a = U.getUser(i.guild.id, i.user.id), b = U.getUser(i.guild.id, t.id), bet = i.options.getInteger('bet') || 0;
  if (bet > a.bal || bet > b.bal) return U.fail(i, 'Both players need enough coins for that bet.');
  await i.reply({ content: `<@${t.id}>`, embeds: [U.emb(i.guild.id, { title: '⚔️ Duel challenge!', description: `<@${i.user.id}> challenges you${bet ? ` for **${cur(i)} ${bet}**` : ''}! You have 30 seconds.` })], components: [new Row().addComponents(new B().setCustomId('dl_yes').setLabel('Accept').setStyle(BS.Success), new B().setCustomId('dl_no').setLabel('Decline').setStyle(BS.Danger))], allowedMentions: { users: [t.id] } });
  const msg = await i.fetchReply(); let btn;
  try { btn = await msg.awaitMessageComponent({ filter: x => x.user.id === t.id, time: 30000 }); } catch { return i.editReply({ content: 'Duel expired.', embeds: [], components: [] }); }
  if (btn.customId === 'dl_no') return btn.update({ content: 'Duel declined.', embeds: [], components: [] });
  if (bet > a.bal || bet > b.bal) return btn.update({ content: 'A player no longer has enough coins.', embeds: [], components: [] });
  await btn.deferUpdate(); const hp = [100, 100], names = [i.user, t], log = [], MOVES = ['slashes', 'shoots an arrow at', 'throws a potion at', 'smites', 'bashes'];
  let turn = Math.random() < 0.5 ? 0 : 1;
  while (hp[0] > 0 && hp[1] > 0) {
    const crit = Math.random() < 0.1, miss = Math.random() < 0.1, dmg = miss ? 0 : U.rand(8, 22) * (crit ? 2 : 1), o2 = 1 - turn;
    hp[o2] = Math.max(0, hp[o2] - dmg); log.push(`${miss ? '💨' : crit ? '💥' : '🗡️'} **${names[turn].username}** ${miss ? 'missed' : `${U.pick(MOVES)} ${names[o2].username} for **${dmg}**${crit ? ' (CRIT!)' : ''}`}`); turn = o2;
    await i.editReply({ content: '', components: [], embeds: [U.emb(i.guild.id, { title: '⚔️ Duel!', description: `❤️ **${names[0].username}**: ${hp[0]}  |  **${names[1].username}**: ${hp[1]} ❤️\n\n${log.slice(-4).join('\n')}` })] }); await U.sleep(1500);
  }
  const w = hp[0] > 0 ? 0 : 1, wu = w ? b : a, lu = w ? a : b; if (bet) { wu.bal += bet; lu.bal -= bet; } U.dailyProg(a).games++; U.dailyProg(b).games++; db.save();
  i.editReply({ embeds: [U.emb(i.guild.id, { title: '🏆 Duel over', color: U.COLORS.ok, description: `**${names[w].username}** wins${bet ? ` and takes **${cur(i)} ${bet}**` : ''}!\n\n${log.slice(-3).join('\n')}` })] });
}

// ---- generic event system (PvP events & competitions) ----
function eventCmd(type, label) {
  const key = (gid, id) => `${gid}:${type}:${id}`, get = (i, id) => db.col('events')[key(i.guild.id, id)];
  const idOpt = s => s.addIntegerOption(o.int('id', 'Event ID', true, 1));
  return { perm: null, data: new S().setName(type).setDescription(`${label} management & registration`)
    .addSubcommand(s => s.setName('create').setDescription('Create (staff)').addStringOption(o.str('name', 'Name', true)).addIntegerOption(o.int('max', 'Max players', false, 2, 500)).addStringOption(o.str('description', 'Description')))
    .addSubcommand(s => idOpt(s.setName('join').setDescription('Register')))
    .addSubcommand(s => idOpt(s.setName('leave').setDescription('Unregister')))
    .addSubcommand(s => s.setName('list').setDescription('List events'))
    .addSubcommand(s => idOpt(s.setName('info').setDescription('Event details & scores')))
    .addSubcommand(s => idOpt(s.setName('start').setDescription('Start the event (staff)')))
    .addSubcommand(s => idOpt(s.setName('score').setDescription('Add points (staff)')).addUserOption(o.user()).addIntegerOption(o.int('points', 'Points (can be negative)', true)))
    .addSubcommand(s => idOpt(s.setName('end').setDescription('End the event (staff)')).addUserOption(o.user('winner', 'Winner (default: top score)', false))),
  async execute(i) {
    const sub = i.options.getSubcommand(), gid = i.guild.id, store = db.col('events');
    if (['create', 'start', 'score', 'end'].includes(sub) && !U.isStaff(i.member)) return U.fail(i, 'Only staff can do that.');
    if (sub === 'create') {
      const c = db.col('eventcounters'), n = c[gid + type] = (c[gid + type] || 0) + 1;
      store[key(gid, n)] = { id: n, type, name: i.options.getString('name'), desc: i.options.getString('description') || '', max: i.options.getInteger('max') || 64, host: i.user.id, players: [], scores: {}, status: 'open' }; db.save();
      return i.reply({ embeds: [U.emb(gid, { title: `🏁 ${label} #${n}: ${i.options.getString('name')}`, description: `${i.options.getString('description') || ''}\n\nRegister with \`/${type} join id:${n}\` (max ${i.options.getInteger('max') || 64}).` })] });
    }
    if (sub === 'list') { const l = Object.entries(store).filter(([k]) => k.startsWith(`${gid}:${type}:`)).map(([, e]) => e); return i.reply({ embeds: [U.emb(gid, { title: `${label}s`, description: l.length ? l.slice(-15).map(e => `**#${e.id}** ${e.name} — ${e.status} (${e.players.length}/${e.max})`).join('\n') : 'None yet.' })] }); }
    const e = get(i, i.options.getInteger('id')); if (!e) return U.fail(i, 'Event not found.');
    if (sub === 'join') { if (e.status !== 'open') return U.fail(i, 'Registration is closed.'); if (e.players.includes(i.user.id)) return U.fail(i, 'Already registered.'); if (e.players.length >= e.max) return U.fail(i, 'Event is full.'); e.players.push(i.user.id); db.save(); return U.ok(i, `Registered for **${e.name}** (${e.players.length}/${e.max}).`); }
    if (sub === 'leave') { if (!e.players.includes(i.user.id) || e.status === 'ended') return U.fail(i, "You're not registered."); e.players = e.players.filter(p => p !== i.user.id); db.save(); return U.ok(i, 'Unregistered.'); }
    if (sub === 'info') { const rows = e.players.map(p => ({ p, s: e.scores[p] || 0 })).sort((a, b) => b.s - a.s); return i.reply({ embeds: [U.emb(gid, { title: `${label} #${e.id}: ${e.name}`, description: `${e.desc}\nStatus: **${e.status}**${e.winner ? ` • Winner: <@${e.winner}>` : ''}\n\n${rows.map((r, n) => `${n + 1}. <@${r.p}> — ${r.s} pts`).join('\n').slice(0, 3000) || 'No players yet.'}` })], allowedMentions: { parse: [] } }); }
    if (e.status === 'ended') return U.fail(i, 'That event already ended.');
    if (sub === 'start') {
      if (e.players.length < 2) return U.fail(i, 'Need at least 2 players.'); e.status = 'started'; db.save(); let txt = '';
      if (type === 'pvpevent') { const s = U.shuffle(e.players); for (let n = 0; n < s.length; n += 2) txt += s[n + 1] ? `⚔️ <@${s[n]}> vs <@${s[n + 1]}>\n` : `🛡️ <@${s[n]}> gets a bye\n`; }
      return i.reply({ content: e.players.map(p => `<@${p}>`).join(' ').slice(0, 1900), embeds: [U.emb(gid, { title: `🚀 ${e.name} has started!`, description: txt || 'Good luck everyone!' })] });
    }
    if (sub === 'score') { const u = i.options.getUser('user'); if (!e.players.includes(u.id)) return U.fail(i, 'That user is not registered.'); e.scores[u.id] = (e.scores[u.id] || 0) + i.options.getInteger('points'); db.save(); return U.ok(i, `<@${u.id}> now has **${e.scores[u.id]}** points.`); }
    if (sub === 'end') {
      const top = Object.entries(e.scores).sort((a, b) => b[1] - a[1])[0], w = i.options.getUser('winner')?.id || top?.[0]; e.status = 'ended'; e.winner = w || null; db.save();
      return i.reply({ embeds: [U.emb(gid, { title: `🏆 ${e.name} finished!`, description: w ? `Winner: <@${w}>` : 'No winner was decided.', color: U.COLORS.ok })] });
    }
  } };
}

const commands = [
  { data: new S().setName('coinflip').setDescription('Flip a coin').addStringOption(o.str('side', 'Your call', true, ['heads', 'tails'])).addIntegerOption(o.int('bet', 'Coins to bet', false, 1)),
    async execute(i) {
      const u = played(i), { err, bet } = betOf(i, u); if (err) return U.fail(i, err);
      const r = Math.random() < 0.5 ? 'heads' : 'tails', win = r === i.options.getString('side'); if (bet) u.bal += win ? bet : -bet; db.save();
      i.reply({ embeds: [U.emb(i.guild.id, { title: `🪙 ${r.toUpperCase()}!`, color: win ? U.COLORS.ok : U.COLORS.err, description: win ? `You won${bet ? ` **${cur(i)} ${bet}**` : ''}!` : `You lost${bet ? ` **${cur(i)} ${bet}**` : ''}.` })] });
    } },
  { data: new S().setName('rps').setDescription('Rock Paper Scissors vs the bot').addStringOption(o.str('choice', 'Your move', true, ['rock', 'paper', 'scissors'])).addIntegerOption(o.int('bet', 'Coins to bet', false, 1)),
    async execute(i) {
      const u = played(i), { err, bet } = betOf(i, u); if (err) return U.fail(i, err);
      const m = i.options.getString('choice'), b = U.pick(['rock', 'paper', 'scissors']), beats = { rock: 'scissors', paper: 'rock', scissors: 'paper' }, res = m === b ? 'draw' : beats[m] === b ? 'win' : 'loss';
      if (bet && res !== 'draw') u.bal += res === 'win' ? bet : -bet; db.save(); const E = { rock: '🪨', paper: '📄', scissors: '✂️' };
      i.reply({ embeds: [U.emb(i.guild.id, { title: res === 'draw' ? "It's a draw!" : res === 'win' ? 'You win!' : 'You lose!', color: res === 'win' ? U.COLORS.ok : res === 'loss' ? U.COLORS.err : U.COLORS.warn, description: `You: ${E[m]}  vs  Bot: ${E[b]}${bet && res !== 'draw' ? `\n${res === 'win' ? '+' : '-'}${cur(i)} ${bet}` : ''}` })] });
    } },
  { data: new S().setName('trivia').setDescription('General knowledge trivia'), execute: i => askTrivia(i, GENERAL, '🧠 Trivia') },
  { data: new S().setName('mctrivia').setDescription('Minecraft trivia'), execute: i => askTrivia(i, MC, '⛏️ Minecraft Trivia') },
  { data: new S().setName('guess').setDescription('Guess the number — everyone can play!').addIntegerOption(o.int('max', 'Highest number (default 100)', false, 10, 10000)),
    async execute(i) {
      if (active.has(i.channelId)) return U.fail(i, 'A game is already running in this channel.'); active.add(i.channelId);
      const max = i.options.getInteger('max') || 100, n = U.rand(1, max), reward = 200; played(i);
      await i.reply({ embeds: [U.emb(i.guild.id, { title: '🔢 Guess the number!', description: `I'm thinking of a number between **1 and ${max}**.\nType your guesses in chat — first correct guess wins **${cur(i)} ${reward}**! (60s)` })] });
      const col = i.channel.createMessageCollector({ time: 60000, filter: m => !m.author.bot && /^\d+$/.test(m.content.trim()) });
      col.on('collect', m => { const g = +m.content.trim(); if (g === n) { U.getUser(i.guild.id, m.author.id).bal += reward; db.save(); m.reply(`🎉 **${m.author.username}** guessed it — **${n}**! +${cur(i)} ${reward}`); col.stop('won'); } else m.react(g < n ? '⬆️' : '⬇️').catch(() => {}); });
      col.on('end', (_, r) => { active.delete(i.channelId); if (r !== 'won') i.channel.send(`⏰ Nobody got it. The number was **${n}**.`).catch(() => {}); });
    } },
  { data: new S().setName('wordgame').setDescription('Unscramble the Minecraft word'),
    async execute(i) {
      if (active.has(i.channelId)) return U.fail(i, 'A game is already running in this channel.'); active.add(i.channelId);
      const w = U.pick(WORDS), reward = 100; let s = w; while (s === w) s = U.shuffle(w.split('')).join(''); played(i);
      await i.reply({ embeds: [U.emb(i.guild.id, { title: '🔤 Unscramble!', description: `Unscramble this word: **\`${s}\`**\nFirst correct answer wins **${cur(i)} ${reward}**! (30s)` })] });
      const col = i.channel.createMessageCollector({ time: 30000, filter: m => !m.author.bot && m.content.trim().toLowerCase() === w });
      col.on('collect', m => { U.getUser(i.guild.id, m.author.id).bal += reward; db.save(); m.reply(`🎉 **${m.author.username}** got it! +${cur(i)} ${reward}`); col.stop('won'); });
      col.on('end', (_, r) => { active.delete(i.channelId); if (r !== 'won') i.channel.send(`⏰ Time's up! The word was **${w}**.`).catch(() => {}); });
    } },
  { data: new S().setName('duel').setDescription('Challenge someone to a duel').addUserOption(o.user('opponent', 'Who to challenge')).addIntegerOption(o.int('bet', 'Coins to bet', false, 1)), execute: duel },
  eventCmd('pvpevent', 'PvP Event'), eventCmd('competition', 'Competition'),
  { data: new S().setName('dailychallenge').setDescription('Daily challenge').addSubcommand(s => s.setName('view').setDescription("Today's challenge")).addSubcommand(s => s.setName('claim').setDescription('Claim your reward')),
    async execute(i) {
      const c = todays(), u = U.getUser(i.guild.id, i.user.id), d = U.dailyProg(u), prog = Math.min(d[c.key], c.goal), reward = 300;
      if (i.options.getSubcommand() === 'view') return i.reply({ embeds: [U.emb(i.guild.id, { title: '📅 Daily challenge', description: `**${c.desc}**\nProgress: **${prog}/${c.goal}** ${d.claimed ? '✅ Claimed' : ''}\nReward: ${cur(i)} ${reward} + 100 XP` })] });
      if (d.claimed) return U.fail(i, 'Already claimed today.'); if (prog < c.goal) return U.fail(i, `Not done yet: ${prog}/${c.goal}.`);
      d.claimed = true; u.bal += reward; u.xp += 100; db.save(); U.ok(i, `Challenge complete! +${cur(i)} ${reward} and 100 XP.`);
    } },
];
module.exports = { commands };
