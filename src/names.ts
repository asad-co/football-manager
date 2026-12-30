import type { Rng } from './rng';
// Every nation, club and surname here is invented.
interface Nation { name: string; first: string[]; a: string[]; b: string[] }
const s = (t: string) => t.split(' ');
export const NATIONS: Nation[] = [
  { name: 'Albermoor', first: s('Callum Ellis Jude Rowan Miles Toby Reece Owen Fraser Corey Dale Kieran Lewis Harvey Nate'), a: s('Ash Thorn Hal Wex Brack Cold Fen Marl Stan Whit Hark Elder Pen Rook'), b: s('combe wick ley by stead worth more shaw den field croft low') },
  { name: 'Valdora', first: s('Dario Matteo Elio Renzo Fabio Nico Sandro Tullio Livio Gio Ciro Aldo Remo'), a: s('Vel Mar Cor Bel San Tor Fal Gri Pal Ven Ros Lam'), b: s('monte etti ardi olino acci essa andro izzi urno ello avani') },
  { name: 'Costa Brisa', first: s('Iker Mateo Hugo Rafa Tiago Bruno Caio Nilo Joaquin Davi Ruben Leandro Otavio'), a: s('Quin Cal Alv Mon Bar Sev Ol Per Zar Tav Lind Cam'), b: s('eiro andez osta ameda ivar oso eda anhas ueta ilho arez') },
  { name: 'Norvik', first: s('Lars Emil Sten Odin Aksel Joren Mikkel Viggo Halvar Rune Espen Nils'), a: s('Hald Stor Bjerk Lund Grim Skog Dal Vest Fjell Eng Kval Ros'), b: s('mark sen strand vik gaard berg dahl lund heim nes ström') },
  { name: 'Kesara', first: s('Kofi Amadi Sekou Idris Tunde Baako Jabari Moussa Femi Ousman Zuberi Lamin'), a: s('Ada Oko Man Dia Ban Kou Asa Nke Tra Sou Bo Ama'), b: s('deku koro mbe tara wusi lanke soro ndi bayo fana yemi') },
  { name: 'Ostravia', first: s('Milan Luka Andrej Tomas Viktor Pavel Goran Janek Marek Stefan Danilo Oleg'), a: s('Dra Kov Vuk Zel Bor Nov Mil Rad Sto Kra Per Hav'), b: s('covic anek ilov enko arin osz avic ulka ovnik islav') },
  { name: 'Hanari', first: s('Ren Haru Kaito Sora Jin Min Tae Daichi Riku Joon Shin Yuto'), a: s('Kuro Taka Mori Haya Sana Ishi Naka Fuji Oka Shira Mina'), b: s('mori zawa hara tani shiro nabe kura zaki no gawa') },
  { name: 'Zahran', first: s('Karim Yasin Samir Nabil Tariq Rayan Farid Hadi Zain Omar Bilal Idir'), a: s('Ben El Bou Ait Al Has Mah Dar'), b: s('karoui madhi zarif naceri tabari halim rashad ghazi souri') },
];
const join = (a: string, b: string, apart: boolean) => apart ? a + ' ' + b[0].toUpperCase() + b.slice(1) : a + (a.slice(-1) === b[0] && 'aeiou'.includes(b[0]) ? b.slice(1) : b);
/** Every surname a player can have. The commentator has a recording of each. */
export const surnames = () => [...new Set(NATIONS.flatMap(n => n.a.flatMap(a => n.b.flatMap(b => n.name === 'Zahran' && a.length <= 3 ? [join(a, b, false), join(a, b, true)] : [join(a, b, false)]))))];
export function makeName(r: Rng, home = 'Albermoor'): { name: string; nat: string } {
  const n = r.chance(.45) ? NATIONS.find(x => x.name === home)! : r.pick(NATIONS);
  const a = r.pick(n.a), b = r.pick(n.b);
  const last = join(a, b, n.name === 'Zahran' && a.length <= 3 && r.chance(.6));
  return { name: r.pick(n.first) + ' ' + last, nat: n.name };
}
// name, short, code, colours, reputation, stadium, capacity, favourite formation, style
type ClubRow = [string, string, string, string, string, number, string, number, string, string];
export const CLUBS: ClubRow[] = [
  ['Royal Halvern', 'Halvern', 'HAL', '#5b1f8a', '#f2c230', 80, 'The Regent', 58000, '4-3-3', 'Possession'],
  ['Kingsmere United', 'Kingsmere', 'KIN', '#c8202f', '#ffffff', 79, 'Mere Park', 61000, '4-2-3-1', 'High Press'],
  ['Port Calder City', 'Port Calder', 'PCC', '#1c7fc4', '#ffffff', 77, 'Harbour Bowl', 47000, '4-3-3', 'High Press'],
  ['Draymoor Athletic', 'Draymoor', 'DRA', '#111820', '#e8452c', 74, 'Foundry Road', 42000, '4-4-2', 'Wing Play'],
  ['Ferncastle', 'Ferncastle', 'FER', '#0b6b46', '#ffffff', 73, 'Castle Meadow', 38000, '4-2-3-1', 'Balanced'],
  ['Eastmarch Wanderers', 'Eastmarch', 'EAS', '#e87f1a', '#1a1a1a', 71, 'The Marches', 34000, '3-5-2', 'Counter'],
  ['Saltby Town', 'Saltby', 'SAL', '#123f7a', '#8fd0f0', 70, 'Pierhead', 29000, '4-1-4-1', 'Balanced'],
  ['Wrenfield Rovers', 'Wrenfield', 'WRE', '#8c1538', '#9fd3ea', 69, 'Orchard Lane', 31000, '4-4-2', 'Counter'],
  ['Northgate Albion', 'Northgate', 'NOR', '#17326b', '#ffffff', 68, 'Gate Lane', 27000, '5-3-2', 'Park the Bus'],
  ['Thornbury Vale', 'Thornbury', 'THO', '#f0d21d', '#0c5a35', 67, 'Vale Park', 24000, '4-3-3', 'Wing Play'],
  ['Millhaven', 'Millhaven', 'MIL', '#6d7f8c', '#c8202f', 66, 'Weir Street', 22000, '4-4-2 Diamond', 'Possession'],
  ['Oakhurst Rangers', 'Oakhurst', 'OAK', '#2a5bd7', '#f04e23', 65, 'Acorn Ground', 21000, '3-4-3', 'High Press'],
  ['Brackwater', 'Brackwater', 'BRA', '#0a7d8c', '#ffffff', 64, 'Tidewall', 25000, '4-2-3-1', 'Balanced'],
  ['Stonebeck City', 'Stonebeck', 'STO', '#a31f24', '#f2c230', 62, 'Quarry Road', 23000, '4-4-2', 'Wing Play'],
  ['Marlow Heath', 'Marlow', 'MAR', '#2f8f3a', '#111111', 61, 'The Heath', 18000, '4-1-4-1', 'Counter'],
  ['Fenwick Orient', 'Fenwick', 'FEN', '#e6e6e6', '#c8202f', 60, 'Lantern Street', 17000, '4-3-3', 'Possession'],
  ['Holloway Spa', 'Holloway', 'HOL', '#7ec4e8', '#3a1f5c', 59, 'Pump Room End', 15000, '3-5-2', 'Balanced'],
  ['Cragside', 'Cragside', 'CRA', '#3b3f45', '#7ddc5a', 58, 'High Tor', 14000, '5-3-2', 'Park the Bus'],
  ['Lindale Forest', 'Lindale', 'LIN', '#14532d', '#f0d21d', 57, 'Greenwood', 16000, '4-4-2', 'Balanced'],
  ['Westerby Mariners', 'Westerby', 'WES', '#0d2b52', '#f0803c', 56, 'Lifeboat Road', 13000, '4-2-3-1', 'Counter'],
  ['Pellham Colliery', 'Pellham', 'PEL', '#1b1b1b', '#ffffff', 55, 'Pit Lane', 12000, '4-4-2', 'High Press'],
  ['Ravensford', 'Ravensford', 'RAV', '#4a2c82', '#ffffff', 54, 'Tower Hill', 11000, '3-4-3', 'Wing Play'],
  ['Summerleigh', 'Summerleigh', 'SUM', '#f28ab2', '#1b2440', 53, 'Pavilion Road', 9500, '4-3-3', 'Possession'],
  ['Dunmore Harriers', 'Dunmore', 'DUN', '#7a4a1e', '#f5d36b', 52, 'Drovers Field', 9000, '4-1-4-1', 'Counter'],
];

