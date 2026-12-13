const { Events } = require('discord.js');
const U = require('../utils'), db = require('../db'), Auto = require('../lib/automod'), Bridge = require('../lib/bridge');
const { ActivityType } = require('discord.js');

module.exports = [
  { name: Events.ClientReady, once: true, execute(client) {
      console.log(`✅ Logged in as ${client.user.tag} in ${client.guilds.cache.size} server(s)`);
      client.user.setPresence({ activities: [{ name: 'your SMP | /help', type: ActivityType.Watching }] });
      Bridge.start(client); require('../lib/jobs').start(client);
    } },
  { name: Events.InteractionCreate, async execute(client, i) {
      try {
        if (i.isAutocomplete()) { const c = client.commands.get(i.commandName); if (c?.autocomplete && i.guild) await c.autocomplete(i, client); return; }
        if (i.isChatInputCommand()) {
          const cmd = client.commands.get(i.commandName); if (!cmd) return;
          if (!i.guild) return i.reply({ content: 'This command only works in a server.', flags: 64 });
          const cfg = U.getConfig(i.guild.id), m = i.member, custom = cfg.perms[i.commandName];
          let allowed = true;
          if (custom?.length) allowed = U.isAdmin(m) || custom.some(r => m.roles.cache.has(r));
          else if (cmd.perm === 'admin') allowed = U.isAdmin(m); else if (cmd.perm === 'higher') allowed = U.isHigher(m); else if (cmd.perm === 'mod') allowed = U.isMod(m); else if (cmd.perm === 'staff') allowed = U.isStaff(m);
          if (!allowed) return U.fail(i, 'You do not have permission to use this command.');
          U.sendLog(i.guild, 'command', U.emb(i.guild.id, { description: `\`/${i.commandName}${i.options.getSubcommand(false) ? ' ' + i.options.getSubcommand() : ''}\` by <@${i.user.id}> in <#${i.channelId}>` }));
          return await cmd.execute(i, client);
        }
        if (i.isMessageComponent() || i.isModalSubmit()) { const [p, ...args] = i.customId.split(':'), h = client.components.get(p); if (h) await h(i, args, client); }
      } catch (e) {
        console.error(`[interaction ${i.commandName || i.customId}]`, e);
        const p = { content: '⚠️ Something went wrong running that.', flags: 64 };
        try { (i.deferred || i.replied) ? await i.followUp(p) : await i.reply(p); } catch {}
      }
    } },
  { name: Events.MessageCreate, async execute(client, msg) {
      if (msg.author.bot || !msg.guild || !msg.member) return;
      const cfg = U.getConfig(msg.guild.id);
      if (cfg.channels.mcChat === msg.channelId && msg.content) Bridge.queueChat(msg.guild.id, msg.member.displayName, msg.content);
      if (await Auto.check(msg)) return;
      const u = U.getUser(msg.guild.id, msg.author.id); u.msgs++; U.dailyProg(u).msgs++;
      if (U.isStaff(msg.member)) U.bumpStaff(msg.guild.id, msg.author.id, 'messages');
      if (cfg.levels.enabled && Date.now() - u.lastXp >= 60000) {
        u.lastXp = Date.now(); u.xp += U.rand(15, 25); const lvl = U.levelInfo(u.xp).level;
        if (lvl > u.level) {
          u.level = lvl; const ch = (cfg.channels.levelUp && msg.guild.channels.cache.get(cfg.channels.levelUp)) || msg.channel;
          ch.send({ content: U.tpl(cfg.messages.levelUp, { user: `<@${msg.author.id}>`, username: msg.author.username, level: lvl }), allowedMentions: { users: [msg.author.id] } }).catch(() => {});
          const rr = cfg.levels.rewards[lvl]; if (rr) msg.member.roles.add(rr).catch(() => {});
        }
      }
      db.save();
    } },
];
