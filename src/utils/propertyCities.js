// The Buy city filter's city names, copied from the live web
// (BuilderTeamSections: ko / Ao / jo + Mo, Po, Fo, Io). The web always offers
// these cities, plus any city that has listings, each under one proper name:
// an old name (Bangalore), a district or post-office area (K.V.Rangareddy,
// Medchal) or a spelling variant becomes its city (Bengaluru, Hyderabad). The
// signed-in person's own city is listed first. The proper name is what the
// listings search sends as `city`, as on the web.

// Major Indian cities offered even before any listing exists in them.
export const PROPERTY_CITIES = ["Agra", "Ahmedabad", "Amritsar", "Bengaluru", "Bhopal", "Bhubaneswar", "Chandigarh", "Chennai", "Chhatrapati Sambhajinagar", "Coimbatore", "Dehradun", "Delhi", "Faridabad", "Ghaziabad", "Gurugram", "Guwahati", "Hyderabad", "Indore", "Jaipur", "Jodhpur", "Kanpur", "Karimnagar", "Kochi", "Kolkata", "Kozhikode", "Lucknow", "Ludhiana", "Madurai", "Mangaluru", "Mumbai", "Mysuru", "Nagpur", "Nashik", "Navi Mumbai", "Noida", "Patna", "Prayagraj", "Pune", "Raipur", "Rajkot", "Ranchi", "Surat", "Thane", "Thiruvananthapuram", "Tiruchirappalli", "Vadodara", "Varanasi", "Vijayawada", "Visakhapatnam", "Warangal"]

// Other names people use for a city.
const CITY_RENAMES = {
  Bengaluru: ["Bangalore", "Bengalooru"],
  Mumbai: ["Bombay"],
  Chennai: ["Madras"],
  Kolkata: ["Calcutta"],
  Delhi: ["New Delhi"],
  Visakhapatnam: ["Vizag", "Vishakhapatnam", "Visakapatnam", "Vishakapatnam"],
  Gurugram: ["Gurgaon"],
  Kochi: ["Cochin"],
  Mysuru: ["Mysore"],
  Mangaluru: ["Mangalore"],
  Thiruvananthapuram: ["Trivandrum"],
  Pune: ["Poona"],
  Vadodara: ["Baroda"],
  Kozhikode: ["Calicut"],
  Tiruchirappalli: ["Trichy", "Tiruchi"],
  Varanasi: ["Banaras", "Benares"],
  Prayagraj: ["Allahabad"],
  "Chhatrapati Sambhajinagar": ["Aurangabad"],
  Vijayawada: ["Bezawada"],
  Bhubaneswar: ["Bhubaneshwar"],
}

// Districts / postal areas that belong to a city.
const CITY_AREAS = {
  Hyderabad: ["Hyderabad City", "Cyberabad", "K.V.Rangareddy", "Rangareddy", "Ranga Reddy", "Medchal", "Medchal Malkajgiri", "Medchal-Malkajgiri"],
  Bengaluru: ["Bengaluru Urban", "Bangalore Urban", "Bengaluru Rural", "Bangalore Rural", "Bangalore East", "Bangalore West", "Bangalore North", "Bangalore South", "Bangalore GPO"],
  Mumbai: ["Mumbai City", "Mumbai Suburban", "Mumbai East", "Mumbai West", "Mumbai North", "Mumbai North East", "Mumbai North West", "Mumbai South", "Mumbai Central", "Mumbai GPO"],
  Delhi: ["Central Delhi", "East Delhi", "North Delhi", "North East Delhi", "North West Delhi", "South Delhi", "South East Delhi", "South West Delhi", "West Delhi", "Shahdara", "Delhi East", "Delhi North", "Delhi South", "Delhi South West", "Delhi West", "Delhi GPO", "New Delhi Central", "New Delhi South", "New Delhi West"],
  Chennai: ["Chennai City Central", "Chennai City North", "Chennai City South", "Chennai GPO", "Tambaram"],
  Pune: ["Pune City", "Pune City East", "Pune City West", "Pune GPO"],
  Kolkata: ["Kolkata North", "Kolkata South", "Kolkata Central", "Kolkata GPO"],
  Ahmedabad: ["Ahmadabad", "Ahmedabad City", "Ahmedabad GPO"],
  Vijayawada: ["NTR", "Vijayawada (Urban)", "Vijayawada (Rural)"],
  Warangal: ["Warangal Urban", "Warangal Rural", "Hanumakonda", "Hanamkonda"],
}

/** Comparison key: lower case, dots as spaces, single spaces (web Mo). */
const cityKey = (value) => String(value || '').toLowerCase().replace(/\./g, ' ').replace(/\s+/g, ' ').trim()

const CANONICAL = new Map()
for (const city of PROPERTY_CITIES) CANONICAL.set(cityKey(city), city)
for (const table of [CITY_RENAMES, CITY_AREAS]) {
  for (const [city, names] of Object.entries(table)) {
    CANONICAL.set(cityKey(city), city)
    for (const name of names) CANONICAL.set(cityKey(name), city)
  }
}

/** A city's proper name ("hyderabad city" -> "Hyderabad"); others tidied as they are (web Po). */
export function canonicalCity(value) {
  const key = cityKey(value)
  return key ? CANONICAL.get(key) || String(value).replace(/\s+/g, ' ').trim() : ''
}

/** The signed-in person's city, from their location / address (web Fo). */
export function ownCityOf(user, cities = []) {
  const text = cityKey([user?.location, user?.address].filter(Boolean).join(', '))
  if (!text) return ''
  const parts = text.split(',').map((part) => part.trim()).filter(Boolean)
  for (const part of parts) {
    const city = CANONICAL.get(part)
    if (city) return city
  }
  for (const city of cities) {
    const proper = canonicalCity(city)
    if (proper && parts.includes(cityKey(proper))) return proper
  }
  return ''
}

/** The filter's cities: the major cities + `cities`, once each, A-Z, own city first (web Io). */
export function cityOptions(cities = [], ownCity = '') {
  const byKey = new Map()
  for (const city of [...PROPERTY_CITIES, ...cities]) {
    const proper = canonicalCity(city)
    if (proper && !byKey.has(cityKey(proper))) byKey.set(cityKey(proper), proper)
  }
  const sorted = [...byKey.values()].sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }))
  const own = canonicalCity(ownCity)
  return own ? [own, ...sorted.filter((city) => cityKey(city) !== cityKey(own))] : sorted
}
