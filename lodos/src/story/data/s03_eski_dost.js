// Bölüm 3 · Sahne 7 — "Eski Dost": tea with Mert at the old neighbourhood tea garden, his offer, the first choice
// (warm or guarded), and a race down to the pier like when they were kids.
import { YASIN, MERT, mert, stand, facing, talkShot, yasinShot, sideShot, beat, pose, act, approach, seatOut } from './_cast.js';

export default {
  id: 'eski_dost', title: 'Eski Dost', giver: MERT, reward: 0, start: 'cay_bahcesi',
  chapter: { n: 3, name: 'Eski Dost' },
  brief: 'Mert aradı. Eski çay bahçesi, eski masa. Yıllar sonra.',
  async run(m) {
    const bahce = m.poi('cay_bahcesi'), pier = m.poi('ferry_pier');
    m.setTime(19.8, true); m.setWeather('cloudy', 2);
    m.wanted.suppress(true);
    const [pa, pb] = facing(m, bahce, 4.5, 0, 1.4);
    const dost = mert(m, pa);
    m.putPlayer(pb);
    seatOut(m, dost, 'tea');
    m.music('calm');

    await m.cutscene([
      { at: bahce, from: [-10, 4, -12], look: dost.character || bahce, lookUp: 1, fov: 46, move: [0.3, -0.05, 0.5], seconds: 3.2,
        lines: [{ who: '', text: 'Mahallenin eski çay bahçesi. Bardaklar hâlâ aynı, masalar biraz daha yorgun.', seconds: 3.4 }] },
      talkShot(dost, [
        { who: MERT, text: 'Oğlum, nerelerdesin? Unuttun bizi.' },
        { who: YASIN, text: 'Hayat işte. Sen ne yapıyorsun?' },
        { who: MERT, text: 'İyidir. Birkaç işle uğraşıyorum. Şuradan buradan.' },
      ], { from: [1.2, 1.25, 2.5], lookUp: 1.0 }),
      sideShot(dost, [
        { who: MERT, text: 'Hatırlıyor musun, Hüsnü abinin dükkânının camını top ile kırmıştık. Sen "ben kırdım" demiştin.' },
        { who: YASIN, text: 'Sen kırmıştın.' },
        { who: MERT, text: 'Ben kırmıştım. Bir ay harçlığın gitti, bir kere bile yüzüme vurmadın.' },
        { who: YASIN, text: 'Vurdum ya. Şimdi vurdum.' },
      ], { lookUp: 1.0, from: [3.4, 1.3, 1.2] }),
      beat(dost, 2.2, { from: [1, 1.2, 2.2], lookUp: 1.0, lines: [{ who: '', text: 'İkisi de güler. Sonra bir süre kimse konuşmaz.', seconds: 3 }],
        run: () => act(m, 'player', 'laugh') }),
      talkShot(dost, [
        { who: MERT, text: 'Cemal abinin dükkân kapanmış, duydum. Ne yapacaksın?', do: () => act(m, 'player', null) },
        { who: YASIN, text: 'Bilmiyorum. Bir şey bulurum.' },
        { who: MERT, text: 'İstersen sana bir iş ayarlayabilirim.' },
        { who: YASIN, text: 'Ne işi?' },
        { who: MERT, text: 'Araçlarla ilgili. Bir tanıdığım var, galerisi var. İyi para kazanırsın.' },
      ], { from: [1.2, 1.25, 2.5], lookUp: 1.0 }),
    ]);

    const c = await m.choice('Mert\'in teklifine nasıl yaklaşacaksın?', [
      'Eski günlerin hatırına: "Sana güvenirim kardeşim, anlat."',
      'Temkinli: "Düzgün iş mi? Bana dolandırma Mert."',
    ]);
    if (c === 0) {
      m.addFlag('mert', 1);
      await m.cutscene([
        yasinShot(dost, [{ who: YASIN, text: 'Sana güvenirim kardeşim. Anlat bakalım.' }], { lookUp: 1.55 }),
        talkShot(dost, [
          { who: MERT, text: 'İşte benim Yasin\'im. Galeri büyük, adam ciddi. Araba yıkarsın, teslimat yaparsın, kimse kafana silah dayamaz.' },
          { who: YASIN, text: 'Düzgün iş mi?' },
          { who: MERT, text: 'Şimdilik öyle düşün.' },
        ], { from: [1.2, 1.25, 2.5], lookUp: 1.0 }),
      ]);
    } else {
      m.addFlag('mert', -1);
      await m.cutscene([
        yasinShot(dost, [{ who: YASIN, text: 'Düzgün iş mi? Bana dolandırma Mert. Seni tanırım.' }], { lookUp: 1.55 }),
        talkShot(dost, [
          { who: MERT, text: 'Hâlâ aynısın. Bir şey teklif edene önce kuşkuyla bakarsın.' },
          { who: MERT, text: 'Şimdilik öyle düşün: düzgün. Gerisini gelir kendin görürsün.' },
        ], { from: [1.2, 1.25, 2.5], lookUp: 1.0 }),
      ]);
    }
    await m.cutscene([
      yasinShot(dost, [{ who: YASIN, text: 'Düşüneyim. Bir gece ver bana.' }], { lookUp: 1.55 }),
      talkShot(dost, [
        { who: MERT, text: 'Düşün. Ama çok düşünme, iş beklemez.' },
        { who: MERT, text: 'Hadi bakalım. Çocukken yaptığımız gibi: iskeleye kadar, son gelen çayları öder!' },
      ], { from: [1.2, 1.25, 2.5], lookUp: 1.0, run: () => pose(dost, null) }),
    ]);

    // ---- iskeleye koşu
    m.music('chase');
    const goal = m.offset(pier, 0, -6);
    if (dost.character) dost.goTo(goal, { run: true });
    m.objective('Mert\'ten önce iskeleye koş');
    let mertIn = false;
    m.every(() => { if (dost.character && m.dist(dost.character, goal) < 6) mertIn = true; });
    await m.reach(goal, 7, { onFoot: true, marker: 'checkpoint' });
    m.objective(null);
    m.music('calm');
    const won = !mertIn;
    if (dost.character) dost.goTo(m.offset(goal, 2, 2), { run: false });
    await m.wait(2.2);
    await m.cutscene([
      talkShot(dost, won ? [
        { who: MERT, text: 'Of… Yine sen kazandın. Hiç değişmemişsin.' },
        { who: YASIN, text: 'Çaylar senden.' },
        { who: MERT, text: 'Çaylar benden. Yarın da iş benden. Sabah kapındayım.' },
      ] : [
        { who: MERT, text: 'Ha ha! Sonunda! Yirmi yıl bekledim bu anı!' },
        { who: YASIN, text: 'Ayakkabım kaydı.' },
        { who: MERT, text: 'Hep bir bahanen olur. Çaylar senden. Yarın sabah kapındayım, düşün dediğimi.' },
      ]),
      { at: pier, from: [-14, 5, -10], look: m.player, lookUp: 1.4, fov: 46, move: [0.4, 0.15, 0.2], seconds: 3.4,
        lines: [{ who: '', text: 'Vapur düdüğü. Karşı yakada ışıklar yanıyor.', seconds: 3.2 }] },
    ]);
  },
};
