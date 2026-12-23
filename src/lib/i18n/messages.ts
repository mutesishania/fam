export type Locale = "en" | "rw" | "fr";

export interface Messages {
  appName: string;
  nav: {
    home: string;
    tree: string;
    directory: string;
    photos: string;
    branches: string;
    related: string;
    account: string;
    admin: string;
    add: string;
    addPhotos: string;
  };
  common: {
    save: string;
    cancel: string;
    back: string;
    continue: string;
    edit: string;
    delete: string;
    search: string;
    loading: string;
    help: string;
    close: string;
    download: string;
    signOut: string;
    viewProfile: string;
    born: string;
    died: string;
    branch: string;
    generation: string;
    people: string;
    branches: string;
    generations: string;
    living: string;
    ancestor: string;
    all: string;
    optional: string;
    showMore: string;
    undo: string;
  };
  home: {
    emptyTitle: string;
    emptySubtitle: string;
    addFounding: string;
    createFirstBranch: string;
    importGedcomPrompt: string;
    importGedcomLink: string;
    heroTitle: string;
    heroSubtitle: string;
    exploreTree: string;
    howRelated: string;
    recentlyAdded: string;
    daysToRemember: string;
    allPhotos: string;
    addPhotos: string;
    findPerson: string;
    birthday: string;
    anniversary: string;
    remembrance: string;
  };
  tree: {
    title: string;
    findPerson: string;
    allBranches: string;
    listView: string;
    canvasView: string;
    directLineNote: string;
    roots: string;
    trunk: string;
    branchesRow: string;
    leaves: string;
    tapRelative: string;
    emptyTitle: string;
    emptyBody: string;
  };
  directory: {
    title: string;
    searchPlaceholder: string;
    livingOrAncestor: string;
    place: string;
    emptyTitle: string;
    emptyBody: string;
    addPerson: string;
  };
  photos: {
    title: string;
    allPhotosTab: string;
    peopleTab: string;
    whoIsThisTab: string;
    addPhotos: string;
    searchPlaceholder: string;
    downloadSelected: string;
    addPhotoPrompt: string;
    emptyTitle: string;
    emptyBody: string;
  };
  related: {
    title: string;
    subtitle: string;
    firstPerson: string;
    secondPerson: string;
    perspective: string;
    mine: string;
    yours: string;
    theirs: string;
    pathTitle: string;
  };
  quickGuide: {
    title: string;
    step1: string;
    step2: string;
    step3: string;
  };
}

