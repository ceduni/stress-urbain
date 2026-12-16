// Phrases de Noisette, l'écureuil, pour chaque moment du signalement.
// Chaque moment a plusieurs phrases, une est choisie au hasard pour ne pas lasser.
// Règle de ton : on peut faire sourire, mais jamais quand le stress est élevé.
// Là, Noisette reste doux et rassurant.

import type { SquirrelMood } from './Squirrel'

export type MascotLine = {
  mood: SquirrelMood
  text: string
}

// Choisit une phrase au hasard dans une liste
export function pick(lines: string[]) {
  return lines[Math.floor(Math.random() * lines.length)] ?? lines[0] ?? ''
}

export const mascotLines = {
  // Ouverture de la page de signalement
  place: [
    'Coucou ! Où est-ce que ça s’est passé ?',
    'Je t’accompagne. On commence par le lieu ?',
    'Montre-moi l’endroit, je te suis !',
  ],

  // Le point est choisi, on cherche la zone
  zone: [
    'Ah, je connais ce coin !',
    'Bien vu. C’est près de quoi, ici ?',
    'Parfait, on y est presque.',
  ],

  // Phrases propres à certaines zones, quand la zone est choisie
  zoneByCode: {
    school: ['Une école... Il faut que ce soit sûr pour les petits.'],
    daycare: ['Une garderie ! Les tout-petits comptent sur nous.'],
    park: ['Un parc, mon endroit préféré ! Qu’est-ce qui cloche ?'],
    transit_station: ['Une station. Il y a du monde qui passe par là !'],
    bike_path: ['Une piste cyclable. Attention aux sonnettes !'],
    health_facility: ['Près d’un hôpital, il faut que tout le monde passe bien.'],
    senior_residence: ['Nos aînés méritent des rues tranquilles.'],
    residential_street: ['Une rue de quartier. Qu’est-ce qui t’a dérangé ?'],
  } as Record<string, string[]>,

  // Choix du problème
  category: [
    'Qu’est-ce qui t’a dérangé ? Prends ton temps.',
    'Dis-moi ce qui ne va pas, je t’écoute.',
  ],

  // Problèmes de traversée ou de circulation
  categoryDanger: [
    'Hmm, j’espère que c’est pas bien dangereux :D',
    'Oh, je n’aime pas trop traverser là non plus...',
  ],

  // D'autres personnes ont signalé le même problème
  similar: (people: number) =>
    people > 1
      ? [`Tu n’es pas seul, ${people} personnes ont vu la même chose !`]
      : ['Quelqu’un a déjà remarqué un problème ici. C’est le même ?'],

  // Problèmes déjà signalés autour du point, avant de choisir la catégorie
  placeGroups: (count: number) =>
    count > 1
      ? [`Regarde, ${count} problèmes ont déjà été signalés ici. Touche une bulle !`]
      : ['Quelqu’un a déjà signalé un problème ici. Touche la bulle pour voir.'],

  // Formulaire d'un nouveau signalement
  form: [
    'Une photo aide beaucoup, si tu peux.',
    'Raconte-moi ce que tu as vécu.',
  ],

  // Formulaire d'un "moi aussi"
  joinForm: [
    'Merci de te joindre aux autres !',
    'Ensemble, on se fait mieux entendre.',
  ],

  // Après le choix du niveau de stress
  stress: {
    1: ['Bon, ça reste gérable, ouf.', 'Petit souci, mais c’est bien de le dire !'],
    2: ['Je comprends, ça agace.', 'C’est noté, on s’en occupe.'],
    3: ['Ça ne devait pas être agréable.', 'Je comprends que ça t’ait tendu.'],
    4: [
      'Oh non, ça a l’air vraiment stressant !',
      'Moi aussi j’en aurais la queue toute gonflée.',
      'Ça ne devrait pas se passer comme ça. Merci de le dire.',
      'Je comprends, c’est pas normal de vivre ça.',
    ],
    5: [
      'Ça fait peur, ça ! Tu as bien fait de le signaler.',
      'Je tremble rien qu’en l’imaginant.',
      'Personne ne devrait vivre ça. Ton signalement va compter.',
      'Aïe, c’est sérieux. On va faire entendre ta voix.',
    ],
  } as Record<number, string[]>,

  // Confirmation
  done: [
    'Merci ! Grâce à toi, la ville va s’améliorer.',
    'Bravo, c’est envoyé ! Tu as fait ta part.',
  ],
  doneJoined: (people: number) => [
    `Vous êtes maintenant ${people} ! Votre voix porte plus loin.`,
  ],

  // Accueil, selon le moment de la journée et les signalements de la personne
  home: (firstName: string, counts: { total: number; open: number; resolved: number }) => {
    const hour = new Date().getHours()
    const hello =
      hour < 12 ? `Bon matin ${firstName} !` : hour < 18 ? `Salut ${firstName} !` : `Bonsoir ${firstName} !`

    if (counts.resolved > 0) {
      return [
        `${hello} ${counts.resolved === 1 ? 'Un problème a été réglé' : `${counts.resolved} problèmes ont été réglés`} grâce à toi.`,
      ]
    }
    if (counts.open > 0) {
      return [
        `${hello} On suit ${counts.open === 1 ? 'ton signalement en cours' : `tes ${counts.open} signalements en cours`} ensemble.`,
      ]
    }
    if (counts.total === 0) {
      return [`${hello} Je suis Noisette. Je t’accompagne pour ton premier signalement.`]
    }
    return [`${hello} Quelque chose t’a dérangé aujourd’hui ?`, `${hello} Prêt pour une balade en ville ?`]
  },

  // Onglet Carte
  map: [
    'Voici ce que les gens ont signalé autour. Touche une bulle pour en savoir plus.',
    'Les bulles orange, ce sont les tiens !',
  ],
  mapFiltered: ['Je ne te montre que ce qui t’intéresse.'],
  mapEmpty: ['Rien de signalé ici. Bonne nouvelle, non ?'],
  mapEmptyFiltered: ['Rien avec ces filtres. Essaie d’en enlever un ?'],
  mapMine: ['Celui-là, c’est le tien !'],
  mapOther: ['Quelqu’un a vécu ça ici. Tu n’es pas seul à le remarquer.'],

  // Profil
  profile: (firstName: string) => [
    `C’est ton coin à toi, ${firstName}.`,
    `Tout est en ordre, ${firstName} !`,
  ],
  goodbye: ['À bientôt ! Je garde un œil sur ton quartier.', 'Bye ! Reviens quand tu veux.'],

  // Quand on touche Noisette
  tap: [
    'Moi, je cache mes noisettes. Toi, tu montres les problèmes !',
    'Chaque signalement compte, même les petits.',
    'Hé, ça chatouille !',
    'Montréal en hiver ? Mon sport préféré.',
    'Je traverse toujours sur les lignes, moi.',
    'Courage, tu fais du bon travail !',
  ],
}

// Les catégories pour lesquelles Noisette s'inquiète un peu
export const dangerCategories = new Set([
  'pedestrian_crossing',
  'school_crossing',
  'crossing_time',
  'dangerous_intersection',
  'dangerous_traffic',
  'winter_conditions',
])

// Humeur de Noisette selon le niveau de stress choisi
export function moodForStress(level: number): SquirrelMood {
  if (level >= 5) {
    return 'panicked'
  }
  if (level === 4) {
    return 'stressed'
  }
  if (level === 3) {
    return 'worried'
  }
  if (level === 2) {
    return 'uneasy'
  }
  return 'awkward'
}
