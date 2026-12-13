const cache = new Map();
async function status(cfg) {
  const m = cfg.minecraft; if (!m.ip) return null;
  const key = `${m.ip}:${m.port}`, c = cache.get(key);
  if (c && Date.now() - c.t < 30000) return c.d;
  try {
    const r = await fetch(`https://api.mcsrvstat.us/3/${encodeURIComponent(m.ip)}:${m.port}`, { headers: { 'User-Agent': 'SMP-Discord-Bot' }, signal: AbortSignal.timeout(10000) });
    const d = await r.json(); cache.set(key, { t: Date.now(), d }); return d;
  } catch { return { online: false, error: true }; }
}
async function mojang(name) {
  const r = await fetch(`https://api.mojang.com/users/profiles/minecraft/${encodeURIComponent(name)}`, { signal: AbortSignal.timeout(8000) }).catch(() => null);
  if (!r || r.status !== 200) return null;
  const d = await r.json(); return { id: d.id, name: d.name };
}
const head = n => `https://mc-heads.net/avatar/${encodeURIComponent(n)}/128`;
const body = n => `https://mc-heads.net/body/${encodeURIComponent(n)}/128`;
module.exports = { status, mojang, head, body };
