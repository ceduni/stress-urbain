-- Migration 011
-- Formulaire de signalement, version 2.
--
-- Une question n'est posée que si elle a du sens pour la catégorie signalée.
--   Sans cible dans report_question_targets, la question est posée pour tous les signalements.
--   Avec des cibles, elle est posée si l'une d'elles correspond.
--   Une cible correspond quand la zone ET la catégorie correspondent.
--   Une zone ou une catégorie vide veut dire « toutes ».
--
-- Les questions de la version 1 qui ne servent plus sont désactivées, pas supprimées,
-- pour garder le sens des réponses déjà enregistrées.
-- Règle : ne jamais réutiliser un code de question pour un autre sens.

BEGIN;

UPDATE report_questions
SET active = FALSE
WHERE code NOT IN ('stress_nature', 'impact', 'safety_feeling', 'visit_frequency', 'problem_persistence', 'time_of_day', 'travel_mode', 'reduced_mobility', 'with_child', 'crossing_issue', 'crossing_time_issue', 'crossing_behavior', 'intersection_conflict', 'traffic_issue', 'walkway_issue', 'accessibility_issue', 'walked_on_road', 'mobility_aid_impact', 'surface_issue', 'defect_size', 'incident', 'drainage_issue', 'drainage_timing', 'winter_issue', 'lighting_issue', 'lighting_effect', 'sign_issue', 'stop_information_issue', 'wayfinding_target', 'wayfinding_issue', 'parking_issue', 'noise_source', 'noise_effect', 'obstacle_type', 'continuity_issue', 'cleanliness_issue', 'toilet_issue', 'accessible_toilet_issue', 'baby_changing_issue', 'seating_issue', 'weather_shelter_issue', 'shelter_damage', 'bike_parking_issue', 'equipment_type', 'equipment_issue', 'alternative_route', 'platform_issue', 'transport_access_issue', 'playground_issue', 'child_age', 'school_period', 'crossing_guard', 'daycare_period', 'waiting_time', 'bike_lane_type');

INSERT INTO report_questions
  (code, section, label, help_text, answer_type, options, is_required, display_order)
