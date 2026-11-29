// Bölüm 1 · Sahne 1-4 — "Sıradan Bir Gün": opening credits over İstanbul, breakfast with Anne, the alley fight
// (fist-fight tutorial), Serhat hears about it (remote scene in Moda).
import { YASIN, ANNE, SERHAT, BURAK, GENC, anne, serhat, burak, genc, stand, facing, talkShot, yasinShot, sideShot, beat, brawl, remote, pose, touch, enterHome, styleYouths, act, approach } from './_cast.js';

export default {
  id: 'siradan_bir_gun', title: 'Sıradan Bir Gün', giver: ANNE, reward: 150, start: 'safehouse',
  brief: 'Sabah 07.30. Annenle kahvaltı, sonra sanayiye. Her sabah olduğu gibi. Belki bugün değil.',
  async run(m) {
    const home = m.poi('safehouse'), garage = m.poi('garage'), kafe = m.poi('serhat_kafe');
    m.setTime(7.3, true); m.setWeather(m.isRetry ? 'cloudy' : 'clear', 0);     // the city wakes under a thin winter sky; it closes in once Yasin is up
    m.wanted.suppress(true);
    m.density(0.8, 1);
    m.putPlayer(stand(m, home, 2.2, 0));
    const ana = anne(m, m.offset(home, 3.2, 6));

    // ---- Sahne 1: açılış jeneriği
    if (!m.isRetry) {
      m.music('menu');      // the title theme keeps going from the menu into the opening credits
      await m.card({ kicker: 'Bir sabah', title: '', sub: 'İstanbul uyanıyor.\nBir çocuk büyüdü, bir şehir onu bekliyor.', seconds: 3.6 });
      const B = { x: -40, z: -440, yaw: 0 };
      const kule = m.poi('lighthouse'), meydan = m.poi('clock_square');
      let title = null;
      await m.cutscene([
        { at: B, from: [-60, 26, 360], look: { x: -40, z: -440 }, lookUp: 40, fov: 50, move: [4, 0.4, -9], seconds: 7 },
        { at: { x: kule.x, z: kule.z, yaw: 0 }, from: [60, 34, -120], look: kule, lookUp: 8, fov: 42, move: [-5, -0.6, 3], seconds: 6 },
        { at: { x: meydan.x, z: meydan.z, yaw: 0 }, from: [-40, 45, -60], look: meydan, lookUp: 4, fov: 48, move: [3, -0.8, 2], seconds: 5.5 },
        { at: { x: garage.x, z: garage.z, yaw: 0 }, from: [30, 38, -50], look: garage, lookUp: 2, fov: 50, move: [-2, -0.5, 2], seconds: 5 },
        { at: { x: home.x, z: home.z, yaw: 0 }, from: [-70, 55, -80], look: home, lookUp: 6, fov: 46, move: [5, -2.6, 6], seconds: 6 },
        { at: home, from: [-11, 6.5, -3], look: m.offset(home, 8, 0), lookUp: 8.2, fov: 34, move: [0.5, 0.12, 0.25], seconds: 8,
          run: () => { title = m.card({ title: 'Son Bir Şans', sub: 'İstanbul · 2026', seconds: 5, black: false, keepHudHidden: true }); } },
      ], { fadeOut: 0.7 });
      if (title) await title;          // never stack the title card under the chapter card (skipped opening)
      await m.chapter(1, 'Sıradan Bir Gün');
    }

    // ---- Sahne 2: Yasin'in evi (mutfak)
    m.setWeather('cloudy', 0);
    const flat = await enterHome(m);
    if (flat) { flat.place(ana, 2.2, -1.7, 0); flat.player(2.2, -0.2, Math.PI); }
    else { const [pa, pb] = facing(m, home, 3.2, 0, 1.5); if (ana.character) ana.character.teleport(pa.x, m.groundY(pa.x, pa.z), pa.z, pa.yaw); m.putPlayer(pb); }
    const mid = flat ? flat.at(2.2, -0.95) : home;      // between Anne and Yasin: the opening two-shot looks here
    m.music('calm');
    await m.cutscene([
      { at: ana.character || home, toward: 'player', from: [-3.1, 1.75, 0.75], look: mid, lookUp: 1.35, fov: 50, move: [0.08, 0, 0.05], seconds: 2.5,
        lines: [{ who: '', text: 'Saat 07.30. Telefonun alarmı üçüncü kez çaldı. Mutfaktan çay kokusu geliyor.', seconds: 3.4 }] },
      talkShot(ana, [
        { who: ANNE, text: 'Günaydın oğlum.' },
        { who: YASIN, text: 'Günaydın anne. Ne yaptın?' },
        { who: ANNE, text: 'Kahvaltını hazırladım. Otur bir şeyler ye.' },
      ]),
      yasinShot(ana, [
        { who: YASIN, text: 'Geç kaldım anne, sanayide iş var.' },
        { who: ANNE, text: 'Her gün bir telaşın var. Biraz da kendine dikkat et.' },
      ]),
      sideShot(ana, [
        { who: '', text: 'Yasin tabaktan bir zeytin kapar.', seconds: 2.4 },
        { who: YASIN, text: 'Akşam erken gelirim. Birlikte yemek yeriz.', do: () => act(m, 'player', null) },
        { who: ANNE, text: 'Tamam oğlum. Dikkatli git.' },
      ], { run: () => {
        pose(ana, 'talk');
        // step up to the kitchen table and lean over the plate
        if (flat) flat.walk(3.75, -1.35, Math.PI);
        act(m, 'player', 'reach');
      } }),
      // side-on two-shot, so the bow over her hand reads (from behind Yasin it was just his back)
      beat(flat ? flat.at(2.2, -1.3, 0) : ana, 2.6, { toward: undefined, from: [2.4, 1.4, 0.05], lookUp: 1.2, fov: 40, move: [0, 0, 0.04], lines: [{ who: '', text: 'Yasin annesinin elini öper.', seconds: 2.4 }],
        run: () => { if (flat) flat.walk(2.2, -0.9, Math.PI); else approach(m, 'player', ana, 0.8); act(m, ana, 'offer'); act(m, 'player', 'bow'); } }),
    ]);
    pose(ana, null); act(m, 'player', null);
    if (flat) await flat.leave(); else if (ana.character) ana.goTo(m.offset(home, 9, 0), { run: false });
    m.music(null);

    // ---- Oyuncu kontrolü: sanayiye doğru
    const alley = m.along(home, garage, 120);
    const busStop = m.along(home, garage, 230);
    const car = m.spawnVehicle('hatch', m.offset(busStop, 2.4, 0), { color: 0x8c3b2e, plate: '34 YSN 24', locked: true });
    m.notify(touch(m) ? 'Sol çubukla yürü, ekranı sürükleyerek etrafına bak.' : 'WASD ile yürü, fareyle bak. Shift: koş.', 7);
    m.objective('Ara sokaktan geçip arabana yürü');
    const kids = [
      burak(m, m.offset(alley, 0.8, 1.5), { behavior: 'idle', team: 'gang', health: 32 }),
      genc(m, m.offset(alley, -1.6, 2.2), 0, { name: GENC }), genc(m, m.offset(alley, 2.4, 3.4), 1), genc(m, m.offset(alley, -0.6, 4.6), 2),
    ];
    styleYouths(m, kids);
    const toAlley = m.blip(alley, { type: 'objective', marker: 'beacon', label: 'Ara sokak' });
    await m.until(() => m.dist(m.player.position, alley) < 14, { solve: () => m.putPlayer(m.offset(alley, 0, -10)) });
    toAlley.remove();

    // ---- Sahne 3: ilk kavga
    m.objective(null);
    for (const k of kids) if (k.character) k.character.face(Math.atan2(m.player.position.x - k.character.position.x, m.player.position.z - k.character.position.z));
    m.music('tension');
    await m.cutscene([
      { at: alley, from: [-6, 2.4, -9], look: kids[0].character || alley, lookUp: 1.3, fov: 46, move: [0.2, 0, 0.3], seconds: 2.2,
        lines: [{ who: '', text: 'Dar bir ara sokak. Dört genç yolu kapatmış.', seconds: 2.4 }] },
      talkShot(kids[0], [
        { who: BURAK, text: 'Kardeşim bir dakika. Nereye böyle?' },
        { who: YASIN, text: 'İşe gidiyorum. Bir şey mi var?' },
      ]),
      talkShot(kids[1], [
        { who: GENC, text: 'Bir selam ver bari. Mahallemizden geçiyorsun, ne bu artistlik?' },
        { who: YASIN, text: 'Sabah sabah uğraşmayın benimle. Geç kalıyorum.' },
      ]),
      { at: m.player, from: [1.4, 1.5, 2.6], lookUp: 1.4, fov: 40, seconds: 1.2,
        lines: [{ who: '', text: 'İçlerinden biri Yasin\'i omzundan iter.', seconds: 1.8 }],
        run: () => { approach(m, kids[1], 'player', 0.78); act(m, kids[1], 'shove'); } },
      talkShot(kids[0], [{ who: BURAK, text: 'Ne oldu lan? Korktun mu?' }], { fov: 34, run: () => act(m, kids[1], null) }),
      beat(m.player, 1.4, { from: [0.8, 1.6, 1.6], fov: 30, lines: [{ who: '', text: 'Yasin cevap vermez.', seconds: 1.6 }] }),
    ]);
    m.notify(touch(m) ? 'VUR düğmesine dokunarak yumruk at. Arkanı kolla, dört kişiler.' : 'Sol tık: yumruk. Arkanı kolla, dört kişiler.', 8);
    m.objective('Dört genci etkisiz hâle getir');
    await brawl(m, kids, 15, { weak: true });
    m.objective(null);
    m.music(null);
    pose(kids[0], 'cower');
    await m.cutscene([
      { at: kids[0].character || alley, toward: 'player', from: [1.4, 1.45, 2.5], lookUp: 1.35, fov: 38, run: () => act(m, kids[0], 'phone'), lines: [
        { who: '', text: 'Yerdeki gençlerden biri telefonunu çıkarır.', seconds: 2.4 },
        { who: BURAK, text: 'Sen bittin oğlum. Kimin kardeşine bulaştığını bilmiyorsun.' },
      ] },
      yasinShot(kids[0], [{ who: YASIN, text: 'Bir daha karşıma çıkmayın.' }], { from: [0.4, 1.0, -1.2], lookUp: 1.6 }),
    ]);
    for (const k of kids) if (k.character && k.alive) { k.character.invulnerable = false; k.goTo(m.offset(alley, -40, 30), { run: true }); }
    car.locked = false;
    await m.enter(car, 'Arabana bin');

    // ---- Sahne 4: Serhat (aynı saatlerde, Moda)
    await remote(m, kafe, async () => {
      // Serhat and Burak face each other on the pavement in front of the café, the two friends a step behind Serhat
      // (nobody sits: there are no chairs out here, and sitting on air read as a squat)
      const [sa, sb] = facing(m, kafe, 4, 0, 1.6);
      const boss = serhat(m, sa, { behavior: 'idle' });
      const kz = burak(m, sb, { behavior: 'idle' });
      const friends = [genc(m, m.offset(sa, -1.1, -1.2), 5), genc(m, m.offset(sa, 1.2, -1.3), 6)];
      const faceUp = () => { for (const [x, y] of [[boss, kz], [kz, boss]]) if (x.character && y.character) x.character.face(Math.atan2(y.character.position.x - x.character.position.x, y.character.position.z - x.character.position.z)); };
      faceUp();
      await m.cutscene([
        { at: kafe, from: [-9, 3.6, -11], look: boss.character || kafe, lookUp: 1.2, fov: 46, move: [0.4, 0, 0.5], seconds: 3.2,
          lines: [{ who: '', text: 'Aynı saatlerde. Moda.', seconds: 2.8 }] },
        talkShot(boss, [
          { who: SERHAT, text: 'Ne oldu sana?' },
          { who: BURAK, text: 'Bir elemanla kavga ettik.' },
          { who: SERHAT, text: 'Kim?' },
        ], { toward: kz.character || 'player', run: faceUp }),
        // side-on two-shot: Burak holds the phone up, Serhat leans in to look
        { at: kz.character || kafe, toward: boss.character || kafe, from: [1.7, 1.5, 0.75], lookUp: 1.4, fov: 36, seconds: 2.6,
          lines: [{ who: '', text: 'Burak telefonundaki fotoğrafı gösterir. Yasin.', seconds: 2.6 }], run: () => { act(m, kz, 'give'); } },
        { at: boss.character || kafe, toward: kz.character || 'player', from: [0.9, 1.5, 1.7], lookUp: 1.45, fov: 32, move: [0, 0, -0.08], seconds: 2,
          run: () => act(m, kz, null),
          lines: [{ who: SERHAT, text: 'Bulun şunu. Kim olduğunu öğrenmek istiyorum.' }] },
      ]);
      boss.remove(); kz.remove(); for (const f of friends) f.remove();
    }, { right: -8, forward: -60 });

    m.notify('Cemal Usta\'nın tamirhanesi haritada. Sanayiye geçince yeni bölüm başlar.', 7);
  },
};
