INSERT INTO trips (
  id, slug, title, status, category, start_date, end_date, summary, cover_url,
  origin, destination, distance_km, elevation_gain_m, surface_type, komoot_url,
  train_legs_json, days, transport, quote_json, trip_json
) VALUES (
  'alpy-2026',
  'szczecin-bornholm-rowerem',
  'Bornholm na dwóch kołach',
  'planowanie',
  'objazdowka',
  '2027-06-17',
  '2027-06-21',
  'Pociągiem nad Bałtyk, promem na wyspę i cztery dni spokojnej jazdy między klifami, portami i noclegami pod namiotem.',
  'https://images.unsplash.com/photo-1507035895480-2b3156c31fc8?auto=format&fit=crop&w=1800&q=85',
  'Szczecin',
  'Bornholm',
  340,
  910,
  'Mix',
  'https://www.komoot.com/discover/Bornholm',
  '[{"id":"train-outbound","kind":"outbound","fromStation":"Szczecin Główny","toStation":"Kołobrzeg","departureTime":"06:42","arrivalTime":"09:24","carrier":"PKP Intercity","koleoUrl":"https://koleo.pl/","regularTicketPrice":65,"bikeTicketPrice":14,"notes":"Miejsce na rower rezerwowane osobno. Godziny przykładowe — sprawdź rozkład."},{"id":"train-return","kind":"return","fromStation":"Kołobrzeg","toStation":"Szczecin Główny","departureTime":"18:20","arrivalTime":"21:05","carrier":"POLREGIO","koleoUrl":"https://koleo.pl/","regularTicketPrice":52,"bikeTicketPrice":14,"notes":"Zostawiamy zapas na prom i dojazd do stacji."}]',
  4,
  'Rower + pociąg',
  '{"consumption":0,"fuelPrice":0,"stayPerNight":58,"tolls":160,"foodPerPersonDay":42,"activitiesPerPerson":35,"bufferPercent":8,"expenses":[{"name":"Bilet pasażerski","category":"train","amount":65,"perPerson":true},{"name":"Przewóz roweru","category":"other","amount":14,"perPerson":true},{"name":"Bilet pasażerski","category":"train","amount":52,"perPerson":true},{"name":"Przewóz roweru","category":"other","amount":14,"perPerson":true},{"name":"Dojazd","category":"other","amount":0,"perPerson":false},{"name":"Noclegi","category":"stay","amount":174,"perPerson":false},{"name":"Promy i lokalny transport","category":"ferry","amount":160,"perPerson":false},{"name":"Jedzenie","category":"food","amount":168,"perPerson":true},{"name":"Atrakcje","category":"other","amount":35,"perPerson":true}]}',
  '{"details":{"route":["Szczecin","Kołobrzeg","Nexø","Svaneke","Rønne","Kołobrzeg","Szczecin"],"stops":[{"name":"Szczecin Główny","lat":53.4212,"lng":14.5476,"kind":"start","description":"Zbiórka na peronie. Rower przypięty, sakwy sprawdzone."},{"name":"Kołobrzeg","lat":54.1759,"lng":15.5833,"kind":"stop","description":"Przesiadka na prom i ostatnie zakupy przed wyspą."},{"name":"Nexø","lat":55.0606,"lng":15.1306,"kind":"stay","description":"Portowy początek pętli i pierwszy nocleg na wyspie."},{"name":"Svaneke","lat":55.1331,"lng":15.1451,"kind":"stop","description":"Kolorowy port, wędzarnia i spokojny wieczór nad wodą."},{"name":"Rønne","lat":55.1006,"lng":14.7066,"kind":"stay","description":"Ostatni nocleg przed rejsem powrotnym."}],"dates":["17–21 czerwca 2027","24–28 czerwca 2027","Termin do ustalenia"],"gallery":["https://images.unsplash.com/photo-1507035895480-2b3156c31fc8?auto=format&fit=crop&w=1400&q=80","https://images.unsplash.com/photo-1517649763962-0c623066013b?auto=format&fit=crop&w=1400&q=80","https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=1400&q=80"],"itinerary":[{"day":1,"title":"Szczecin → Kołobrzeg → Nexø","distanceKm":35,"drive":"2 godz. 30 min na rowerze","description":"Pociąg do Kołobrzegu, prom na Bornholm i spokojny rozjazd do campingu w okolicy Nexø.","komootUrl":"https://www.komoot.com/discover/Bornholm","stay":{"name":"Nocleg w okolicy Nexø","url":"https://visitbornholm.com/en/accommodation/camping","price":58,"tags":["Prąd","Prysznice","Blisko portu"]}},{"day":2,"title":"Nexø → Svaneke → Gudhjem","distanceKm":72,"drive":"4 godz. 15 min na rowerze","description":"Wschodnie wybrzeże, małe porty i przerwa na wędzoną rybę w Svaneke.","komootUrl":"https://www.komoot.com/discover/Bornholm","stay":{"name":"Camping przy Gudhjem","url":"https://visitbornholm.com/en/accommodation/camping","price":58,"tags":["Prąd","Prysznice","Widok na morze"]}},{"day":3,"title":"Gudhjem → Hammershus → Allinge","distanceKm":88,"drive":"5 godz. 10 min na rowerze","description":"Najbardziej pofałdowany odcinek. Klify północnego Bornholmu i ruiny Hammershus.","komootUrl":"https://www.komoot.com/discover/Bornholm","stay":{"name":"Camping w Allinge","url":"https://visitbornholm.com/en/accommodation/camping","price":58,"tags":["Prąd","Prysznice","Miejsce na rower"]}},{"day":4,"title":"Allinge → Rønne → Kołobrzeg","distanceKm":145,"drive":"7 godz. 30 min na rowerze","description":"Południowym brzegiem do Rønne. Rejs powrotny i pociąg wieczorem — zostawiamy zapas na przesiadkę.","komootUrl":"https://www.komoot.com/discover/Bornholm","stay":{"name":"Powrót do domu","url":"https://koleo.pl/","price":0,"tags":["Prom","Pociąg","Sprawdź rozkład"]}}]}}'
)
ON CONFLICT(id) DO UPDATE SET
  slug = excluded.slug,
  title = excluded.title,
  status = excluded.status,
  category = excluded.category,
  start_date = excluded.start_date,
  end_date = excluded.end_date,
  summary = excluded.summary,
  cover_url = excluded.cover_url,
  origin = excluded.origin,
  destination = excluded.destination,
  distance_km = excluded.distance_km,
  elevation_gain_m = excluded.elevation_gain_m,
  surface_type = excluded.surface_type,
  komoot_url = excluded.komoot_url,
  train_legs_json = excluded.train_legs_json,
  days = excluded.days,
  transport = excluded.transport,
  quote_json = excluded.quote_json,
  trip_json = excluded.trip_json,
  updated_at = CURRENT_TIMESTAMP;