VALUES
  ('stress_nature', 'common', 'Quelle était la nature du stress ?',
   'Vous pouvez sélectionner plusieurs réponses.', 'multiple',
   '[{"value": "danger", "label": "Danger ou insécurité"}, {"value": "confusion", "label": "Confusion ou orientation"}, {"value": "accessibility", "label": "Problème d’accessibilité"}, {"value": "discomfort", "label": "Inconfort physique"}]'::JSONB, TRUE, 1),

  ('impact', 'common', 'Quel effet ce problème a-t-il eu sur vous ?',
   NULL, 'single',
   '[{"value": "gave_up", "label": "J’ai dû renoncer ou faire demi-tour"}, {"value": "detour", "label": "J’ai dû faire un détour ou un effort supplémentaire"}, {"value": "slowed", "label": "J’ai été ralenti ou gêné"}, {"value": "minor", "label": "J’ai pu continuer, avec un léger inconfort"}]'::JSONB, TRUE, 2),

  ('safety_feeling', 'common', 'À quel point vous sentiez-vous en sécurité ?',
   NULL, 'single',
   '[{"value": "not_safe", "label": "Pas du tout en sécurité"}, {"value": "little_safe", "label": "Peu en sécurité"}, {"value": "fairly_safe", "label": "Moyennement en sécurité"}, {"value": "safe", "label": "En sécurité"}]'::JSONB, TRUE, 3),

  ('visit_frequency', 'common', 'À quelle fréquence passez-vous par cet endroit ou l’utilisez-vous ?',
   NULL, 'single',
   '[{"value": "rarely", "label": "Rarement"}, {"value": "weekly", "label": "Une fois par semaine"}, {"value": "several_weekly", "label": "Plusieurs fois par semaine"}, {"value": "daily", "label": "Chaque jour"}]'::JSONB, TRUE, 4),

  ('problem_persistence', 'common', 'Depuis quand ce problème est-il là ?',
   'Selon ce que vous avez remarqué.', 'single',
   '[{"value": "first_time", "label": "Je le remarque pour la première fois"}, {"value": "few_days", "label": "Depuis quelques jours"}, {"value": "few_weeks", "label": "Depuis quelques semaines"}, {"value": "months", "label": "Depuis plusieurs mois ou plus"}, {"value": "unknown", "label": "Je ne sais pas"}]'::JSONB, TRUE, 5),

  ('time_of_day', 'common', 'À quel moment le problème est-il le plus présent ?',
   'Vous pouvez sélectionner plusieurs réponses.', 'multiple',
   '[{"value": "morning", "label": "Matin"}, {"value": "midday", "label": "Midi"}, {"value": "afternoon", "label": "Après-midi"}, {"value": "evening", "label": "Soir"}, {"value": "night", "label": "Nuit"}, {"value": "all_day", "label": "Toute la journée"}]'::JSONB, TRUE, 6),

  ('travel_mode', 'common', 'Comment vous déplaciez-vous ?',
   NULL, 'single',
   '[{"value": "walking", "label": "À pied"}, {"value": "bike", "label": "À vélo"}, {"value": "wheelchair", "label": "En fauteuil ou avec une aide à la mobilité"}, {"value": "car", "label": "En voiture"}]'::JSONB, TRUE, 7),

  ('reduced_mobility', 'common', 'Mobilité réduite',
   'À déclarer si pertinent', 'boolean',
   '[]'::JSONB, FALSE, 8),

  ('with_child', 'common', 'Avec un enfant ou une poussette',
   'Au moment du problème', 'boolean',
   '[]'::JSONB, FALSE, 9),

  ('crossing_issue', 'category', 'Quel est le problème avec la traversée ?',
   'Vous pouvez sélectionner plusieurs réponses.', 'multiple',
   '[{"value": "no_crosswalk", "label": "Pas de passage piéton"}, {"value": "faded_marking", "label": "Marquage effacé"}, {"value": "no_signal", "label": "Pas de feu ni d’arrêt obligatoire"}, {"value": "poor_visibility", "label": "Mauvaise visibilité"}, {"value": "drivers_not_yielding", "label": "Les véhicules ne cèdent pas le passage"}, {"value": "too_long", "label": "Traversée trop longue"}]'::JSONB, TRUE, 10),

  ('crossing_time_issue', 'category', 'Quel est le problème avec le feu piéton ?',
   NULL, 'single',
   '[{"value": "too_short", "label": "Le feu est trop court pour traverser"}, {"value": "long_wait", "label": "L’attente avant le feu est trop longue"}, {"value": "no_countdown", "label": "Pas de décompte"}, {"value": "button_broken", "label": "Bouton absent ou brisé"}]'::JSONB, TRUE, 11),

  ('crossing_behavior', 'category', 'Comment avez-vous traversé ?',
   NULL, 'single',
   '[{"value": "ran", "label": "J’ai dû courir"}, {"value": "waited_middle", "label": "J’ai dû attendre au milieu de la rue"}, {"value": "detour", "label": "J’ai traversé plus loin"}, {"value": "crossed_stressed", "label": "J’ai traversé, mais avec stress"}, {"value": "did_not_cross", "label": "Je n’ai pas traversé"}]'::JSONB, TRUE, 12),

  ('intersection_conflict', 'category', 'Qu’est-ce qui rend l’intersection dangereuse ?',
   'Vous pouvez sélectionner plusieurs réponses.', 'multiple',
   '[{"value": "turning_vehicles", "label": "Véhicules qui tournent"}, {"value": "high_speed", "label": "Vitesse élevée"}, {"value": "cyclists", "label": "Conflit entre cyclistes et piétons"}, {"value": "heavy_vehicles", "label": "Camions ou autobus"}, {"value": "confusing_layout", "label": "Intersection difficile à comprendre"}, {"value": "poor_visibility", "label": "Mauvaise visibilité"}]'::JSONB, TRUE, 13),

  ('traffic_issue', 'category', 'Qu’avez-vous observé ?',
   'Vous pouvez sélectionner plusieurs réponses.', 'multiple',
   '[{"value": "speeding", "label": "Vitesse excessive"}, {"value": "ignored_stops", "label": "Arrêts ou feux non respectés"}, {"value": "heavy_vehicles", "label": "Camions ou véhicules lourds"}, {"value": "dense_traffic", "label": "Circulation trop dense"}, {"value": "dangerous_maneuvers", "label": "Manœuvres dangereuses"}]'::JSONB, TRUE, 14),

  ('walkway_issue', 'category', 'Quel est le problème avec le passage ?',
   'Vous pouvez sélectionner plusieurs réponses.', 'multiple',
   '[{"value": "missing", "label": "Il n’y a pas de trottoir ou de sentier"}, {"value": "cracked", "label": "Fissuré ou dénivelé"}, {"value": "blocked", "label": "Obstrué"}, {"value": "too_narrow", "label": "Trop étroit"}, {"value": "steep", "label": "Pente trop forte"}, {"value": "slippery", "label": "Glissant"}]'::JSONB, TRUE, 15),

  ('accessibility_issue', 'category', 'Qu’est-ce qui bloque ou complique le passage ?',
   'Vous pouvez sélectionner plusieurs réponses.', 'multiple',
   '[{"value": "no_ramp", "label": "Pas de rampe ni de bateau pavé"}, {"value": "step_too_high", "label": "Marche ou bordure trop haute"}, {"value": "too_steep", "label": "Pente trop forte"}, {"value": "too_narrow", "label": "Passage trop étroit"}, {"value": "uneven", "label": "Surface inégale"}, {"value": "heavy_door", "label": "Porte lourde ou non automatique"}, {"value": "blocked", "label": "Passage encombré"}]'::JSONB, TRUE, 16),

  ('walked_on_road', 'category', 'Avez-vous dû marcher dans la rue pour passer ?',
   NULL, 'single',
   '[{"value": "yes", "label": "Oui"}, {"value": "no", "label": "Non"}, {"value": "could_not_pass", "label": "Je n’ai pas pu passer"}]'::JSONB, TRUE, 17),

  ('mobility_aid_impact', 'category', 'Peut-on passer en fauteuil, avec une marchette ou une poussette ?',
   NULL, 'single',
   '[{"value": "impossible", "label": "Impossible"}, {"value": "difficult", "label": "Difficile"}, {"value": "possible", "label": "Possible"}, {"value": "unknown", "label": "Je ne sais pas"}]'::JSONB, TRUE, 18),

  ('surface_issue', 'category', 'Quel est l’état de la surface ?',
   'Vous pouvez sélectionner plusieurs réponses.', 'multiple',
   '[{"value": "pothole", "label": "Nid-de-poule"}, {"value": "cracks", "label": "Fissures"}, {"value": "uneven", "label": "Surface inégale"}, {"value": "debris", "label": "Gravier ou débris"}]'::JSONB, TRUE, 19),

  ('defect_size', 'category', 'Quelle est la taille du défaut ?',
   NULL, 'single',
   '[{"value": "small", "label": "Petit, moins de 30 cm"}, {"value": "medium", "label": "Moyen, de 30 cm à 1 m"}, {"value": "large", "label": "Grand, plus de 1 m"}]'::JSONB, TRUE, 20),

  ('incident', 'category', 'Ce problème a-t-il causé un incident ?',
   NULL, 'single',
   '[{"value": "fall", "label": "Une chute ou une blessure"}, {"value": "damage", "label": "Un dommage au vélo ou au véhicule"}, {"value": "near_miss", "label": "J’ai failli tomber ou avoir un accident"}, {"value": "none", "label": "Aucun incident"}]'::JSONB, TRUE, 21),

  ('drainage_issue', 'category', 'Quel est le problème de drainage ?',
   'Vous pouvez sélectionner plusieurs réponses.', 'multiple',
   '[{"value": "blocked_drain", "label": "Bouche d’égout obstruée"}, {"value": "missing_cover", "label": "Couvercle absent ou brisé"}, {"value": "flooding", "label": "Eau accumulée"}, {"value": "ice_from_water", "label": "Glace formée par l’eau"}]'::JSONB, TRUE, 22),

  ('drainage_timing', 'category', 'Quand le problème apparaît-il ?',
   NULL, 'single',
   '[{"value": "after_rain", "label": "Après la pluie"}, {"value": "snowmelt", "label": "À la fonte des neiges"}, {"value": "always", "label": "Tout le temps"}]'::JSONB, TRUE, 23),

  ('winter_issue', 'category', 'Quelle est la condition hivernale ?',
   'Vous pouvez sélectionner plusieurs réponses.', 'multiple',
   '[{"value": "snow", "label": "Neige non déblayée"}, {"value": "ice", "label": "Glace ou verglas"}, {"value": "snowbank", "label": "Banc de neige qui bloque le passage"}, {"value": "slush", "label": "Gadoue ou eau gelée"}]'::JSONB, TRUE, 24),

  ('lighting_issue', 'category', 'Quel est le problème d’éclairage ?',
   NULL, 'single',
   '[{"value": "none", "label": "Aucun éclairage"}, {"value": "weak", "label": "Éclairage trop faible"}, {"value": "broken", "label": "Lampadaire en panne"}, {"value": "flickering", "label": "Lumière qui clignote"}]'::JSONB, TRUE, 25),

  ('lighting_effect', 'category', 'Qu’est-ce que le manque d’éclairage vous empêchait de voir ?',
   'Vous pouvez sélectionner plusieurs réponses.', 'multiple',
   '[{"value": "ground", "label": "Le sol et les obstacles"}, {"value": "people", "label": "Les personnes autour"}, {"value": "be_seen", "label": "Les véhicules ne me voyaient pas"}]'::JSONB, TRUE, 26),

  ('sign_issue', 'category', 'Quel est le problème avec la signalisation ?',
   'Vous pouvez sélectionner plusieurs réponses.', 'multiple',
   '[{"value": "missing", "label": "Absente"}, {"value": "hidden", "label": "Cachée par un arbre, un véhicule ou de la neige"}, {"value": "unreadable", "label": "Illisible ou effacée"}, {"value": "damaged", "label": "Endommagée"}, {"value": "confusing", "label": "Contradictoire ou difficile à comprendre"}, {"value": "misplaced", "label": "Mal placée"}]'::JSONB, TRUE, 27),

  ('stop_information_issue', 'category', 'Quelle information manque ou pose problème ?',
   'Vous pouvez sélectionner plusieurs réponses.', 'multiple',
   '[{"value": "schedule", "label": "Horaires"}, {"value": "line_number", "label": "Numéro ou direction de la ligne"}, {"value": "map", "label": "Plan du réseau"}, {"value": "real_time", "label": "Passage en temps réel"}, {"value": "unreadable", "label": "Panneau illisible ou endommagé"}]'::JSONB, TRUE, 28),

  ('wayfinding_target', 'category', 'Que cherchiez-vous ?',
   'Vous pouvez sélectionner plusieurs réponses.', 'multiple',
   '[{"value": "exit", "label": "Une sortie"}, {"value": "transfer", "label": "Une correspondance"}, {"value": "platform", "label": "Le bon quai"}, {"value": "elevator", "label": "Un ascenseur"}, {"value": "toilets", "label": "Des toilettes"}]'::JSONB, TRUE, 29),

  ('wayfinding_issue', 'category', 'Pourquoi était-ce difficile ?',
   NULL, 'single',
   '[{"value": "no_signs", "label": "Pas d’indication"}, {"value": "unclear_signs", "label": "Indications confuses"}, {"value": "hidden_signs", "label": "Indications cachées ou trop petites"}, {"value": "contradictory", "label": "Indications contradictoires"}]'::JSONB, TRUE, 30),

  ('parking_issue', 'category', 'Quel est le problème de stationnement ?',
   'Vous pouvez sélectionner plusieurs réponses.', 'multiple',
   '[{"value": "blocks_sidewalk", "label": "Bloque le trottoir"}, {"value": "blocks_bike_lane", "label": "Bloque la piste cyclable"}, {"value": "blocks_visibility", "label": "Bloque la traverse ou la visibilité"}, {"value": "double_parking", "label": "Stationnement en double"}, {"value": "no_dropoff_space", "label": "Pas d’espace pour déposer une personne"}]'::JSONB, TRUE, 31),

  ('noise_source', 'category', 'D’où vient le bruit ?',
   'Vous pouvez sélectionner plusieurs réponses.', 'multiple',
   '[{"value": "traffic", "label": "Circulation"}, {"value": "construction", "label": "Travaux"}, {"value": "horns", "label": "Klaxons ou sirènes"}, {"value": "other", "label": "Autre source"}]'::JSONB, TRUE, 32),

  ('noise_effect', 'category', 'Quel effet avait le bruit ?',
   NULL, 'single',
   '[{"value": "hard_to_talk", "label": "Difficile d’entendre ou de parler"}, {"value": "unpleasant", "label": "Désagréable"}, {"value": "painful", "label": "Douloureux ou insupportable"}]'::JSONB, TRUE, 33),

  ('obstacle_type', 'category', 'Quel type d’obstacle ?',
   'Vous pouvez sélectionner plusieurs réponses.', 'multiple',
   '[{"value": "construction", "label": "Travaux ou clôture de chantier"}, {"value": "object", "label": "Objet ou mobilier"}, {"value": "vehicle", "label": "Véhicule"}, {"value": "vegetation", "label": "Végétation"}, {"value": "snow", "label": "Neige"}]'::JSONB, TRUE, 34),

  ('continuity_issue', 'category', 'Quel est le problème de continuité ?',
   'Vous pouvez sélectionner plusieurs réponses.', 'multiple',
   '[{"value": "ends_abruptly", "label": "La voie s’arrête brusquement"}, {"value": "no_connection", "label": "Pas de lien avec une autre voie"}, {"value": "hard_to_follow", "label": "Trajet difficile à suivre"}, {"value": "forced_detour", "label": "Détour obligatoire"}]'::JSONB, TRUE, 35),

  ('cleanliness_issue', 'category', 'Quel est le problème de propreté ?',
   'Vous pouvez sélectionner plusieurs réponses.', 'multiple',
   '[{"value": "litter", "label": "Déchets au sol"}, {"value": "full_bin", "label": "Poubelle pleine"}, {"value": "no_bin", "label": "Poubelle absente"}, {"value": "dumping", "label": "Dépôt sauvage"}, {"value": "hazardous_waste", "label": "Déchets dangereux comme du verre ou des seringues"}]'::JSONB, TRUE, 36),

  ('toilet_issue', 'category', 'Quel est le problème ?',
   'Vous pouvez sélectionner plusieurs réponses.', 'multiple',
   '[{"value": "none", "label": "Il n’y a pas de toilettes"}, {"value": "closed", "label": "Fermées ou verrouillées"}, {"value": "out_of_service", "label": "Hors service"}, {"value": "dirty", "label": "Sales"}, {"value": "no_supplies", "label": "Pas de papier ou de savon"}, {"value": "hard_to_find", "label": "Difficiles à trouver"}]'::JSONB, TRUE, 37),

  ('accessible_toilet_issue', 'category', 'Qu’est-ce qui empêche l’utilisation ?',
   'Vous pouvez sélectionner plusieurs réponses.', 'multiple',
   '[{"value": "none", "label": "Pas de toilette adaptée"}, {"value": "too_small", "label": "Espace trop petit pour un fauteuil"}, {"value": "no_grab_bar", "label": "Pas de barre d’appui"}, {"value": "heavy_door", "label": "Porte difficile à ouvrir"}, {"value": "stairs_only", "label": "Accès seulement par escalier"}, {"value": "closed", "label": "Fermée ou hors service"}]'::JSONB, TRUE, 38),

  ('baby_changing_issue', 'category', 'Quel est le problème ?',
   'Vous pouvez sélectionner plusieurs réponses.', 'multiple',
   '[{"value": "none", "label": "Pas de table à langer"}, {"value": "dirty", "label": "Sale"}, {"value": "broken", "label": "Brisée"}, {"value": "one_side_only", "label": "Seulement dans les toilettes des femmes ou des hommes"}]'::JSONB, TRUE, 39),

  ('seating_issue', 'category', 'Quel est le problème ?',
   'Vous pouvez sélectionner plusieurs réponses.', 'multiple',
   '[{"value": "none", "label": "Aucun banc ni siège"}, {"value": "not_enough", "label": "Pas assez de places"}, {"value": "damaged", "label": "Endommagé"}, {"value": "dirty", "label": "Sale"}, {"value": "exposed", "label": "Exposé au soleil, à la pluie ou au vent"}]'::JSONB, TRUE, 40),

  ('weather_shelter_issue', 'category', 'Quel est le problème ?',
   'Vous pouvez sélectionner plusieurs réponses.', 'multiple',
   '[{"value": "none", "label": "Aucun abri"}, {"value": "too_small", "label": "Abri trop petit"}, {"value": "wind", "label": "Ne protège pas du vent"}, {"value": "rain_snow", "label": "Ne protège pas de la pluie ou de la neige"}]'::JSONB, TRUE, 41),

  ('shelter_damage', 'category', 'Qu’est-ce qui est endommagé ?',
   'Vous pouvez sélectionner plusieurs réponses.', 'multiple',
   '[{"value": "glass", "label": "Vitre brisée"}, {"value": "dirty", "label": "Sale ou couvert de graffitis"}, {"value": "bench", "label": "Banc brisé"}, {"value": "light", "label": "Éclairage en panne"}]'::JSONB, TRUE, 42),

  ('bike_parking_issue', 'category', 'Quel est le problème ?',
   'Vous pouvez sélectionner plusieurs réponses.', 'multiple',
   '[{"value": "none", "label": "Aucun support à vélo"}, {"value": "full", "label": "Pas assez de places"}, {"value": "damaged", "label": "Support endommagé"}, {"value": "unsafe", "label": "Endroit peu sécuritaire contre le vol"}]'::JSONB, TRUE, 43),

  ('equipment_type', 'category', 'De quel équipement s’agit-il ?',
   NULL, 'single',
   '[{"value": "elevator", "label": "Ascenseur"}, {"value": "escalator", "label": "Escalier mécanique"}, {"value": "automatic_door", "label": "Porte automatique"}]'::JSONB, TRUE, 44),

  ('equipment_issue', 'category', 'Quel est le problème ?',
   NULL, 'single',
   '[{"value": "out_of_service", "label": "Hors service"}, {"value": "slow", "label": "Lent ou souvent en panne"}, {"value": "damaged", "label": "Endommagé"}, {"value": "missing", "label": "Il n’y en a pas"}]'::JSONB, TRUE, 45),

  ('alternative_route', 'category', 'Y avait-il un autre accès sans escalier ?',
   NULL, 'single',
   '[{"value": "yes", "label": "Oui, à proximité"}, {"value": "far", "label": "Oui, mais loin"}, {"value": "no", "label": "Non"}, {"value": "unknown", "label": "Je ne sais pas"}]'::JSONB, TRUE, 46),

  ('platform_issue', 'category', 'Quel est le problème pour accéder au quai ?',
   'Vous pouvez sélectionner plusieurs réponses.', 'multiple',
   '[{"value": "crowding", "label": "Trop de monde"}, {"value": "platform_gap", "label": "Espace dangereux avec le train"}, {"value": "edge_unclear", "label": "Bord du quai mal indiqué"}, {"value": "slippery", "label": "Sol glissant"}, {"value": "stairs_only", "label": "Accès seulement par escalier"}]'::JSONB, TRUE, 47),

  ('transport_access_issue', 'category', 'Quel est le problème d’accès au transport ?',
   'Vous pouvez sélectionner plusieurs réponses.', 'multiple',
   '[{"value": "too_far", "label": "Arrêt trop loin"}, {"value": "no_safe_path", "label": "Pas de chemin sécuritaire jusqu’à l’arrêt"}, {"value": "not_accessible", "label": "Arrêt non accessible"}, {"value": "infrequent", "label": "Passages trop rares"}]'::JSONB, TRUE, 48),

  ('playground_issue', 'category', 'Quel est le problème ?',
   'Vous pouvez sélectionner plusieurs réponses.', 'multiple',
   '[{"value": "broken", "label": "Module brisé"}, {"value": "unstable", "label": "Instable"}, {"value": "sharp", "label": "Pièce coupante ou qui dépasse"}, {"value": "ground", "label": "Sol amortissant abîmé ou absent"}, {"value": "dirty", "label": "Sale"}]'::JSONB, TRUE, 49),

  ('child_age', 'category', 'Quel âge avaient les enfants concernés ?',
   NULL, 'single',
   '[{"value": "0_5", "label": "Moins de 6 ans"}, {"value": "6_12", "label": "6 à 12 ans"}, {"value": "mixed", "label": "Plusieurs âges"}, {"value": "none", "label": "Aucun enfant présent"}]'::JSONB, TRUE, 50),

  ('school_period', 'zone', 'À quel moment de la journée scolaire étiez-vous là ?',
   NULL, 'single',
   '[{"value": "arrival", "label": "À l’arrivée des élèves"}, {"value": "departure", "label": "À la sortie des élèves"}, {"value": "school_hours", "label": "Pendant les heures de classe"}, {"value": "outside_hours", "label": "En dehors des heures d’école"}]'::JSONB, TRUE, 51),

  ('crossing_guard', 'zone', 'Y avait-il un brigadier scolaire ?',
   NULL, 'single',
   '[{"value": "present", "label": "Oui"}, {"value": "absent", "label": "Non"}, {"value": "unknown", "label": "Je ne sais pas"}]'::JSONB, TRUE, 52),

  ('daycare_period', 'zone', 'À quel moment étiez-vous là ?',
   NULL, 'single',
   '[{"value": "dropoff", "label": "En déposant un enfant"}, {"value": "pickup", "label": "En venant chercher un enfant"}, {"value": "other", "label": "À un autre moment"}]'::JSONB, TRUE, 53),

  ('waiting_time', 'zone', 'Combien de temps avez-vous attendu à cet endroit ?',
   NULL, 'single',
   '[{"value": "under_5", "label": "Moins de 5 minutes"}, {"value": "5_15", "label": "5 à 15 minutes"}, {"value": "over_15", "label": "Plus de 15 minutes"}]'::JSONB, TRUE, 54),

  ('bike_lane_type', 'zone', 'Sur quel type de voie étiez-vous ?',
   NULL, 'single',
   '[{"value": "separated", "label": "Piste séparée des voitures"}, {"value": "painted", "label": "Bande peinte sur la rue"}, {"value": "shared_road", "label": "Rue partagée avec les voitures"}, {"value": "multi_use", "label": "Sentier partagé avec les piétons"}, {"value": "unknown", "label": "Je ne sais pas"}]'::JSONB, TRUE, 55)