// The other four countries, strongest club first: name, short name, stadium. The first 12 start in the top league.
const ABROAD: string[][] = [
  ['Vellmonte|Vellmonte|Stadio Aurelio', 'Sporting Marardi|Marardi|Arena dei Venti', 'Corvessa 1904|Corvessa|Stadio del Porto', 'Torrazzi|Torrazzi|Campo Lungo', 'Falcassa|Falcassa|Stadio Falco', 'Virtus Griolino|Griolino|Via Nuova', 'Palanzi|Palanzi|La Conca', 'Rosavani|Rosavani|Stadio delle Rose', 'Lamandro|Lamandro|Lido Vecchio', 'Portofalco|Portofalco|Molo Nord', 'Castelmora|Castelmora|Rocca Alta', 'Montevira|Montevira|Stadio Collina',
   'Santorelli|Santorelli|Campo Santoro', 'Calvessa|Calvessa|Ponte Vecchia', 'Olmetta|Olmetta|Gli Olmi', 'Pietrarosa|Pietrarosa|La Cava', 'Serravento|Serravento|Passo del Vento', 'Acquafonda|Acquafonda|Le Fonti', 'Lunaverde|Lunaverde|Prato Verde', 'Fontescura|Fontescura|Bosco Scuro', 'Collegrano|Collegrano|I Granai', 'Rivasole|Rivasole|Riva Est', 'Brunaldi|Brunaldi|Vigna Grande', 'Casalento|Casalento|Campo Lento'],
  ['Atlético Quindosta|Quindosta|Estadio Marea', 'Real Alvosta|Alvosta|Estadio Corona', 'Deportivo Calameda|Calameda|La Alameda', 'Sevandeza|Sevandeza|Estadio Sur', 'União Zarosta|Zarosta|Campo do Farol', 'Tavilho|Tavilho|Ribeira Velha', 'Lindareza|Lindareza|El Mirador', 'Puerto Verano|Verano|Muelle Viejo', 'Marazul|Marazul|Las Olas', 'Costa Palmera|Palmera|Los Palmares', 'Vila Serena|Serena|Campo Sereno', 'San Telario|Telario|El Campanario',
   'Boca Alta|Boca Alta|La Boca', 'Peñaclara|Peñaclara|La Peña', 'Ribeira Sul|Ribeira|Campo da Ribeira', 'Cabo Viento|Viento|Punta Cabo', 'Monteluz|Monteluz|Cerro Luz', 'Las Garzas|Garzas|La Laguna', 'Arenal Norte|Arenal|Las Dunas', 'Palmadora|Palmadora|El Palmar', 'Ilha Clara|Ilha Clara|Praia Clara', 'Torremar|Torremar|La Torre', 'Campovela|Campovela|Las Velas', 'Riosombra|Riosombra|La Sombra'],
  ['Haldvik|Haldvik|Nordlys Arena', 'Stormark|Stormark|Stormhallen', 'Bjerksund|Bjerksund|Bjerk Park', 'Lundgaard|Lundgaard|Lunden', 'Grimstrand|Grimstrand|Strandbanen', 'Skogheim|Skogheim|Skogen', 'Dalmark|Dalmark|Dalbanen', 'Vestborg|Vestborg|Vestre Arena', 'Fjellborg|Fjellborg|Fjellbanen', 'Engvik|Engvik|Enga', 'Kvalstrand|Kvalstrand|Kvalbukta', 'Rosendahl|Rosendahl|Rosenbanen',
   'Nordhavn|Nordhavn|Havnen', 'Isfjell|Isfjell|Isbanen', 'Ulvdal|Ulvdal|Ulvehiet', 'Tindvik|Tindvik|Tinden', 'Havstrand|Havstrand|Sjøbanen', 'Ravnsborg|Ravnsborg|Ravnen', 'Elvheim|Elvheim|Elvebredden', 'Kaldmark|Kaldmark|Kaldbanen', 'Brennholt|Brennholt|Holtet', 'Svartvann|Svartvann|Vannkanten', 'Granheim|Granheim|Granlia', 'Solgaard|Solgaard|Solsiden'],
  ['Dynamo Vukograd|Vukograd|Stadion Vuk', 'Lokomotiv Kovarin|Kovarin|Stanica', 'Dravengrad|Dravengrad|Dravena Arena', 'Zelenovik|Zelenovik|Zeleni Park', 'Borislavl|Borislavl|Stadion Bora', 'Novarinsk|Novarinsk|Novi Stadion', 'Radovansk|Radovansk|Pod Goru', 'Stovenka|Stovenka|Stovena', 'Kraljin|Kraljin|Kralj Park', 'Perunovo|Perunovo|Perunov Polje', 'Havranik|Havranik|Havran Stadion', 'Zlatogor|Zlatogor|Zlatna Dolina',
   'Metalist Drenov|Drenov|Livnica', 'Torpedo Kamenik|Kamenik|Kamen Most', 'Bistrovka|Bistrovka|Bistra', 'Orlovik|Orlovik|Orlovo Gnezdo', 'Sokolnik|Sokolnik|Sokol Park', 'Tvrdava|Tvrdava|Stara Tvrdava', 'Crnavoda|Crnavoda|Crna Reka', 'Jasenik|Jasenik|Pod Jasen', 'Vranograd|Vranograd|Vrana', 'Rudar Stolin|Stolin|Rudnik', 'Belomost|Belomost|Beli Most', 'Kostenets SK|Kostenets|Kostanj'],
];
/** All 24 clubs of a country. Clubs abroad borrow colours, crowd size and playing style from the lists above, mixed so no two in a league match. */
export function clubsOf(country: number, rep: number): ClubRow[] {
  if (country === 0) return CLUBS;
  return ABROAD[country - 1].map((t, i) => {
    const [name, short, stadium] = t.split('|'), k = CLUBS[(i * 7 + country * 5) % 24], base = CLUBS[i], st = CLUBS[(i * 5 + country * 7) % 24];
    return [name, short, short.replace(/ /g, '').slice(0, 3).toUpperCase(), k[3], k[4], base[5] + rep, stadium, Math.round(base[7] * (1 - country * .04) / 500) * 500, st[8], st[9]];
  });
}
