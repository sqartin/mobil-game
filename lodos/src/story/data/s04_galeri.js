// Bölüm 3 · Sahne 8 — "Volkan": Mert picks Yasin up, the gallery in Levent, meeting Volkan, the first jobs
// (polish two show cars, deliver a car to a customer without a scratch).
import { YASIN, MERT, VOLKAN, mert, volkan, koruma, stand, facing, talkShot, yasinShot, sideShot, beat, board, pose } from './_cast.js';

export default {
  id: 'galeri', title: 'Galeri', giver: MERT, reward: 1500, start: 'safehouse',
  brief: 'Mert sabah kapında. Seni "galerisi olan tanıdığına" götürecek.',
  async run(m) {
    const home = m.poi('safehouse'), gal = m.poi('galeri'), hisar = m.poi('viewpoint_2');
    m.setTime(10.4, false); m.setWeather('rain', 2);
    m.wanted.cap(1);
    const ride = m.spawnVehicle('muscle', m.offset(home, 0, 8), { color: 0x1f1f24, plate: '34 MRT 07' });
    const dost = mert(m, stand(m, home, 2.4, 10));
    pose(dost, 'lean');
    m.music('calm');
    await m.intro([
      talkShot(dost, [
        { who: MERT, text: 'Günaydın patron! Düşündün mü?' },
        { who: YASIN, text: 'Annem duymasın. Galeri dedin, sadece galeri.' },
        { who: MERT, text: 'Sadece galeri. Atla, Levent\'e gidiyoruz. Sen sür, benim ehliyetin… uzun hikâye.' },
      ]),
    ]);
    pose(dost, null);
    await m.enter(ride, 'Mert\'in Karayel\'ine bin');
    await board(m, dost, ride, 1);
    m.aside(async () => {
      await m.wait(6);
      await m.dialogue([
        { who: MERT, text: 'Volkan abi az konuşur. Sen de az konuş. Sorarsa çalışkanım de, gerisini ben hallederim.' },
        { who: YASIN, text: 'Volkan kim?' },
        { who: MERT, text: 'Bu şehirde yarısı galeri, yarısı başka işler olan biri. Biz galeri kısmındayız.' },
      ]);
    });
    await m.reach(gal, 8, { inVehicle: ride, stop: 3, text: 'Levent\'teki Volkan Oto Galeri\'ye sür' });
    m.objective(null);

    // ---- Sahne 8: Volkan ile tanışma
    const boss = volkan(m, stand(m, gal, 6, 2));
    const guards = [koruma(m, stand(m, gal, 7.5, -3), 0), koruma(m, stand(m, gal, 7.5, 6), 1)];
    const show = [m.spawnVehicle('super', m.offset(gal, 0, 12), { color: 0xe9e6df }), m.spawnVehicle('sport', m.offset(gal, 0, -10), { color: 0x9b1d24 })];
    m.player.exitVehicle({ instant: true, silent: true });
    m.putPlayer(stand(m, gal, 3.6, 2));
    if (dost.character && dost.character.vehicle) dost.exitVehicle();
    if (dost.character) dost.character.teleport(...(() => { const s = stand(m, gal, 3.4, 4); return [s.x, m.groundY(s.x, s.z), s.z, s.yaw]; })());
    m.music('tension');
    await m.cutscene([
      { at: gal, from: [-12, 5, -18], look: boss.character || gal, lookUp: 2, fov: 46, move: [0.6, -0.1, 0.8], seconds: 3.6,
        lines: [{ who: '', text: 'Levent. Cam cephe, parlak zemin, arabalar ayna gibi.', seconds: 3.2 }] },
      talkShot(boss, [
        { who: VOLKAN, text: 'Demek Mert\'in arkadaşı sensin.' },
        { who: YASIN, text: 'Evet.' },
      ], { fov: 36 }),
      sideShot(boss, [
        { who: VOLKAN, text: 'Mert senden bahsetti. Gençsin, çalışkansın. Cemal\'in yanında yetişmişsin; iyi ustadır, iyi de batırdı.' },
        { who: YASIN, text: 'Cemal abi dürüst adamdır.' },
        { who: VOLKAN, text: 'Dürüstlük güzel şey. Pahalı da. Neyse.' },
      ]),
      talkShot(boss, [
        { who: VOLKAN, text: 'Sana ihtiyacımız olabilir. Önce arabaları parlat, sonra bir teslimat. Ufak başlayalım.' },
        { who: VOLKAN, text: 'Benim arabalarım çizilmez, Yasin. İnsanlar da öyle. Bunu baştan bil.' },
      ], { fov: 32, move: [0, 0, -0.06] }),
      beat(boss, 1.8),
    ]);

    // ---- iş 1: arabaları parlat
    m.music('calm');
    for (let i = 0; i < show.length; i++) {
      const car = show[i];
      m.objective(`Vitrin arabasını parlat (${i + 1}/2)`);
      const h = m.blip(car, { type: 'vehicle', marker: 'arrow', height: 2 });
      let shine = 0;
      const off = m.every((dt) => { if (!m.player.inVehicle && m.dist(m.player.position, car) < 3.4) shine = Math.min(100, shine + dt * 22); m.counter('Parlatma', `%${Math.floor(shine)}`); });
      await m.until(() => shine >= 100, { solve: () => { shine = 100; } });
      off(); h.remove(); m.counter('Parlatma', null);
      try { m.game.audio.play('pickup'); } catch (e) { /* optional */ }
    }
    m.say(VOLKAN, 'Fena değil. Şimdi şu beyaz Fırtına. Rumeli Hisarı\'ndaki müşteriye. Tek çizik, maaşından.');

    // ---- iş 2: teslimat
    const lux = show[0];
    await m.enter(lux, 'Beyaz Fırtına\'ya bin');
    let cond = 100;
    m.on('vehicle:damaged', (e) => { if (e && e.vehicle === lux) cond = Math.max(0, cond - e.amount / 6); });
    const offCond = m.every(() => m.counter('Araç durumu', `%${Math.ceil(cond)}`));
    const offFail = m.failIf(() => cond <= 40, 'Fırtına\'nın kaportası pert. Volkan çizik sevmez dedi.');
    m.aside(async () => {
      await m.wait(14);
      await m.phone([
        { who: MERT, text: 'Nasıl? Dedim sana. Abi seni sevdi.' },
        { who: YASIN, text: 'Sevdiğini nereden anladın? Yüzünde hiçbir şey yoktu.' },
        { who: MERT, text: 'Hah, işte o. Sevmeseydi yüzünde bir şey olurdu.' },
      ]);
    });
    await m.reach(hisar, 8, { inVehicle: lux, stop: 3, text: 'Fırtına\'yı Rumeli Hisarı\'ndaki müşteriye teslim et' });
    offCond(); offFail(); m.counter('Araç durumu', null);
    m.objective(null);
    m.player.exitVehicle({ silent: true });
    const clean = cond >= 90;
    if (clean) { m.bonus(300); m.notify('Hasarsız teslimat: Volkan\'dan +300 ₺ prim'); }
    await m.wait(1.5);
    await m.phone([
      { who: VOLKAN, text: clean ? 'Müşteri memnun. Ben de memnunum. Bu ay ilk maaşını alırsın.' : 'Müşteri bir şey demedi. Ben dedim: dikkat. Bu ay ilk maaşını alırsın.' },
      { who: YASIN, text: 'Sağ olun.' },
      { who: VOLKAN, text: 'Teşekkür etme. Çalış. İstanbul\'da teşekkürle kira ödenmiyor.' },
    ]);
    m.notify('Galeri işleri ve sokak yarışları açıldı.', 6);
  },
};