ON CONFLICT (code) DO UPDATE SET
  section = EXCLUDED.section,
  label = EXCLUDED.label,
  help_text = EXCLUDED.help_text,
  answer_type = EXCLUDED.answer_type,
  options = EXCLUDED.options,
  is_required = EXCLUDED.is_required,
  display_order = EXCLUDED.display_order,
  active = TRUE;

-- Les cibles sont entièrement redéfinies
DELETE FROM report_question_targets;

INSERT INTO report_question_targets
  (question_code, zone_code, category_code)
VALUES
  ('safety_feeling', NULL, 'pedestrian_crossing'),
  ('safety_feeling', NULL, 'school_crossing'),
  ('safety_feeling', NULL, 'crossing_time'),
  ('safety_feeling', NULL, 'dangerous_intersection'),
  ('safety_feeling', NULL, 'dangerous_traffic'),
  ('safety_feeling', NULL, 'lighting'),
  ('safety_feeling', NULL, 'winter_conditions'),
  ('safety_feeling', NULL, 'road_condition'),
  ('safety_feeling', NULL, 'bike_path_condition'),
  ('safety_feeling', NULL, 'obstacle'),
  ('safety_feeling', NULL, 'platform_access'),
  ('safety_feeling', NULL, 'illegal_parking'),
  ('safety_feeling', NULL, 'dropoff_zone'),
  ('safety_feeling', NULL, 'sidewalk_condition'),
  ('safety_feeling', NULL, 'route_continuity'),
  ('safety_feeling', NULL, 'pedestrian_access'),
  ('problem_persistence', NULL, 'road_condition'),
  ('problem_persistence', NULL, 'bike_path_condition'),
  ('problem_persistence', NULL, 'sidewalk_condition'),
  ('problem_persistence', NULL, 'path_condition'),
  ('problem_persistence', NULL, 'drainage'),
  ('problem_persistence', NULL, 'lighting'),
  ('problem_persistence', NULL, 'signage'),
  ('problem_persistence', NULL, 'temporary_signage'),
  ('problem_persistence', NULL, 'road_markings'),
  ('problem_persistence', NULL, 'stop_information'),
  ('problem_persistence', NULL, 'shelter_condition'),
  ('problem_persistence', NULL, 'playground_equipment'),
  ('problem_persistence', NULL, 'access_equipment'),
  ('problem_persistence', NULL, 'cleanliness'),
  ('problem_persistence', NULL, 'obstacle'),
  ('time_of_day', NULL, 'dangerous_traffic'),
  ('time_of_day', NULL, 'pedestrian_crossing'),
  ('time_of_day', NULL, 'school_crossing'),
  ('time_of_day', NULL, 'crossing_time'),
  ('time_of_day', NULL, 'dangerous_intersection'),
  ('time_of_day', NULL, 'environmental_noise'),
  ('time_of_day', NULL, 'illegal_parking'),
  ('time_of_day', NULL, 'dropoff_zone'),
  ('time_of_day', NULL, 'platform_access'),
  ('travel_mode', NULL, 'dangerous_intersection'),
  ('travel_mode', NULL, 'dangerous_traffic'),
  ('travel_mode', NULL, 'road_condition'),
  ('travel_mode', NULL, 'winter_conditions'),
  ('travel_mode', NULL, 'obstacle'),
  ('travel_mode', NULL, 'sidewalk_condition'),
  ('travel_mode', NULL, 'lighting'),
  ('travel_mode', NULL, 'route_continuity'),
  ('travel_mode', NULL, 'road_markings'),
  ('travel_mode', NULL, 'signage'),
  ('travel_mode', NULL, 'temporary_signage'),
  ('travel_mode', NULL, 'drainage'),
  ('crossing_issue', NULL, 'pedestrian_crossing'),
  ('crossing_issue', NULL, 'school_crossing'),
  ('crossing_time_issue', NULL, 'crossing_time'),
  ('crossing_behavior', NULL, 'pedestrian_crossing'),
  ('crossing_behavior', NULL, 'school_crossing'),
  ('crossing_behavior', NULL, 'crossing_time'),
  ('intersection_conflict', NULL, 'dangerous_intersection'),
  ('traffic_issue', NULL, 'dangerous_traffic'),
  ('walkway_issue', NULL, 'sidewalk_condition'),
  ('walkway_issue', NULL, 'pedestrian_access'),
  ('walkway_issue', NULL, 'path_condition'),
  ('accessibility_issue', NULL, 'accessibility'),
  ('accessibility_issue', NULL, 'access_ramp'),
  ('accessibility_issue', NULL, 'curb_accessibility'),
  ('walked_on_road', NULL, 'sidewalk_condition'),
  ('walked_on_road', NULL, 'pedestrian_access'),
  ('walked_on_road', NULL, 'obstacle'),
  ('mobility_aid_impact', NULL, 'accessibility'),
  ('mobility_aid_impact', NULL, 'access_ramp'),
  ('mobility_aid_impact', NULL, 'curb_accessibility'),
  ('mobility_aid_impact', NULL, 'sidewalk_condition'),
  ('surface_issue', NULL, 'road_condition'),
  ('surface_issue', NULL, 'bike_path_condition'),
  ('defect_size', NULL, 'road_condition'),
  ('defect_size', NULL, 'bike_path_condition'),
  ('incident', NULL, 'road_condition'),
  ('incident', NULL, 'bike_path_condition'),
  ('incident', NULL, 'winter_conditions'),
  ('drainage_issue', NULL, 'drainage'),
  ('drainage_timing', NULL, 'drainage'),
  ('winter_issue', NULL, 'winter_conditions'),
  ('lighting_issue', NULL, 'lighting'),
  ('lighting_effect', NULL, 'lighting'),
  ('sign_issue', NULL, 'signage'),
  ('sign_issue', NULL, 'temporary_signage'),
  ('sign_issue', NULL, 'road_markings'),
  ('stop_information_issue', NULL, 'stop_information'),
  ('wayfinding_target', NULL, 'wayfinding'),
  ('wayfinding_issue', NULL, 'wayfinding'),
  ('parking_issue', NULL, 'illegal_parking'),
  ('parking_issue', NULL, 'dropoff_zone'),
  ('noise_source', NULL, 'environmental_noise'),
  ('noise_effect', NULL, 'environmental_noise'),
  ('obstacle_type', NULL, 'obstacle'),
  ('continuity_issue', NULL, 'route_continuity'),
  ('cleanliness_issue', NULL, 'cleanliness'),
  ('toilet_issue', NULL, 'toilets'),
  ('accessible_toilet_issue', NULL, 'accessible_toilets'),
  ('baby_changing_issue', NULL, 'baby_changing_facility'),
  ('seating_issue', NULL, 'waiting_area'),
  ('seating_issue', NULL, 'rest_area'),
  ('weather_shelter_issue', NULL, 'weather_shelter'),
  ('shelter_damage', NULL, 'shelter_condition'),
  ('bike_parking_issue', NULL, 'bicycle_parking'),
  ('equipment_type', NULL, 'access_equipment'),
  ('equipment_issue', NULL, 'access_equipment'),
  ('alternative_route', NULL, 'access_equipment'),
  ('platform_issue', NULL, 'platform_access'),
  ('transport_access_issue', NULL, 'transport_access'),
  ('playground_issue', NULL, 'playground_equipment'),
  ('child_age', NULL, 'playground_equipment'),
  ('school_period', 'school', 'school_crossing'),
  ('school_period', 'school', 'pedestrian_crossing'),
  ('school_period', 'school', 'crossing_time'),
  ('school_period', 'school', 'dangerous_traffic'),
  ('school_period', 'school', 'dropoff_zone'),
  ('crossing_guard', 'school', 'school_crossing'),
  ('crossing_guard', 'school', 'pedestrian_crossing'),
  ('crossing_guard', 'school', 'crossing_time'),
  ('daycare_period', 'daycare', 'pedestrian_crossing'),
  ('daycare_period', 'daycare', 'dropoff_zone'),
  ('daycare_period', 'daycare', 'sidewalk_condition'),
  ('waiting_time', 'transit_station', 'waiting_area'),
  ('waiting_time', 'transit_station', 'weather_shelter'),
  ('waiting_time', 'transit_station', 'shelter_condition'),
  ('waiting_time', 'transit_station', 'stop_information'),
  ('bike_lane_type', 'bike_path', NULL);

COMMIT;
