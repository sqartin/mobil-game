// Bölüm 6 · Sahne 14 — "Eski Ev": the abandoned house on the hill in the rain. Search for three clues (documents,
// photos, a phone number), call Nuri Amca, then escape the car that followed Yasin up the hill.
import { YASIN, NURI, ramBonus, shakeOff, ruinHouse } from './_cast.js';

export default {
  id: 'eski_ev', title: 'Eski Ev', giver: YASIN, reward: 0, start: 'safehouse',
  brief: 'Babanın yıllar önce kaldığı ev, Hisar\'ın yamaçlarında. Kimse oturmamış. Kimse aramamış.',
  async run(m) {
    const home = m.poi('safehouse'), ev = m.poi('eski_ev');
    m.setTime(22.4, true); m.setWeather('rain', 3);
    m.wanted.cap(1);
    m.density(0.35, 0.15);
    const car = m.spawnVehicle('hatch', m.offset(home, 0, 10), { color: 0x8c3b2e, plate: '34 YSN 24' });
    ruinHouse(m, ev);          // the house itself (the slope had only grass)
    await m.enter(car, 'Arabana bin');
    m.music('tension');
    await m.reach(ev, 10, { stop: 3, text: 'Hisar yamacındaki terk edilmiş eve git' });
    m.objective(null);
    if (m.player.inVehicle) m.player.exitVehicle({ silent: true });
    await m.wait(1.2);
    m.setWeather('storm', 6);
    await m.cutscene([
      // from the street: the doorway, the door hanging off it, the roof fallen in
      { at: ev, from: [-4.5, 1.8, 0.65], look: m.offset(ev, 5.5, 0.65), lookUp: 1.3, fov: 50, move: [1.2, -0.1, 0], seconds: 4,
        lines: [{ who: '', text: 'Kapı yarım asılı. Duvarlarda nem, yerde yıllanmış gazeteler.', seconds: 3.4 }] },
      { at: m.player, from: [0.9, 1.55, 2.0], lookUp: 1.55, fov: 34, seconds: 2.2, lines: [{ who: YASIN, text: 'Burada mı büyüyecektim ben?' }] },
    ]);

    // ---- üç ipucu
    const spots = [
      { p: m.offset(ev, 5.5, -3), label: 'Belgeler', text: 'Çekmecede galeri faturaları. Hepsinde iki imza: Kemal ve Volkan.' },
      { p: m.offset(ev, 7.5, 3), label: 'Fotoğraflar', text: 'Sobalığın arkasında, Volkan ile Rüstem\'in tokalaştığı bir fotoğraf. Arkasında: "Son iş · 13 numara"' },
      { p: m.offset(ev, 4, 7), label: 'Telefon numarası', text: 'Duvara kurşun kalemle yazılmış bir numara: "Nuri · Sinop"' },
    ];
    let found = 0;
    m.objective('Evi ara: 0/3');
    const hs = spots.map((s) => m.blip(s.p, { type: 'objective', marker: 'ring', radius: 1.4 }));
    await Promise.all(spots.map((s, i) => m.reach(s.p, 1.8, { onFoot: true, marker: null, blip: false }).then(async () => {
      hs[i].remove(); found++;
      m.objective(`Evi ara: ${found}/3`);
      try { m.game.audio.play('pickup'); } catch (e) { /* optional */ }
      m.notify(`${s.label}: ${s.text}`, 7);
    })));
    m.objective(null);
    await m.wait(1.5);
    await m.phone([
      { who: NURI, text: 'Alo? Bu saatte kim arıyor?' },
      { who: YASIN, text: 'Nuri amca mı? Ben Yasin. Kemal\'in oğlu.' },
      { who: NURI, text: '…Kemal\'in oğlu. Sesin babana benziyor. Bu numarayı nereden buldun?' },
      { who: YASIN, text: 'Babamın eski evinde. Duvarda. Amca, babam bizi terk mi etti?' },
      { who: NURI, text: 'Hayır evladım. Baban sizi terk etmedi. O gece olanlardan sonra gitmek zorunda kaldı.' },
      { who: NURI, text: 'Fazlasını telefonda anlatamam. Kimin dinlediğini bilmiyorum. Sen de oradan çık, hemen.' },
      { who: YASIN, text: 'Amca, bekle…' },
    ]);
    m.say('', 'Hat kapanır.');
    await m.wait(1.5);

    // ---- takipçiler
    const p = m.along(ev, home, 90);
    const chaser = m.spawnVehicle('suv', m.offset(p, 0, 0), { color: 0x101114, mode: 'physics', health: 800, driver: { preset: 'gang_b', team: 'gang' } });
    await m.cutscene([
      { at: chaser, from: [-4, 1.6, 10], look: chaser, lookUp: 1, fov: 38, seconds: 2.6,
        lines: [{ who: '', text: 'Yokuşun başında farlar. Kapı sesleri. Biri buraya kadar takip etmiş.', seconds: 3 }] },
    ]);
    await m.enter(car, 'Arabana koş');
    const d = m.driver(chaser); if (d) d.chase(m.player, { speed: 24 });
    m.music('chase');
    ramBonus(m, [chaser], 32);
    m.objective('Takipçiyi ekip at');
    await shakeOff(m, [chaser], 200);
    m.objective(null);
    m.music(null);
    m.setWeather('rain', 8);
    await m.dialogue([
      { who: YASIN, text: 'Kim söyledi bunlara? Bu evi kimse bilmiyordu…' },
      { who: YASIN, text: 'Annem. Mert. Bir de… Mert.' },
    ]);
  },
};
