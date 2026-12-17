-- Migration 010
-- Formulaire de signalement adapté à chaque zone et à chaque catégorie,
-- réponses des citoyens et photos des signalements.
--
-- Les questions sont stockées dans la base plutôt que dans le code.
-- On peut donc ajouter, modifier ou désactiver une question
-- sans changer l'application mobile.
--
-- Cette migration crée directement le formulaire actuel (version allégée).
-- Elle remplace les anciennes migrations 010 (version 1), 011 (version 2),
-- 012 (formulaire allégé) et 015 (retrait des questions de moment).
-- Les 16 questions retirées au fil de ces versions ne sont plus créées.
-- L'ancien formulaire reste visible dans l'historique git (étiquette avant-nettoyage-migrations).
--
-- Fonctionnement du formulaire :
--   section category : questions sur le problème, posées en premier
--   section zone     : questions selon le lieu
--   section common   : ressenti (nature du stress) et situation de la personne
--   Le niveau de stress, toujours obligatoire, est géré directement par l'application.
--
-- Une question n'est posée que si elle a du sens pour le signalement :
--   sans cible dans report_question_targets, elle est posée pour tous les signalements ;
--   avec des cibles, elle est posée si l'une d'elles correspond.
--   Une cible correspond quand la zone ET la catégorie correspondent.
--   Une zone ou une catégorie vide veut dire « toutes ».
-- Règle : ne jamais réutiliser un code de question pour un autre sens.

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

-- Questions du formulaire actuel.
-- La question principale de chaque catégorie (ce qui ne va pas) est obligatoire,
-- les autres sont facultatives.
INSERT INTO report_questions
  (code, section, label, help_text, answer_type, options, is_required, display_order)
