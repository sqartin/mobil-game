// Bölüm 4 · Sahne 9 — "Anne": the first wage on the table, the hospital papers, the promise (choice), a pharmacy run
// before closing time, and a quiet evening at home.
import { YASIN, ANNE, anne, stand, facing, talkShot, yasinShot, sideShot, beat, pose, enterHome, act, approach } from './_cast.js';

export default {
  id: 'anne', title: 'İlk Maaş', giver: ANNE, reward: 0, start: 'safehouse',
  chapter: { n: 4, name: 'Borçlar ve Sırlar' },
  brief: 'İlk maaşın cebinde. Eve git; annen akşam yemeğini hazırlamıştır.',
  async run(m) {
    const home = m.poi('safehouse'), hosp = m.poi('hospital');
    m.setTime(20.2, true); m.setWeather('rain', 2);
    m.wanted.suppress(true);
    m.putPlayer(stand(m, home, 1.5, -2));
    let ana = anne(m, m.offset(home, 3.2, 8));
    m.music('calm');
    await m.cutscene([
      { at: home, from: [-9, 7, -5], look: m.offset(home, 8, 0), lookUp: 8, fov: 36, move: [0.2, -0.1, 0.1], seconds: 3,
        lines: [{ who: '', text: 'Üçüncü kat. Mutfak ışığı yanıyor.', seconds: 2.8 }] },
    ]);
    let flat = await enterHome(m);
    const sitDown = (f) => {
      if (f) { f.place(ana, 2.2, -1.7, 0); f.player(2.2, -0.2, Math.PI); }
      else { const [pa, pb] = facing(m, home, 3.4, 0, 1.4); if (ana.character) ana.character.teleport(pa.x, m.groundY(pa.x, pa.z), pa.z, pa.yaw); m.putPlayer(pb); }
    };
    sitDown(flat);
    // the kitchen table: bread basket with the hospital papers half under it (found later in the scene)
    if (flat) { flat.prop('basket', 3.62, -2.35, 0.78); flat.prop('papers', 3.44, -2.6, 0.78, 0.5); }
    const onTable = (x, z) => (flat ? flat.at(3.4 + x, -2.2 + z) : null);
    await m.cutscene([
      sideShot(ana, [
        { who: '', text: 'Yasin cebinden bir zarf çıkarıp masaya bırakır.', seconds: 2.8 },
        { who: ANNE, text: 'Bu ne oğlum?', do: () => { act(m, 'player', null); if (flat) flat.prop('envelope', 3.25, -1.98, 0.78, 0.3); } },
        { who: YASIN, text: 'İlk maaşım. Artık biraz rahatlarız.' },
      ], { run: () => {
        pose(ana, 'talk');
        if (flat) flat.walk(3.75, -1.35, Math.PI);      // at the table, putting the envelope down
        act(m, 'player', 'reach');
      } }),
      talkShot(ana, [
        { who: ANNE, text: 'Kendine de bir şeyler al. Şu ayakkabının altı delindi, görmüyor muyum sanıyorsun?' },
        { who: YASIN, text: 'Önce senin ihtiyaçların.' },
      ]),
      beat(ana, 2.4, { lines: [{ who: '', text: 'Annesi gülümser. Uzun zamandır görmediği bir gülümseme.', seconds: 3 }] }),
      // insert: down on the corner of the table, the papers under the bread basket
      { at: onTable(0.1, -0.25) || ana.character || home, from: [0.45, 1.4, -0.55], lookUp: 0.8, fov: 30, move: [0, -0.04, 0.05], seconds: 2.8,
        lines: [{ who: '', text: 'Masanın köşesinde, ekmek sepetinin altında katlanmış kâğıtlar. Hastane antetli.', seconds: 3.4 }] },
      yasinShot(ana, [{ who: YASIN, text: 'Anne, bunlar ne?' }]),
      talkShot(ana, [{ who: ANNE, text: 'Önemli bir şey değil. Çorba soğuyor, otur hadi.' }], { run: () => pose(ana, null) }),
      yasinShot(ana, [{ who: YASIN, text: 'Anne. Bana doğruyu söyle.' }], { fov: 34 }),
      beat(ana, 3),
      talkShot(ana, [
        { who: ANNE, text: 'Bir süredir göğsüm sıkışıyor. Nefesim yetmiyor merdivende. Hastaneye gittim, tahliller yaptılar.' },
        { who: ANNE, text: 'Kalp diyorlar. İlaçla, kontrolle idare edilirmiş. Ameliyat da lazım olabilirmiş… sonra.' },
      ], { fov: 32 }),
      beat(m.player, 3, { from: [0.8, 1.6, 2.0], fov: 30 }),
      yasinShot(ana, [{ who: YASIN, text: 'Neden benden sakladın?' }], { fov: 32 }),
      talkShot(ana, [{ who: ANNE, text: 'Senin zaten yeterince derdin var oğlum. Cemal\'in dükkânı, borçlar… Bir de ben mi olayım?' }], { fov: 30 }),
      sideShot(ana, [{ who: '', text: 'Yasin annesine sarılır. Uzun süre kimse konuşmaz.', seconds: 4.5 }], { from: [2.6, 1.5, 0.6], fov: 34, move: [0, 0, -0.05],
        run: () => { if (flat) flat.walk(2.2, -1.22, Math.PI); else approach(m, 'player', ana, 0.48); act(m, 'player', 'hug'); act(m, ana, 'hug'); } }),
    ]);
    pose(ana, null); act(m, 'player', null);      // the shot that resets the pose is skipped with the rest of a skipped cutscene

    const c = await m.choice('Annene ne diyeceksin?', [
      'Söz ver: "Kötü işlere bulaşmayacağım anne. Söz."',
      'Sessiz kal, sadece sarıl.',
    ]);
    if (c === 0) {
      m.setFlag('anneSoz', 1);
      await m.cutscene([
        yasinShot(ana, [{ who: YASIN, text: 'Kötü işlere bulaşmayacağım anne. Söz. Seni de iyileştireceğiz.' }]),
        talkShot(ana, [{ who: ANNE, text: 'Ben sana inanırım. Babana da inanmıştım… Neyse. Sana inanırım.' }], { fov: 32 }),
      ]);
    } else {
      m.setFlag('anneSoz', 0);
      await m.cutscene([
        beat(ana, 3.4, { from: [1.4, 1.5, 1.8], lines: [{ who: '', text: 'Yasin bir şey söyleyemez. Söyleyecek doğru cümleyi bulamaz.', seconds: 3.4 }] }),
        talkShot(ana, [{ who: ANNE, text: 'Tamam oğlum. Tamam. Biliyorum.' }], { fov: 32 }),
      ]);
    }
    await m.cutscene([
      talkShot(ana, [
        { who: ANNE, text: 'Bir ilaç yazdılar ama bu akşamki bitti. Eczaneye gitmeyi unuttum.' },
        { who: YASIN, text: 'Ben alırım. Beşiktaş\'taki nöbetçi eczane geç kapanır.' },
        { who: ANNE, text: 'Dikkatli git. Reçete şu kâğıtta.' },
      ]),
    ]);

    // ---- eczane
    if (flat) { await flat.leave(); flat = null; } else if (ana.alive) ana.remove();
    const car = m.spawnVehicle('hatch', m.offset(home, 0, 10), { color: 0x8c3b2e, plate: '34 YSN 24' });
    const eczane = m.offset(hosp, 0, 18);
    const t = m.timer(300, 'Eczane', { reason: 'Nöbetçi eczane kapandı. Annenin ilacı yarına kaldı.' });
    m.music('tension');
    await m.enter(car, 'Arabana bin');
    await m.reach(eczane, 6, { stop: 3, text: 'Kapanmadan Beşiktaş\'taki nöbetçi eczaneye yetiş', marker: 'beacon' });
    t.stop();
    m.objective(null);
    m.music('calm');
    m.notify('İlaçlar alındı. −180 ₺', 4);
    m.bonus(-180);
    await m.reach(home, 7, { text: 'Eve dön' });
    m.objective(null);
    if (m.player.inVehicle) m.player.exitVehicle({ silent: true });
    await m.wait(1);
    ana = anne(m, m.offset(home, 3.2, 8));
    flat = await enterHome(m);
    sitDown(flat);
    await m.cutscene([
      talkShot(ana, [
        { who: ANNE, text: 'Geldin mi? Yoruldun.' },
        { who: YASIN, text: 'Yorulmadım. Al, akşam dozunu iç. Sonra uyu.' },
        { who: ANNE, text: 'Sen de uyu. Yarın yine erkenden galeri, değil mi?' },
        { who: YASIN, text: 'Galeri. Araba yıkıyorum anne, merak etme.' },
      ]),
    ]);
    if (flat) await flat.leave();
    await m.cutscene([
      { at: home, from: [-12, 8, -8], look: m.offset(home, 8, 0), lookUp: 8, fov: 38, move: [-0.2, 0.25, -0.3], seconds: 4.5,
        lines: [{ who: '', text: 'Mutfak ışığı söner.', seconds: 3.2 }] },
    ]);
  },
};
