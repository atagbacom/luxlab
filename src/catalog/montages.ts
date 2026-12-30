import type { MontagePack } from './pack'
import type { Quantity } from '../engine/readings'
import { grating, laser, lens, point, polarizer, prism, screen, slits, spectrometer } from './parts'

// ─── Vingt montages prêts à l'emploi ─────────────────────────────
// `check` donne la valeur du cours, comparée au simulateur par les tests.

type Entry = Omit<MontagePack, 'luxlab' | 'version' | 'author'> & { check: { measure: Quantity; value: number } }

const m = (id: string, title: string, level: string, tags: string[], description: string, components: MontagePack['components'], measure: Quantity, value: number): Entry =>
  ({ id, title, level, tags, description, components, check: { measure, value } })

const deg = (v: number) => (Math.asin(v) * 180) / Math.PI

export const MONTAGES: Entry[] = [
  m('m-foyer', 'Foyer d\'une lentille', 'débutant', ['lentille', 'foyer'], 'Une lumière parallèle converge au foyer, à 120 mm.',
    [laser('soleil', 60, 550), lens('lentille', 220, 120), screen('ecran', 340)], 'image.distance', 120),
  m('m-2f', 'Image de même taille', 'débutant', ['lentille', 'grandissement'], 'Objet à deux fois la focale : l\'image est renversée et de même taille.',
    [point('objet', 60, 6), lens('lentille', 220, 80), screen('ecran', 380)], 'image.magnification', -1),
  m('m-loupe', 'Loupe', 'débutant', ['lentille', 'loupe', 'image virtuelle'], 'Objet entre la lentille et son foyer : image virtuelle, deux fois plus grande.',
    [point('objet', 160, 15), lens('loupe', 210, 100), screen('oeil', 460, 200)], 'image.magnification', 2),
  m('m-projecteur', 'Vidéoprojecteur', 'débutant', ['lentille', 'projection'], 'Objet juste après le foyer : image quatre fois plus grande sur le mur.',
    [point('diapo', 60, 15), lens('objectif', 135, 60), screen('mur', 435, 200)], 'image.magnification', -4),
  m('m-photo', 'Appareil photo', 'débutant', ['lentille', 'photo'], 'Objet lointain : image petite et renversée sur le capteur.',
    [point('sujet', 60, 4), lens('objectif', 410, 50), screen('capteur', 468, 60)], 'image.distance', 350 / 6),
  m('m-oeil-normal', 'Œil normal', 'débutant', ['œil', 'vision'], 'Modèle agrandi : l\'image d\'un objet lointain se forme sur la rétine.',
    [laser('lointain', 60, 550), lens('oeil', 240, 100), screen('retine', 340, 80)], 'image.distance', 100),
  m('m-oeil-myope', 'Œil myope', 'débutant', ['œil', 'vision', 'myopie'], 'L\'image se forme 20 mm avant la rétine : la vision de loin est floue.',
    [laser('lointain', 60, 550), lens('oeil', 240, 80), screen('retine', 340, 80)], 'image.distance', 80),
  m('m-oeil-myope-corrige', 'Œil myope corrigé', 'intermédiaire', ['œil', 'vision', 'lunettes'], 'Un verre divergent ramène l\'image sur la rétine.',
    [laser('lointain', 60, 550), lens('verre', 220, -380), lens('oeil', 240, 80), screen('retine', 340, 80)], 'image.distance', 100),
  m('m-oeil-hypermetrope-corrige', 'Œil hypermétrope corrigé', 'intermédiaire', ['œil', 'vision', 'lunettes'], 'Un verre convergent avance l\'image jusqu\'à la rétine.',
    [laser('lointain', 60, 550), lens('verre', 220, 1300 / 3 + 20), lens('oeil', 240, 130), screen('retine', 340, 80)], 'image.distance', 100),
  m('m-doublet', 'Deux lentilles accolées', 'intermédiaire', ['lentille', 'vergence'], 'Les vergences s\'ajoutent : 100 mm et 100 mm donnent environ 50 mm.',
    [laser('soleil', 60, 550), lens('l1', 200, 100), lens('l2', 201, 100), screen('ecran', 251)], 'image.distance', 50),
  m('m-microscope', 'Microscope', 'intermédiaire', ['lentille', 'instrument'], 'L\'objectif agrandit l\'objet, l\'oculaire sert de loupe pour l\'image obtenue.',
    [point('objet', 60, 10), lens('objectif', 95, 30), lens('oculaire', 345, 50, 80), screen('oeil', 420, 160)], 'image.distance', -200),
  m('m-young-rouge', 'Young, laser rouge', 'débutant', ['interférences', 'laser'], 'Franges larges : l\'interfrange vaut 0,65 mm.',
    [laser('laser', 60, 650), slits('fentes', 200, 0.4, 0.08), screen('ecran', 600, 160)], 'fringe.spacing', 0.65),
  m('m-young-bleu', 'Young, laser bleu', 'débutant', ['interférences', 'laser'], 'Même montage en bleu : l\'interfrange descend à 0,45 mm.',
    [laser('laser', 60, 450), slits('fentes', 200, 0.4, 0.08), screen('ecran', 600, 160)], 'fringe.spacing', 0.45),
  m('m-fente', 'Diffraction par une fente', 'débutant', ['diffraction', 'laser'], 'Une fente de 0,1 mm étale la lumière sur une tache de 10 mm.',
    [laser('laser', 60, 632), slits('fente', 200, 0, 0.1), screen('ecran', 1000, 160)], 'diffraction.width', 10.112),
  m('m-reseau-300', 'Réseau 300 traits/mm', 'intermédiaire', ['réseau', 'spectre'], 'Le laser rouge sort à 11° à l\'ordre 1.',
    [laser('laser', 60, 632), grating('reseau', 220, 300), screen('ecran', 500, 160)], 'grating.angle', deg(0.1896)),
  m('m-reseau-1200', 'Réseau 1200 traits/mm', 'intermédiaire', ['réseau', 'spectre'], 'Avec plus de traits, l\'ordre 1 part à 49°.',
    [laser('laser', 60, 632), grating('reseau', 220, 1200), screen('ecran', 500, 160)], 'grating.angle', deg(0.7584)),
  m('m-croises', 'Polariseurs croisés', 'débutant', ['polarisation'], 'À 90° l\'un de l\'autre, ils arrêtent toute la lumière.',
    [laser('lampe', 60, 550), polarizer('p1', 200, 0), polarizer('p2', 340, 90), screen('ecran', 500)], 'malus.ratio', 0),
  m('m-trois-polariseurs', 'Trois polariseurs', 'intermédiaire', ['polarisation'], 'Un polariseur à 45° entre deux polariseurs croisés laisse passer un quart de la lumière.',
    [laser('lampe', 60, 550), polarizer('p1', 180, 0), polarizer('p2', 300, 45), polarizer('p3', 420, 90), screen('ecran', 560)], 'malus.ratio', 0.25),
  m('m-prisme', 'Prisme de 60°', 'débutant', ['prisme', 'couleurs'], 'La lumière jaune est déviée de 38,6°.',
    [laser('lampe', 60, 589, { beamDiameter: 10 }), prism('prisme', 240, 60), screen('ecran', 520, 300)], 'prism.deviation', 2 * deg(1.5167 / 2) - 60),
  m('m-hydrogene', 'Raies de l\'hydrogène', 'intermédiaire', ['spectre', 'atome'], 'La raie rouge Hα, à 656 nm.',
    [laser('lampe', 80, 550, { sourceType: 'spectral_lamp', lampElement: 'hydrogen' }), spectrometer('spectre', 380, 'Hydrogène', 3)], 'spectrum.line', 656.3),
]