VALUES
  ('crossing_issue', 'category', 'Quel est le problème avec la traversée ?',
   'Vous pouvez sélectionner plusieurs réponses.', 'multiple',
   '[{"label": "Pas de passage piéton", "value": "no_crosswalk"}, {"label": "Marquage effacé", "value": "faded_marking"}, {"label": "Pas de feu ni d’arrêt obligatoire", "value": "no_signal"}, {"label": "Mauvaise visibilité", "value": "poor_visibility"}, {"label": "Les véhicules ne cèdent pas le passage", "value": "drivers_not_yielding"}, {"label": "Traversée trop longue", "value": "too_long"}]'::JSONB, TRUE, 10),

  ('crossing_time_issue', 'category', 'Quel est le problème avec le feu piéton ?',
   NULL, 'single',
   '[{"label": "Le feu est trop court pour traverser", "value": "too_short"}, {"label": "L’attente avant le feu est trop longue", "value": "long_wait"}, {"label": "Pas de décompte", "value": "no_countdown"}, {"label": "Bouton absent ou brisé", "value": "button_broken"}]'::JSONB, TRUE, 11),

  ('crossing_behavior', 'category', 'Comment avez-vous traversé ?',
   NULL, 'single',
   '[{"label": "J’ai dû courir", "value": "ran"}, {"label": "J’ai dû attendre au milieu de la rue", "value": "waited_middle"}, {"label": "J’ai traversé plus loin", "value": "detour"}, {"label": "J’ai traversé, mais avec stress", "value": "crossed_stressed"}, {"label": "Je n’ai pas traversé", "value": "did_not_cross"}]'::JSONB, FALSE, 12),

  ('intersection_conflict', 'category', 'Qu’est-ce qui rend l’intersection dangereuse ?',
   'Vous pouvez sélectionner plusieurs réponses.', 'multiple',
   '[{"label": "Véhicules qui tournent", "value": "turning_vehicles"}, {"label": "Vitesse élevée", "value": "high_speed"}, {"label": "Conflit entre cyclistes et piétons", "value": "cyclists"}, {"label": "Camions ou autobus", "value": "heavy_vehicles"}, {"label": "Intersection difficile à comprendre", "value": "confusing_layout"}, {"label": "Mauvaise visibilité", "value": "poor_visibility"}]'::JSONB, TRUE, 13),

  ('traffic_issue', 'category', 'Qu’avez-vous observé ?',
   'Vous pouvez sélectionner plusieurs réponses.', 'multiple',
   '[{"label": "Vitesse excessive", "value": "speeding"}, {"label": "Arrêts ou feux non respectés", "value": "ignored_stops"}, {"label": "Camions ou véhicules lourds", "value": "heavy_vehicles"}, {"label": "Circulation trop dense", "value": "dense_traffic"}, {"label": "Manœuvres dangereuses", "value": "dangerous_maneuvers"}]'::JSONB, TRUE, 14),

  ('walkway_issue', 'category', 'Quel est le problème avec le passage ?',
   'Vous pouvez sélectionner plusieurs réponses.', 'multiple',
   '[{"label": "Il n’y a pas de trottoir ou de sentier", "value": "missing"}, {"label": "Fissuré ou dénivelé", "value": "cracked"}, {"label": "Obstrué", "value": "blocked"}, {"label": "Trop étroit", "value": "too_narrow"}, {"label": "Pente trop forte", "value": "steep"}, {"label": "Glissant", "value": "slippery"}]'::JSONB, TRUE, 15),

  ('accessibility_issue', 'category', 'Qu’est-ce qui bloque ou complique le passage ?',
   'Vous pouvez sélectionner plusieurs réponses.', 'multiple',
   '[{"label": "Pas de rampe ni de bateau pavé", "value": "no_ramp"}, {"label": "Marche ou bordure trop haute", "value": "step_too_high"}, {"label": "Pente trop forte", "value": "too_steep"}, {"label": "Passage trop étroit", "value": "too_narrow"}, {"label": "Surface inégale", "value": "uneven"}, {"label": "Porte lourde ou non automatique", "value": "heavy_door"}, {"label": "Passage encombré", "value": "blocked"}]'::JSONB, TRUE, 16),

  ('mobility_aid_impact', 'category', 'Peut-on passer en fauteuil, avec une marchette ou une poussette ?',
   NULL, 'single',
   '[{"label": "Impossible", "value": "impossible"}, {"label": "Difficile", "value": "difficult"}, {"label": "Possible", "value": "possible"}, {"label": "Je ne sais pas", "value": "unknown"}]'::JSONB, FALSE, 18),

  ('surface_issue', 'category', 'Quel est l’état de la surface ?',
   'Vous pouvez sélectionner plusieurs réponses.', 'multiple',
   '[{"label": "Nid-de-poule", "value": "pothole"}, {"label": "Fissures", "value": "cracks"}, {"label": "Surface inégale", "value": "uneven"}, {"label": "Gravier ou débris", "value": "debris"}]'::JSONB, TRUE, 19),

  ('defect_size', 'category', 'Quelle est la taille du défaut ?',
   NULL, 'single',
   '[{"label": "Petit, moins de 30 cm", "value": "small"}, {"label": "Moyen, de 30 cm à 1 m", "value": "medium"}, {"label": "Grand, plus de 1 m", "value": "large"}]'::JSONB, FALSE, 20),

  ('drainage_issue', 'category', 'Quel est le problème de drainage ?',
   'Vous pouvez sélectionner plusieurs réponses.', 'multiple',
   '[{"label": "Bouche d’égout obstruée", "value": "blocked_drain"}, {"label": "Couvercle absent ou brisé", "value": "missing_cover"}, {"label": "Eau accumulée", "value": "flooding"}, {"label": "Glace formée par l’eau", "value": "ice_from_water"}]'::JSONB, TRUE, 22),

  ('winter_issue', 'category', 'Quelle est la condition hivernale ?',
   'Vous pouvez sélectionner plusieurs réponses.', 'multiple',
   '[{"label": "Neige non déblayée", "value": "snow"}, {"label": "Glace ou verglas", "value": "ice"}, {"label": "Banc de neige qui bloque le passage", "value": "snowbank"}, {"label": "Gadoue ou eau gelée", "value": "slush"}]'::JSONB, TRUE, 24),

  ('lighting_issue', 'category', 'Quel est le problème d’éclairage ?',
   NULL, 'single',
   '[{"label": "Aucun éclairage", "value": "none"}, {"label": "Éclairage trop faible", "value": "weak"}, {"label": "Lampadaire en panne", "value": "broken"}, {"label": "Lumière qui clignote", "value": "flickering"}]'::JSONB, TRUE, 25),

  ('lighting_effect', 'category', 'Qu’est-ce que le manque d’éclairage vous empêchait de voir ?',
   'Vous pouvez sélectionner plusieurs réponses.', 'multiple',
   '[{"label": "Le sol et les obstacles", "value": "ground"}, {"label": "Les personnes autour", "value": "people"}, {"label": "Les véhicules ne me voyaient pas", "value": "be_seen"}]'::JSONB, FALSE, 26),

  ('sign_issue', 'category', 'Quel est le problème avec la signalisation ?',
   'Vous pouvez sélectionner plusieurs réponses.', 'multiple',
   '[{"label": "Absente", "value": "missing"}, {"label": "Cachée par un arbre, un véhicule ou de la neige", "value": "hidden"}, {"label": "Illisible ou effacée", "value": "unreadable"}, {"label": "Endommagée", "value": "damaged"}, {"label": "Contradictoire ou difficile à comprendre", "value": "confusing"}, {"label": "Mal placée", "value": "misplaced"}]'::JSONB, TRUE, 27),

  ('stop_information_issue', 'category', 'Quelle information manque ou pose problème ?',
   'Vous pouvez sélectionner plusieurs réponses.', 'multiple',
   '[{"label": "Horaires", "value": "schedule"}, {"label": "Numéro ou direction de la ligne", "value": "line_number"}, {"label": "Plan du réseau", "value": "map"}, {"label": "Passage en temps réel", "value": "real_time"}, {"label": "Panneau illisible ou endommagé", "value": "unreadable"}]'::JSONB, TRUE, 28),

  ('wayfinding_target', 'category', 'Que cherchiez-vous ?',
   'Vous pouvez sélectionner plusieurs réponses.', 'multiple',
   '[{"label": "Une sortie", "value": "exit"}, {"label": "Une correspondance", "value": "transfer"}, {"label": "Le bon quai", "value": "platform"}, {"label": "Un ascenseur", "value": "elevator"}, {"label": "Des toilettes", "value": "toilets"}]'::JSONB, FALSE, 29),

  ('wayfinding_issue', 'category', 'Pourquoi était-ce difficile ?',
   NULL, 'single',
   '[{"label": "Pas d’indication", "value": "no_signs"}, {"label": "Indications confuses", "value": "unclear_signs"}, {"label": "Indications cachées ou trop petites", "value": "hidden_signs"}, {"label": "Indications contradictoires", "value": "contradictory"}]'::JSONB, TRUE, 30),

  ('parking_issue', 'category', 'Quel est le problème de stationnement ?',
   'Vous pouvez sélectionner plusieurs réponses.', 'multiple',
   '[{"label": "Bloque le trottoir", "value": "blocks_sidewalk"}, {"label": "Bloque la piste cyclable", "value": "blocks_bike_lane"}, {"label": "Bloque la traverse ou la visibilité", "value": "blocks_visibility"}, {"label": "Stationnement en double", "value": "double_parking"}, {"label": "Pas d’espace pour déposer une personne", "value": "no_dropoff_space"}]'::JSONB, TRUE, 31),

  ('noise_source', 'category', 'D’où vient le bruit ?',
   'Vous pouvez sélectionner plusieurs réponses.', 'multiple',
   '[{"label": "Circulation", "value": "traffic"}, {"label": "Travaux", "value": "construction"}, {"label": "Klaxons ou sirènes", "value": "horns"}, {"label": "Autre source", "value": "other"}]'::JSONB, TRUE, 32),

  ('noise_effect', 'category', 'Quel effet avait le bruit ?',
   NULL, 'single',
   '[{"label": "Difficile d’entendre ou de parler", "value": "hard_to_talk"}, {"label": "Désagréable", "value": "unpleasant"}, {"label": "Douloureux ou insupportable", "value": "painful"}]'::JSONB, FALSE, 33),

  ('obstacle_type', 'category', 'Quel type d’obstacle ?',
   'Vous pouvez sélectionner plusieurs réponses.', 'multiple',
   '[{"label": "Travaux ou clôture de chantier", "value": "construction"}, {"label": "Objet ou mobilier", "value": "object"}, {"label": "Véhicule", "value": "vehicle"}, {"label": "Végétation", "value": "vegetation"}, {"label": "Neige", "value": "snow"}]'::JSONB, TRUE, 34),

  ('continuity_issue', 'category', 'Quel est le problème de continuité ?',
   'Vous pouvez sélectionner plusieurs réponses.', 'multiple',
   '[{"label": "La voie s’arrête brusquement", "value": "ends_abruptly"}, {"label": "Pas de lien avec une autre voie", "value": "no_connection"}, {"label": "Trajet difficile à suivre", "value": "hard_to_follow"}, {"label": "Détour obligatoire", "value": "forced_detour"}]'::JSONB, TRUE, 35),

  ('cleanliness_issue', 'category', 'Quel est le problème de propreté ?',
   'Vous pouvez sélectionner plusieurs réponses.', 'multiple',
   '[{"label": "Déchets au sol", "value": "litter"}, {"label": "Poubelle pleine", "value": "full_bin"}, {"label": "Poubelle absente", "value": "no_bin"}, {"label": "Dépôt sauvage", "value": "dumping"}, {"label": "Déchets dangereux comme du verre ou des seringues", "value": "hazardous_waste"}]'::JSONB, TRUE, 36),

  ('toilet_issue', 'category', 'Quel est le problème ?',
   'Vous pouvez sélectionner plusieurs réponses.', 'multiple',
   '[{"label": "Il n’y a pas de toilettes", "value": "none"}, {"label": "Fermées ou verrouillées", "value": "closed"}, {"label": "Hors service", "value": "out_of_service"}, {"label": "Sales", "value": "dirty"}, {"label": "Pas de papier ou de savon", "value": "no_supplies"}, {"label": "Difficiles à trouver", "value": "hard_to_find"}]'::JSONB, TRUE, 37),

  ('accessible_toilet_issue', 'category', 'Qu’est-ce qui empêche l’utilisation ?',
   'Vous pouvez sélectionner plusieurs réponses.', 'multiple',
   '[{"label": "Pas de toilette adaptée", "value": "none"}, {"label": "Espace trop petit pour un fauteuil", "value": "too_small"}, {"label": "Pas de barre d’appui", "value": "no_grab_bar"}, {"label": "Porte difficile à ouvrir", "value": "heavy_door"}, {"label": "Accès seulement par escalier", "value": "stairs_only"}, {"label": "Fermée ou hors service", "value": "closed"}]'::JSONB, TRUE, 38),

  ('baby_changing_issue', 'category', 'Quel est le problème ?',
   'Vous pouvez sélectionner plusieurs réponses.', 'multiple',
   '[{"label": "Pas de table à langer", "value": "none"}, {"label": "Sale", "value": "dirty"}, {"label": "Brisée", "value": "broken"}, {"label": "Seulement dans les toilettes des femmes ou des hommes", "value": "one_side_only"}]'::JSONB, TRUE, 39),

  ('seating_issue', 'category', 'Quel est le problème ?',
   'Vous pouvez sélectionner plusieurs réponses.', 'multiple',
   '[{"label": "Aucun banc ni siège", "value": "none"}, {"label": "Pas assez de places", "value": "not_enough"}, {"label": "Endommagé", "value": "damaged"}, {"label": "Sale", "value": "dirty"}, {"label": "Exposé au soleil, à la pluie ou au vent", "value": "exposed"}]'::JSONB, TRUE, 40),

  ('weather_shelter_issue', 'category', 'Quel est le problème ?',
   'Vous pouvez sélectionner plusieurs réponses.', 'multiple',
   '[{"label": "Aucun abri", "value": "none"}, {"label": "Abri trop petit", "value": "too_small"}, {"label": "Ne protège pas du vent", "value": "wind"}, {"label": "Ne protège pas de la pluie ou de la neige", "value": "rain_snow"}]'::JSONB, TRUE, 41),

  ('shelter_damage', 'category', 'Qu’est-ce qui est endommagé ?',
   'Vous pouvez sélectionner plusieurs réponses.', 'multiple',
   '[{"label": "Vitre brisée", "value": "glass"}, {"label": "Sale ou couvert de graffitis", "value": "dirty"}, {"label": "Banc brisé", "value": "bench"}, {"label": "Éclairage en panne", "value": "light"}]'::JSONB, TRUE, 42),

  ('bike_parking_issue', 'category', 'Quel est le problème ?',
   'Vous pouvez sélectionner plusieurs réponses.', 'multiple',
   '[{"label": "Aucun support à vélo", "value": "none"}, {"label": "Pas assez de places", "value": "full"}, {"label": "Support endommagé", "value": "damaged"}, {"label": "Endroit peu sécuritaire contre le vol", "value": "unsafe"}]'::JSONB, TRUE, 43),

  ('equipment_type', 'category', 'De quel équipement s’agit-il ?',
   NULL, 'single',
   '[{"label": "Ascenseur", "value": "elevator"}, {"label": "Escalier mécanique", "value": "escalator"}, {"label": "Porte automatique", "value": "automatic_door"}]'::JSONB, FALSE, 44),

  ('equipment_issue', 'category', 'Quel est le problème ?',
   NULL, 'single',
   '[{"label": "Hors service", "value": "out_of_service"}, {"label": "Lent ou souvent en panne", "value": "slow"}, {"label": "Endommagé", "value": "damaged"}, {"label": "Il n’y en a pas", "value": "missing"}]'::JSONB, TRUE, 45),

  ('alternative_route', 'category', 'Y avait-il un autre accès sans escalier ?',
   NULL, 'single',
   '[{"label": "Oui, à proximité", "value": "yes"}, {"label": "Oui, mais loin", "value": "far"}, {"label": "Non", "value": "no"}, {"label": "Je ne sais pas", "value": "unknown"}]'::JSONB, FALSE, 46),

  ('platform_issue', 'category', 'Quel est le problème pour accéder au quai ?',
   'Vous pouvez sélectionner plusieurs réponses.', 'multiple',
   '[{"label": "Trop de monde", "value": "crowding"}, {"label": "Espace dangereux avec le train", "value": "platform_gap"}, {"label": "Bord du quai mal indiqué", "value": "edge_unclear"}, {"label": "Sol glissant", "value": "slippery"}, {"label": "Accès seulement par escalier", "value": "stairs_only"}]'::JSONB, TRUE, 47),

  ('transport_access_issue', 'category', 'Quel est le problème d’accès au transport ?',
   'Vous pouvez sélectionner plusieurs réponses.', 'multiple',
   '[{"label": "Arrêt trop loin", "value": "too_far"}, {"label": "Pas de chemin sécuritaire jusqu’à l’arrêt", "value": "no_safe_path"}, {"label": "Arrêt non accessible", "value": "not_accessible"}, {"label": "Passages trop rares", "value": "infrequent"}]'::JSONB, TRUE, 48),

  ('playground_issue', 'category', 'Quel est le problème ?',
   'Vous pouvez sélectionner plusieurs réponses.', 'multiple',
   '[{"label": "Module brisé", "value": "broken"}, {"label": "Instable", "value": "unstable"}, {"label": "Pièce coupante ou qui dépasse", "value": "sharp"}, {"label": "Sol amortissant abîmé ou absent", "value": "ground"}, {"label": "Sale", "value": "dirty"}]'::JSONB, TRUE, 49),

  ('child_age', 'category', 'Quel âge avaient les enfants concernés ?',
   NULL, 'single',
   '[{"label": "Moins de 6 ans", "value": "0_5"}, {"label": "6 à 12 ans", "value": "6_12"}, {"label": "Plusieurs âges", "value": "mixed"}, {"label": "Aucun enfant présent", "value": "none"}]'::JSONB, FALSE, 50),

  ('incident', 'category', 'Ce problème a-t-il causé un incident ?',
   NULL, 'single',
   '[{"label": "Une chute ou une blessure", "value": "fall"}, {"label": "Un dommage au vélo ou au véhicule", "value": "damage"}, {"label": "J’ai failli tomber ou avoir un accident", "value": "near_miss"}, {"label": "Aucun incident", "value": "none"}]'::JSONB, FALSE, 60),

  ('walked_on_road', 'category', 'Avez-vous dû marcher dans la rue pour passer ?',
   NULL, 'single',
   '[{"label": "Oui", "value": "yes"}, {"label": "Non", "value": "no"}, {"label": "Je n’ai pas pu passer", "value": "could_not_pass"}]'::JSONB, FALSE, 60),

  ('crossing_guard', 'zone', 'Y avait-il un brigadier scolaire ?',
   NULL, 'single',
   '[{"label": "Oui", "value": "present"}, {"label": "Non", "value": "absent"}, {"label": "Je ne sais pas", "value": "unknown"}]'::JSONB, FALSE, 52),

  ('waiting_time', 'zone', 'Combien de temps avez-vous attendu à cet endroit ?',
   NULL, 'single',
   '[{"label": "Moins de 5 minutes", "value": "under_5"}, {"label": "5 à 15 minutes", "value": "5_15"}, {"label": "Plus de 15 minutes", "value": "over_15"}]'::JSONB, FALSE, 54),

  ('bike_lane_type', 'zone', 'Sur quel type de voie étiez-vous ?',
   NULL, 'single',
   '[{"label": "Piste séparée des voitures", "value": "separated"}, {"label": "Bande peinte sur la rue", "value": "painted"}, {"label": "Rue partagée avec les voitures", "value": "shared_road"}, {"label": "Sentier partagé avec les piétons", "value": "multi_use"}, {"label": "Je ne sais pas", "value": "unknown"}]'::JSONB, FALSE, 55),

  ('stress_nature', 'common', 'Quelle était la nature du stress ?',
   'Vous pouvez sélectionner plusieurs réponses.', 'multiple',
   '[{"label": "Danger ou insécurité", "value": "danger"}, {"label": "Confusion ou orientation", "value": "confusion"}, {"label": "Problème d’accessibilité", "value": "accessibility"}, {"label": "Inconfort physique", "value": "discomfort"}]'::JSONB, FALSE, 1),

  ('reduced_mobility', 'common', 'Mobilité réduite',
   'À déclarer si pertinent', 'boolean',
   '[]'::JSONB, FALSE, 8),

  ('with_child', 'common', 'Avec un enfant ou une poussette',
   'Au moment du problème', 'boolean',
   '[]'::JSONB, FALSE, 9);

