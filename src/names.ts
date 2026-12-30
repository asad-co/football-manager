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
export function makeName(r: Rng): { name: string; nat: string } {
  const n = r.chance(.4) ? NATIONS[0] : r.pick(NATIONS);
  const a = r.pick(n.a), b = r.pick(n.b);
  const sep = n.name === 'Zahran' ? (a.length <= 3 && r.chance(.6) ? ' ' : '') : '';
  const last = sep ? a + ' ' + b[0].toUpperCase() + b.slice(1) : a + (a.slice(-1) === b[0] && 'aeiou'.includes(b[0]) ? b.slice(1) : b);
  return { name: r.pick(n.first) + ' ' + last, nat: n.name };
}
// name, short, code, colours, reputation, stadium, capacity, favourite formation, style
export const CLUBS: [string, string, string, string, string, number, string, number, string, string][] = [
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
