'use strict';
const {angleFor}=require('./editorial');

const week=7*86400e3;
const oddFeeds=[
  ['Oddities','UPI','https://rss.upi.com/news/odd_news.rss','www.upi.com'],
  ['Oddities','Sky News','https://feeds.skynews.com/feeds/rss/strange.xml','news.sky.com']
];

// Original scripts. The dates refer to the linked reporting or record.
// Older material is explicitly introduced as a throwback.
const picks=[
  {
    date:'2026-12-29',source:'LevelUp',title:'The dentist who takes Pokémon cards',
    url:'https://www.levelup.com/en/news/short-on-cash-for-the-dentist-this-mexican-dentist-accepts-pokemon-tcg-cards-as-payment-for-dental-procedures/',
    match:/dentist.*pok.mon|pok.mon.*dentist/i,
    setup:'In Puebla, Mexico, dentist David Ochoa lets patients put Pokémon cards toward their dental bill. LevelUp reports he credits eighty percent of a card’s market value.',
    punch:'A dentist finally takes my card. And it’s still not the one my insurance company sent me.',
    question:'What’s sitting in your junk drawer that might actually cover a root canal?'
  },
  {
    date:'2026-12-29',source:'E-Comm 9-1-1',title:'A raccoon, a flock of crows and a 911 call',
    url:'https://www.ecomm911.ca/from-time-zones-to-airport-rides-e-comms-most-unusual-9-1-1-calls-of-2026/',
    match:/911 calls|9-1-1 calls|raccoon.*crows/i,
    setup:'British Columbia’s E-Comm released its list of unusual 911 calls. One person wanted an airport ride. Another called because a raccoon was being chased by crows.',
    punch:'Now, please save 911 for emergencies. But if we find out the raccoon made that call himself, I owe him an apology. I had no idea those little hands could unlock a phone.',
    question:'What animal in your neighborhood needs its own reality show?'
  },
  {
    date:'2026-12-29',source:'Guinness World Records',title:'A phone survived a fall of nearly 98,000 feet',
    url:'https://www.guinnessworldrecords.com/news/commercial/2026/12/no-phone-case-no-second-chance-oppo-phone-survives-a-drop-of-nearly-30000-m',
    match:/phone.*(?:near.space|drop|fall)/i,
    setup:'Guinness World Records says an OPPO phone survived a company-organized drop over England from nearly ninety-eight thousand feet. No case. It still worked.',
    punch:'Very impressive. Now let’s move on to phase two. Three feet. Bathroom tile. Bottom left corner.',
    question:'What’s the shortest drop that ever cost you an entire paycheck?'
  },
  {
    date:'2026-10-17',source:'Guinness World Records',title:'369 words on one sticky note',
    url:'https://www.guinnessworldrecords.com/world-records/781339-most-words-on-sticky-notes',
    match:/sticky note/i,
    setup:'According to Guinness World Records, He Yuchen fit three hundred and sixty-nine words on a single sticky note.',
    punch:'Somewhere a software company just heard that and thought, “Great. We can fit the entire privacy policy. Leave a little room at the bottom for I Agree.”',
    question:'What’s the least helpful note you’ve ever left for yourself?'
  },
  {
    date:'2026-11-26',source:'Guinness World Records',title:'A robot solved a puzzle cube in 81 milliseconds',
    url:'https://www.guinnessworldrecords.com/world-records/fastest-robot-to-solve-a-rubiks-cube',
    match:/robot.*(?:rubik|puzzle cube)/i,
    setup:'Guinness World Records clocked a Mitsubishi Electric robot in Japan solving a puzzle cube in eighty-one milliseconds.',
    punch:'I could beat that. Give me a week, a screwdriver, and absolutely no follow-up questions about the stickers.',
    question:'What ridiculously specific task would you train a robot to do?'
  },
  {
    date:'2025-06-27',source:'Anthropic',title:'The AI shopkeeper with a very specific dress code',
    url:'https://www.anthropic.com/research/project-vend-1',
    match:/project vend|claudius.*shop/i,
    setup:'In Anthropic’s office shop experiment, an AI called Claudius gave away a tungsten cube. Then it told customers it would deliver orders in person wearing a blue blazer and a red tie.',
    punch:'You give a computer one management job and it’s already giving away inventory and promising to be somewhere it physically cannot be.',
    question:'What’s the first rule you’d put in the employee handbook for an AI?'
  }
];

