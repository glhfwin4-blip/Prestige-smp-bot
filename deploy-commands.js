require('dotenv').config();
const { REST, Routes } = require('discord.js');
const { loadCommands } = require('./src/loader');
const body = loadCommands().commands.map(c => c.data.toJSON());
const rest = new REST().setToken(process.env.TOKEN);
(async () => {
  const route = process.env.GUILD_ID
    ? Routes.applicationGuildCommands(process.env.CLIENT_ID, process.env.GUILD_ID)
    : Routes.applicationCommands(process.env.CLIENT_ID);
  await rest.put(route, { body });
  console.log(`✅ Registered ${body.length} commands ${process.env.GUILD_ID ? '(guild)' : '(global)'}`);
})().catch(console.error);
