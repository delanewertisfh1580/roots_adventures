// Published story catalog used by the menu. Only playable, registered stories belong here.
// Artwork paths are resolved relative to this module so Pages subpath hosting works.
export const storyCatalog = Object.freeze([
  Object.freeze({
    gameId: 'roots-adventures',
    title: Object.freeze({ ru: 'Приключения Рутса', en: 'The Adventures of Roots' }),
    subtitle: Object.freeze({ ru: 'Бартеймер · раннее утро', en: 'Bartheimer · early morning' }),
    description: Object.freeze({
      ru: 'Неудачный бочонок вина запускает цепочку невероятных неприятностей.',
      en: 'One ill-fated cask of wine sets off a chain of extraordinary trouble.',
    }),
    cover: '../assets/tavern-interior.jpg',
    entryScene: 'c01',
    status: 'available',
  }),
]);
