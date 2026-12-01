// Bölüm 7 · Sahne 16 — "Annenin Durumu": Anne collapses at home. Drive her to the hospital, carefully but fast; the
// doctor; and a long, quiet night beside her — the emotional heart of the story.
import { YASIN, ANNE, DOKTOR, anne, doktor, stand, facing, talkShot, yasinShot, sideShot, beat, board, pose, enterHome, act, approach, seatOut } from './_cast.js';

export default {
  id: 'hastane', title: 'Hastane', giver: ANNE, reward: 0, start: 'safehouse',
  brief: 'Eve döndüğünde kapı aralık. İçeriden ses gelmiyor.',
  async run(m) {
    const home = m.poi('safehouse'), hosp = m.poi('hospital');
    m.setTime(21.6, true); m.setWeather('rain', 2);
    m.wanted.cap(1);
    const car = m.spawnVehicle('hatch', m.offset(home, 0, 7), { color: 0x8c3b2e, plate: '34 YSN 24' });
    let ana = anne(m, m.offset(home, 3.2, 8));
    const flat = await enterHome(m);
    if (flat) { flat.place(ana, 0.2, 3.7, Math.PI); flat.player(1.4, 2.6, -0.83); }
    else { const s0 = stand(m, home, 3.4, 0); if (ana.character) ana.character.teleport(s0.x, m.groundY(s0.x, s0.z), s0.z, s0.yaw); m.putPlayer(stand(m, home, 1.6, 1.6)); }
    pose(ana, 'sit');
    m.music('tension');
    await m.intro([
      { at: ana.character || home, toward: 'player', from: [1, 1.0, 2.0], lookUp: 0.9, fov: 36, seconds: 2.4,
        lines: [{ who: '', text: 'Kapı aralık. Annesi koltukta, elini göğsüne bastırmış.', seconds: 3 }] },
      talkShot(ana, [{ who: ANNE, text: 'Bir şey yok oğlum… Biraz nefesim daraldı. Geçer.' }], { from: [1.1, 1.1, 2.2], lookUp: 0.9 }),
      yasinShot(ana, [{ who: YASIN, text: 'Geçmez. Kalk anne, hastaneye gidiyoruz. Hemen.' }], { from: [0.5, 1.1, -1.0], lookUp: 1.55 }),
    ]);
    pose(ana, null);
    if (flat) {
      await flat.leave();
      ana = anne(m, stand(m, home, 2.4, 2), { critical: 'Annen yolda fenalaştı…' });
    } else m.failIf(() => !!ana.character && ana.alive === false, 'Annen yolda fenalaştı…');
    await m.enter(car, 'Arabaya bin');
    await board(m, ana, car, 1);
    let shake = 0;
    m.on('vehicle:damaged', (e) => { if (e && e.vehicle === car) shake = Math.min(100, shake + e.amount / 3); });
    const offShake = m.every((dt) => { shake = Math.max(0, shake - dt * 2); m.counter('Annenin durumu', shake > 60 ? 'Çok kötü' : shake > 30 ? 'Kötü' : 'Dayanıyor'); });
    const offShakeFail = m.failIf(() => shake >= 100, 'Araba savruldu, annen fenalaştı. Daha dikkatli olmalıydın.');
    const t = m.timer(260, 'Hastane', { reason: 'Geç kaldın. Ambulans yolda yetişti ama…' });
    m.objective('Annenle Beşiktaş Devlet Hastanesi\'ne yetiş. Çarpma.');
    m.aside(async () => {
      await m.wait(8);
      await m.dialogue([
        { who: ANNE, text: 'Yavaş git oğlum. Bir şey olmaz bana.' },
        { who: YASIN, text: 'Konuşma anne. Nefesini tut. Az kaldı.' },
      ]);
      await m.wait(20);
      await m.dialogue([
        { who: ANNE, text: 'Baban da böyle hızlı sürerdi. Ben de hep "yavaş" derdim.' },
        { who: YASIN, text: 'Dinlemezdi, değil mi?' },
        { who: ANNE, text: 'Hiç dinlemezdi.' },
      ]);
    });
    await m.reach(hosp, 8, { inVehicle: car, stop: 3, text: 'Annenle Beşiktaş Devlet Hastanesi\'ne yetiş. Çarpma.' });
    t.stop(); offShake(); offShakeFail();
    m.counter('Annenin durumu', null);
    m.objective(null);

    // ---- doktor
    await m.fade(1, 0.8);
    m.player.exitVehicle({ instant: true, silent: true });
    if (ana.character && ana.character.vehicle) ana.exitVehicle();
    m.setTime(3.4, true);
    const [da, db] = facing(m, hosp, 4, 6, 1.5);
    const doc = doktor(m, da);
    m.putPlayer(db);
    if (ana.character) ana.character.setVisible(false);
    m.music('calm');
    await m.card({ kicker: 'Gece · 03.20', title: '', sub: 'Acil servisin önü. Floresan ışıkları. Bekleme.', seconds: 3.2 });
    m.fade(0, 0.9);
    await m.cutscene([
      talkShot(doc, [
        { who: DOKTOR, text: 'Yasin Bey? Anneniz şu an stabil. Kalp ritmini düzenledik.' },
        { who: YASIN, text: 'İyileşecek mi?' },
        { who: DOKTOR, text: 'Tedavinin devam etmesi gerekiyor. Ameliyat kaçınılmaz görünüyor. Ne kadar erken, o kadar iyi.' },
        { who: DOKTOR, text: 'Bir de stresten uzak durması lazım. Her anlamda.' },
      ]),
      beat(m.player, 3, { from: [0.9, 1.55, 2], fov: 30 }),
    ]);
    doc.remove();

    // ---- annesinin yanında
    await m.fade(1, 0.9);
    const bench = m.offset(hosp, 4.5, 10);
    const [pa, pb] = facing(m, bench, 0, 0, 1.2);
    if (ana.character) { ana.character.setVisible(true); ana.character.teleport(pa.x, m.groundY(pa.x, pa.z), pa.z, pa.yaw); }
    m.putPlayer(pb);
    seatOut(m, ana, 'bench');
    m.setTime(5.9, true); m.setWeather('clear', 0);      // the rain has stopped by dawn: the sun rises over the Boğaz
    await m.wait(0.8);
    m.fade(0, 1.4);
    const soz = m.flag('anneSoz', 0) === 1;
    await m.cutscene([
      { at: bench, from: [-7, 2.6, -8], look: ana.character || bench, lookUp: 1, fov: 44, move: [0.12, 0, 0.18], seconds: 4.5,
        lines: [{ who: '', text: 'Şafak. Hastane bahçesi. Yasin annesinin başında bekliyor.', seconds: 3.4 }] },
      beat(ana, 3.5, { from: [1.2, 1.1, 2.0], lookUp: 0.9 }),
      talkShot(ana, [{ who: ANNE, text: 'Oğlum, kendine dikkat et.' }], { from: [1.1, 1.1, 2.0], lookUp: 0.9, fov: 32 }),
      yasinShot(ana, [{ who: YASIN, text: 'Her şey düzelecek anne.' }], { from: [0.4, 1.05, -0.9], lookUp: 1.2 }),
      talkShot(ana, [{ who: ANNE, text: 'Benden bir şey saklama. Ne yaşadığını biliyorum.' }], { from: [1.1, 1.1, 2.0], lookUp: 0.9, fov: 30 }),
      beat(m.player, 4, { from: [0.8, 1.15, 1.8], lookUp: 1.2, fov: 28, lines: [{ who: '', text: 'Yasin cevap veremez.', seconds: 3 }] }),
      talkShot(ana, soz ? [
        { who: ANNE, text: 'Bana söz vermiştin. Biliyorum, tutmaya çalışıyorsun. Gözlerinden görüyorum.' },
        { who: ANNE, text: 'Sen benim için hep iyi bir evlat oldun. Ne olur kendini kaybetme.' },
      ] : [
        { who: ANNE, text: 'Sen benim için hep iyi bir evlat oldun.' },
        { who: ANNE, text: 'Ne olur kendini kaybetme. Ne olur.' },
      ], { from: [1.0, 1.1, 1.8], lookUp: 0.9, fov: 28, move: [0, 0, -0.04] }),
      sideShot(ana, [{ who: '', text: 'Yasin annesinin elini tutar. Güneş Boğaz\'ın üstünden yükselir.', seconds: 5 }], { from: [3, 1.2, 0.8], lookUp: 1, fov: 36, move: [0.05, 0.04, 0],
        run: () => { approach(m, 'player', ana, 0.78); act(m, 'player', 'offer'); } }),
      { at: bench, from: [-14, 6, -20], look: bench, lookUp: 1, fov: 46, move: [0, 0.5, -0.6], seconds: 5 },
    ]);
  },
};
