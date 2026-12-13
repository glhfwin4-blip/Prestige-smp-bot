require('dotenv').config();
const { Client, GatewayIntentBits: G, Partials, Collection } = require('discord.js');
const db = require('./src/db'); db.load();
const { loadCommands, loadEvents } = require('./src/loader');

if (!process.env.TOKEN) { console.error('Missing TOKEN in .env'); process.exit(1); }

const client = new Client({
  intents: [G.Guilds, G.GuildMembers, G.GuildMessages, G.MessageContent, G.GuildMessageReactions, G.GuildVoiceStates, G.GuildModeration, G.DirectMessages],
  partials: [Partials.Message, Partials.Channel, Partials.Reaction, Partials.User],
});
client.commands = new Collection();
client.components = new Collection();
const { commands, components } = loadCommands();
commands.forEach(c => client.commands.set(c.data.name, c));
Object.entries(components).forEach(([k, v]) => client.components.set(k, v));
for (const ev of loadEvents())
  client[ev.once ? 'once' : 'on'](ev.name, (...a) => Promise.resolve(ev.execute(client, ...a)).catch(e => console.error(`[${ev.name}]`, e)));

process.on('unhandledRejection', e => console.error('Unhandled rejection:', e));
process.on('uncaughtException', e => console.error('Uncaught exception:', e));
const bye = () => { db.flush(); process.exit(0); };
process.on('SIGINT', bye); process.on('SIGTERM', bye);
client.login(process.env.TOKEN);
