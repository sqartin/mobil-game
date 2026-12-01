// Bölüm 2 · Sahne 5-6 — "İşler Karışıyor": a working day at Cemal Usta's garage (repair + customer delivery), Mert
// calls, and in the evening Cemal closes the shop for good.
import { YASIN, CEMAL, MERT, cemal, stand, talkShot, yasinShot, sideShot, beat, pose, touch } from './_cast.js';

export default {
  id: 'sanayi', title: 'Sanayi', giver: CEMAL, reward: 400, start: 'garage',
  chapter: { n: 2, name: 'İşler Karışıyor' },
  brief: 'Cemal Usta\'nın tamirhanesinde bir gün. Geç kaldın; usta da biliyor neden.',
  async run(m) {
    const garage = m.poi('garage'), square = m.poi('clock_square');
    m.setTime(9.2, false); m.setWeather('cloudy', 4);
    m.wanted.cap(1);
    const usta = cemal(m, stand(m, garage, 5, 2));
    const broken = m.spawnVehicle('sedan', m.offset(garage, 0, 14), { color: 0x4d6b8a, plate: '34 MST 61', health: 600, critical: 'Müşterinin arabası hurdaya döndü. Cemal Usta\'nın yüzüne nasıl bakacaksın?' });

    m.music('calm');
    await m.intro([
      { at: garage, from: [-8, 4, -12], look: usta.character || garage, lookUp: 1.4, fov: 46, move: [0.3, 0, 0.4], seconds: 2.6 },
      talkShot(usta, [
        { who: CEMAL, text: 'Oğlum, yine mi geç kaldın?' },
        { who: YASIN, text: 'Abi trafik vardı.' },
        { who: CEMAL, text: 'Senin trafik dediğin şey mahallede kavga etmek olmasın?' },
      ]),
      yasinShot(usta, [
        { who: '', text: 'Yasin gülmemek için dudağını ısırır.', seconds: 2.4 },
        { who: YASIN, text: 'Kim söyledi abi?' },
      ]),
      talkShot(usta, [
        { who: CEMAL, text: 'İstanbul\'da duymayan kalmamış zaten. Bakkal Hüsnü bile anlattı, üstelik dört kişiyi altı yapmış.' },
        { who: YASIN, text: 'Hüsnü abi her hikâyeye iki kişi ekler, bilirsin.' },
        { who: CEMAL, text: 'Hadi, eldivenleri giy. Şu mavi Meltem sabahtan beri öksürüyor. Sahibi öğlene ister.' },
      ]),
    ]);

    // ---- tamir
    await m.enter(broken, 'Öksüren mavi Meltem\'e bin');
    const bay = m.offset(garage, 1.5, 4);
    await m.reach(bay, 4, { inVehicle: broken, stop: 2, text: 'Arabayı tamirhanenin önüne çek', marker: 'ring' });
    m.notify(touch(m) ? 'Arabadan in ve motorun yanında dur.' : 'Arabadan in (F) ve motorun yanında dur.', 6);
    m.objective('Arabadan in ve kaputun başında bekle: tamir');
    let work = 0;
    const off = m.every((dt) => {
      const near = !m.player.inVehicle && m.dist(m.player.position, broken) < 3.6;
      if (near) work = Math.min(100, work + dt * 9);
      m.counter('Tamir', `%${Math.floor(work)}`);
    });
    let sparks = 0;
    m.every((dt) => { sparks -= dt; if (sparks <= 0 && work > 0 && work < 100 && !m.player.inVehicle && m.dist(m.player.position, broken) < 3.6) { sparks = 1.6; try { m.game.audio.play('metal_scrape', { position: broken.position, volume: 0.35 }); } catch (e) { /* optional */ } } });
    m.aside(async () => {
      await m.until(() => work > 35);
      m.say(CEMAL, 'Enjektörlere bak. Kafa contası değilse kurtulduk demektir.');
      await m.until(() => work > 75);
      m.say(CEMAL, 'Duydun mu? Motor sesi değişti. Sen bu işi benden iyi biliyorsun artık.');
    });
    await m.until(() => work >= 100, { solve: () => { work = 100; } });
    off(); m.counter('Tamir', null);
    broken.repair();

    // ---- teslimat + Mert'in telefonu
    await m.enter(broken, 'Meltem\'e bin');
    m.objective('Arabayı Dolmabahçe Meydanı\'ndaki sahibine teslim et');
    m.aside(async () => {
      await m.wait(10);
      await m.phone([
        { who: MERT, text: 'Yasin! Kardeşim, sesini duyan cennetlik. Akşam müsait misin?' },
        { who: YASIN, text: 'Mert? Hayırdır, ne oldu?' },
        { who: MERT, text: 'Ne olacak oğlum, görüşelim. Uzun zaman oldu. Bizim çay bahçesi, eski yer.' },
        { who: YASIN, text: 'Tamam. Akşam haberleşiriz.' },
      ]);
    });
    await m.reach(square, 8, { inVehicle: broken, stop: 3, text: 'Arabayı Dolmabahçe Meydanı\'ndaki sahibine teslim et' });
    m.objective(null);
    m.player.exitVehicle({ silent: true });
    await m.wait(1.2);
    m.notify('Müşteri arabayı aldı. Bahşiş: +60 ₺');
    m.bonus(60);

    // ---- Sahne 6: kötü haber (akşam)
    await m.fade(1, 0.8);
    m.setTime(19.1, true);
    m.putPlayer(m.offset(garage, 2.8, -2));
    pose(usta, null);
    await m.wait(0.6);
    m.music('calm');
    await m.card({ kicker: 'Aynı gün', title: '', sub: 'Akşam. Sanayide kepenkler iniyor.', seconds: 2.6 });
    m.fade(0, 0.9);
    await m.cutscene([
      { at: garage, from: [-6, 2.6, -9], look: usta.character || garage, lookUp: 1.5, fov: 44, move: [0.15, 0, 0.3], seconds: 3,
        lines: [{ who: CEMAL, text: 'Yasin. Gel bir otur oğlum.' }] },
      sideShot(usta, [
        { who: CEMAL, text: 'Dükkânı kapatıyoruz oğlum.' },
        { who: YASIN, text: 'Nasıl yani abi?' },
      ], { run: () => pose(usta, 'talk') }),
      talkShot(usta, [
        { who: CEMAL, text: 'Borçlar birikti. Artık çeviremiyorum. Kira, vergi, SGK… Otuz yıl çevirdim, bu sefer olmadı.' },
      ], { fov: 34 }),
      yasinShot(usta, [{ who: YASIN, text: 'Peki biz ne olacağız?' }]),
      beat(usta, 2.2),
      talkShot(usta, [{ who: CEMAL, text: 'Kusura bakma oğlum. Sana verebileceğim başka bir iş yok.' }], { fov: 32 }),
      beat(m.player, 2.8, { from: [0.9, 1.55, 2.2] }),
      yasinShot(usta, [{ who: YASIN, text: 'Sen bana çok şey öğrettin abi. Hakkını helal et.' }]),
      talkShot(usta, [
        { who: CEMAL, text: 'Helal olsun. Sen de kendine dikkat et. Şu kavgalardan uzak dur.' },
        { who: CEMAL, text: 'Bu şehir senin gibi delikanlıyı çabuk yer, Yasin. Gözünü dört aç.' },
      ]),
      { at: garage, from: [5, 3, -16], look: garage, lookUp: 2.2, fov: 50, move: [0, 0.2, -0.4], seconds: 3.4,
        lines: [{ who: '', text: 'Yasin dükkândan çıkar. Arkasında kepenk iner.', seconds: 3.2 }] },
    ]);
    pose(usta, null);
  },
};
