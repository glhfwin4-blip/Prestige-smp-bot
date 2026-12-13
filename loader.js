const fs = require('fs'), path = require('path');
const files = dir => fs.readdirSync(path.join(__dirname, dir)).filter(f => f.endsWith('.js')).map(f => require(path.join(__dirname, dir, f)));
function loadCommands() {
  const commands = [], components = {};
  for (const m of files('commands')) { commands.push(...m.commands); Object.assign(components, m.components || {}); }
  return { commands, components };
}
const loadEvents = () => files('events').flatMap(e => [].concat(e));
module.exports = { loadCommands, loadEvents };
