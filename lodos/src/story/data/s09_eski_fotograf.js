// Bölüm 6 · Sahne 13 — "Eski Fotoğraf": a box in Anne's wardrobe, a photo of Yasin's father with a young Volkan and
// Serhat's people, and the truth Anne kept for years.
import { YASIN, ANNE, anne, facing, talkShot, yasinShot, sideShot, beat, pose, enterHome, act } from './_cast.js';

export default {
  id: 'eski_fotograf', title: 'Eski Fotoğraf', giver: ANNE, reward: 0, start: 'safehouse',
  chapter: { n: 6, name: 'Babanın Sırrı' },
  brief: 'Bu gece uyku tutmuyor. Annenin dolabındaki eski kutu yıllardır orada.',
  async run(m) {
    const home = m.poi('safehouse');
    m.setTime(1.2, true); m.setWeather('cloudy', 0);
    m.wanted.suppress(true);
    m.density(0.2, 0.1);
    const ana = anne(m, m.offset(home, 3.2, 8));
    const flat = await enterHome(m);
    if (flat) { flat.place(ana, -4.18, 2.9, Math.PI / 2); pose(ana, 'sit'); flat.player(-3.1, 2.6, -1.6); }      // on the edge of the day bed (its collider ends at x −4.45)
    else { const [pa, pb] = facing(m, home, 3.4, 0, 1.5); if (ana.character) ana.character.teleport(pa.x, m.groundY(pa.x, pa.z), pa.z, pa.yaw); m.putPlayer(pb); }
    m.music('calm');
    if (!m.isRetry) await m.card({ kicker: 'Gece · 01.12', title: '', sub: 'Yasin uyuyamıyor. Annesinin dolabının en üst rafında\nüzerine "Kemal" yazılmış bir ayakkabı kutusu.', seconds: 4.5 });
    await m.card({ kicker: 'Fotoğraf · 2009', title: 'Üç Adam', sub: 'Babası Kemal, gülümsüyor. Yanında genç bir Volkan.\nArkada Serhat\'ın babası Rüstem; yanında on üç yaşında bir çocuk: Serhat.', seconds: 5.5 });
    // the bedroom is tiny and Anne sits with the bed and the wall at her back: Yasin's lines are shot from in front of
    // him (no over-her-shoulder camera, which ended inside the wall), and shots do not re-cut per speaker
    const yShot = (lines, o = {}) => ({ at: m.player, toward: ana.character || home, from: [0.8, 1.6, 1.4], lookUp: 1.5, fov: 36, lines, ...o, speak: null });
    await m.cutscene([
      { at: ana.character || home, toward: 'player', from: [-1.6, 2.0, -0.6], lookUp: 0.9, fov: 52, move: [0.05, 0, 0], seconds: 2.6,
        lines: [{ who: '', text: 'Yatak odası. Annesi yatağın kenarında, uyuyamamış.', seconds: 2.8 }] },
      sideShot(ana, [
        { who: YASIN, text: 'Anne, uyuyor musun?' },
        { who: ANNE, text: 'Uyumadım oğlum. Ne oldu?' },
      ], { speak: null, lookUp: 1.1 }),
      yShot([{ who: YASIN, text: 'Anne, bunlar kim?' }]),
      { at: ana.character || home, toward: 'player', from: [0.6, 1.25, 1.2], lookUp: 1.0, fov: 32, seconds: 2.6,
        lines: [{ who: '', text: 'Annesi fotoğrafı görünce elleri titrer.', seconds: 2.8 }] },
      talkShot(ana, [{ who: ANNE, text: 'Nereden buldun bunu?' }], { speak: null, lookUp: 1.1, fov: 32 }),
      yShot([{ who: YASIN, text: 'Babamı tanıyorlar mıydı? Bu Volkan, anne. Galerideki Volkan.' }], { fov: 34 }),
      beat(ana, 3.6),
      talkShot(ana, [
        { who: ANNE, text: 'Baban arabalardan anlardı, senin gibi. Volkan\'la, Rüstem\'le iş yapardı. Önce düzgün işler.' },
        { who: ANNE, text: 'Sonra paralar büyüdü. Gece telefonlar, kapıda tanımadığım adamlar.' },
      ], { speak: null, lookUp: 1.1, fov: 32 }),
      talkShot(ana, [
        { who: ANNE, text: 'Bir gece çok kötü bir şey oldu. Rüstem\'in tarafıyla Volkan\'ın tarafı arasında. Ne olduğunu hiç söylemedi.' },
        { who: ANNE, text: 'Ertesi sabah bir zarf bıraktı: "Beni arama. Sizi koruyorum." Sen yedi yaşındaydın.' },
      ], { speak: null, lookUp: 1.1, fov: 30, move: [0, 0, -0.05] }),
      beat(m.player, 3.4, { from: [0.8, 1.55, 1.9], fov: 28 }),
      yShot([{ who: YASIN, text: 'Yani bizi terk etmedi.' }], { fov: 32 }),
      talkShot(ana, [
        { who: ANNE, text: 'Ben de bilmiyorum oğlum. On yedi yıldır bilmiyorum. Yaşıyor mu, öldü mü… bilmiyorum.' },
        { who: ANNE, text: 'Sana söylemedim çünkü onun gittiği yoldan gitmeni istemedim.' },
      ], { speak: null, lookUp: 1.1, fov: 30 }),
      // on Yasin: the photo held out in front of him, a long look
      { at: m.player, from: [0.8, 1.55, 1.5], lookUp: 1.45, fov: 34, move: [0, 0, -0.06], seconds: 4,
        run: () => act(m, 'player', 'hold'),
        lines: [{ who: '', text: 'Yasin fotoğrafa uzun süre bakar. Sonra katlayıp cebine koyar.', seconds: 4 }] },
      yShot([{ who: YASIN, do: () => act(m, 'player', null), text: 'Babamın eskiden kaldığı bir yer vardı. Hisar\'ın tepesinde. Hâlâ duruyor mu?' }]),
      talkShot(ana, [{ who: ANNE, text: 'Duruyordur. Kimse oturmadı. Yasin… Gitme oraya.' }], { speak: null, lookUp: 1.1, fov: 32 }),
      yShot([{ who: YASIN, text: 'Gitmem gerek anne. Öğrenmem gerek.' }], { fov: 32 }),
    ]);
    pose(ana, null);
    if (flat) await flat.leave();      // walk out through the door (fade) instead of a hard cut from 600 m up on pass
    m.music(null);
  },
};
