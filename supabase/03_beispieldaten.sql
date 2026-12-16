-- =====================================================================
-- Fernweh – Beispieldaten (optional)
-- 1. Registriere dich zuerst ganz normal auf deiner Website.
-- 2. Trage unten deine E-Mail-Adresse ein und führe das Skript im SQL Editor aus.
--    Dein Konto wird Admin und bekommt zwei freigegebene Beispiel-Reisehefte.
-- =====================================================================
do $$
declare
  meine_email text := 'DEINE-EMAIL@beispiel.de';   -- ← hier ändern
  uid uuid;
  h bigint;
begin
  select id into uid from auth.users where lower(email) = lower(meine_email);
  if uid is null then raise exception 'Kein Konto mit %. Bitte zuerst auf der Website registrieren.', meine_email; end if;

  update public.profile set rolle = 'admin' where id = uid;

  insert into public.hefte (nutzer_id, titel, stadt, land, reisezeit, einleitung, kultur, geschichte, kueche, sichtbarkeit, status)
  values (uid, 'Drei Tage zwischen Kacheln und Pastéis', 'Lissabon', 'Portugal', 'Mai 2026',
    E'Lissabon hat mich vom ersten Moment an verzaubert. Die Stadt liegt auf sieben Hügeln am Ufer des Tejo, und hinter jeder Ecke wartet ein neuer Aussichtspunkt.\n\nIch war drei Tage dort, bin viel zu Fuß gegangen und habe mehr Pastéis de Nata gegessen, als ich zugeben möchte. Hier sind meine Lieblingsorte.',
    'Fado ist die traditionelle Musik der Stadt, oft melancholisch und voller Gefühl. Typisch sind auch die bemalten Kacheln (Azulejos) an vielen Hausfassaden.',
    '1755 zerstörte ein schweres Erdbeben große Teile der Stadt. Die Unterstadt Baixa wurde danach mit geraden Straßen neu aufgebaut.',
    'Probieren solltest du Pastel de Nata, Bacalhau in vielen Varianten, gegrillte Sardinen im Sommer und eine Bifana.',
    'oeffentlich', 'freigegeben') returning id into h;
  insert into public.orte (heft_id, name, kategorie, text, adresse, lat, lng, besucht_am, reihenfolge) values
    (h, 'Torre de Belém', 'sehens', 'Der Turm aus dem 16. Jahrhundert steht direkt am Tejo. Am besten früh morgens kommen, dann ist die Schlange kurz.', 'Av. Brasília, 1400-038 Lissabon', 38.6916, -9.2160, 'Mai 2026', 0),
    (h, 'Mosteiro dos Jerónimos', 'sehens', 'Ein beeindruckendes Kloster im manuelinischen Stil. Der Kreuzgang ist einfach wunderschön.', 'Praça do Império, 1400-206 Lissabon', 38.6979, -9.2068, '', 1),
    (h, 'Pastéis de Belém', 'cafe', 'Hier gibt es die berühmten Puddingtörtchen, am besten noch warm mit Zimt.', 'R. de Belém 84-92, 1300-085 Lissabon', 38.6975, -9.2032, '', 2),
    (h, 'Museu Nacional do Azulejo', 'museum', 'Alles über die typischen portugiesischen Fliesen, untergebracht in einem alten Kloster.', 'R. Me. Deus 4, 1900-312 Lissabon', 38.7247, -9.1135, '', 3),
    (h, 'Miradouro da Senhora do Monte', 'natur', 'Der schönste Aussichtspunkt der Stadt, besonders zum Sonnenuntergang.', 'Largo Monte, 1170-253 Lissabon', 38.7191, -9.1330, '', 4);

  insert into public.hefte (nutzer_id, titel, stadt, land, reisezeit, einleitung, kueche, sichtbarkeit, status)
  values (uid, 'Istanbul: Zwei Kontinente, ein Wochenende', 'Istanbul', 'Türkei', 'Oktober 2026',
    'Istanbul ist laut, voll und wunderschön. Mit der Fähre von Europa nach Asien zu fahren und dabei einen Çay zu trinken, gehört für mich zu den schönsten Momenten des Reisens.',
    'Simit zum Frühstück, Balık Ekmek am Hafen von Eminönü und danach Baklava – so sieht ein perfekter Tag aus.',
    'oeffentlich', 'freigegeben') returning id into h;
  insert into public.orte (heft_id, name, kategorie, text, adresse, lat, lng, reihenfolge) values
    (h, 'Hagia Sophia', 'sehens', 'Fast 1500 Jahre Geschichte unter einer riesigen Kuppel.', 'Sultan Ahmet, Ayasofya Meydanı No:1, Fatih', 41.0086, 28.9802, 0),
    (h, 'Galataturm', 'sehens', 'Von oben sieht man das Goldene Horn und den Bosporus.', 'Bereketzade, Galata Kulesi, Beyoğlu', 41.0256, 28.9741, 1),
    (h, 'Fähre Eminönü – Kadıköy', 'natur', 'Die günstigste Bosporus-Tour der Welt: 20 Minuten, Möwen und Blick auf die Altstadt.', 'Eminönü İskelesi, Fatih', 41.0177, 28.9744, 2),
    (h, 'Karaköy Güllüoğlu', 'cafe', 'Die beste Baklava, die ich je gegessen habe. Mit Pistazien bestellen!', 'Mumhane Cd. No:171, Beyoğlu', 41.0229, 28.9790, 3);

  raise notice 'Fertig: % ist jetzt Admin und hat 2 Beispiel-Reisehefte.', meine_email;
end $$;
