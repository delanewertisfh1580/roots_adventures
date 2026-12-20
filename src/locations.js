// Locations are keyed by the stable Russian story label, not the selected UI language.
// Nearby aliases refer to the same physical location.
export const locationArt = {
  'У ворот Бартеймера': 'gates.jpg',
  'У городских ворот': 'gates.jpg',
  'Постоялый двор': 'inn.jpg',
  'У церкви святого Аллатара': 'church.jpg',
  '«Королевский Кабан»': 'tavern-interior.jpg',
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
