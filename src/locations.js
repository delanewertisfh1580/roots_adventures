// Locations are keyed by the stable Russian story label, not the selected UI language.
// Nearby aliases refer to the same physical location.
export const locationArt = {
  'Зал герцога': 'duke-hall.jpg',
  'Городская тюрьма': 'prison.jpg',
  'Дорога в Феден': 'village.jpg',
  'Мельница Федена': 'mill.jpg',
  'Кладбище Федена': 'cemetery.jpg',
  'Сад имения в Федене': 'feden-estate.jpg',
  'Подвал имения в Федене': 'feden-cellar.jpg',
  'Обряд в имении': 'initiation.jpg',
  'Катакомбы Непогребателей': 'final-catacombs.jpg',
  'Рынок Бартеймера': 'market.jpg',
  'Дом Мири': 'miri-house.jpg',
  'Улицы Бартеймера': 'dawn-street.jpg',
  'Катакомбы Бартеймера': 'underground.jpg',
  'Имение Лайво': 'estate.jpg',
  'Двор у церкви': 'courtyard.jpg',
  'У ворот Бартеймера': 'gates.jpg',
  'У городских ворот': 'gates.jpg',
  'Постоялый двор': 'inn.jpg',
  'У церкви святого Аллатара': 'church.jpg',
  '«Королевский Кабан»': 'tavern-interior.jpg',
  'Келья Флавиуса': 'monk-cell.jpg',
  'Монастырский сад': 'garden.jpg',
  'Винный погреб': 'cellar.jpg',
  'У стен монастыря': 'monastery.jpg',
  'Катакомбы общины': 'ritual.jpg',
  'Улица у катакомб': 'catacomb-street.jpg',
  'Проулок Бартеймера': 'alley.jpg',
  '«Злато Дышло»': 'den.jpg',
  'Подвал притона': 'den-cellar.jpg',
  'Пивная бочка': 'beer-barrel.jpg',
  'Тайный ход': 'secret-passage.jpg',
  'Городская канализация': 'sewers.jpg',
};

// Resolve against this module rather than a stylesheet or the site root, so GitHub
// Pages project sites and local development both load the same images.
export function locationArtUrl(place, moduleUrl = import.meta.url) {
  return new URL(`../assets/${locationArt[place] || 'tavern.png'}`, moduleUrl).href;
}
