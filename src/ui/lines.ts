// Everything the commentator can say, apart from the names. scripts/voice turns these into recordings.
/** Phrases by key. Each has several versions, picked at random. "!" lines are read with more energy. */
export const LINES = {
  welcome: ['Hello, and welcome to the match.', 'Good evening, and welcome.', 'Welcome along. It should be a good one.'],
  against: ['against'],
  start: ["And we're under way.", 'Off we go, then.', 'The referee blows, and the match begins.'],
  second: ['The second half is under way.', "And we're back under way."],
  extra: ['Extra time begins. Thirty more minutes.', 'Here we go, then. Extra time.'],
  extra2: ['The last fifteen minutes. Then, penalties.'],
  onball: ['on the ball.', 'looking for options.', 'takes a touch.', 'has some space here.', 'looks up.', 'moves it forward.'],
  wins: ['wins it back.', 'with a strong tackle.', 'takes it away.', 'reads it well.'],
  tackle: ['Good tackle!', 'Well won.', 'Great defending.'],
  shot: ['shoots!', 'has a go!', 'goes for goal!', 'with the shot!'],
  long: ['from distance!', 'tries his luck from range!'],
  goal: ['Goal!', "It's a goal!", "It's in the net!", 'Scores!'],
  finish: ['What a finish!', 'The keeper had no chance!', 'Listen to that crowd!', 'Brilliant!', 'That is a wonderful goal!'],
  setup: ['And a lovely assist, from'],
  save: ['Great save!', 'Saved!', 'What a stop!', 'The keeper keeps it out!'],
  saveby: ['with the save.', 'gets down well.', 'was equal to it.'],
  wide: ['Just wide!', 'Off target.', "That's gone wide.", 'No, not this time.'],
  sitter: ['That was a big chance!', 'That should have been a goal!'],
  block: ['Blocked!', 'Good block.', 'The defender gets in the way.'],
  corner: ['Corner kick.', 'Behind for a corner.', "That's a corner."],
  goalkick: ['Goal kick.', 'The keeper will restart.'],
  offside: ['Offside.', 'The flag is up.', "He's gone too early. Offside."],
  foul: ['Free kick.', 'The referee stops play.', "That's a foul."],
  freekick: ['A free kick, in a dangerous area.', 'This is a good position for a free kick.'],
  pen: ["Penalty! He's pointed to the spot!", 'It is a penalty!'],
  yellow: ["That's a yellow card.", 'Into the book.', 'Booked.'],
  second_yellow: ["That's a second yellow! He's off!"],
  red: ['Red card! Sent off!', "It's a red card!"],
  hurt: ["He's hurt, and he can't go on.", 'That looks like a bad one. He has to come off.'],
  knock: ['has taken a knock, but carries on.', 'is limping a little, but stays on.'],
  sub: ["There's a change being made.", 'A substitution.', 'Fresh legs coming on.'],
  comeson: ['comes on.'],
  half: ["And that's half time.", 'The whistle goes for half time.'],
  extrahalf: ["That's half time in extra time."],
  toextra: ["Ninety minutes gone, and nothing between them. It's extra time."],
  full: ["And that's full time!", "It's all over!"],
  winit: ['win it!', 'take the win!'],
  drawn: ['It ends all square.', 'Honours even.'],
  shootout: ["We can't separate them. It's penalties!"],
  steps: ['steps up.', 'to take.', 'places the ball.'],
  scored: ['Scores!', 'Into the net!', 'Tucked away!', 'No mistake!'],
  saved: ["It's saved!", 'The keeper saves it!'],
  missed: ["He's missed it!", 'Oh, he has missed!'],
  wonpens: ['win it on penalties!'],
  lead: ['lead.', 'are in front.'],
  pressure: ['are on top at the moment.', 'are seeing a lot of the ball.'],
  late: ['Into the last ten minutes.', 'Not long to go now.'],
  level: ['Nothing between these two so far.', 'It is still anybody\'s game.'],
  need: ['need a goal.'],
} as const;
export type Line = keyof typeof LINES;
/** Lines read with more energy than the rest. */
export const LOUD: Line[] = ['shot', 'long', 'goal', 'finish', 'save', 'wide', 'sitter', 'pen', 'red', 'second_yellow', 'shootout', 'scored', 'saved', 'missed', 'wonpens', 'winit', 'full', 'tackle', 'block'];
const NUM = ['nil', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
/** Spoken scores, larger number first, as commentators say them. */
export const scoreKey = (a: number, b: number) => `${Math.max(a, b)}-${Math.min(a, b)}`;
export function scoreLines(): Record<string, string> {
  const o: Record<string, string> = {}; for (let a = 0; a < 8; a++) for (let b = 0; b <= a; b++) o[`${a}-${b}`] = a === b ? (a ? `${NUM[a]} all.` : 'Nil nil.') : `${NUM[a]} ${NUM[b]}.`; return o;
}
/** What the player's shirt says, which is what the commentator calls them. */
export const surname = (name: string) => name.split(' ').slice(1).join(' ');
