// Tiny JSON database (no native deps). Call db.save() after mutating.
const fs = require('fs'), path = require('path');
const FILE = path.join(__dirname, '..', 'data', 'db.json');
let data = {}, timer = null;
const write = () => { fs.writeFileSync(FILE + '.tmp', JSON.stringify(data)); fs.renameSync(FILE + '.tmp', FILE); };
module.exports = {
  load() { fs.mkdirSync(path.dirname(FILE), { recursive: true }); try { data = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch { data = {}; } },
  col(n) { return data[n] ??= {}; },
  save() { if (timer) return; timer = setTimeout(() => { timer = null; try { write(); } catch (e) { console.error('DB save failed', e); } }, 1000); },
  flush() { try { write(); } catch (e) { console.error(e); } },
};
