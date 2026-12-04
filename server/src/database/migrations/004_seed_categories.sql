BEGIN;

CREATE TABLE zone_problem_categories (
  zone_code VARCHAR(50) NOT NULL
    REFERENCES zone_types(code)
    ON DELETE CASCADE,

  category_code VARCHAR(80) NOT NULL
    REFERENCES problem_categories(code)
    ON DELETE CASCADE,

  context_subtype VARCHAR(30) NOT NULL DEFAULT 'all' CHECK (
    context_subtype IN ('all', 'bus', 'metro_rail')
  ),

  display_order SMALLINT NOT NULL,

  PRIMARY KEY (
    zone_code,
    category_code,
    context_subtype
  )
);

INSERT INTO problem_categories (
  code,
  name,
  description
)
VALUES
  ('school_crossing', 'Traverse scolaire',
   'Traverse surveillée ou présence d’un brigadier insuffisante.'),

  ('signage', 'Signalisation',
   'Panneau absent, caché, illisible ou endommagé.'),

  ('pedestrian_crossing', 'Passage piéton',
   'Passage absent, dangereux ou marquage effacé.'),

  ('crossing_time', 'Temps de traversée',
   'Minuteur trop court pour traverser de manière sécuritaire.'),

  ('sidewalk_condition', 'État du trottoir',
   'Trottoir absent, endommagé, bloqué ou difficilement accessible.'),

  ('dangerous_traffic', 'Circulation dangereuse',
   'Vitesse excessive ou manœuvres dangereuses.'),

  ('winter_conditions', 'Conditions hivernales',
   'Neige ou glace rendant le déplacement difficile ou dangereux.'),

  ('dropoff_zone', 'Zone de débarquement',
   'Espace dangereux, occupé ou bloqué pour déposer une personne.'),

  ('accessibility', 'Accessibilité',
   'Accès difficile avec un fauteuil roulant, une marchette ou une poussette.'),

  ('environmental_noise', 'Bruit environnant',
   'Bruit excessif provenant de la circulation, de travaux ou de klaxons.'),

  ('pedestrian_access', 'Accès piéton',
   'Accès à pied difficile, bloqué ou dangereux.'),

  ('waiting_area', 'Espace d’attente',
   'Espace d’attente ou siège absent, insuffisant ou endommagé.'),

  ('rest_area', 'Espace de repos',
   'Banc ou endroit pour se reposer absent, insuffisant ou endommagé.'),

  ('lighting', 'Éclairage',
   'Éclairage absent, insuffisant ou hors service.'),

  ('bicycle_parking', 'Stationnement pour vélos',
   'Support à vélo absent, insuffisant ou endommagé.'),

  ('weather_shelter', 'Protection contre les intempéries',
   'Abri absent ou insuffisant contre la neige, le vent ou la pluie.'),

  ('shelter_condition', 'État de l’abribus',
   'Abribus endommagé, sale ou inutilisable.'),

  ('stop_information', 'Information de l’arrêt',
   'Panneau ou information de transport absent, caché ou illisible.'),

  ('toilets', 'Toilettes',
   'Toilettes absentes, fermées, sales ou hors service.'),

  ('accessible_toilets', 'Accessibilité des toilettes',
   'Toilettes non adaptées aux personnes à mobilité réduite.'),

  ('access_equipment', 'Équipement d’accès',
   'Ascenseur, escalier mécanique ou équipement d’accès hors service.'),

  ('wayfinding', 'Orientation',
   'Indications insuffisantes pour trouver les entrées, sorties ou correspondances.'),

  ('platform_access', 'Accès aux quais',
   'Déplacement difficile ou dangereux vers le quai.'),

  ('bike_path_condition', 'État de la piste',
   'Nid-de-poule, fissure ou surface cyclable endommagée.'),

  ('obstacle', 'Obstacle',
   'Objet, déchet, travaux ou mobilier bloquant le passage.'),

  ('route_continuity', 'Continuité du trajet',
   'Voie interrompue ou trajet mal relié.'),

  ('road_markings', 'Marquage au sol',
   'Lignes ou symboles effacés ou difficiles à voir.'),

  ('dangerous_intersection', 'Intersection dangereuse',
   'Croisement dangereux avec les véhicules, cyclistes ou piétons.'),

  ('illegal_parking', 'Stationnement gênant',
   'Véhicule stationné dans un espace où il bloque ou met en danger le déplacement.'),

  ('road_condition', 'État de la chaussée',
   'Nid-de-poule, fissure ou chaussée endommagée.'),

  ('drainage', 'Drainage',
   'Bouche d’égout obstruée, endommagée ou sans couvercle.'),

  ('temporary_signage', 'Signalisation temporaire',
   'Panneau, cône ou équipement de chantier oublié ou mal placé.'),

  ('cleanliness', 'Propreté',
   'Déchets, poubelle absente, pleine ou endommagée.'),

  ('access_ramp', 'Rampe d’accès',
   'Rampe absente, endommagée, trop inclinée ou bloquée.'),

  ('path_condition', 'État des sentiers',
   'Sentier endommagé, irrégulier ou difficilement praticable.'),

  ('playground_equipment', 'Équipement de jeu',
   'Module de jeu endommagé, instable ou dangereux.'),

  ('baby_changing_facility', 'Espace pour bébé',
   'Table à langer absente, sale, endommagée ou inaccessible.'),

  ('curb_accessibility', 'Bordure de trottoir',
   'Descente de trottoir absente, bloquée ou non accessible.'),

  ('transport_access', 'Accès au transport',
   'Arrêt de transport trop éloigné ou difficilement accessible.')
