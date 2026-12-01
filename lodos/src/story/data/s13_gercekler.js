// Bölüm 8 · Sahne 17 — "Gerçekler": Yasin faces Volkan at his yalı. Volkan admits Kemal worked with him and points at
// Rüstem's family (Serhat's). Choice: press him or play along. Leaving, Serhat's crew ambushes on the coast road.
import { YASIN, VOLKAN, SERHAT, volkan, koruma, stand, facing, talkShot, yasinShot, sideShot, beat, ramBonus, shakeOff, act, approach } from './_cast.js';

export default {
  id: 'gercekler', title: 'Gerçekler', giver: VOLKAN, reward: 0, start: 'baron_villa',
  chapter: { n: 8, name: 'Son Hesaplaşma' },
  brief: 'Beylerbeyi. Volkan\'ın yalısı. Babana ne olduğunu artık yüzüne karşı soracaksın.',
  async run(m) {
    const villa = m.poi('baron_villa'), home = m.poi('safehouse');
    m.setTime(20.8, true); m.setWeather('cloudy', 2);
    m.wanted.cap(1);
    if (m.player.inVehicle) m.player.exitVehicle({ instant: true, silent: true });
    const [va, vb] = facing(m, villa, 5, 2, 1.8);
    const boss = volkan(m, va);
    m.putPlayer(vb);
    const guards = [koruma(m, stand(m, villa, 6, -3), 0), koruma(m, stand(m, villa, 6.5, 7), 1)];
    void guards;
    const car = m.spawnVehicle('hatch', m.offset(villa, 0, -14), { color: 0x8c3b2e, plate: '34 YSN 24' });
    m.music('tension');
    await m.intro([
      { at: villa, from: [-14, 4, -16], look: boss.character || villa, lookUp: 2, fov: 46, move: [0.5, 0, 0.5], seconds: 3.4,
        lines: [{ who: '', text: 'Beylerbeyi. Yalının önünde Boğaz kara bir ayna gibi.', seconds: 3.2 }] },
      sideShot(boss, [{ who: '', text: 'Yasin cebinden fotoğrafı çıkarıp Volkan\'ın önüne koyar.', seconds: 3 }],
        { run: () => { approach(m, 'player', boss, 0.9); act(m, 'player', 'give'); } }),
      talkShot(boss, [
        { who: VOLKAN, do: () => act(m, 'player', null), text: 'Kemal. On yedi yıl. Hiç yaşlanmamış, değil mi? Fotoğraflar yaşlanmaz.' },
        { who: YASIN, text: 'Babam seninle çalışıyordu.' },
        { who: VOLKAN, text: 'Çalışıyordu. En iyi ustamdı. Bir motoru sesinden tanırdı. Sen de öylesin, ben ilk gün anladım.' },
      ], { fov: 34 }),
      yasinShot(boss, [{ who: YASIN, text: 'Ona ne oldu?' }], { fov: 32 }),
      beat(boss, 2.6),
      talkShot(boss, [
        { who: VOLKAN, text: 'Ben onu kaybolsun diye istemedim, Yasin. Ama o gecenin tek sorumlusu ben değilim.' },
        { who: VOLKAN, text: 'Rüstem\'in ailesiyle aramızda eski bir hesap vardı. Bir depo, bir defter, çok para. Serhat\'ın babası.' },
        { who: VOLKAN, text: 'Baban o defteri gördü. Sonra ortadan kayboldu. Hangimizden kaçtı, bunu bir tek o bilir.' },
      ], { fov: 32, move: [0, 0, -0.05] }),
    ]);
    const c = await m.choice('Volkan\'a karşı tavrın?', [
      'Oyunu oyna: "Bana defterden bahset. Belki işine yararım."',
      'Bastır: "Babamı sen gönderdin. Bunu ödeyeceksin."',
    ]);
    if (c === 0) {
      m.addFlag('volkan', 1);
      await m.cutscene([
        yasinShot(boss, [{ who: YASIN, text: 'Bana defterden bahset. Belki işine yararım.' }]),
        talkShot(boss, [
          { who: VOLKAN, text: 'Akıllı çocuk. Defter hâlâ ortada. Serhat bulursa ben yanarım, ben bulursam o yanar.' },
          { who: VOLKAN, text: 'Getirirsen sana bu şehirde istediğin kapıyı açarım. Annenin ameliyatı dahil.' },
        ], { fov: 32 }),
      ]);
    } else {
      m.addFlag('volkan', -1);
      await m.cutscene([
        yasinShot(boss, [{ who: YASIN, text: 'Babamı sen gönderdin. Bunu ödeyeceksin.' }], { fov: 32 }),
        talkShot(boss, [
          { who: VOLKAN, text: 'Bağırma. Yalının duvarları ince, komşular eski.' },
          { who: VOLKAN, text: 'Ödemek mi? Yasin, bu şehirde herkes bir şey öder. Sen de ödeyeceksin. Soru, hangi parayla.' },
        ], { fov: 32 }),
      ]);
    }

    // ---- sahil yolunda pusu
    await m.enter(car, 'Arabana bin');
    const a = m.along(villa, home, 120), b = m.along(villa, home, 160);
    const amb1 = m.spawnVehicle('suv', m.offset(a, 0, 0), { color: 0x101114, mode: 'physics', health: 800, driver: { preset: 'gang_a', team: 'gang' } });
    const amb2 = m.spawnVehicle('sedan', m.offset(b, 0, 0), { color: 0x15161a, mode: 'physics', health: 700, driver: { preset: 'gang_a', team: 'gang' } });
    m.music('chase');
    for (const v of [amb1, amb2]) { const d = m.driver(v); if (d) d.chase(m.player, { speed: 25 }); }
    ramBonus(m, [amb1, amb2], 32);
    m.objective('Serhat\'ın adamlarından kurtul');
    m.aside(async () => {
      await m.wait(6);
      await m.phone([
        { who: SERHAT, text: 'Volkan\'ın yalısından mı çıkıyorsun? Demek onunlasın artık.' },
        { who: YASIN, text: 'Ben kimseyle değilim! Babam için oradaydım!' },
        { who: SERHAT, text: 'Baban mı? Kemal mi? Benim babamı mahveden Kemal… Bak sen. Kanınız aynı.' },
        { who: YASIN, text: 'Ne diyorsun sen? Serhat!' },
      ]);
    });
    await shakeOff(m, [amb1, amb2], 200);
    m.objective(null);
    m.music(null);
    await m.dialogue([
      { who: YASIN, text: 'Volkan bir şey söylüyor, Serhat başka bir şey. İkisi de bir şey saklıyor.' },
      { who: YASIN, text: 'Bunu bilen bir kişi daha var.' },
    ]);
  },
};
