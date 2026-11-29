// Minimap badges of the money side-activities (ui/minimapIcons.js PLACE + GLYPH_EXTRA extension point, like
// gameplay/placeIcons.js):
//   'fight'      boxing glove      — Kazan Dairesi (fight club) and Haliç Spor Arenası (boxing night)
//   'streetrace' chequered flag + ₺ — night street-race meets (sokak yarışı)
//   'tavla'      tavla board        — kahvehanes (tavla for money, bilek güreşi)
// registerEarnIcons() is idempotent. Blips use them through addBadgeBlip(blips, { …, badge: kind }) (placeIcons.js); the
// full map shows the blip label next to the badge when zoomed in.
import { PLACE, GLYPH_EXTRA } from '../ui/minimapIcons.js';

let done = false;
export function registerEarnIcons() {
  if (done) return;
  done = true;
  if (!PLACE || !GLYPH_EXTRA) return;
  PLACE.fight = { color: '#b3261e', label: 'Dövüş / boks maçı', prio: 53 };
  PLACE.streetrace = { color: '#5b2a86', label: 'Sokak yarışı (gece)', prio: 50 };
  PLACE.tavla = { color: '#7a4a1e', label: 'Kahvehane: tavla, bilek güreşi', prio: 46 };
  GLYPH_EXTRA.fight = (c, bg) => {
    // glove: mitt + thumb + cuff
    c.beginPath(); c.ellipse(0.04, -0.12, 0.46, 0.4, 0, 0, Math.PI * 2); c.fill();
    c.beginPath(); c.ellipse(-0.42, 0.02, 0.17, 0.25, -0.5, 0, Math.PI * 2); c.fill();
    c.fillRect(-0.3, 0.18, 0.62, 0.36);
    c.fillStyle = bg; c.fillRect(-0.3, 0.26, 0.62, 0.06);
    c.beginPath(); c.moveTo(-0.08, -0.3); c.quadraticCurveTo(0.2, -0.38, 0.38, -0.16); c.lineWidth = 0.07; c.strokeStyle = bg; c.stroke();
  };
  GLYPH_EXTRA.streetrace = (c, bg) => {
    c.fillRect(-0.56, -0.62, 0.1, 1.24);
    const s = 0.22;
    for (let r = 0; r < 3; r++) for (let k = 0; k < 4; k++) if ((r + k) % 2 === 0) c.fillRect(-0.46 + k * s, -0.6 + r * s, s, s);
    c.strokeStyle = c.fillStyle; c.lineWidth = 0.05; c.strokeRect(-0.46, -0.6, 4 * s, 3 * s);
    c.font = "800 0.62px 'Barlow Condensed', 'Arial Narrow', system-ui, sans-serif"; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('₺', 0.26, 0.36);
  };
  GLYPH_EXTRA.tavla = (c, bg) => {
    c.fillRect(-0.62, -0.46, 1.24, 0.92);
    c.fillStyle = bg;
    c.fillRect(-0.54, -0.38, 1.08, 0.76);
    c.fillStyle = '#ffffff';
    c.fillRect(-0.03, -0.42, 0.06, 0.84);
    for (let i = 0; i < 4; i++) {
      const x = -0.5 + i * 0.13 + (i >= 2 ? 0.52 : 0);
      c.beginPath(); c.moveTo(x, -0.38); c.lineTo(x + 0.1, -0.38); c.lineTo(x + 0.05, -0.06); c.closePath(); c.fill();
      c.beginPath(); c.moveTo(x, 0.38); c.lineTo(x + 0.1, 0.38); c.lineTo(x + 0.05, 0.06); c.closePath(); c.fill();
    }
  };
}