ON CONFLICT (code) DO UPDATE SET
  name = EXCLUDED.name,
  description = EXCLUDED.description,
  active = TRUE;

INSERT INTO zone_problem_categories
  (zone_code, category_code, context_subtype, display_order)
VALUES
  -- École
  ('school', 'school_crossing', 'all', 1),
  ('school', 'signage', 'all', 2),
  ('school', 'pedestrian_crossing', 'all', 3),
  ('school', 'crossing_time', 'all', 4),
  ('school', 'sidewalk_condition', 'all', 5),
  ('school', 'dangerous_traffic', 'all', 6),
  ('school', 'winter_conditions', 'all', 7),

  -- Garderie
  ('daycare', 'signage', 'all', 1),
  ('daycare', 'pedestrian_crossing', 'all', 2),
  ('daycare', 'sidewalk_condition', 'all', 3),
  ('daycare', 'dropoff_zone', 'all', 4),
  ('daycare', 'accessibility', 'all', 5),
  ('daycare', 'environmental_noise', 'all', 6),
  ('daycare', 'winter_conditions', 'all', 7),

  -- Transport : catégories communes
  ('transit_station', 'pedestrian_access', 'all', 1),
  ('transit_station', 'pedestrian_crossing', 'all', 2),
  ('transit_station', 'crossing_time', 'all', 3),
  ('transit_station', 'accessibility', 'all', 4),
  ('transit_station', 'waiting_area', 'all', 5),
  ('transit_station', 'lighting', 'all', 6),
  ('transit_station', 'winter_conditions', 'all', 7),
  ('transit_station', 'bicycle_parking', 'all', 8),

  -- Transport : autobus
  ('transit_station', 'weather_shelter', 'bus', 9),
  ('transit_station', 'shelter_condition', 'bus', 10),
  ('transit_station', 'stop_information', 'bus', 11),

  -- Transport : métro ou gare
  ('transit_station', 'toilets', 'metro_rail', 9),
  ('transit_station', 'accessible_toilets', 'metro_rail', 10),
  ('transit_station', 'access_equipment', 'metro_rail', 11),
  ('transit_station', 'wayfinding', 'metro_rail', 12),
  ('transit_station', 'platform_access', 'metro_rail', 13),

  -- Piste cyclable
  ('bike_path', 'bike_path_condition', 'all', 1),
  ('bike_path', 'obstacle', 'all', 2),
  ('bike_path', 'route_continuity', 'all', 3),
  ('bike_path', 'road_markings', 'all', 4),
  ('bike_path', 'signage', 'all', 5),
  ('bike_path', 'dangerous_intersection', 'all', 6),
  ('bike_path', 'illegal_parking', 'all', 7),
  ('bike_path', 'winter_conditions', 'all', 8),
  ('bike_path', 'lighting', 'all', 9),

  -- Rue résidentielle
  ('residential_street', 'road_condition', 'all', 1),
  ('residential_street', 'sidewalk_condition', 'all', 2),
  ('residential_street', 'pedestrian_crossing', 'all', 3),
  ('residential_street', 'drainage', 'all', 4),
  ('residential_street', 'temporary_signage', 'all', 5),
  ('residential_street', 'cleanliness', 'all', 6),
  ('residential_street', 'lighting', 'all', 7),
  ('residential_street', 'winter_conditions', 'all', 8),

  -- Hôpital ou clinique
  ('health_facility', 'sidewalk_condition', 'all', 1),
  ('health_facility', 'pedestrian_crossing', 'all', 2),
  ('health_facility', 'crossing_time', 'all', 3),
  ('health_facility', 'accessibility', 'all', 4),
  ('health_facility', 'access_ramp', 'all', 5),
  ('health_facility', 'signage', 'all', 6),
  ('health_facility', 'dropoff_zone', 'all', 7),
  ('health_facility', 'winter_conditions', 'all', 8),
  ('health_facility', 'lighting', 'all', 9),

  -- Parc ou aire de jeux
  ('park', 'cleanliness', 'all', 1),
  ('park', 'rest_area', 'all', 2),
  ('park', 'path_condition', 'all', 3),
  ('park', 'lighting', 'all', 4),
  ('park', 'playground_equipment', 'all', 5),
  ('park', 'accessibility', 'all', 6),
  ('park', 'toilets', 'all', 7),
  ('park', 'baby_changing_facility', 'all', 8),
  ('park', 'winter_conditions', 'all', 9),

  -- Résidence pour aînés ou CHSLD
  ('senior_residence', 'sidewalk_condition', 'all', 1),
  ('senior_residence', 'pedestrian_crossing', 'all', 2),
  ('senior_residence', 'crossing_time', 'all', 3),
  ('senior_residence', 'rest_area', 'all', 4),
  ('senior_residence', 'accessibility', 'all', 5),
  ('senior_residence', 'curb_accessibility', 'all', 6),
  ('senior_residence', 'access_ramp', 'all', 7),
  ('senior_residence', 'signage', 'all', 8),
  ('senior_residence', 'dropoff_zone', 'all', 9),
  ('senior_residence', 'transport_access', 'all', 10),
  ('senior_residence', 'weather_shelter', 'all', 11),
  ('senior_residence', 'winter_conditions', 'all', 12),
  ('senior_residence', 'lighting', 'all', 13)
ON CONFLICT (
  zone_code,
  category_code,
  context_subtype
)
DO UPDATE SET
  display_order = EXCLUDED.display_order;

COMMIT;