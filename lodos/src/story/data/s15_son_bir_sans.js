// FİNAL — "Son Bir Şans": warehouse 13 at night. Fight past Volkan's guards, open the safe: the ledger and Kemal's
// letter. Volkan and Serhat arrive at once. The final choice decides the ending:
//   0 'adalet'  Yeni Bir Hayat — take the ledger to the police under fire; epilogue by the sea with Anne
//   1 'bedel'   Bedel          — revenge: break both crews, then the sirens; a letter from Anne in prison
//   2 'patron'  İstanbul'un Yeni Patronu — take Volkan's offer; a call from Anne in a glass office
// Lines change with the story flags (mert, mertKorundu, anneSoz, volkan, serhat).
import { YASIN, ANNE, MERT, VOLKAN, SERHAT, POLIS, anne, mert, volkan, serhat, koruma, adam, polis, stand, facing, talkShot, yasinShot, sideShot, beat, pose, ramBonus, shakeOff, seatOut } from './_cast.js';

const KEMAL = 'Kemal (mektup)';

export default {
  id: 'son_bir_sans', title: 'Son Bir Şans', giver: MERT, reward: 0, start: 'port_gate',
  brief: 'Haydarpaşa. 13 numaralı depo. Defter, mektup ve on yedi yıllık bir hesap.',
  async run(m) {
    const gate = m.poi('port_gate'), depot = m.poi('warehouse_13');
    m.setTime(0.6, true); m.setWeather('rain', 2);
    m.wanted.suppress(true);
    m.density(0.2, 0.05);
    m.give('pistol', 60);
    const trust = m.flag('mert', 0), saved = m.flag('mertKorundu', 0) === 1, soz = m.flag('anneSoz', 0) === 1;
    if (!m.isRetry) await m.card({ kicker: 'Final', title: 'Son Bir Şans', sub: 'Haydarpaşa Limanı · Gece yarısı', seconds: 5, bg: 'assets/art/final.jpg' });

    // ---- depo
    m.music('tension');
    const guards = [[4, -6, 'pistol'], [6, 2, 'smg'], [3, 9, 'pistol'], [7, 14, 'pistol']]
      .map((g, i) => koruma(m, stand(m, depot, g[0], g[1]), i, { weapon: g[2], health: 90, accuracy: 0.32, behavior: 'guard' }));
    m.notify('Mert\'in tabancası elinde. Sağ tık: nişan, sol tık: ateş.', 6);
    await m.reach(m.offset(depot, 0, -40), 12, { text: '13 numaralı depoya yaklaş' });
    const pack = m.hostiles(guards);
    pack.attack();
    m.objective('Volkan\'ın korumalarını etkisiz hâle getir');
    await pack.untilDead();
    m.objective(null);
    const safeSpot = m.offset(depot, 6, 4);
    await m.reach(safeSpot, 2.2, { onFoot: true, text: 'Depodaki kasayı bul', marker: 'ring' });
    m.objective(null);
    m.music('calm');
    await m.cutscene([
      { at: safeSpot, from: [-1.2, 1.4, -2.2], look: safeSpot, lookUp: 0.8, fov: 34, seconds: 3,
        lines: [{ who: '', text: 'Kasada iki şey var: deri kaplı bir defter ve sararmış bir zarf. Zarfın üstünde: "Oğlum Yasin\'e".', seconds: 4 }] },
      { at: m.player, from: [0.8, 1.5, 1.6], lookUp: 1.45, fov: 30, move: [0, 0, -0.04], seconds: 1, lines: [
        { who: KEMAL, text: 'Yasin\'im. Bunu okuyorsan büyümüşsün. Ve bir şekilde bu depoya kadar gelmişsin; bu iyi değil.' },
        { who: KEMAL, text: 'O gece Rüstem\'in adamlarından biri öldü. Volkan suçu bana yıkmak istedi, Rüstem\'in ailesi de inandı.' },
        { who: KEMAL, text: 'İkisinin de kirli hesabı bu defterde. Defteri burada bıraktım; benimle olsaydı, sizi bulurlardı.' },
        { who: KEMAL, text: 'Gitmek zorundaydım. Annene söyleyemedim, söyleseydim beni bırakmazdı. Sizi korumanın tek yolu buydu.' },
        { who: KEMAL, text: 'Eğer hâlâ yaşıyorsam, Sinop\'ta Nuri\'nin feneri bilir nerede olduğumu. Eğer yaşamıyorsam… anneni benim yerime de sev.' },
      ] },
      beat(m.player, 4, { from: [0.7, 1.55, 1.5], fov: 26 }),
    ]);

    // ---- iki düşman aynı anda
    m.music('finale');
    const ent = m.offset(depot, 1, -18);
    const boss = volkan(m, stand(m, ent, 3, -3), { team: 'civilian' });
    const rival = serhat(m, stand(m, ent, 3, 3));
    const vMen = [koruma(m, stand(m, ent, 1.5, -6), 10, { weapon: 'pistol' }), koruma(m, stand(m, ent, 0.5, -4), 11, { weapon: 'pistol' })];
    const sMen = [adam(m, stand(m, ent, 1.5, 6), 10, { weapon: 'pistol' }), adam(m, stand(m, ent, 0.5, 4), 11, { weapon: 'pistol' })];
    const ally = trust > 0 || saved ? mert(m, m.offset(safeSpot, -1.5, -2)) : null;
    m.putPlayer(stand(m, ent, 6.5, 0));
    await m.cutscene([
      { at: ent, from: [-9, 3.5, -2], look: m.offset(ent, 4, 0), lookUp: 1.4, fov: 44, move: [0.2, 0, 0], seconds: 3,
        lines: [{ who: '', text: 'İki taraftan farlar. İki araba. İki adam. Aynı defter için.', seconds: 3.2 }] },
      talkShot(boss, [
        { who: VOLKAN, text: 'Yasin. Babanın oğlu. Defteri bana ver; annenin ameliyatı yarın sabah, en iyi hastanede.' },
        { who: VOLKAN, text: 'Benimle ol. Bu şehrin yarısı zaten benim; öbür yarısını birlikte alırız.' },
      ], { fov: 34 }),
      talkShot(rival, [
        { who: SERHAT, text: 'Benim babam o gece her şeyini kaybetti! Senin baban yüzünden, onun yüzünden!' },
        { who: SERHAT, text: 'Defteri bana ver, Volkan\'ı gömelim. Sonra seninle hesabımız biter.' },
      ], { fov: 34 }),
      ...(ally ? [talkShot(ally, [{ who: MERT, text: 'Yasin. Ne seçersen seç, arkandayım. Bu sefer gerçekten.' }], { fov: 36 })] : []),
      yasinShot(boss, [{ who: YASIN, text: 'Babam ikinizden de kaçtı. Şimdi anlıyorum neden.' }]),
      beat(m.player, 3, { from: [0.8, 1.55, 1.8], fov: 28 }),
    ]);
    const c = await m.choice('Son bir şans. Ne yapacaksın?', [
      'Defteri yetkililere teslim et. İkisi de adalet karşısına çıksın.',
      'İntikam: ikisinin de düzenini burada, bu gece bitir.',
      'Volkan\'ın teklifini kabul et. Defter senin gücün olsun.',
    ]);

    if (c === 0) {
      // ================================================================= FİNAL 1 — YENİ BİR HAYAT
      m.setFlag('final', 'adalet');
      await m.cutscene([
        yasinShot(boss, [{ who: YASIN, text: 'Defter kimsenin değil. Polisin.' }], { fov: 34 }),
        talkShot(rival, [{ who: SERHAT, text: 'Çocuk delirdi. Alın şunu!' }], { fov: 36 }),
      ]);
      boss.remove(); rival.remove();
      for (const n of [...vMen, ...sMen]) n.remove();
      const car = m.spawnVehicle('sport', m.offset(depot, 0, -10), { color: 0x2d5f8a, plate: '34 SBS 26' });
      if (ally) { ally.enterVehicle && ally.enterVehicle(car, 1); }
      const ch1 = m.spawnVehicle('suv', m.offset(depot, 0, 40), { color: 0x101114, mode: 'physics', health: 900, driver: { preset: 'gang_b', team: 'gang' } });
      const ch2 = m.spawnVehicle('sedan', m.offset(depot, 0, 55), { color: 0x15161a, mode: 'physics', health: 800, driver: { preset: 'gang_a', team: 'gang' } });
      await m.enter(car, 'Poyraz GT\'ye atla');
      for (const v of [ch1, ch2]) { const d = m.driver(v); if (d) d.chase(m.player, { speed: 27 }); }
      ramBonus(m, [ch1, ch2], 34);
      m.music('chase');
      const hq = m.poi('police_station');
      m.objective('Defteri Emniyet Müdürlüğü\'ne yetiştir');
      await m.reach(hq, 10, { inVehicle: true, stop: 4, text: 'Defteri Emniyet Müdürlüğü\'ne yetiştir' });
      m.objective(null);
      for (const v of [ch1, ch2]) if (v.alive) { const d = m.driver(v); if (d) d.goto(m.offset(hq, 0, 600), { speed: 20 }); }
      m.player.exitVehicle({ silent: true });
      const cop = polis(m, stand(m, hq, 4, 2));
      await m.wait(1.2);
      await m.cutscene([
        talkShot(cop, [
          { who: POLIS, text: 'Dur! Ellerini göreyim! Kimsin sen?' },
          { who: YASIN, text: 'Yasin. Kemal\'in oğlu. Bu defterde Volkan\'ın ve Rüstem ailesinin on yedi yılı var. Benim yaptıklarım da.' },
          { who: POLIS, text: 'Seninkiler de mi?' },
          { who: YASIN, text: 'Benimkiler de. Hepsini anlatacağım.' },
        ]),
      ]);
      await m.fade(1, 1.2);
      m.music('calm');
      await m.card({ kicker: 'Üç ay sonra', title: '', sub: 'Volkan ve Serhat tutuklandı. Dava aylarca sürecek.\nYasin ifade verdi; kendi yaptıklarının da hesabını verdi.\nDenetimli serbestlik. Bir oto sanayide yeni bir iş.' + (trust > 0 ? '\nMert de tanık oldu. İlk kez doğru tarafta.' : ''), seconds: 7 });
      await m.card({ kicker: '', title: '', sub: 'Annesinin ameliyatı başarılı geçti.', seconds: 3.5 });
      const shore = m.poi('viewpoint_3');
      m.setTime(18.6, true); m.setWeather('clear', 0);
      m.wanted.clear();
      const [pa, pb] = facing(m, shore, 3, 0, 1.2);
      const ana = anne(m, pa);
      m.putPlayer(pb);
      seatOut(m, ana, 'bench');
      await m.wait(1);
      m.fade(0, 1.6);
      await m.cutscene([
        { at: shore, from: [-12, 3, -14], look: ana.character || shore, lookUp: 1, fov: 44, move: [0.3, 0, 0.3], seconds: 5,
          lines: [{ who: '', text: 'Fenerbahçe Burnu. Gün batımı. Rüzgâr bu kez dindi.', seconds: 3.6 }] },
        beat(ana, 3.4, { from: [1.2, 1.1, 2.0], lookUp: 0.9 }),
        talkShot(ana, [{ who: ANNE, text: soz ? 'Sözünü tuttun oğlum. Mutlu musun?' : 'Mutlu musun oğlum?' }], { from: [1.1, 1.1, 2.0], lookUp: 0.9, fov: 32 }),
        yasinShot(ana, [{ who: YASIN, text: 'İlk defa gerçekten.' }], { from: [0.4, 1.05, -0.9], lookUp: 1.2, fov: 34 }),
        sideShot(ana, [{ who: ANNE, text: 'Babanın feneri… Sinop\'a gidecek misin?' }, { who: YASIN, text: 'Gideceğim. Ama bu sefer seninle.' }], { from: [3, 1.2, 0.8], lookUp: 1 }),
        { at: shore, from: [-6, 3, -10], look: m.offset(shore, -60, 120), lookUp: 10, fov: 50, move: [0, 4.5, -2], seconds: 7 },
      ]);
      await credits(m, 'Final · Yeni Bir Hayat');
      return;
    }

    if (c === 1) {
      // ================================================================= FİNAL 2 — BEDEL
      m.setFlag('final', 'bedel');
      await m.cutscene([
        yasinShot(boss, [{ who: YASIN, text: 'On yedi yıl önce bir adamı bu şehirden kaçırdınız. Bu gece ikiniz de kaçacak yer bulamayacaksınız.' }], { fov: 32 }),
      ]);
      for (const b of [boss, rival]) { const ch = b.character; if (ch) { ch.invulnerable = true; } b.setBehavior && b.setBehavior('cower'); }
      boss.goTo && boss.goTo(m.offset(ent, -8, -20), { run: true });
      rival.goTo && rival.goTo(m.offset(ent, -8, 20), { run: true });
      if (ally) ally.follow && ally.follow(m.player.character || m.player, 4);
      const all = [...vMen, ...sMen, ...[[2, -12], [2, 12]].map((s, i) => koruma(m, stand(m, ent, s[0], s[1]), 20 + i, { weapon: 'smg', health: 100 }))];
      const war = m.hostiles(all);
      war.attack();
      m.music('chase');
      m.objective('İki çeteyi de durdur');
      await war.untilDead();
      m.objective(null);
      m.music('finale');
      await m.cutscene([
        { at: ent, from: [-10, 3.2, -6], look: m.offset(ent, 3, 0), lookUp: 1.3, fov: 46, move: [0.2, 0, 0.2], seconds: 3.2,
          lines: [{ who: '', text: 'Sessizlik. Sonra uzaktan, giderek yaklaşan sirenler.', seconds: 3.2 }] },
        { at: m.player, from: [1.2, 1.55, 2.4], lookUp: 1.5, fov: 34, seconds: 3, run: () => { try { m.player.character.setPose('hands_up'); } catch (e) { /* optional */ } },
          lines: [{ who: POLIS, text: 'Silahı bırak! Yere yat! Yere!' }] },
      ]);
      await m.fade(1, 1.4);
      m.music('calm');
      await m.card({ kicker: 'Bir yıl sonra', title: 'Silivri', sub: 'Volkan\'ın düzeni dağıldı. Serhat şehri terk etti.\nYasin\'in karıştığı her şey de dosyaya girdi.', seconds: 6 });
      const letter = [
        'Oğlum. Ameliyat iyi geçti, merak etme.\nCemal abin her hafta uğruyor, çorbamı o getiriyor.',
        'Babanın mektubunu okudum. On yedi yıl kızdım ona.\nŞimdi kızamıyorum. Sana da kızamıyorum.',
        soz ? 'Bana söz vermiştin. Tutamadın.\nAma biliyorum, beni korumak için yaptın.' : 'Ne olduğunu biliyorum.\nBana anlatmana gerek yok.',
        'Sen hâlâ iyi bir insansın Yasin. Ben buna inanıyorum.\nBir gün sen de inanırsın.\n\n— Annen',
      ];
      for (const line of letter) await m.card({ kicker: 'Annesinden bir mektup', title: '', sub: line, seconds: 5.5 });
      await m.wait(2);
      await credits(m, 'Final · Bedel');
      return;
    }

    // ================================================================= FİNAL 3 — İSTANBUL'UN YENİ PATRONU
    m.setFlag('final', 'patron');
    await m.cutscene([
      yasinShot(boss, [{ who: YASIN, text: 'Teklifini kabul ediyorum Volkan. Ama defter bende kalacak.' }], { fov: 32 }),
      talkShot(boss, [{ who: VOLKAN, text: 'Babasından akıllı. Tamam. Defter sende, şehir bizde.' }], { fov: 34 }),
      talkShot(rival, [{ who: SERHAT, text: 'Yasin… Sen de mi? Kemal\'in oğlu, Volkan\'ın köpeği.' }], { fov: 34 }),
      { at: rival.character || ent, from: [-3, 2.2, -6], lookUp: 1.4, fov: 36, seconds: 3.4,
        run: () => { for (const n of vMen) if (n.character) n.goTo(rival.character ? rival.character.position : ent, { run: false }); pose(rival, 'head_down'); },
        lines: [{ who: '', text: 'Volkan\'ın adamları Serhat\'ın etrafını sarar. Kimse bir şey söylemez.', seconds: 3.6 }] },
      ...(ally ? [talkShot(ally, [{ who: MERT, text: saved ? 'Bana hayatımı kurtardın, Yasin. Ama bu yolda yokum. Kusura bakma.' : 'Bu yolda yokum kardeşim. Sen de olma… ama artık geç.' }], { fov: 34 })] : []),
    ]);
    await m.fade(1, 1.4);
    for (const n of [...vMen, ...sMen]) n.remove();
    rival.remove(); boss.remove(); if (ally) ally.remove();
    m.music('calm');
    await m.card({ kicker: 'Altı ay sonra', title: '', sub: 'Serhat\'ın gücü sona erdi. Volkan "emekli" oldu.\nİstanbul\'da artık bir isim var: Yasin.', seconds: 6 });
    m.setTime(22.4, true); m.setWeather('rain', 0);
    const gal = m.poi('galeri');
    const sky = { x: gal.x + 40, z: gal.z - 30, yaw: 0 };
    m.putPlayer(m.offset(gal, 3, 0));
    await m.wait(1.2);
    m.fade(0, 1.6);
    await m.cutscene([
      { at: sky, from: [0, 95, 0], look: { x: gal.x - 600, z: gal.z + 200 }, lookUp: 20, fov: 46, move: [0.6, 0, -0.3], seconds: 6,
        lines: [{ who: '', text: 'Levent. Kırk ikinci kat. Lüks bir ofisin camından İstanbul.', seconds: 3.6 }] },
      { at: sky, from: [0, 95, 0], look: { x: gal.x - 600, z: gal.z + 200 }, lookUp: 20, fov: 40, seconds: 1.4,
        run: () => { try { m.game.audio.play('phone_ring'); } catch (e) { /* optional */ } } },
      { at: sky, from: [2, 95, 1], look: { x: gal.x - 600, z: gal.z + 200 }, lookUp: 18, fov: 38, move: [0, 0, -0.1], lines: [
        { who: ANNE, text: 'Oğlum, ne zaman geleceksin?' },
        { who: YASIN, text: '…', seconds: 2.8 },
        { who: YASIN, text: 'Yakında anne.' },
      ] },
      { at: sky, from: [0, 95, 0], look: { x: gal.x - 600, z: gal.z + 200 }, lookUp: 20, fov: 24, move: [0, 0, 0], seconds: 5,
        lines: [{ who: '', text: soz ? 'Hayalini kurduğu zenginliğe ulaştı. Annesine verdiği sözü tutamadı.' : 'Hayalini kurduğu zenginliğe ulaştı. Ama eve dönmenin yolunu unuttu.', seconds: 4.6 }] },
    ]);
    await credits(m, 'Final · İstanbul\'un Yeni Patronu');
  },
};

async function credits(m, which) {
  m.music('menu');
  await m.card({ kicker: which, title: 'Son Bir Şans', sub: 'Bir İstanbul hikâyesi\nYasin · Anne · Mert · Serhat · Volkan · Cemal Usta\nOynadığın için teşekkürler.', seconds: 8 });
}
