export const REGION_GROUPS = ["Northeast", "Midwest", "South", "West", "Canada", "United Kingdom", "Singapore"] as const;
export type RegionGroup = (typeof REGION_GROUPS)[number];

export interface RegionMeta {
  label: string;
  description: string;
  group: RegionGroup;
}

export const REGION_META: Record<string, RegionMeta> = {
  // Northeast
  dmv:          { label: "DC, Maryland & Virginia", description: "Washington DC, Maryland, and Northern Virginia", group: "Northeast" },
  boston:       { label: "Boston", description: "Greater Boston and Massachusetts", group: "Northeast" },
  nyc:          { label: "New York City", description: "New York City and surrounding areas", group: "Northeast" },
  nj:           { label: "New Jersey", description: "Edison, Jersey City, Iselin, and New Jersey", group: "Northeast" },
  philly:       { label: "Philadelphia", description: "Philadelphia and Eastern Pennsylvania", group: "Northeast" },
  pittsburgh:   { label: "Pittsburgh", description: "Pittsburgh, Oakland, Monroeville, and Western Pennsylvania", group: "Northeast" },
  ct:           { label: "Connecticut", description: "Hartford, New Haven, Stamford, and Connecticut", group: "Northeast" },
  nh:           { label: "New Hampshire", description: "Manchester, Nashua, Salem, Hanover, and New Hampshire", group: "Northeast" },
  upstateny:    { label: "Upstate NY", description: "Buffalo, Rochester, Syracuse, Albany, and Upstate New York", group: "Northeast" },

  // Midwest
  chicago:      { label: "Chicago", description: "Chicago, Schaumburg, Naperville, and Illinois", group: "Midwest" },
  detroit:      { label: "Detroit", description: "Metro Detroit — Farmington Hills, Troy, Canton, and Novi", group: "Midwest" },
  columbus:     { label: "Columbus", description: "Columbus, Dublin, and Central Ohio", group: "Midwest" },
  cincinnati:   { label: "Cincinnati", description: "Cincinnati, West Chester, and Northern Kentucky", group: "Midwest" },
  cleveland:    { label: "Cleveland", description: "Cleveland, Parma, Solon, and Northeast Ohio", group: "Midwest" },
  indianapolis: { label: "Indianapolis", description: "Indianapolis, Carmel, Fishers, and Central Indiana", group: "Midwest" },
  minneapolis:  { label: "Minneapolis–St. Paul", description: "Minneapolis, St. Paul, and the Twin Cities suburbs", group: "Midwest" },
  milwaukee:    { label: "Milwaukee", description: "Milwaukee, Brookfield, Wauwatosa, and Southeast Wisconsin", group: "Midwest" },
  stlouis:      { label: "St. Louis", description: "St. Louis, Chesterfield, Creve Coeur, and Metro East", group: "Midwest" },
  kansascity:   { label: "Kansas City", description: "Kansas City, Overland Park, Olathe, and the MO–KS metro", group: "Midwest" },
  omaha:        { label: "Omaha", description: "Omaha, West Omaha, Lincoln, and Eastern Nebraska", group: "Midwest" },

  // South
  dallas:       { label: "Dallas–Fort Worth", description: "Dallas–Fort Worth, Plano, Irving, Frisco, and North Texas", group: "South" },
  houston:      { label: "Houston", description: "Houston, Sugar Land, Katy, and Southeast Texas", group: "South" },
  austin:       { label: "Austin", description: "Austin, Round Rock, Cedar Park, and Central Texas", group: "South" },
  sanantonio:   { label: "San Antonio", description: "San Antonio and South Central Texas", group: "South" },
  atlanta:      { label: "Atlanta", description: "Atlanta, Alpharetta, Decatur, and Georgia", group: "South" },
  miami:        { label: "Miami", description: "Miami, Fort Lauderdale, and South Florida", group: "South" },
  tampa:        { label: "Tampa Bay", description: "Tampa, St. Petersburg, Clearwater, and Brandon", group: "South" },
  orlando:      { label: "Orlando", description: "Orlando, Kissimmee, Lake Mary, and Central Florida", group: "South" },
  jacksonville: { label: "Jacksonville", description: "Jacksonville, Baymeadows, Orange Park, and Northeast Florida", group: "South" },
  charlotte:    { label: "Charlotte", description: "Charlotte, Pineville, Matthews, and Fort Mill", group: "South" },
  raleigh:      { label: "Raleigh–Durham", description: "Raleigh, Durham, Cary, Morrisville, and Chapel Hill", group: "South" },
  nashville:    { label: "Nashville", description: "Nashville, Brentwood, Franklin, and Middle Tennessee", group: "South" },
  memphis:      { label: "Memphis", description: "Memphis, Germantown, Collierville, and Cordova", group: "South" },
  louisville:   { label: "Louisville", description: "Louisville, St. Matthews, Lexington, and Central Kentucky", group: "South" },
  neworleans:   { label: "New Orleans", description: "New Orleans, Metairie, Baton Rouge, and South Louisiana", group: "South" },
  oklahomacity: { label: "Oklahoma City", description: "Oklahoma City, Edmond, Norman, and Central Oklahoma", group: "South" },
  birmingham:   { label: "Birmingham, AL", description: "Birmingham, Hoover, Vestavia Hills, and Huntsville, Alabama", group: "South" },

  // West
  bayarea:      { label: "San Francisco Bay Area", description: "the San Francisco Bay Area, Silicon Valley, and the East Bay", group: "West" },
  la:           { label: "Los Angeles", description: "Los Angeles, Artesia, Orange County, and Southern California", group: "West" },
  sandiego:     { label: "San Diego", description: "San Diego, Mira Mesa, and North County", group: "West" },
  sacramento:   { label: "Sacramento", description: "Sacramento, Roseville, Folsom, and Elk Grove", group: "West" },
  centralvalley:{ label: "Central Valley", description: "Fresno, Bakersfield, Modesto, Stockton, and California's Central Valley", group: "West" },
  seattle:      { label: "Seattle", description: "Seattle, Bellevue, Redmond, and Washington State", group: "West" },
  portland:     { label: "Portland", description: "Portland, Beaverton, Hillsboro, and Vancouver WA", group: "West" },
  phoenix:      { label: "Phoenix", description: "Phoenix, Scottsdale, Tempe, Chandler, and Arizona", group: "West" },
  tucson:       { label: "Tucson", description: "Tucson, Oro Valley, and Southern Arizona", group: "West" },
  denver:       { label: "Denver", description: "Denver, Aurora, Lakewood, and the Front Range suburbs", group: "West" },
  lasvegas:     { label: "Las Vegas", description: "Las Vegas, Henderson, and Southern Nevada", group: "West" },
  saltlakecity: { label: "Salt Lake City", description: "Salt Lake City, Sandy, Lehi, and the Wasatch Front", group: "West" },
  albuquerque:  { label: "Albuquerque", description: "Albuquerque, Rio Rancho, Santa Fe, and Central New Mexico", group: "West" },

  // Canada
  toronto:      { label: "Toronto & GTA", description: "Toronto, Brampton, Mississauga, Scarborough, Markham, and Hamilton", group: "Canada" },
  vancouver:    { label: "Vancouver & Surrey", description: "Vancouver, Surrey, Burnaby, Richmond, Langley, and Abbotsford", group: "Canada" },
  calgary:      { label: "Calgary", description: "Calgary, Saddleridge, Sunridge, and Airdrie, Alberta", group: "Canada" },
  edmonton:     { label: "Edmonton", description: "Edmonton, Mill Woods, St. Albert, and Sherwood Park, Alberta", group: "Canada" },
  ottawa:       { label: "Ottawa", description: "Ottawa, Nepean, Barrhaven, Kanata, and Orleans, Ontario", group: "Canada" },
  montreal:     { label: "Montreal", description: "Montreal, Parc-Extension, West Island, Laval, and Brossard, Quebec", group: "Canada" },
  winnipeg:     { label: "Winnipeg", description: "Winnipeg, Pembina Highway, and Manitoba", group: "Canada" },

  // United Kingdom
  london:       { label: "London", description: "Greater London, Southall, Wembley, Harrow, Ilford, Tooting, Brick Lane, Slough, and Reading", group: "United Kingdom" },
  birminghamuk: { label: "Birmingham, UK", description: "Birmingham's Balti Triangle, Wolverhampton, Coventry, Walsall, Solihull, and the West Midlands", group: "United Kingdom" },
  manchester:   { label: "Manchester", description: "Manchester's Curry Mile, Rusholme, Oldham, Bolton, Stockport, Blackburn, and Greater Manchester", group: "United Kingdom" },
  leeds:        { label: "Leeds & Bradford", description: "Bradford, Leeds, Sheffield, Huddersfield, Dewsbury, Wakefield, and Yorkshire", group: "United Kingdom" },
  leicester:    { label: "Leicester & East Midlands", description: "Leicester's Golden Mile, Nottingham, Derby, Loughborough, and Northampton", group: "United Kingdom" },
  glasgow:      { label: "Glasgow", description: "Glasgow, Pollokshields, West End, Paisley, and West Scotland", group: "United Kingdom" },
  edinburgh:    { label: "Edinburgh", description: "Edinburgh, Leith, Livingston, Dundee, and East Scotland", group: "United Kingdom" },
  liverpool:    { label: "Liverpool", description: "Liverpool, Birkenhead, Wirral, Chester, and Preston", group: "United Kingdom" },
  bristol:      { label: "Bristol & Cardiff", description: "Bristol, Cardiff, Bath, Newport, Swindon, and the Southwest", group: "United Kingdom" },
  newcastle:    { label: "Newcastle", description: "Newcastle upon Tyne, Gateshead, Sunderland, and Middlesbrough", group: "United Kingdom" },

  // Singapore
  singapore:    { label: "Singapore", description: "Little India, Orchard, Chinatown, Katong, Tampines, Jurong, and across Singapore", group: "Singapore" },
};
