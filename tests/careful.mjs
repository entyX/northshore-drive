// What a careful person would do next at each kind of work: ['click', id], ['down', id], ['up'], ['rub', id] or null. Also runs inside the page, so it must stand alone.
export function move(s, kind) {
  const C = (id) => ['click', id], p = s.line?.[0]; switch (kind) {
    case 'Talk': return s.phase === 'ad' ? C('ready') : s.phase === 'say' ? C('on') : s.phase === 'ask' && s.at > 0.8 ? C(`card${s.q.cards.findIndex((c) => c.v === 1)}`) : null;
    case 'Drinks': { if (!p) return null; const o = p.order, c = s.cup; if (!c) return C(`b-${o.base}`); if (s.busy) return null; for (const [k, n] of Object.entries(o.need)) if ((c.n[k] || 0) < n) return C(k); if (o.pour && c.level < 0.84) return s.hold ? null : ['down', o.pour]; return s.hold ? ['up'] : C(p.id); }
    case 'Grill': { if (!p) return null; for (const h of s.heat) if (!h.up && h.a > 0.6) return C(h.id); const baking = s.heat.find((q) => q.stack), need = p.order.need, k = need[s.plate.length]; if (baking) return baking.b > 0.6 ? C('oven') : null; if (!k) return C(p.id); if (k === 'bake') return C('oven'); if (!s.raw(k)) return C(k); const h = s.heat.find((q) => q.what?.id === k); return !h ? C(k) : h.up && h.b > 0.6 ? C(h.id) : null; }
    case 'Books': { const b = s.cart[0]; if (!b) return null; if (!s.hand) return C(b.id); const key = (q) => q.a + String(q.n).padStart(4, '0') + q.c, h = key(s.hand), i = s.shelf.findIndex((q) => key(q) > h); return C(`gap${i < 0 ? s.shelf.length : i}`); }
    case 'Sort': return s.hand ? C(`bin-${s.hand.bin}`) : s.belt[0] ? C(s.belt[0].id) : null;
    case 'Floor': {
      const free = (n) => s.tables.filter((t) => !t.group && !t.dirty && t.seats >= n).sort((a, b) => a.seats - b.seats)[0]; if (s.sel) return free(s.sel.size) ? C(free(s.sel.size).id) : C(`${s.sel.id}-0`); if (s.me.go) return null; if (s.me.carry) { const t = s.tables.find((q) => q.group && (s.cfg.shelf ? q.group.dish === s.me.carry.dish && q.group.state === 'food' : q.no === s.me.carry.table)); if (t) return C(t.id); }
      const g = s.queue.find((q) => free(q.size)), want = s.tables.filter((t) => t.group && ['order', 'bill'].includes(t.group.state)).sort((a, b) => a.group.mood - b.group.mood)[0], f = s.cfg.shelf && s.tables.find((t) => t.group?.state === 'food'), d = s.tables.find((t) => t.dirty); return g ? C(`${g.id}-0`) : s.pass[0] ? C(s.pass[0].id) : f ? C(`d-${f.group.dish}`) : want ? C(want.id) : d ? C(d.id) : null;
    }
    case 'Cases': { if (!s.c || s.wait > 0) return null; return C(Object.keys(s.c.finds).find((q) => !s.seen[q]) || `fix-${s.c.fix}`); }
    case 'Patch': { const o = s.orders.find((q) => !q.done), w = o && s.cables.find((c) => c.dead && c.a === o.a); return !o ? null : w ? C(w.id) : s.colour !== o.color ? C(`reel-${o.color}`) : C(s.from === o.a ? `b${o.b}` : `a${o.a}`); }
    case 'Till': { if (!s.now) return null; if (s.ask) return C(`key-${s.ask.name}`); const g = s.now.order.items.find((q) => !s.scanned.has(q.id)); if (g) return C(g.id); const left = s.due - s.given, d = s.drawer.find((q) => q <= left); return C(d ? `m${d}` : s.now.id); }
    case 'Wheel': { if (s.wait > 0) return null; if (s.hold !== null) return s.nuts[s.hold].t > 0.7 ? ['up'] : null; if (s.step_ === 'loosen') return C(`nut${s.nuts.findIndex((n) => n.on)}`); if (s.step_ === 'pull') return C('wheel'); if (s.step_ === 'fit') return C(`tire${s.rack.indexOf(s.want)}`); return ['down', `nut${s.last === null ? 0 : (s.last + 2) % 5}`]; }
    case 'Scrub': { if (s.wait > 0 || !s.spots.length) return null; const m = s.spots.find((q) => q.kind === s.tool?.[2]); return m ? ['rub', m.id] : C(s.tools.find((t) => s.spots.some((q) => q.kind === t[2]))[0]); }
    case 'Lab': { const n = s.plan.find((q) => !q.done && q.dye === s.tip?.dye) || s.plan.find((q) => !q.done); if (!n) return null; if (s.hold !== null) return s.vol >= n.vol - 0.8 ? ['up'] : null; if (!s.tip) return C('tips'); if (s.tip.dye !== null && s.tip.dye !== n.dye) return C('bin'); return s.vol < 1 ? ['down', `dye${n.dye}`] : C(`well${n.well}`); }
    case 'Pills': { if (!p) return null; const i = s.stock.findIndex((m) => m.name === p.order.med); if (s.med !== s.stock[i]) return C(s.count ? 'tray' : `med${i}`); const left = p.order.n - s.count; return C(left >= 10 ? 'add10' : left >= 5 ? 'add5' : left > 0 ? 'add1' : p.id); }
    case 'Code': { if (!s.c || s.wait > 0) return null; return C(s.found ? `fix${s.fixes.indexOf(s.c[3][0])}` : `line${s.c[2]}`); }
    default: throw new Error(`no idea how to work at ${kind}`);
  }
}
