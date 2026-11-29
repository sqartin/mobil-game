// Bölüm 8 · Sahne 18 — "Son Kez Mert": the two friends at the old tea garden at dusk. Childhood dreams, regret, and
// the one piece of information that starts the finale (Kemal's letter in warehouse 13). Mert's tone and his parting
// gift depend on how Yasin treated him.
import { YASIN, MERT, mert, facing, talkShot, yasinShot, sideShot, beat, pose, seatOut } from './_cast.js';

export default {
  id: 'son_kez_mert', title: 'Son Kez Mert', giver: MERT, reward: 0, start: 'cay_bahcesi',
  brief: 'Mert mesaj atmış: "Eski yer. Son bir kere. Söz, sonra karışmam."',
  async run(m) {
    const bahce = m.poi('cay_bahcesi');
    m.setTime(19.2, true); m.setWeather('cloudy', 3);
    m.wanted.suppress(true);
    if (m.player.inVehicle) m.player.exitVehicle({ instant: true, silent: true });
    const [pa, pb] = facing(m, bahce, 4.4, 0, 1.5);
    const dost = mert(m, pa);
    m.putPlayer(pb);
    seatOut(m, dost, 'tea');
    const trust = m.flag('mert', 0), saved = m.flag('mertKorundu', 0) === 1;
    m.music('calm');
    await m.cutscene([
      { at: bahce, from: [-12, 5, -14], look: dost.character || bahce, lookUp: 1, fov: 46, move: [0.3, -0.05, 0.4], seconds: 4,
        lines: [{ who: '', text: 'Gün batıyor. Aynı çay bahçesi. Aynı iki çocuk; artık çocuk değiller.', seconds: 3.6 }] },
      talkShot(dost, saved ? [
        { who: MERT, text: 'Geldin. Gelmezsin sanmıştım. Kaburgam hâlâ ağrıyor ama yüzüm gülüyor, sayende.' },
      ] : trust > 0 ? [
        { who: MERT, text: 'Geldin. Gelmezsin sanmıştım.' },
      ] : [
        { who: MERT, text: 'Geldin. Bana yüzüne bakacak kadar değer verdiğini bilmiyordum.' },
      ], { from: [1.2, 1.25, 2.5], lookUp: 1.0 }),
      yasinShot(dost, [{ who: YASIN, text: 'Konuş Mert. Son kez.' }], { lookUp: 1.55 }),
      beat(dost, 3, { from: [1.1, 1.2, 2.2], lookUp: 1.0 }),
      sideShot(dost, [
        { who: MERT, text: 'Hatırlıyor musun? Küçükken bu mahalleden çıkıp zengin olacağız derdik.' },
        { who: YASIN, text: 'Hatırlıyorum.' },
        { who: MERT, text: 'Sen kırmızı bir araba alacaktın. Ben anneme deniz gören bir ev.' },
        { who: MERT, text: 'Sen hâlâ o hayalin peşindesin.' },
        { who: YASIN, text: 'Evet. Ama artık ne pahasına olursa olsun değil.' },
      ], { from: [3.4, 1.3, 1.2], lookUp: 1.0 }),
      beat(dost, 3.4, { from: [4.4, 1.35, 0.3], lookUp: 1.1, fov: 44, move: [0, 0, 0.12], lines: [{ who: '', text: 'İkili son kez birbirine bakar.', seconds: 3 }] }),
      talkShot(dost, [
        { who: MERT, text: 'O zaman şunu bil. Baban kaybolmadan önce bir mektup bırakmış. Annene değil. Rüstem\'e değil.' },
        { who: MERT, text: 'Haydarpaşa\'da 13 numaralı depo. Volkan\'ın kasası orada; defter de, mektup da.' },
        { who: MERT, text: 'Volkan da Serhat da yarın gece oraya gelecek. Defteri ilk kim alırsa, şehir onun.' },
      ], { from: [1.1, 1.25, 2.2], lookUp: 1.0, fov: 34 }),
      yasinShot(dost, [{ who: YASIN, text: 'Bunu neden bana söylüyorsun?' }], { lookUp: 1.55 }),
      talkShot(dost, trust > 0 ? [
        { who: MERT, text: 'Çünkü bir kere de doğru tarafta durmak istiyorum. Seninle.' },
      ] : [
        { who: MERT, text: 'Çünkü sana borçluyum. Ödeyemeyeceğim kadar. Bari bu kadarını ödeyeyim.' },
      ], { from: [1.1, 1.25, 2.2], lookUp: 1.0, fov: 32 }),
    ]);
    pose(dost, null);
    if (trust > 0 || saved) {
      await m.cutscene([talkShot(dost, [
        { who: MERT, text: 'Al şunu. Umarım hiç kullanmazsın. Ama o depoda kimse seninle konuşmaya gelmeyecek.' },
        { who: YASIN, text: 'Mert…' },
        { who: MERT, text: 'Bir şey deme. Git. Arkanı ben kollarım; bu sefer gerçekten.' },
      ])]);
      m.give('pistol', 60);
      m.notify('Mert sana bir tabanca verdi.', 5);
    } else {
      await m.cutscene([talkShot(dost, [
        { who: MERT, text: 'Silahı Hüsnü abinin bakkalının arkasına bıraktım, kasanın altına. Gerisi senin bileceğin iş.' },
      ])]);
      m.give('pistol', 40);
      m.notify('Mert\'in bıraktığı tabancayı aldın.', 5);
    }
    await m.cutscene([
      { at: bahce, from: [8, 4, -18], look: dost.character || bahce, lookUp: 1.2, fov: 44, move: [0, 0.3, -0.5], seconds: 4.5,
        lines: [{ who: '', text: 'Mert çayını bitirmeden kalkar. Bardağın altına parayı koyar. Bu sefer çaylar ondan.', seconds: 4 }] },
    ]);
  },
};
