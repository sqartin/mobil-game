// Bölüm 4 · Sahne 10 — "Serhat'ın Dönüşü": Serhat waits outside the gallery at night. Choice: calm him, stand your
// ground, or challenge him. Challenging means a fight with his men; either way his crew follows Yasin home (car chase).
import { YASIN, SERHAT, VOLKAN, ADAM, serhat, adam, stand, talkShot, yasinShot, sideShot, beat, brawl, pose, ramBonus, shakeOff } from './_cast.js';

export default {
  id: 'serhat', title: 'Serhat', giver: SERHAT, reward: 500, start: 'galeri',
  brief: 'Galeride geç saate kaldın. Dışarıda biri seni bekliyor.',
  async run(m) {
    const gal = m.poi('galeri'), home = m.poi('safehouse');
    m.setTime(23.1, true); m.setWeather('cloudy', 2);
    m.wanted.cap(1);
    m.density(0.5, 0.4);
    m.putPlayer(stand(m, gal, 3.6, 0));
    const car = m.spawnVehicle('hatch', m.offset(gal, 0, -12), { color: 0x8c3b2e, plate: '34 YSN 24' });
    const theirs = m.spawnVehicle('suv', m.offset(gal, -0.5, 14), { color: 0x101114, plate: '34 SRH 34' });
    const boss = serhat(m, stand(m, gal, 0.8, 9));
    const men = [adam(m, stand(m, gal, 0.6, 12), 0), adam(m, stand(m, gal, 2.2, 13), 1), adam(m, stand(m, gal, 1.4, 6.5), 2)];
    m.music('tension');
    await m.cutscene([
      { at: gal, from: [-10, 3, 18], look: theirs, lookUp: 1, fov: 42, move: [0.5, 0, -0.4], seconds: 3.4,
        lines: [{ who: '', text: 'Gece yarısına yakın. Galerinin önünde siyah bir Bozkır, farları yanık.', seconds: 3.4 }] },
      { at: boss.character || gal, toward: 'player', from: [1.6, 1.5, 3.8], lookUp: 1.5, fov: 40, lines: [
        { who: SERHAT, text: 'Demek sensin benim kardeşimi döven.' },
        { who: YASIN, text: 'Sen kimsin?' },
        { who: SERHAT, text: 'Serhat. Artık tanıştık.' },
      ] },
      talkShot(boss, [
        { who: SERHAT, text: 'Burak on dokuz yaşında. Gözü mosmor, kaburgası çatlak. Annem iki gündür ağlıyor.' },
        { who: SERHAT, text: 'Benim mahallemde kimse benim adamlarıma el kaldıramaz.' },
      ], { fov: 34 }),
      yasinShot(boss, [
        { who: YASIN, text: 'Adamların önce yolumu kesti. Ben kimseye durduk yere bulaşmadım.' },
      ]),
      beat(boss, 1.8),
    ]);
    const c = await m.choice('Serhat\'a nasıl karşılık vereceksin?', [
      'Gerilimi düşür: "Uzatmayalım. Kardeşine geçmiş olsun."',
      'Geri adım atma: "Özür dilemem. Ama kavga da aramıyorum."',
      'Kafa tut: "Adamların bir daha yolumu keserse yine aynısı olur."',
    ]);
    m.setFlag('serhat', c);
    const replies = [
      [{ who: YASIN, text: 'Uzatmayalım. Kardeşine geçmiş olsun. Yolumu kesmesin yeter.' },
        { who: SERHAT, text: 'Geçmiş olsun ha… İstanbul\'da her şey geçmiş olsunla geçseydi.' }],
      [{ who: YASIN, text: 'Özür dilemem. Ama ben kavga da aramıyorum, Serhat.' },
        { who: SERHAT, text: 'Gururlu. Sevdim bunu. Gururlu adam kırılınca ses çıkarır, ben o sesi severim.' }],
      [{ who: YASIN, text: 'Adamların bir daha yolumu keserse yine aynısı olur. Sana da.' },
        { who: SERHAT, text: 'Bana da mı? Bak sen.' }],
    ][c];
    await m.cutscene([yasinShot(boss, [replies[0]]), talkShot(boss, [replies[1]], { fov: 34 })]);

    if (c === 2) {
      await m.cutscene([talkShot(boss, [{ who: SERHAT, text: 'Gösterin şuna mahallenin kuralını.' }], { fov: 36 })]);
      if (boss.character) boss.goTo(m.offset(gal, -2, 16), { run: false });
      m.objective('Serhat\'ın adamlarıyla dövüş');
      await brawl(m, men, 22);
      m.objective(null);
      for (const n of men) if (n.character && n.alive) { n.character.invulnerable = false; n.goTo(m.offset(gal, -6, 30), { run: true }); }
      m.say(SERHAT, 'Bu daha başlangıç. Arabana bin bakalım, eve kadar sana eşlik edelim.');
    } else {
      await m.cutscene([talkShot(boss, [
        { who: SERHAT, text: c === 0 ? 'Bu sefer böyle kalsın. Ama seni tanıdım artık, Yasin.' : 'Bu sefer böyle kalsın. Ama mahallede dolaşırken arkana bak.' },
        { who: SERHAT, text: 'Hadi git evine. Annen bekliyordur.' },
      ], { fov: 34 })]);
      if (boss.character) boss.goTo(m.offset(gal, -2, 16), { run: false });
      for (const n of men) if (n.character) n.goTo(m.offset(gal, -2, 18), { run: false });
    }

    // ---- eve kadar takip
    const tail = m.spawnVehicle('sedan', m.offset(gal, -0.5, 24), { color: 0x14161a, mode: 'physics', health: 700, driver: { preset: 'gang_a', team: 'gang' } });
    m.spawnNpc({ preset: 'gang_a', team: 'gang', at: m.offset(gal, -0.5, 14), vehicle: theirs, seat: 0 });
    await m.enter(car, 'Arabana bin');
    if (boss.alive) boss.remove();
    for (const n of men) if (n.alive && !n.character?.vehicle) n.remove();
    const td = m.driver(tail), sd = m.driver(theirs);
    m.music('chase');
    if (td) td.chase(m.player, { speed: 24 });
    if (sd) sd.chase(m.player, { speed: 22 });
    ramBonus(m, [tail, theirs], 30);
    m.objective('Serhat\'ın adamlarını ekip at');
    m.aside(async () => {
      await m.wait(14);
      await m.phone([
        { who: VOLKAN, text: 'Galerinin kamerasında bir şey gördüm. Serhat\'la aranda bir şey mi var?' },
        { who: YASIN, text: 'Kardeşiyle kavga ettim. Eski bir mesele. Şu an arkamda iki araba var.' },
        { who: VOLKAN, text: 'Serhat\'ı ben tanırım. Gürültüyü sever, sonucu sevmez. Ekip at onları, evine onları götürme.' },
      ]);
    });
    await shakeOff(m, [tail, theirs], 200);
    m.objective(null);
    m.music('calm');
    await m.reach(home, 8, { text: 'Eve dön. Arkanı kolla', when: () => m.dist(m.player.position, tail) > 150 || !tail.alive, whenText: 'Takipçiyi evine götürme!' });
    m.objective(null);
    m.say(YASIN, 'Annem bunu duymamalı.');
  },
};
