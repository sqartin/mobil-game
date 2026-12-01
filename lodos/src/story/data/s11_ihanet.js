// Bölüm 7 · Sahne 15 — "İhanet": Volkan lets slip that he knows about the old house; Mert told him. The
// confrontation at the tea garden (lines depend on how Yasin has treated Mert), Volkan's men arrive for Mert, and Yasin
// decides: protect Mert or leave him to it.
import { YASIN, MERT, VOLKAN, mert, volkan, koruma, stand, facing, talkShot, yasinShot, sideShot, beat, brawl, pose, act, approach } from './_cast.js';

export default {
  id: 'ihanet', title: 'İhanet', giver: VOLKAN, reward: 0, start: 'galeri',
  chapter: { n: 7, name: 'Herkesin Bir Sırrı Var' },
  brief: 'Volkan seni galeriye çağırdı. Sesi her zamankinden yumuşak. Bu iyiye işaret değil.',
  async run(m) {
    const gal = m.poi('galeri'), bahce = m.poi('cay_bahcesi');
    m.setTime(17.6, false); m.setWeather('cloudy', 2);
    m.wanted.cap(1);
    const [va, vb] = facing(m, gal, 5, 1, 1.7);
    const boss = volkan(m, va);
    m.putPlayer(vb);
    const car = m.spawnVehicle('hatch', m.offset(gal, 0, -12), { color: 0x8c3b2e, plate: '34 YSN 24' });
    m.music('tension');
    await m.intro([
      talkShot(boss, [
        { who: VOLKAN, text: 'Hisar\'ın tepesindeki ev rutubetliydi, değil mi? Yağmurda hep öyleydi.' },
      ], { fov: 34 }),
      beat(m.player, 2, { from: [0.8, 1.55, 1.9], fov: 30 }),
      yasinShot(boss, [{ who: YASIN, text: 'Orada olduğumu nereden biliyorsun?' }]),
      talkShot(boss, [
        { who: VOLKAN, text: 'Benim işim bilmek, Yasin. Babanın eski eşyalarını karıştırmak sana iyi gelmez.' },
        { who: VOLKAN, text: 'Mert iyi çocuktur. Ne söylesem yapar. Bazen ben söylemeden de yapar.' },
      ], { fov: 32, move: [0, 0, -0.06] }),
    ]);
    await m.enter(car, 'Arabana bin');
    await m.reach(bahce, 8, { stop: 3, text: 'Mert\'i bul: mahalle çay bahçesi' });
    m.objective(null);
    if (m.player.inVehicle) m.player.exitVehicle({ instant: true, silent: true });
    const [pa, pb] = facing(m, bahce, 4.4, 0, 1.6);
    const dost = mert(m, pa);
    m.putPlayer(pb);
    const trust = m.flag('mert', 0);
    m.music('calm');
    await m.cutscene([
      { at: bahce, from: [-9, 3.4, -11], look: dost.character || bahce, lookUp: 1.4, fov: 46, move: [0.3, 0, 0.4], seconds: 2.6 },
      yasinShot(dost, [{ who: YASIN, text: 'Volkan\'a benden bahsetmişsin. Babamın evini sen söyledin.' }], { fov: 34 }),
      talkShot(dost, trust > 0 ? [
        { who: MERT, text: 'Yasin… Dur. Bir dinle. Ailemi tehdit ettiler. Kız kardeşimin okulunun önünde beklediler.' },
      ] : [
        { who: MERT, text: 'Ne bekliyordun? Sen kapıyı yüzüme çarpıp gittin. Onlar da benim kapımı çaldı.' },
        { who: MERT, text: 'Ailemi tehdit ettiler Yasin. Kız kardeşimin okulunun önünde beklediler.' },
      ]),
      yasinShot(dost, [{ who: YASIN, text: 'Ben sana kardeşim gibi güvendim.' }], { fov: 32 }),
      talkShot(dost, [{ who: MERT, text: 'Benim de ailem var Yasin!' }], { fov: 32 }),
      yasinShot(dost, [{ who: YASIN, text: 'Benim de var! Ama ben kimseyi satmadım!' }], { fov: 30 }),
      sideShot(dost, [{ who: '', text: 'Mert başını öne eğer.', seconds: 3.2 }], { run: () => act(m, dost, 'head_down') }),
      talkShot(dost, trust > 0 ? [
        { who: MERT, text: 'Haklısın. Satmamam gerekirdi. Ama sana bir şey olsun istemedim; "sadece eve gitti" dedim, o kadar.' },
      ] : [
        { who: MERT, text: 'Haklısın. Ben buyum işte. Hep ortada kalan, hep iki tarafa da borçlu olan.' },
      ], { fov: 32, run: () => act(m, dost, null) }),
    ]);
    pose(dost, null);      // the shot that resets the pose is skipped with the rest of a skipped cutscene

    // ---- Volkan'ın adamları
    const thugs = [koruma(m, m.offset(bahce, 6, 14), 0), koruma(m, m.offset(bahce, 3, 16), 1), koruma(m, m.offset(bahce, 7, 18), 2)];
    for (const t of thugs) if (t.character) t.goTo(m.offset(bahce, 4.5, 3), { run: false });
    await m.wait(2.5);
    await m.cutscene([
      { at: thugs[0].character || bahce, toward: 'player', from: [1.6, 1.6, 3.6], lookUp: 1.5, fov: 40, lines: [
        { who: 'Volkan\'ın Adamı', text: 'Mert. Abi seni çağırıyor. Konuşacakmışsınız. Hani şu çok konuşma meselesini.' },
        { who: MERT, text: 'Yasin, git sen. Bu benim derdim.' },
      ] },
    ]);
    const c = await m.choice('Ne yapacaksın?', [
      'Mert\'in önüne geç: "Kimseyi bir yere götürmüyorsunuz."',
      'Bırak: "Kendi yatağını kendin yaptın, Mert." ve git.',
    ]);
    if (c === 0) {
      m.setFlag('mertKorundu', 1); m.addFlag('mert', 2); m.addFlag('volkan', -1);
      await m.cutscene([yasinShot(thugs[0], [{ who: YASIN, text: 'Kimseyi bir yere götürmüyorsunuz.' }], { fov: 34 })]);
      dost.setBehavior && dost.follow && dost.follow(m.player.character || m.player, 3);
      m.music('chase');
      m.objective('Volkan\'ın adamlarını durdur');
      await brawl(m, thugs, 24);
      m.objective(null);
      for (const t of thugs) if (t.character && t.alive) { t.character.invulnerable = false; t.goTo(m.offset(bahce, 8, 40), { run: true }); }
      m.music('calm');
      await m.cutscene([
        talkShot(dost, [
          { who: MERT, text: 'Neden? Seni satmıştım.' },
          { who: YASIN, text: 'Çünkü sen kardeşimsin. Kızgınım ama kardeşimsin.' },
          { who: MERT, text: 'Bunu unutmayacağım Yasin. Bir gün ödeyeceğim, yemin ederim.' },
        ]),
      ]);
    } else {
      m.setFlag('mertKorundu', 0); m.addFlag('mert', -2);
      await m.cutscene([
        yasinShot(dost, [{ who: YASIN, text: 'Kendi yatağını kendin yaptın, Mert.' }], { fov: 32 }),
        { at: dost.character || bahce, from: [-4, 2.2, -9], lookUp: 1.4, fov: 34, move: [0, 0, -0.2], seconds: 4,
          lines: [{ who: '', text: 'Yasin uzaklaşırken arkasından bir araba kapısı kapanır. Mert bir şey demez.', seconds: 3.6 }] },
      ]);
      for (const t of thugs) t.remove();
      dost.remove();
    }
    m.music(null);
  },
};