-- Zones et catégories où chaque question est posée
INSERT INTO report_question_targets
  (question_code, zone_code, category_code)
VALUES
  ('accessibility_issue', NULL, 'access_ramp'),
  ('accessibility_issue', NULL, 'accessibility'),
  ('accessibility_issue', NULL, 'curb_accessibility'),
  ('accessible_toilet_issue', NULL, 'accessible_toilets'),
  ('alternative_route', NULL, 'access_equipment'),
  ('baby_changing_issue', NULL, 'baby_changing_facility'),
  ('bike_lane_type', 'bike_path', NULL),
  ('bike_parking_issue', NULL, 'bicycle_parking'),
  ('child_age', NULL, 'playground_equipment'),
  ('cleanliness_issue', NULL, 'cleanliness'),
  ('continuity_issue', NULL, 'route_continuity'),
  ('crossing_behavior', NULL, 'crossing_time'),
  ('crossing_behavior', NULL, 'pedestrian_crossing'),
  ('crossing_behavior', NULL, 'school_crossing'),
  ('crossing_guard', 'school', 'crossing_time'),
  ('crossing_guard', 'school', 'pedestrian_crossing'),
  ('crossing_guard', 'school', 'school_crossing'),
  ('crossing_issue', NULL, 'pedestrian_crossing'),
  ('crossing_issue', NULL, 'school_crossing'),
  ('crossing_time_issue', NULL, 'crossing_time'),
  ('defect_size', NULL, 'bike_path_condition'),
  ('defect_size', NULL, 'road_condition'),
  ('drainage_issue', NULL, 'drainage'),
  ('equipment_issue', NULL, 'access_equipment'),
  ('equipment_type', NULL, 'access_equipment'),
  ('incident', NULL, 'bike_path_condition'),
  ('incident', NULL, 'road_condition'),
  ('incident', NULL, 'winter_conditions'),
  ('intersection_conflict', NULL, 'dangerous_intersection'),
  ('lighting_effect', NULL, 'lighting'),
  ('lighting_issue', NULL, 'lighting'),
  ('mobility_aid_impact', NULL, 'access_ramp'),
  ('mobility_aid_impact', NULL, 'accessibility'),
  ('mobility_aid_impact', NULL, 'curb_accessibility'),
  ('mobility_aid_impact', NULL, 'sidewalk_condition'),
  ('noise_effect', NULL, 'environmental_noise'),
  ('noise_source', NULL, 'environmental_noise'),
  ('obstacle_type', NULL, 'obstacle'),
  ('parking_issue', NULL, 'dropoff_zone'),
  ('parking_issue', NULL, 'illegal_parking'),
  ('platform_issue', NULL, 'platform_access'),
  ('playground_issue', NULL, 'playground_equipment'),
  ('seating_issue', NULL, 'rest_area'),
  ('seating_issue', NULL, 'waiting_area'),
  ('shelter_damage', NULL, 'shelter_condition'),
  ('sign_issue', NULL, 'road_markings'),
  ('sign_issue', NULL, 'signage'),
  ('sign_issue', NULL, 'temporary_signage'),
  ('stop_information_issue', NULL, 'stop_information'),
  ('surface_issue', NULL, 'bike_path_condition'),
  ('surface_issue', NULL, 'road_condition'),
  ('toilet_issue', NULL, 'toilets'),
  ('traffic_issue', NULL, 'dangerous_traffic'),
  ('transport_access_issue', NULL, 'transport_access'),
  ('waiting_time', 'transit_station', 'shelter_condition'),
  ('waiting_time', 'transit_station', 'stop_information'),
  ('waiting_time', 'transit_station', 'waiting_area'),
  ('waiting_time', 'transit_station', 'weather_shelter'),
  ('walked_on_road', NULL, 'obstacle'),
  ('walked_on_road', NULL, 'pedestrian_access'),
  ('walked_on_road', NULL, 'sidewalk_condition'),
  ('walkway_issue', NULL, 'path_condition'),
  ('walkway_issue', NULL, 'pedestrian_access'),
  ('walkway_issue', NULL, 'sidewalk_condition'),
  ('wayfinding_issue', NULL, 'wayfinding'),
  ('wayfinding_target', NULL, 'wayfinding'),
  ('weather_shelter_issue', NULL, 'weather_shelter'),
  ('winter_issue', NULL, 'winter_conditions');

COMMIT;