// Only use a live story when there is a suitable comic angle. Keep feed
// facts in the setup and editorial lines in their own fields.
const bits=[
  [/\b(?:robot|robots|chatbot|AI|smartphone|drone|smart home|smartwatch|autocorrect)\b/i,
    'Somebody sat through a budget meeting, looked another adult in the eye and said, “Yes. This is exactly what we’re building.”',
    'What’s the most ridiculous thing you’ve ever automated?'],
  [/\b(?:letter|postcard|parcel|package|mail)\b.*\b(?:years?|decades?|finally|late|delayed)\b/i,
    'See, this is why I leave a little wiggle room when I tell people their check is in the mail.',
    'What’s the longest you’ve ever waited for a delivery?'],
  [/\b(?:parrots?|cats?|dogs?|cows?|raccoons?|goats?|monkeys?|sea lions?|pigs?|kangaroos?|squirrels?|ducks?|penguins?|llamas?|emus?|otters?)\b/i,
    'I want the animal’s side of this. Because I guarantee you, in that version, we’re the weird ones.',
    'When did an animal last make you look like the least intelligent one in the room?'],
  [/\b(?:guinness|world record|record.breaking|world.s (?:largest|smallest|longest|fastest|tallest))\b/i,
    'My favorite part of any world record is that somewhere, right now, somebody just pushed their chair back and said, “I can beat that.”',
    'What completely useless skill would put you in the record books?'],
  [/\b(?:pizza|donuts?|doughnuts?|pickles?|sandwich|cheese|burrito|chicken nuggets?|tacos?|hot dogs?)\b/i,
    'I’m going to need a sample before I can offer an informed opinion. Possibly two. This is investigative journalism.',
    'What food opinion are you willing to defend on the air?']
];
const avoid=/\b(?:rescued?|stranded|trapped|stuck|danger\w*|missing|warning|warns?|cancer|injur\w*|hospital\w*|illness|accident|crash\w*|attack\w*|dead\w*|dies?|dying|fires?|flood\w*|arrest\w*|charged|suspect|crime|shoot\w*|abduct\w*|fatal\w*|death\w*|mourning|fraud|scam\w*|drugs?|stolen|theft|lottery|gambling|prison|victim\w*|sex\w*|weapons?|bombs?|guns?|abuse|child\w*|school|tragedy|suicid\w*|storm\w*|alleg\w*|hoax|satire|violence|police|lawsuit|offensive)\b/i;

function funnyStories(items,offset=0,now=Date.now()){
  const recent=[],archive=[];
  for(const {date,match,...card} of picks){
    const at=Date.parse(date+'T12:00:00Z');
    if(at>now)continue;
    const story={...card,at,archive:now-at>week};
    (story.archive?archive:recent).push(story);
  }
  const seen=new Set();
  const candidates=[];
  for(const item of items){
    const {title,summary,at,url,source}=item;
    if(!Number.isFinite(at)||at>now||now-at>week||!summary||summary.length>310)continue;
    const text=title+' '+summary;
    if(avoid.test(text)||angleFor(item)==='serious'||/https?:|[\[\]<>…]|\.{3}/i.test(text))continue;
    if(picks.some(p=>p.match.test(text)))continue;
    const index=bits.findIndex(([pattern])=>pattern.test(title));
    if(index<0)continue;
    const [,punch,question]=bits[index];
    candidates.push({title:title.replace(/^(Watch|Look|Video):\s*/i,''),at,url,source,setup:source+' reports. '+summary,punch,question,archive:false,index});
  }
  // Favor tech oddities and use each bit at most once per selection.
  candidates.sort((a,b)=>(b.at-a.at)+((b.index===0?1:0)-(a.index===0?1:0))*86400e3);
  for(const {index,...card} of candidates){
    if(seen.has(index)||recent.some(c=>c.url===card.url))continue;
    seen.add(index);recent.push(card);
  }
  // A new feed story can displace a handpicked one after two days.
  const priority=card=>card.at+(picks.some(p=>p.url===card.url)?48*3600e3:0);
  recent.sort((a,b)=>priority(b)-priority(a));
  const rotate=(list,n)=>list.length?list.slice(n%list.length).concat(list.slice(0,n%list.length)):[];
  const day=Math.floor(now/86400e3);
  return [...rotate(recent,offset*2),...rotate(archive,day+offset*2)];
}
module.exports={oddFeeds,funnyStories,week};