export const MESSAGES: Record<Locale, Messages> = {
  en: {
    appName: "Fam Lineage & Union",
    nav: {
      home: "Home",
      tree: "Tree",
      directory: "Directory",
      photos: "Photos",
      branches: "Branches",
      related: "Related",
      account: "Account",
      admin: "Admin",
      add: "Add",
      addPhotos: "Add photos",
    },
    common: {
      save: "Save",
      cancel: "Cancel",
      back: "Back",
      continue: "Continue",
      edit: "Edit",
      delete: "Remove",
      search: "Search",
      loading: "Loading",
      help: "Help",
      close: "Close",
      download: "Download",
      signOut: "Sign out",
      viewProfile: "Open profile",
      born: "Born",
      died: "Passed",
      branch: "Branch",
      generation: "Generation",
      people: "People",
      branches: "Branches",
      generations: "Generations",
      living: "Living",
      ancestor: "Ancestor",
      all: "All",
      optional: "Optional",
      showMore: "Show more people",
      undo: "Undo",
    },
    home: {
      emptyTitle: "Our lineage starts with its roots",
      emptySubtitle:
        "Record the earliest ancestors you know, then grow the branches that came from them. Nothing here exists until your fam adds it.",
      addFounding: "Add the founding ancestor",
      createFirstBranch: "Create the first branch",
      importGedcomPrompt: "Have an old fam file?",
      importGedcomLink: "Import a GEDCOM file",
      heroTitle: "Our foundation, our roots, our union",
      heroSubtitle:
        "A private record of the people who came before us and those growing from them.",
      exploreTree: "Explore the tree",
      howRelated: "How am I related to someone?",
      recentlyAdded: "Recently added",
      daysToRemember: "Days to remember",
      allPhotos: "All photos",
      addPhotos: "Add photos",
      findPerson: "Find a person",
      birthday: "Birthday",
      anniversary: "Union anniversary",
      remembrance: "Remembrance",
    },
    tree: {
      title: "Lineage tree",
      findPerson: "Find a person",
      allBranches: "All branches",
      listView: "List view",
      canvasView: "Tree view",
      directLineNote: "Direct line is shown in green",
      roots: "Roots",
      trunk: "Trunk",
      branchesRow: "Branches",
      leaves: "Leaves",
      tapRelative: "Tap a relative to move the tree to them",
      emptyTitle: "Start with the roots",
      emptyBody: "Add the earliest known ancestor to see the fam tree grow row by row.",
    },
    directory: {
      title: "Directory",
      searchPlaceholder: "Search any name, including maiden or nickname",
      livingOrAncestor: "Living or ancestor",
      place: "Place",
      emptyTitle: "No relatives recorded yet",
      emptyBody: "Every person added to the fam archive will appear here.",
      addPerson: "Add a person",
    },
    photos: {
      title: "All photos",
      allPhotosTab: "Photos",
      peopleTab: "People",
      whoIsThisTab: "Who is this?",
      addPhotos: "Add photos",
      searchPlaceholder: "Search by name, year, place or event",
      downloadSelected: "Download selected",
      addPhotoPrompt: "Add a photo",
      emptyTitle: "No photos shared yet",
      emptyBody: "Upload fam portraits or event photos to keep them safe together.",
    },
    related: {
      title: "How are we related?",
      subtitle: "Pick two people to see their fam path in plain words and Kinyarwanda.",
      firstPerson: "First person",
      secondPerson: "Second person",
      perspective: "Speaking of",
      mine: "Mine",
      yours: "Yours",
      theirs: "His or hers",
      pathTitle: "Connection path",
    },
    quickGuide: {
      title: "Fam quick guide",
      step1: "To add photos: tap \"Add photos\", choose the pictures, then wait for \"Your photos are safe\".",
      step2: "To find someone: tap \"Directory\", type any name they are known by, then tap their name.",
      step3: "To save a photo: open the photo and tap \"Download\".",
    },
  },
  rw: {
    appName: "Umuryango n'Ubumwe",
    nav: {
      home: "Ahabanza",
      tree: "Igiti",
      directory: "Abagize",
      photos: "Amafoto",
      branches: "Amashami",
      related: "Isano",
      account: "Konti",
      admin: "Ubuyobozi",
      add: "Ongeramo",
      addPhotos: "Ongeramo amafoto",
    },
    common: {
      save: "Bika",
      cancel: "Hagarika",
      back: "Subira inyuma",
      continue: "Komeza",
      edit: "Hindura",
      delete: "Kuraho",
      search: "Shaka",
      loading: "Birimo gufunguka",
      help: "Ubufasha",
      close: "Funga",
      download: "Bika kuri telefoni",
      signOut: "Sohoka",
      viewProfile: "Reba amakuru",
      born: "Yavutse",
      died: "Yitabye Imana",
      branch: "Ishami",
      generation: "Urungano",
      people: "Abantu",
      branches: "Amashami",
      generations: "Ingano",
      living: "Ariho",
      ancestor: "Uwatubanjirije",
      all: "Byose",
      optional: "Si itegeko",
      showMore: "Reba abandi",
      undo: "Subiza uko byari",
    },
    home: {
      emptyTitle: "Umuryango wacu utangirira ku mizi",
      emptySubtitle:
        "Andika abakurambere ba mbere uzi, ubone gukomeza amashami yabakomotseho. Nta kintu kirimo kugeza igihe umuryango ucyanditse.",
      addFounding: "Andika umukurambere wa mbere",
      createFirstBranch: "Kora ishami rya mbere",
      importGedcomPrompt: "Ufite dosiye y'umuryango?",
      importGedcomLink: "Injiza dosiye ya GEDCOM",
      heroTitle: "Uruti, imizi n'ubumwe bwacu",
      heroSubtitle: "Inyandiko y'umuryango yihariye y'abatubanjirije n'abakomeza kuvuka.",
      exploreTree: "Reba igiti cy'umuryango",
      howRelated: "Mbana nte isano n'uyu muntu?",
      recentlyAdded: "Abongerwemo vuba",
      daysToRemember: "Iminsi yo kwibuka",
      allPhotos: "Amafoto yose",
      addPhotos: "Ongeramo amafoto",
      findPerson: "Shaka umuntu",
      birthday: "Isabukuru y'amavuko",
      anniversary: "Isabukuru y'ubukwe",
      remembrance: "Kwibuka",
    },
    tree: {
      title: "Igiti cy'umuryango",
      findPerson: "Shaka umuntu",
      allBranches: "Amashami yose",
      listView: "Urutonde",
      canvasView: "Igiti",
      directLineNote: "Umurongo wawe ugaragara mu icyatsi",
      roots: "Imizi",
      trunk: "Uruti",
      branchesRow: "Amashami",
      leaves: "Amababi",
      tapRelative: "Kanda ku muvandimwe urebe umuryango we",
      emptyTitle: "Tangirira ku mizi",
      emptyBody: "Andika umukurambere wa mbere kugira ngo ubone igiti gikura.",
    },
    directory: {
      title: "Urutonde rw'abagize umuryango",
      searchPlaceholder: "Shaka izina iryo ari ryo ryose",
      livingOrAncestor: "Ariho cyangwa uwatubanjirije",
      place: "Aho atuye / yavukiye",
      emptyTitle: "Nta muntu urandikwa",
      emptyBody: "Buri muntu wanditswe mu muryango azagaragara hano.",
      addPerson: "Andika umuntu",
    },
    photos: {
      title: "Amafoto yose",
      allPhotosTab: "Amafoto",
      peopleTab: "Abantu",
      whoIsThisTab: "Ni nde uyu?",
      addPhotos: "Ongeramo amafoto",
      searchPlaceholder: "Shaka izina, umwaka cyangwa ahantu",
      downloadSelected: "Bika izatoranyijwe",
      addPhotoPrompt: "Ongeraho ifoto",
      emptyTitle: "Nta mafoto arasangizwa",
      emptyBody: "Ohereza amafoto y'umuryango kugira ngo abikwe neza hamwe.",
    },
    related: {
      title: "Dupfana iki?",
      subtitle: "Hitamo abantu babiri urebe isano bafitanye mu magambo yumvikana.",
      firstPerson: "Umuntu wa mbere",
      secondPerson: "Umuntu wa kabiri",
      perspective: "Uvuga",
      mine: "Uwanjye",
      yours: "Uwawe",
      theirs: "Uwe",
      pathTitle: "Uko bahura",
    },
    quickGuide: {
      title: "Ubufasha bwihuse",
      step1: "Kugira ngo wongeremo amafoto: kanda \"Ongeramo amafoto\", hitamo amafoto, ubone gutegereza \"Amafoto yawe abitswe neza\".",
      step2: "Kugira ngo ushake umuntu: kanda \"Abagize\", andika izina rye, hanyuma umukandeho.",
      step3: "Kugira ngo ubike ifoto: yifungure ukande \"Bika kuri telefoni\".",
    },
  },
  fr: {
    appName: "Famille, Lignée & Union",
    nav: {
      home: "Accueil",
      tree: "Arbre",
      directory: "Répertoire",
      photos: "Photos",
      branches: "Branches",
      related: "Parenté",
      account: "Compte",
      admin: "Gestion",
      add: "Ajouter",
      addPhotos: "Ajouter des photos",
    },
    common: {
      save: "Enregistrer",
      cancel: "Annuler",
      back: "Retour",
      continue: "Continuer",
      edit: "Modifier",
      delete: "Retirer",
      search: "Rechercher",
      loading: "Chargement",
      help: "Aide",
      close: "Fermer",
      download: "Télécharger",
      signOut: "Se déconnecter",
      viewProfile: "Voir la fiche",
      born: "Né(e)",
      died: "Décédé(e)",
      branch: "Branche",
      generation: "Génération",
      people: "Personnes",
      branches: "Branches",
      generations: "Générations",
      living: "En vie",
      ancestor: "Ancêtre",
      all: "Tous",
      optional: "Facultatif",
      showMore: "Voir plus de personnes",
      undo: "Annuler l'action",
    },
    home: {
      emptyTitle: "Notre lignée commence par ses racines",
      emptySubtitle:
        "Enregistrez les premiers ancêtres connus, puis faites grandir les branches issues d'eux. Rien n'existe ici tant que votre famille ne l'a pas ajouté.",
      addFounding: "Ajouter l'ancêtre fondateur",
      createFirstBranch: "Créer la première branche",
      importGedcomPrompt: "Vous avez un ancien fichier familial ?",
      importGedcomLink: "Importer un fichier GEDCOM",
      heroTitle: "Nos racines, notre fondation, notre union",
      heroSubtitle: "Une mémoire privée de ceux qui nous ont précédés et de ceux qui grandissent.",
      exploreTree: "Explorer l'arbre",
      howRelated: "Quel est mon lien avec quelqu'un ?",
      recentlyAdded: "Récemment ajoutés",
      daysToRemember: "Dates à retenir",
      allPhotos: "Toutes les photos",
      addPhotos: "Ajouter des photos",
      findPerson: "Trouver une personne",
      birthday: "Anniversaire",
      anniversary: "Anniversaire d'union",
      remembrance: "Souvenir",
    },
    tree: {
      title: "Arbre familial",
      findPerson: "Trouver une personne",
      allBranches: "Toutes les branches",
      listView: "Vue liste",
      canvasView: "Vue arbre",
      directLineNote: "La lignée directe apparaît en vert",
      roots: "Racines",
      trunk: "Tronc",
      branchesRow: "Branches",
      leaves: "Feuilles",
      tapRelative: "Touchez un proche pour centrer l'arbre sur lui",
      emptyTitle: "Commencez par les racines",
      emptyBody: "Ajoutez l'ancêtre le plus ancien pour voir grandir l'arbre.",
    },
    directory: {
      title: "Répertoire",
      searchPlaceholder: "Rechercher par nom, nom de jeune fille ou surnom",
      livingOrAncestor: "En vie ou ancêtre",
      place: "Lieu",
      emptyTitle: "Aucune personne enregistrée",
      emptyBody: "Chaque personne ajoutée à la famille apparaîtra ici.",
      addPerson: "Ajouter une personne",
    },
    photos: {
      title: "Toutes les photos",
      allPhotosTab: "Photos",
      peopleTab: "Personnes",
      whoIsThisTab: "Qui est-ce ?",
      addPhotos: "Ajouter des photos",
      searchPlaceholder: "Rechercher par nom, année, lieu ou événement",
      downloadSelected: "Télécharger la sélection",
      addPhotoPrompt: "Ajouter une photo",
      emptyTitle: "Aucune photo partagée",
      emptyBody: "Ajoutez des portraits ou des photos de famille pour les conserver ensemble.",
    },
    related: {
      title: "Comment sommes-nous liés ?",
      subtitle: "Choisissez deux personnes pour voir leur lien de parenté.",
      firstPerson: "Première personne",
      secondPerson: "Seconde personne",
      perspective: "En parlant de",
      mine: "Mon / ma",
      yours: "Ton / ta",
      theirs: "Son / sa",
      pathTitle: "Chemin de parenté",
    },
    quickGuide: {
      title: "Guide rapide",
      step1: "Pour ajouter des photos : appuyez sur « Ajouter des photos », sélectionnez-les et attendez la confirmation.",
      step2: "Pour trouver quelqu'un : ouvrez « Répertoire », tapez son nom puis touchez son profil.",
      step3: "Pour enregistrer une photo : ouvrez-la et appuyez sur « Télécharger ».",
    },
  },
};

export function getMessages(locale: Locale = "en"): Messages {
  return MESSAGES[locale] || MESSAGES.en;
}