INSERT INTO train_legs (
  id, trip_id, kind, from_station, to_station, departure_time, arrival_time,
  carrier, ticket_url, regular_ticket_price, bike_ticket_price, notes, sort_order
) VALUES
  ('train-outbound', 'alpy-2026', 'outbound', 'Szczecin Główny', 'Kołobrzeg', '06:42', '09:24', 'PKP Intercity', 'https://koleo.pl/', 65, 14, 'Miejsce na rower rezerwowane osobno. Godziny przykładowe — sprawdź rozkład.', 0),
  ('train-return', 'alpy-2026', 'return', 'Kołobrzeg', 'Szczecin Główny', '18:20', '21:05', 'POLREGIO', 'https://koleo.pl/', 52, 14, 'Zostawiamy zapas na prom i dojazd do stacji.', 1)
ON CONFLICT(id) DO UPDATE SET
  trip_id = excluded.trip_id,
  kind = excluded.kind,
  from_station = excluded.from_station,
  to_station = excluded.to_station,
  departure_time = excluded.departure_time,
  arrival_time = excluded.arrival_time,
  carrier = excluded.carrier,
  ticket_url = excluded.ticket_url,
  regular_ticket_price = excluded.regular_ticket_price,
  bike_ticket_price = excluded.bike_ticket_price,
  notes = excluded.notes,
  sort_order = excluded.sort_order;

INSERT INTO campsites (id, trip_id, day_number, name, url, price, tags_json) VALUES
  ('camp-bornholm-1', 'alpy-2026', 1, 'Nocleg w okolicy Nexø', 'https://visitbornholm.com/en/accommodation/camping', 58, '["Prąd","Prysznice","Blisko portu"]'),
  ('camp-bornholm-2', 'alpy-2026', 2, 'Camping przy Gudhjem', 'https://visitbornholm.com/en/accommodation/camping', 58, '["Prąd","Prysznice","Widok na morze"]'),
  ('camp-bornholm-3', 'alpy-2026', 3, 'Camping w Allinge', 'https://visitbornholm.com/en/accommodation/camping', 58, '["Prąd","Prysznice","Miejsce na rower"]'),
  ('camp-bornholm-4', 'alpy-2026', 4, 'Powrót do domu', 'https://koleo.pl/', 0, '["Prom","Pociąg","Sprawdź rozkład"]')
ON CONFLICT(id) DO UPDATE SET
  trip_id = excluded.trip_id,
  day_number = excluded.day_number,
  name = excluded.name,
  url = excluded.url,
  price = excluded.price,
  tags_json = excluded.tags_json;

INSERT INTO gear_items (id, trip_id, name, category) VALUES
  ('gear-tent', 'alpy-2026', 'Namiot 2-osobowy', 'Nocleg'),
  ('gear-stove', 'alpy-2026', 'Kuchenka gazowa + kartusz', 'Kuchnia'),
  ('gear-tools', 'alpy-2026', 'Multitool + spinka łańcucha', 'Narzędzia'),
  ('gear-first-aid', 'alpy-2026', 'Apteczka', 'Bezpieczeństwo'),
  ('gear-powerbank', 'alpy-2026', 'Powerbank 20k mAh', 'Elektronika')
ON CONFLICT(id) DO UPDATE SET
  trip_id = excluded.trip_id,
  name = excluded.name,
  category = excluded.category;
