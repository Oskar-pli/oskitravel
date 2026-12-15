CREATE TABLE IF NOT EXISTS images (
  key TEXT PRIMARY KEY,
  content_type TEXT NOT NULL,
  data_base64 TEXT NOT NULL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

UPDATE trips AS trip
SET quote_json = json_set(
  trip.quote_json,
  '$.expenses',
  json((
    SELECT json_group_array(json(expense))
    FROM (
      SELECT json_object(
        'name', 'Bilet pasażerski',
        'category', 'train',
        'amount', COALESCE(json_extract(leg.value, '$.regularTicketPrice'), 0),
        'perPerson', json('true')
      ) AS expense
      FROM json_each(trip.train_legs_json) AS leg
      UNION ALL
      SELECT json_object(
        'name', 'Przewóz roweru',
        'category', 'other',
        'amount', COALESCE(json_extract(leg.value, '$.bikeTicketPrice'), 0),
        'perPerson', json('true')
      )
      FROM json_each(trip.train_legs_json) AS leg
      UNION ALL
      SELECT json_object(
        'name', 'Dojazd',
        'category', 'other',
        'amount', trip.distance_km * COALESCE(json_extract(trip.quote_json, '$.consumption'), 0) / 100
          * COALESCE(json_extract(trip.quote_json, '$.fuelPrice'), 0),
        'perPerson', json('false')
      )
      UNION ALL
      SELECT json_object(
        'name', 'Noclegi',
        'category', 'stay',
        'amount', MAX(trip.days - 1, 1) * COALESCE(json_extract(trip.quote_json, '$.stayPerNight'), 0),
        'perPerson', json('false')
      )
      UNION ALL
      SELECT json_object(
        'name', 'Promy i lokalny transport',
        'category', 'ferry',
        'amount', COALESCE(json_extract(trip.quote_json, '$.tolls'), 0),
        'perPerson', json('false')
      )
      UNION ALL
      SELECT json_object(
        'name', 'Jedzenie',
        'category', 'food',
        'amount', COALESCE(json_extract(trip.quote_json, '$.foodPerPersonDay'), 0) * trip.days,
        'perPerson', json('true')
      )
      UNION ALL
      SELECT json_object(
        'name', 'Atrakcje',
        'category', 'other',
        'amount', COALESCE(json_extract(trip.quote_json, '$.activitiesPerPerson'), 0),
        'perPerson', json('true')
      )
    )
  ))
)
WHERE json_valid(trip.quote_json);
