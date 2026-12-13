const { SlashCommandBuilder: S, EmbedBuilder } = require('discord.js');
const db = require('../db'), U = require('../utils'), T = require('../lib/tickets'), W = require('../lib/canvas'), o = U.o;
const CH = { welcome: 'welcome', goodbye: 'goodbye', suggestions: 'suggestions', starboard: 'starboard', polls: 'polls', applications: 'applications', 'staff-announcements': 'staffAnnounce', 'staff-leave': 'staffLeave', 'daily-question': 'dailyQuestion', 'minecraft-chat': 'mcChat', 'minecraft-status': 'mcStatus', sales: 'sales', 'level-up': 'levelUp' };
const LOGS = ['default', 'message', 'member', 'role', 'channel', 'voice', 'moderation', 'ticket', 'staff', 'economy', 'minecraft', 'command', 'dashboard'];
const ROLES = ['admin', 'mod', 'staff', 'higherup', 'autorole'];
const MSGS = ['welcome', 'goodbye', 'ticketOpen', 'levelUp'];
const done = (i, t) => { db.save(); U.dashLog(i, t); return U.ok(i, t, true); };

const commands = [
  { perm: 'admin', data: new S().setName('setup').setDescription('Configure the bot for this server')
      .addSubcommand(s => s.setName('roles').setDescription('Set staff/admin roles').addStringOption(o.str('type', 'Role type', true, ROLES)).addRoleOption(o.role('role', 'Role', true)).addStringOption(o.str('action', 'Default: add', false, ['add', 'remove', 'set'])))
      .addSubcommand(s => s.setName('channels').setDescription('Set feature channels').addStringOption(o.str('type', 'Feature', true, Object.keys(CH))).addChannelOption(o.chan('channel', 'Channel', true)))
      .addSubcommand(s => s.setName('welcome').setDescription('Welcome/goodbye settings').addBooleanOption(o.bool('enabled', 'Enable welcome messages')).addBooleanOption(o.bool('image', 'Use welcome image')).addBooleanOption(o.bool('test', 'Preview the welcome message')))
      .addSubcommand(s => s.setName('tickets').setDescription('Ticket settings').addChannelOption(x => x.setName('category').setDescription('Category for ticket channels').addChannelTypes(4)).addChannelOption(o.chan('transcripts', 'Transcript channel')).addIntegerOption(o.int('max_open', 'Max open tickets per user', false, 1, 20)).addChannelOption(o.chan('panel', 'Post the ticket panel in this channel')))
      .addSubcommand(s => s.setName('logs').setDescription('Set a log channel').addChannelOption(o.chan('channel', 'Log channel', true)).addStringOption(o.str('type', 'Log type (default = everything not set)', false, LOGS)))
      .addSubcommand(s => s.setName('minecraft').setDescription('Minecraft server & bridge').addStringOption(o.str('ip', 'Server address')).addIntegerOption(o.int('port', 'Port (default 25565)', false, 1, 65535)).addBooleanOption(o.bool('premium', 'Require premium accounts for /link')).addBooleanOption(o.bool('verify', 'Require in-game verification for /link')).addBooleanOption(o.bool('regen_secret', 'Generate a new bridge secret')))
      .addSubcommand(s => s.setName('economy').setDescription('Economy settings').addStringOption(o.str('currency', 'Currency symbol/emoji')).addIntegerOption(o.int('daily', 'Daily reward', false, 1)).addIntegerOption(o.int('weekly', 'Weekly reward', false, 1)))
      .addSubcommand(s => s.setName('staff').setDescription('Staff settings').addIntegerOption(o.int('quota', 'Weekly action quota', false, 0, 1000)))
      .addSubcommand(s => s.setName('automod').setDescription('Auto-moderation').addBooleanOption(o.bool('enabled', 'Master switch')).addBooleanOption(o.bool('spam', 'Anti-spam')).addBooleanOption(o.bool('links', 'Anti-link')).addBooleanOption(o.bool('invites', 'Block invites')).addBooleanOption(o.bool('raid', 'Anti-raid')).addIntegerOption(o.int('raid_joins', 'Joins that trigger raid mode', false, 3, 100)).addStringOption(o.str('whitelist', 'Allowed link domains, comma separated'))),
    async execute(i) {
      const cfg = U.getConfig(i.guild.id), sub = i.options.getSubcommand(), g = n => i.options.getString(n), b = n => i.options.getBoolean(n);
      if (sub === 'roles') { const t = g('type'), r = i.options.getRole('role'), a = g('action') || 'add', l = cfg.roles[t]; cfg.roles[t] = a === 'set' ? [r.id] : a === 'remove' ? l.filter(x => x !== r.id) : [...new Set([...l, r.id])]; return done(i, `${t} roles: ${cfg.roles[t].map(x => `<@&${x}>`).join(' ') || 'none'}`); }
      if (sub === 'channels') { const ch = i.options.getChannel('channel'); cfg.channels[CH[g('type')]] = ch.id; return done(i, `${g('type')} channel → <#${ch.id}>`); }
      if (sub === 'logs') { const ch = i.options.getChannel('channel'); cfg.channels.logs[g('type') || 'default'] = ch.id; return done(i, `Log (${g('type') || 'default'}) → <#${ch.id}>`); }
      if (sub === 'welcome') {
        if (b('enabled') != null) cfg.welcome.enabled = b('enabled'); if (b('image') != null) cfg.welcome.image = b('image'); db.save();
        if (b('test')) { const text = U.tpl(cfg.messages.welcome, { user: `<@${i.user.id}>`, username: i.user.username, server: i.guild.name, count: i.guild.memberCount }), img = cfg.welcome.image && await W.welcomeImage(i.member, i.guild.memberCount); return i.reply({ flags: 64, content: text, files: img ? [{ attachment: img, name: 'welcome.png' }] : [] }); }
        return done(i, `Welcome: enabled=${cfg.welcome.enabled}, image=${cfg.welcome.image}. Change text with \`/config message\`.`);
      }
      if (sub === 'tickets') {
        const c = i.options.getChannel('category'), t = i.options.getChannel('transcripts'), m = i.options.getInteger('max_open'), p = i.options.getChannel('panel');
        if (c) cfg.ticket.openCategory = c.id; if (t) cfg.ticket.transcriptChannel = t.id; if (m) cfg.ticket.maxOpen = m;
        if (p) await p.send(T.panelPayload(i.guild)); return done(i, `Tickets updated${p ? ` and panel posted in <#${p.id}>` : ''}.`);
      }
      if (sub === 'minecraft') {
        const m = cfg.minecraft; if (g('ip')) m.ip = g('ip'); if (i.options.getInteger('port')) m.port = i.options.getInteger('port'); if (b('premium') != null) m.premium = b('premium'); if (b('verify') != null) m.verify = b('verify'); if (b('regen_secret')) m.secret = require('crypto').randomBytes(16).toString('hex'); db.save(); U.dashLog(i, 'Minecraft settings updated');
        return i.reply({ flags: 64, embeds: [U.emb(i.guild.id, { title: '⛏️ Minecraft setup', description: `**Server:** ${m.ip || 'not set'}:${m.port}\n**Premium check:** ${m.premium}\n**In-game verify:** ${m.verify}\n\n**Bridge** (for the server plugin, see README):\nURL: \`http://<bot-host>:${process.env.BRIDGE_PORT || 3001}\`\nHeader \`X-Guild-Id\`: \`${i.guild.id}\`\nHeader \`X-Secret\`: ||\`${m.secret}\`||` })] });
      }
      if (sub === 'economy') { const e = cfg.economy; if (g('currency')) e.currency = g('currency'); if (i.options.getInteger('daily')) e.daily = i.options.getInteger('daily'); if (i.options.getInteger('weekly')) e.weekly = i.options.getInteger('weekly'); return done(i, `Economy: ${e.currency} • daily ${e.daily} • weekly ${e.weekly}`); }
      if (sub === 'staff') { if (i.options.getInteger('quota') != null) cfg.staff.quota = i.options.getInteger('quota'); return done(i, `Staff quota: ${cfg.staff.quota}/week`); }
      if (sub === 'automod') {
        const a = cfg.automod; for (const k of ['enabled', 'spam', 'links', 'invites', 'raid']) if (b(k) != null) a[k] = b(k); if (i.options.getInteger('raid_joins')) a.raidJoins = i.options.getInteger('raid_joins'); if (g('whitelist')) a.linkWhitelist = g('whitelist').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
        return done(i, `Automod: ${['enabled', 'spam', 'links', 'invites', 'raid'].map(k => `${k}=${a[k]}`).join(', ')}`);
      }
    } },
  { perm: 'admin', data: new S().setName('config').setDescription('View and customise server configuration')
      .addSubcommand(s => s.setName('view').setDescription('Show the current configuration'))
      .addSubcommand(s => s.setName('color').setDescription('Embed colour').addStringOption(o.str('hex', 'e.g. #5865F2', true)))
      .addSubcommand(s => s.setName('message').setDescription('Customise a bot message').addStringOption(o.str('key', 'Which message', true, MSGS)).addStringOption(o.str('text', 'Text. Vars: {user} {username} {server} {count} {level}', true)))
      .addSubcommand(s => s.setName('permission').setDescription('Restrict a command to specific roles').addStringOption(o.str('command', 'Command name (no slash)', true)).addStringOption(o.str('action', 'Action', true, ['add', 'remove', 'clear'])).addRoleOption(o.role('role', 'Role')))
      .addSubcommand(s => s.setName('levelrole').setDescription('Give a role at a level').addIntegerOption(o.int('level', 'Level', true, 1, 500)).addRoleOption(o.role('role', 'Role (omit to remove)')))
      .addSubcommand(s => s.setName('starboard').setDescription('Starboard settings').addIntegerOption(o.int('threshold', 'Stars needed', false, 1, 50)).addStringOption(o.str('emoji', 'Emoji')))
      .addSubcommand(s => s.setName('reset').setDescription('Reset ALL settings for this server').addBooleanOption(o.bool('confirm', 'Set true to confirm', true))),
    async execute(i) {
      const cfg = U.getConfig(i.guild.id), sub = i.options.getSubcommand(), g = n => i.options.getString(n);
      if (sub === 'view') {
        const ch = Object.entries(cfg.channels).filter(([k, v]) => k !== 'logs' && v).map(([k, v]) => `${k}: <#${v}>`).join('\n') || 'none', lg = Object.entries(cfg.channels.logs).map(([k, v]) => `${k}: <#${v}>`).join('\n') || 'none', rl = Object.entries(cfg.roles).map(([k, v]) => `${k}: ${v.map(x => `<@&${x}>`).join(' ') || '—'}`).join('\n');
        return i.reply({ flags: 64, embeds: [U.emb(i.guild.id, { title: '⚙️ Configuration', fields: [{ name: 'Roles', value: rl }, { name: 'Channels', value: ch.slice(0, 1000) }, { name: 'Logs', value: lg.slice(0, 1000) }, { name: 'Tickets', value: `${cfg.ticket.categories.length} categories • max ${cfg.ticket.maxOpen}/user`, inline: true }, { name: 'Minecraft', value: cfg.minecraft.ip || 'not set', inline: true }, { name: 'Custom command perms', value: Object.keys(cfg.perms).join(', ') || 'none' }] })], allowedMentions: { parse: [] } });
      }
      if (sub === 'color') { if (!/^#?[0-9a-f]{6}$/i.test(g('hex'))) return U.fail(i, 'Use a 6-digit hex colour.'); cfg.color = '#' + g('hex').replace('#', ''); return done(i, `Embed colour set to ${cfg.color}`); }
      if (sub === 'message') { cfg.messages[g('key')] = g('text'); return done(i, `Message \`${g('key')}\` updated.`); }
      if (sub === 'permission') {
        const c = g('command').replace('/', '').toLowerCase(), r = i.options.getRole('role'), a = g('action'); if (a !== 'clear' && !r) return U.fail(i, 'Provide a role.');
        if (a === 'clear') delete cfg.perms[c]; else if (a === 'add') cfg.perms[c] = [...new Set([...(cfg.perms[c] || []), r.id])]; else cfg.perms[c] = (cfg.perms[c] || []).filter(x => x !== r.id);
        return done(i, `/${c} permission: ${cfg.perms[c]?.map(x => `<@&${x}>`).join(' ') || 'default'}`);
      }
      if (sub === 'levelrole') { const r = i.options.getRole('role'), l = i.options.getInteger('level'); r ? cfg.levels.rewards[l] = r.id : delete cfg.levels.rewards[l]; return done(i, r ? `Level ${l} → <@&${r.id}>` : `Removed level ${l} reward.`); }
      if (sub === 'starboard') { if (i.options.getInteger('threshold')) cfg.starboard.threshold = i.options.getInteger('threshold'); if (g('emoji')) cfg.starboard.emoji = g('emoji'); return done(i, `Starboard: ${cfg.starboard.emoji} × ${cfg.starboard.threshold}`); }
      if (sub === 'reset') { if (!i.options.getBoolean('confirm')) return U.fail(i, 'Not confirmed.'); db.col('guilds')[i.guild.id] = U.defaults(); return done(i, 'Configuration reset to defaults.'); }
    } },
  { perm: null, data: new S().setName('help').setDescription('Show all bot features'),
    async execute(i) {
      i.reply({ flags: 64, embeds: [U.emb(i.guild.id, { title: '📖 SMP Bot — commands', fields: [
        { name: '🔨 Moderation', value: '`ban unban kick timeout untimeout warn warnings clearwarnings clear purge slowmode lock unlock nick`' },
        { name: '🎫 Tickets', value: '`ticket panel/close/claim/add/remove` `ticketrole` `ticketcategory`' },
        { name: '👔 Staff', value: '`apply` `staff promote/demote/warn/note/notes/stats/leaderboard/quota-set/quota-check/leave/announce/role-add/role-remove`' },
        { name: '⛏️ Minecraft', value: '`link unlink player mcstatus online serverinfo`' },
        { name: '📊 Stats', value: '`stats kills deaths kdr playtime level leaderboard topkills topplaytime topbalance topdeaths profile history`' },
        { name: '💰 Economy', value: '`balance pay daily weekly work beg deposit withdraw shop inventory sell economy`' },
        { name: '🎉 Community', value: '`suggest suggestion poll serverstats rank dailyquestion embed`' },
        { name: '🎮 Games', value: '`coinflip rps trivia mctrivia guess wordgame duel pvpevent competition dailychallenge`' },
        { name: '🛍️ Store', value: '`store order discount sale`' }, { name: '⚙️ Admin', value: '`setup` `config`' }] })] });
    } },
];
module.exports = { commands };
