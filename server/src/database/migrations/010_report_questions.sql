-- Migration 010
-- Formulaire de signalement adapté à chaque zone et à chaque catégorie,
-- réponses des citoyens et photos des signalements.
--
-- Les questions sont stockées dans la base plutôt que dans le code.
-- On peut donc ajouter, modifier ou désactiver une question
-- sans changer l'application mobile.

BEGIN;

-- La position peut aussi venir de la recherche d'adresse
ALTER TABLE reports
DROP CONSTRAINT IF EXISTS reports_location_source_check;

ALTER TABLE reports
ADD CONSTRAINT reports_location_source_check CHECK (
  location_source IN ('geolocation', 'manual', 'address')
);

-- Adresse choisie par le citoyen, quand il a utilisé la recherche
ALTER TABLE reports
ADD COLUMN IF NOT EXISTS address_label TEXT;

-- Questions du formulaire.
-- section indique d'où vient la question.
--   common   posée pour tous les signalements
--   zone     posée selon la zone choisie
--   category posée selon la catégorie choisie
CREATE TABLE IF NOT EXISTS report_questions (
  code VARCHAR(80) PRIMARY KEY,

  section VARCHAR(20) NOT NULL CHECK (
    section IN ('common', 'zone', 'category')
  ),

  label TEXT NOT NULL,
  help_text TEXT,

  -- single    un seul choix
  -- multiple  plusieurs choix
  -- boolean   oui ou non
  answer_type VARCHAR(20) NOT NULL CHECK (
    answer_type IN ('single', 'multiple', 'boolean')
  ),

  -- Liste des choix possibles, sous la forme [{ "value": ..., "label": ... }]
  options JSONB NOT NULL DEFAULT '[]'::JSONB CHECK (
    JSONB_TYPEOF(options) = 'array'
  ),

  is_required BOOLEAN NOT NULL DEFAULT TRUE,
  display_order SMALLINT NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Zones et catégories auxquelles s'applique chaque question.
-- Une question commune n'a aucune ligne ici.
CREATE TABLE IF NOT EXISTS report_question_targets (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

  question_code VARCHAR(80) NOT NULL
    REFERENCES report_questions(code)
    ON DELETE CASCADE,

  zone_code VARCHAR(50)
    REFERENCES zone_types(code)
    ON DELETE CASCADE,

  category_code VARCHAR(80)
    REFERENCES problem_categories(code)
    ON DELETE CASCADE,

  CHECK (zone_code IS NOT NULL OR category_code IS NOT NULL)
);

CREATE UNIQUE INDEX IF NOT EXISTS report_question_targets_unique_idx
ON report_question_targets (
  question_code,
  COALESCE(zone_code, ''),
  COALESCE(category_code, '')
);

-- Une ligne par réponse.
-- answer contient une chaîne (choix unique), une liste (choix multiples)
-- ou un booléen (oui ou non).
CREATE TABLE IF NOT EXISTS report_answers (
  report_id BIGINT NOT NULL
    REFERENCES reports(id)
    ON DELETE CASCADE,

  question_code VARCHAR(80) NOT NULL
    REFERENCES report_questions(code)
    ON DELETE RESTRICT,

  answer JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  PRIMARY KEY (report_id, question_code)
);

CREATE INDEX IF NOT EXISTS report_answers_question_idx
ON report_answers (question_code);

-- Photos jointes aux signalements.
-- Le fichier est enregistré dans le dossier uploads du serveur,
-- la base garde seulement son nom.
CREATE TABLE IF NOT EXISTS report_photos (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

  report_id BIGINT NOT NULL
    REFERENCES reports(id)
    ON DELETE CASCADE,

  file_name TEXT NOT NULL UNIQUE,
  mime_type VARCHAR(50) NOT NULL,
  size_bytes INTEGER NOT NULL CHECK (size_bytes > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS report_photos_report_idx
ON report_photos (report_id);

INSERT INTO report_questions
  (code, section, label, help_text, answer_type, options, is_required, display_order)
VALUES
  ('stress_nature', 'common', 'Quelle était la nature du stress ?',
   'Vous pouvez sélectionner plusieurs réponses.', 'multiple',
   '[{"value": "danger", "label": "Danger ou insécurité"}, {"value": "confusion", "label": "Confusion ou orientation"}, {"value": "accessibility", "label": "Problème d’accessibilité"}, {"value": "discomfort", "label": "Inconfort physique"}]'::JSONB, TRUE, 1),

  ('safety_feeling', 'common', 'À quel point vous sentez-vous en sécurité ici ?',
   NULL, 'single',
   '[{"value": "not_safe", "label": "Pas du tout en sécurité"}, {"value": "little_safe", "label": "Peu en sécurité"}, {"value": "fairly_safe", "label": "Moyennement en sécurité"}, {"value": "safe", "label": "En sécurité"}]'::JSONB, TRUE, 2),

  ('visit_frequency', 'common', 'À quelle fréquence passez-vous par cet endroit ?',
   NULL, 'single',
   '[{"value": "rarely", "label": "Rarement"}, {"value": "weekly", "label": "Une fois par semaine"}, {"value": "several_weekly", "label": "Plusieurs fois par semaine"}, {"value": "daily", "label": "Chaque jour"}]'::JSONB, TRUE, 3),

  ('problem_persistence', 'common', 'Depuis quand ce problème existe-t-il ?',
   'Selon ce que vous avez remarqué.', 'single',
   '[{"value": "first_time", "label": "Je le remarque pour la première fois"}, {"value": "few_days", "label": "Depuis quelques jours"}, {"value": "few_weeks", "label": "Depuis quelques semaines"}, {"value": "months", "label": "Depuis plusieurs mois ou plus"}, {"value": "unknown", "label": "Je ne sais pas"}]'::JSONB, TRUE, 4),

  ('time_of_day', 'common', 'À quel moment de la journée le problème se présente-t-il ?',
   'Vous pouvez sélectionner plusieurs réponses.', 'multiple',
   '[{"value": "morning", "label": "Matin"}, {"value": "midday", "label": "Midi"}, {"value": "afternoon", "label": "Après-midi"}, {"value": "evening", "label": "Soir"}, {"value": "night", "label": "Nuit"}]'::JSONB, TRUE, 5),

  ('travel_mode', 'common', 'Comment vous déplaciez-vous ?',
   NULL, 'single',
   '[{"value": "walking", "label": "À pied"}, {"value": "bike", "label": "À vélo"}, {"value": "wheelchair", "label": "En fauteuil ou avec une aide à la mobilité"}, {"value": "transit", "label": "En transport en commun"}, {"value": "car", "label": "En voiture"}]'::JSONB, TRUE, 6),

  ('stress_duration', 'common', 'Combien de temps le stress a-t-il duré ?',
   NULL, 'single',
   '[{"value": "under_1_min", "label": "Moins d’une minute"}, {"value": "1_to_5_min", "label": "1 à 5 minutes"}, {"value": "over_5_min", "label": "Plus de 5 minutes"}]'::JSONB, FALSE, 7),

  ('reduced_mobility', 'common', 'Mobilité réduite',
   'À déclarer si pertinent', 'boolean',
   '[]'::JSONB, FALSE, 8),

  ('with_child', 'common', 'Avec un enfant ou une poussette',
   'Au moment du trajet', 'boolean',
   '[]'::JSONB, FALSE, 9),

  ('school_period', 'zone', 'À quel moment de la journée scolaire étiez-vous là ?',
   NULL, 'single',
   '[{"value": "arrival", "label": "À l’arrivée des élèves"}, {"value": "departure", "label": "À la sortie des élèves"}, {"value": "school_hours", "label": "Pendant les heures de classe"}, {"value": "outside_hours", "label": "En dehors des heures d’école"}]'::JSONB, TRUE, 10),

  ('crossing_guard', 'zone', 'Y avait-il un brigadier scolaire ?',
   NULL, 'single',
   '[{"value": "present", "label": "Oui"}, {"value": "absent", "label": "Non"}, {"value": "unknown", "label": "Je ne sais pas"}]'::JSONB, TRUE, 11),

  ('daycare_period', 'zone', 'À quel moment étiez-vous là ?',
   NULL, 'single',
   '[{"value": "dropoff", "label": "En déposant un enfant"}, {"value": "pickup", "label": "En venant chercher un enfant"}, {"value": "other", "label": "À un autre moment"}]'::JSONB, TRUE, 12),

  ('transit_situation', 'zone', 'Que faisiez-vous à cet endroit ?',
   NULL, 'single',
   '[{"value": "waiting", "label": "J’attendais un transport"}, {"value": "transfer", "label": "J’étais en correspondance"}, {"value": "getting_off", "label": "Je descendais du transport"}, {"value": "passing", "label": "Je passais à côté"}]'::JSONB, TRUE, 13),

  ('bike_lane_type', 'zone', 'Sur quel type de voie étiez-vous ?',
   NULL, 'single',
   '[{"value": "separated", "label": "Piste séparée des voitures"}, {"value": "painted", "label": "Bande peinte sur la rue"}, {"value": "shared_road", "label": "Rue partagée avec les voitures"}, {"value": "multi_use", "label": "Sentier partagé avec les piétons"}, {"value": "unknown", "label": "Je ne sais pas"}]'::JSONB, TRUE, 14),

  ('street_traffic', 'zone', 'Comment était la circulation dans la rue ?',
   NULL, 'single',
   '[{"value": "low", "label": "Peu de circulation"}, {"value": "moderate", "label": "Circulation modérée"}, {"value": "heavy", "label": "Circulation dense"}]'::JSONB, TRUE, 15),

  ('health_visit_role', 'zone', 'Vous étiez sur place en tant que',
   NULL, 'single',
   '[{"value": "patient", "label": "Patient"}, {"value": "companion", "label": "Accompagnateur d’un patient"}, {"value": "staff", "label": "Employé"}, {"value": "passerby", "label": "Passant"}]'::JSONB, TRUE, 16),

  ('park_activity', 'zone', 'Que faisiez-vous dans le parc ?',
   NULL, 'single',
   '[{"value": "passing", "label": "Promenade ou passage"}, {"value": "children", "label": "Jeux avec des enfants"}, {"value": "sport", "label": "Sport ou activité physique"}, {"value": "rest", "label": "Détente"}]'::JSONB, TRUE, 17),

  ('senior_residence_role', 'zone', 'Vous étiez sur place en tant que',
   NULL, 'single',
   '[{"value": "resident", "label": "Résident"}, {"value": "visitor", "label": "Visiteur ou proche"}, {"value": "staff", "label": "Employé"}, {"value": "passerby", "label": "Passant"}]'::JSONB, TRUE, 18),

  ('crossing_issue', 'category', 'Quel est le problème avec la traversée ?',
   'Vous pouvez sélectionner plusieurs réponses.', 'multiple',
   '[{"value": "no_crosswalk", "label": "Pas de passage piéton"}, {"value": "faded_marking", "label": "Marquage effacé"}, {"value": "no_signal", "label": "Pas de feu ni d’arrêt obligatoire"}, {"value": "poor_visibility", "label": "Mauvaise visibilité"}, {"value": "drivers_not_yielding", "label": "Les véhicules ne cèdent pas le passage"}, {"value": "too_long", "label": "Traversée trop longue"}]'::JSONB, TRUE, 19),

  ('crossing_time_issue', 'category', 'Quel est le problème avec le feu piéton ?',
   NULL, 'single',
   '[{"value": "too_short", "label": "Le feu est trop court pour traverser"}, {"value": "long_wait", "label": "L’attente avant le feu est trop longue"}, {"value": "no_countdown", "label": "Pas de décompte"}, {"value": "button_broken", "label": "Bouton absent ou brisé"}]'::JSONB, TRUE, 20),

  ('intersection_conflict', 'category', 'Qu’est-ce qui rend l’intersection dangereuse ?',
   'Vous pouvez sélectionner plusieurs réponses.', 'multiple',
   '[{"value": "turning_vehicles", "label": "Véhicules qui tournent"}, {"value": "high_speed", "label": "Vitesse élevée"}, {"value": "cyclists", "label": "Conflit avec des cyclistes"}, {"value": "heavy_vehicles", "label": "Camions ou autobus"}, {"value": "confusing_layout", "label": "Intersection difficile à comprendre"}]'::JSONB, TRUE, 21),

  ('crossing_behavior', 'category', 'Comment avez-vous traversé ?',
   NULL, 'single',
   '[{"value": "ran", "label": "J’ai dû courir"}, {"value": "waited_middle", "label": "J’ai dû attendre au milieu de la rue"}, {"value": "detour", "label": "J’ai fait un détour"}, {"value": "crossed_stressed", "label": "J’ai traversé, mais avec stress"}, {"value": "did_not_cross", "label": "Je n’ai pas traversé"}]'::JSONB, TRUE, 22),

  ('walkway_issue', 'category', 'Quel est le problème avec le passage ?',
   'Vous pouvez sélectionner plusieurs réponses.', 'multiple',
   '[{"value": "missing", "label": "Absent"}, {"value": "cracked", "label": "Fissuré ou dénivelé"}, {"value": "blocked", "label": "Obstrué"}, {"value": "too_narrow", "label": "Trop étroit"}, {"value": "steep", "label": "Pente trop forte"}, {"value": "slippery", "label": "Glissant"}]'::JSONB, TRUE, 23),

  ('walked_on_road', 'category', 'Avez-vous dû marcher dans la rue pour passer ?',
   NULL, 'single',
   '[{"value": "yes", "label": "Oui"}, {"value": "no", "label": "Non"}, {"value": "could_not_pass", "label": "Je n’ai pas pu passer"}]'::JSONB, TRUE, 24),

  ('mobility_aid_impact', 'category', 'Est-ce possible de passer en fauteuil, avec une marchette ou une poussette ?',
   NULL, 'single',
   '[{"value": "impossible", "label": "Impossible"}, {"value": "difficult", "label": "Difficile"}, {"value": "possible", "label": "Possible"}, {"value": "unknown", "label": "Je ne sais pas"}]'::JSONB, TRUE, 25),

  ('surface_issue', 'category', 'Quel est l’état de la surface ?',
   'Vous pouvez sélectionner plusieurs réponses.', 'multiple',
   '[{"value": "pothole", "label": "Nid-de-poule"}, {"value": "cracks", "label": "Fissures"}, {"value": "uneven", "label": "Surface inégale"}, {"value": "debris", "label": "Gravier ou débris"}]'::JSONB, TRUE, 26),

  ('defect_size', 'category', 'Quelle est la taille du défaut ?',
   NULL, 'single',
   '[{"value": "small", "label": "Petit, moins de 30 cm"}, {"value": "medium", "label": "Moyen, de 30 cm à 1 m"}, {"value": "large", "label": "Grand, plus de 1 m"}]'::JSONB, TRUE, 27),

  ('drainage_issue', 'category', 'Quel est le problème de drainage ?',
   'Vous pouvez sélectionner plusieurs réponses.', 'multiple',
   '[{"value": "blocked_drain", "label": "Bouche d’égout obstruée"}, {"value": "missing_cover", "label": "Couvercle absent ou brisé"}, {"value": "flooding", "label": "Eau accumulée"}, {"value": "ice_from_water", "label": "Glace formée par l’eau"}]'::JSONB, TRUE, 28),

  ('incident', 'category', 'Ce problème a-t-il causé un incident ?',
   NULL, 'single',
   '[{"value": "fall", "label": "Une chute ou une blessure"}, {"value": "damage", "label": "Un dommage au vélo ou au véhicule"}, {"value": "near_miss", "label": "J’ai failli tomber ou avoir un accident"}, {"value": "none", "label": "Aucun incident"}]'::JSONB, TRUE, 29),

  ('lighting_issue', 'category', 'Quel est le problème d’éclairage ?',
   NULL, 'single',
   '[{"value": "none", "label": "Aucun éclairage"}, {"value": "weak", "label": "Éclairage trop faible"}, {"value": "broken", "label": "Lampadaire en panne"}, {"value": "flickering", "label": "Lumière qui clignote"}]'::JSONB, TRUE, 30),

  ('lighting_effect', 'category', 'Qu’est-ce que le manque d’éclairage vous empêchait de voir ?',
   'Vous pouvez sélectionner plusieurs réponses.', 'multiple',
   '[{"value": "ground", "label": "Le sol et les obstacles"}, {"value": "people", "label": "Les personnes autour"}, {"value": "be_seen", "label": "Les véhicules ne me voyaient pas"}]'::JSONB, TRUE, 31),

  ('winter_issue', 'category', 'Quelle est la condition hivernale ?',
   'Vous pouvez sélectionner plusieurs réponses.', 'multiple',
   '[{"value": "snow", "label": "Neige non déblayée"}, {"value": "ice", "label": "Glace ou verglas"}, {"value": "snowbank", "label": "Banc de neige qui bloque le passage"}, {"value": "slush", "label": "Gadoue ou eau gelée"}]'::JSONB, TRUE, 32),

  ('sign_issue', 'category', 'Quel est le problème avec la signalisation ?',
   'Vous pouvez sélectionner plusieurs réponses.', 'multiple',
   '[{"value": "missing", "label": "Absente"}, {"value": "hidden", "label": "Cachée par un arbre, un véhicule ou de la neige"}, {"value": "unreadable", "label": "Illisible ou effacée"}, {"value": "damaged", "label": "Endommagée"}, {"value": "confusing", "label": "Contradictoire ou difficile à comprendre"}, {"value": "misplaced", "label": "Mal placée"}]'::JSONB, TRUE, 33),

  ('traffic_issue', 'category', 'Qu’avez-vous observé ?',
   'Vous pouvez sélectionner plusieurs réponses.', 'multiple',
   '[{"value": "speeding", "label": "Vitesse excessive"}, {"value": "ignored_stops", "label": "Arrêts ou feux non respectés"}, {"value": "heavy_vehicles", "label": "Camions ou véhicules lourds"}, {"value": "dense_traffic", "label": "Circulation trop dense"}, {"value": "dangerous_maneuvers", "label": "Manœuvres dangereuses"}]'::JSONB, TRUE, 34),

  ('parking_issue', 'category', 'Quel est le problème de stationnement ?',
   'Vous pouvez sélectionner plusieurs réponses.', 'multiple',
   '[{"value": "blocks_sidewalk", "label": "Bloque le trottoir"}, {"value": "blocks_bike_lane", "label": "Bloque la piste cyclable"}, {"value": "blocks_visibility", "label": "Bloque la traverse ou la visibilité"}, {"value": "double_parking", "label": "Stationnement en double"}, {"value": "no_dropoff_space", "label": "Pas d’espace pour déposer une personne"}]'::JSONB, TRUE, 35),

  ('equipment_type', 'category', 'De quel équipement s’agit-il ?',
   NULL, 'single',
   '[{"value": "elevator", "label": "Ascenseur"}, {"value": "escalator", "label": "Escalier mécanique"}, {"value": "stairs", "label": "Escalier"}, {"value": "automatic_door", "label": "Porte automatique"}]'::JSONB, TRUE, 36),

  ('equipment_state', 'category', 'Quel est l’état de l’équipement ?',
   NULL, 'single',
   '[{"value": "missing", "label": "Absent"}, {"value": "insufficient", "label": "Insuffisant"}, {"value": "damaged", "label": "Endommagé"}, {"value": "dirty", "label": "Sale"}, {"value": "closed", "label": "Fermé ou hors service"}, {"value": "unsafe", "label": "Dangereux"}]'::JSONB, TRUE, 37),

  ('platform_issue', 'category', 'Quel est le problème pour accéder au quai ?',
   'Vous pouvez sélectionner plusieurs réponses.', 'multiple',
   '[{"value": "crowding", "label": "Trop de monde"}, {"value": "platform_gap", "label": "Espace dangereux avec le train"}, {"value": "edge_unclear", "label": "Bord du quai mal indiqué"}, {"value": "slippery", "label": "Sol glissant"}, {"value": "stairs_only", "label": "Accès seulement par escalier"}]'::JSONB, TRUE, 38),

  ('transport_access_issue', 'category', 'Quel est le problème d’accès au transport ?',
   'Vous pouvez sélectionner plusieurs réponses.', 'multiple',
   '[{"value": "too_far", "label": "Arrêt trop loin"}, {"value": "no_safe_path", "label": "Pas de chemin sécuritaire jusqu’à l’arrêt"}, {"value": "not_accessible", "label": "Arrêt non accessible"}, {"value": "infrequent", "label": "Passages trop rares"}]'::JSONB, TRUE, 39),

  ('cleanliness_issue', 'category', 'Quel est le problème de propreté ?',
   'Vous pouvez sélectionner plusieurs réponses.', 'multiple',
   '[{"value": "litter", "label": "Déchets au sol"}, {"value": "full_bin", "label": "Poubelle pleine"}, {"value": "no_bin", "label": "Poubelle absente"}, {"value": "dumping", "label": "Dépôt sauvage"}, {"value": "hazardous_waste", "label": "Déchets dangereux comme du verre ou des seringues"}]'::JSONB, TRUE, 40),

  ('noise_source', 'category', 'D’où vient le bruit ?',
   'Vous pouvez sélectionner plusieurs réponses.', 'multiple',
   '[{"value": "traffic", "label": "Circulation"}, {"value": "construction", "label": "Travaux"}, {"value": "horns", "label": "Klaxons ou sirènes"}, {"value": "other", "label": "Autre source"}]'::JSONB, TRUE, 41),

  ('noise_effect', 'category', 'Quel effet avait le bruit ?',
   NULL, 'single',
   '[{"value": "hard_to_talk", "label": "Difficile d’entendre ou de parler"}, {"value": "unpleasant", "label": "Désagréable"}, {"value": "painful", "label": "Douloureux ou insupportable"}]'::JSONB, TRUE, 42),

  ('obstacle_type', 'category', 'Quel type d’obstacle ?',
   'Vous pouvez sélectionner plusieurs réponses.', 'multiple',
   '[{"value": "construction", "label": "Travaux ou clôture de chantier"}, {"value": "object", "label": "Objet ou mobilier"}, {"value": "vehicle", "label": "Véhicule"}, {"value": "vegetation", "label": "Végétation"}, {"value": "snow", "label": "Neige"}]'::JSONB, TRUE, 43),

  ('continuity_issue', 'category', 'Quel est le problème de continuité ?',
   'Vous pouvez sélectionner plusieurs réponses.', 'multiple',
   '[{"value": "ends_abruptly", "label": "La voie s’arrête brusquement"}, {"value": "no_connection", "label": "Pas de lien avec une autre voie"}, {"value": "hard_to_follow", "label": "Trajet difficile à suivre"}, {"value": "forced_detour", "label": "Détour obligatoire"}]'::JSONB, TRUE, 44)
ON CONFLICT (code) DO UPDATE SET
  section = EXCLUDED.section,
  label = EXCLUDED.label,
  help_text = EXCLUDED.help_text,
  answer_type = EXCLUDED.answer_type,
  options = EXCLUDED.options,
  is_required = EXCLUDED.is_required,
  display_order = EXCLUDED.display_order,
  active = TRUE;

INSERT INTO report_question_targets
  (question_code, zone_code, category_code)
VALUES
  ('school_period', 'school', NULL),
  ('crossing_guard', 'school', NULL),
  ('daycare_period', 'daycare', NULL),
  ('transit_situation', 'transit_station', NULL),
  ('bike_lane_type', 'bike_path', NULL),
  ('street_traffic', 'residential_street', NULL),
  ('health_visit_role', 'health_facility', NULL),
  ('park_activity', 'park', NULL),
  ('senior_residence_role', 'senior_residence', NULL),
  ('crossing_issue', NULL, 'pedestrian_crossing'),
  ('crossing_issue', NULL, 'school_crossing'),
  ('crossing_issue', NULL, 'dangerous_intersection'),
  ('crossing_time_issue', NULL, 'crossing_time'),
  ('intersection_conflict', NULL, 'dangerous_intersection'),
  ('crossing_behavior', NULL, 'pedestrian_crossing'),
  ('crossing_behavior', NULL, 'school_crossing'),
  ('crossing_behavior', NULL, 'dangerous_intersection'),
  ('crossing_behavior', NULL, 'crossing_time'),
  ('walkway_issue', NULL, 'sidewalk_condition'),
  ('walkway_issue', NULL, 'pedestrian_access'),
  ('walkway_issue', NULL, 'path_condition'),
  ('walkway_issue', NULL, 'accessibility'),
  ('walkway_issue', NULL, 'access_ramp'),
  ('walkway_issue', NULL, 'curb_accessibility'),
  ('walked_on_road', NULL, 'sidewalk_condition'),
  ('walked_on_road', NULL, 'pedestrian_access'),
  ('walked_on_road', NULL, 'obstacle'),
  ('walked_on_road', NULL, 'illegal_parking'),
  ('walked_on_road', NULL, 'winter_conditions'),
  ('mobility_aid_impact', NULL, 'accessibility'),
  ('mobility_aid_impact', NULL, 'access_ramp'),
  ('mobility_aid_impact', NULL, 'curb_accessibility'),
  ('mobility_aid_impact', NULL, 'sidewalk_condition'),
  ('mobility_aid_impact', NULL, 'accessible_toilets'),
  ('mobility_aid_impact', NULL, 'access_equipment'),
  ('mobility_aid_impact', NULL, 'platform_access'),
  ('surface_issue', NULL, 'road_condition'),
  ('surface_issue', NULL, 'bike_path_condition'),
  ('defect_size', NULL, 'road_condition'),
  ('defect_size', NULL, 'bike_path_condition'),
  ('drainage_issue', NULL, 'drainage'),
  ('incident', NULL, 'road_condition'),
  ('incident', NULL, 'bike_path_condition'),
  ('incident', NULL, 'drainage'),
  ('incident', NULL, 'winter_conditions'),
  ('incident', NULL, 'sidewalk_condition'),
  ('incident', NULL, 'path_condition'),
  ('incident', NULL, 'obstacle'),
  ('lighting_issue', NULL, 'lighting'),
  ('lighting_effect', NULL, 'lighting'),
  ('winter_issue', NULL, 'winter_conditions'),
  ('sign_issue', NULL, 'signage'),
  ('sign_issue', NULL, 'temporary_signage'),
  ('sign_issue', NULL, 'road_markings'),
  ('sign_issue', NULL, 'stop_information'),
  ('sign_issue', NULL, 'wayfinding'),
  ('traffic_issue', NULL, 'dangerous_traffic'),
  ('parking_issue', NULL, 'illegal_parking'),
  ('parking_issue', NULL, 'dropoff_zone'),
  ('equipment_type', NULL, 'access_equipment'),
  ('equipment_state', NULL, 'waiting_area'),
  ('equipment_state', NULL, 'rest_area'),
  ('equipment_state', NULL, 'weather_shelter'),
  ('equipment_state', NULL, 'shelter_condition'),
  ('equipment_state', NULL, 'bicycle_parking'),
  ('equipment_state', NULL, 'toilets'),
  ('equipment_state', NULL, 'accessible_toilets'),
  ('equipment_state', NULL, 'baby_changing_facility'),
  ('equipment_state', NULL, 'playground_equipment'),
  ('equipment_state', NULL, 'access_equipment'),
  ('platform_issue', NULL, 'platform_access'),
  ('transport_access_issue', NULL, 'transport_access'),
  ('cleanliness_issue', NULL, 'cleanliness'),
  ('noise_source', NULL, 'environmental_noise'),
  ('noise_effect', NULL, 'environmental_noise'),
  ('obstacle_type', NULL, 'obstacle'),
  ('continuity_issue', NULL, 'route_continuity')
ON CONFLICT DO NOTHING;

-- Vue pratique pour les analyses : une ligne par choix de réponse
CREATE OR REPLACE VIEW report_answer_choices AS
SELECT
  answers.report_id,
  answers.question_code,
  questions.label AS question_label,
  choice.value AS answer_value
FROM report_answers AS answers
JOIN report_questions AS questions
  ON questions.code = answers.question_code
CROSS JOIN LATERAL (
  SELECT JSONB_ARRAY_ELEMENTS_TEXT(answers.answer) AS value
  WHERE JSONB_TYPEOF(answers.answer) = 'array'
  UNION ALL
  SELECT answers.answer #>> '{}'
  WHERE JSONB_TYPEOF(answers.answer) <> 'array'
) AS choice;

COMMIT;
