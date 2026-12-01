import type { Mood } from './types';

export interface SeedEcho {
  text: string;
  mood?: Mood;
  echoes?: SeedEcho[];
}

export interface SeedThread {
  text: string;
  mood: Mood;
  /** Days before "now" (0 = today). */
  day: number;
  /** Preferred local hour (0-23). */
  hour: number;
  echoes?: SeedEcho[];
}

export const NAMES = [
  'Aanya', 'Mateo', 'Priya', 'Jonas', 'Leila', 'Kofi', 'Mei', 'Arjun', 'Sofia', 'Noah',
  'Amara', 'Haruto', 'Zara', 'Diego', 'Ines', 'Tariq', 'Elif', 'Rohan', 'Nora', 'Kai',
  'Yuna', 'Omar', 'Clara', 'Ishaan', 'Freya', 'Malik', 'Ana', 'Theo', 'Sana', 'Lucas',
];

export const SEED_THREADS: SeedThread[] = [
  // ——— Today ———
  {
    text: 'Today I finally completed my first hackathon! 36 hours, two cold pizzas, and one app that actually works.',
    mood: 'excited', day: 0, hour: 9,
    echoes: [
      {
        text: 'I remember my first hackathon. I was so nervous, but it was amazing! Welcome to the club.',
        mood: 'nostalgic',
        echoes: [
          { text: 'Same here. The nerves never fully go away, but the friendships stay.', mood: 'grateful' },
        ],
      },
      { text: 'Cold pizza at 4am is a rite of passage. Congratulations!', mood: 'happy' },
      {
        text: 'This is the push I needed. Signing up for my first one next month.',
        mood: 'hopeful',
        echoes: [{ text: 'Do it. You will learn more in one weekend than in a semester.', mood: 'excited' }],
      },
    ],
  },
  {
    text: 'My grandmother learned to send voice notes. She sent me eleven of them this morning, all of her singing.',
    mood: 'grateful', day: 0, hour: 8,
    echoes: [
      { text: 'Eleven! This is the most wholesome thing I have read all week.', mood: 'happy' },
      { text: 'My nani does the same. I save every single one.', mood: 'nostalgic' },
    ],
  },
  { text: 'The barista remembered my name and my order. Small thing, but I felt like I belonged somewhere.', mood: 'happy', day: 0, hour: 7 },
  {
    text: 'Planted tomato seeds on my balcony. First time growing anything that is not a houseplant.',
    mood: 'hopeful', day: 0, hour: 11,
    echoes: [{ text: 'Talk to them a little every day. Mine grew like crazy last summer.', mood: 'happy' }],
  },
  {
    text: 'Ran 5k without stopping. Six months ago I could not run to the bus stop.',
    mood: 'excited', day: 0, hour: 6,
    echoes: [
      { text: 'Six months of showing up. That is the real win here.', mood: 'grateful' },
      { text: 'Currently at the bus-stop stage. Saving this for motivation.', mood: 'hopeful' },
    ],
  },
  { text: 'Found a twenty in a coat I have not worn since last winter. Past me is a legend.', mood: 'happy', day: 0, hour: 13 },
  {
    text: 'My little brother called just to say he passed his driving test. He wanted me to be the first to know.',
    mood: 'grateful', day: 0, hour: 15,
    echoes: [{ text: 'Being someone’s first phone call is an honour.', mood: 'grateful' }],
  },
  { text: 'Sunset painted the whole street orange and every single person stopped to look up.', mood: 'happy', day: 0, hour: 18 },
  {
    text: 'Got the scholarship. I read the email five times to make sure it was real.',
    mood: 'excited', day: 0, hour: 12,
    echoes: [
      { text: 'Six times would have been reasonable too. Congratulations!', mood: 'happy' },
      { text: 'I remember that exact feeling. Enjoy every second of it.', mood: 'nostalgic' },
    ],
  },
  { text: 'A stranger on the train lent me her umbrella and said “give it to the next person who needs it.”', mood: 'grateful', day: 0, hour: 16 },
  { text: 'Started reading again after two years. Forty pages before I noticed the time.', mood: 'hopeful', day: 0, hour: 21 },

  // ——— Yesterday ———
  {
    text: 'Played my dad’s old guitar for the first time. It still smells like his cupboard.',
    mood: 'nostalgic', day: 1, hour: 20,
    echoes: [
      { text: 'Objects remember people. That guitar is lucky to be played again.', mood: 'grateful' },
      { text: 'I learned on my mother’s piano. Some songs only sound right on old wood.', mood: 'nostalgic' },
    ],
  },
  { text: 'My code compiled on the first try. I do not trust it, but I am happy.', mood: 'happy', day: 1, hour: 10,
    echoes: [{ text: 'Never trust it. Celebrate it anyway.', mood: 'happy' }] },
  {
    text: 'Our street had a power cut, so everyone brought candles outside and we ended up having dinner together.',
    mood: 'grateful', day: 1, hour: 19,
    echoes: [{ text: 'Sometimes the lights need to go out for people to see each other.', mood: 'hopeful' }],
  },
  { text: 'First day at the new job. Nobody knows I am terrified, and the team is lovely.', mood: 'hopeful', day: 1, hour: 9 },
  { text: 'Watched my daughter ride her bike without training wheels. She did not look back once.', mood: 'excited', day: 1, hour: 17,
    echoes: [
      { text: 'Not looking back is the best and worst part of parenting.', mood: 'nostalgic' },
      { text: 'I can feel the wind in this one.', mood: 'happy' },
    ] },
  { text: 'Cooked my mum’s recipe from memory and it tasted exactly right.', mood: 'nostalgic', day: 1, hour: 13 },
  { text: 'It snowed for ten minutes. Just enough to make the whole office run to the windows.', mood: 'happy', day: 1, hour: 15 },

  // ——— Two days ago ———
  {
    text: 'Told my therapist I had a good week and meant it.',
    mood: 'hopeful', day: 2, hour: 14,
    echoes: [
      { text: 'Meaning it is everything. Proud of you, stranger.', mood: 'grateful' },
      { text: 'Hoping my good week is close behind yours.', mood: 'hopeful' },
    ],
  },
  { text: 'Adopted a very old, very grumpy cat. He sat on my lap after three hours. I am honoured.', mood: 'happy', day: 2, hour: 18,
    echoes: [{ text: 'Grumpy old cats give the most earned affection.', mood: 'happy' }] },
  { text: 'Finished the 1000-piece puzzle my grandfather and I started before he moved away.', mood: 'nostalgic', day: 2, hour: 21 },
  { text: 'My students clapped when I finally pronounced their names right.', mood: 'grateful', day: 2, hour: 11 },
  { text: 'Booked tickets to see the northern lights. It has been on my list since I was nine.', mood: 'excited', day: 2, hour: 22,
    echoes: [{ text: 'Go in March if you can. And bring hand warmers.', mood: 'hopeful' }] },
  { text: 'Fixed the leaking tap myself with one video and a lot of courage.', mood: 'happy', day: 2, hour: 8 },

  // ——— Three days ago ———
  {
    text: 'My best friend and I talked for four hours like no time had passed since school.',
    mood: 'nostalgic', day: 3, hour: 20,
    echoes: [
      { text: 'The friendships that pause and resume perfectly are the rarest.', mood: 'grateful' },
      { text: 'Texting mine right now because of this.', mood: 'hopeful', echoes: [{ text: 'Did they reply?', mood: 'excited' }] },
    ],
  },
  { text: 'Got a handwritten letter in the post. An actual letter, with a stamp.', mood: 'grateful', day: 3, hour: 12 },
  { text: 'Danced in the kitchen while the pasta boiled. Nobody saw. It was perfect.', mood: 'happy', day: 3, hour: 19 },
  { text: 'Submitted my first open-source pull request and the maintainer said thank you.', mood: 'excited', day: 3, hour: 15,
    echoes: [{ text: 'Maintainers who say thank you keep the whole internet running.', mood: 'grateful' }] },
  { text: 'The doctor said the scan is clear.', mood: 'hopeful', day: 3, hour: 10,
    echoes: [
      { text: 'Breathing out with you.', mood: 'grateful' },
      { text: 'Best five words in any language.', mood: 'hopeful' },
    ] },

  // ——— Four days ago ———
  { text: 'Woke up before the alarm, rested, with sunlight on the ceiling.', mood: 'happy', day: 4, hour: 7 },
  { text: 'Taught my mum how to use video calls. Now she calls me to show me her plants.', mood: 'grateful', day: 4, hour: 18,
    echoes: [{ text: 'Plant tours are the best kind of call.', mood: 'happy' }] },
  { text: 'Found my childhood drawings in a box. Apparently I wanted to be an astronaut and a baker.', mood: 'nostalgic', day: 4, hour: 16,
    echoes: [{ text: 'Space croissants. Still possible.', mood: 'excited' }] },
  { text: 'Passed the exam I failed last year. Same subject, different me.', mood: 'excited', day: 4, hour: 13 },
  { text: 'Saw a family of ducks cross the road while traffic waited patiently.', mood: 'happy', day: 4, hour: 9 },

  // ——— Five days ago ———
  { text: 'Moved into my first apartment. No furniture yet, just a mattress and a lot of hope.', mood: 'hopeful', day: 5, hour: 19,
    echoes: [
      { text: 'The mattress-on-the-floor era is secretly the best one.', mood: 'nostalgic' },
      { text: 'Get a plant first. Furniture can wait.', mood: 'happy' },
    ] },
  { text: 'A kid at the park asked if I was a superhero because of my wheelchair’s blue lights. I said yes.', mood: 'happy', day: 5, hour: 15 },
  { text: 'Thanked the bus driver and he said nobody had done that all week. He smiled the whole route.', mood: 'grateful', day: 5, hour: 8 },
  { text: 'Heard the song from my wedding in a supermarket and slow danced with my husband by the cereal.', mood: 'nostalgic', day: 5, hour: 12 },
  { text: 'Signed up for pottery class. My first bowl looks like a hat. I love it.', mood: 'excited', day: 5, hour: 20 },
];

/** Texts the live sky uses when visitors appear in demo mode. */
export const LIVE_MOMENTS: { text: string; mood: Mood }[] = [
  { text: 'My plant grew a new leaf overnight. I checked twice.', mood: 'happy' },
  { text: 'A friend sent me a song saying “this reminded me of you.” It is my new favourite.', mood: 'grateful' },
  { text: 'Finally booked the trip I have been talking about for three years.', mood: 'excited' },
  { text: 'Had a hard conversation and it went better than I imagined.', mood: 'hopeful' },
  { text: 'Smelled rain on hot pavement and was eight years old again for a second.', mood: 'nostalgic' },
  { text: 'My dog learned to high-five. We are both very proud.', mood: 'happy' },
  { text: 'Someone held the lift for me and asked about my day, and actually listened.', mood: 'grateful' },
  { text: 'Got the callback for the second interview!', mood: 'excited' },
  { text: 'First warm evening of the year. Ate dinner on the steps.', mood: 'happy' },
  { text: 'My son said “thank you” without being reminded.', mood: 'grateful' },
  { text: 'Wrote the first page of the novel I keep promising myself.', mood: 'hopeful' },
  { text: 'Found the cassette my brother and I recorded as kids. We were terrible singers.', mood: 'nostalgic' },
  { text: 'The bakery had one last cinnamon roll and it was mine.', mood: 'happy' },
  { text: 'Swam in the sea before work. Cold, bright, perfect.', mood: 'excited' },
  { text: 'Two years sober today.', mood: 'hopeful' },
];

export const LIVE_ECHOES: { text: string; mood: Mood }[] = [
  { text: 'This made my whole evening. Thank you for sharing it.', mood: 'grateful' },
  { text: 'I felt this one. Something similar happened to me last spring.', mood: 'nostalgic' },
  { text: 'Keeping this star in my pocket for the rest of the week.', mood: 'happy' },
  { text: 'Moments like this are why I open this sky every night.', mood: 'hopeful' },
  { text: 'I needed to read exactly this today.', mood: 'grateful' },
  { text: 'This is so lovely. Wishing you a hundred more like it.', mood: 'happy' },
  { text: 'Same thing happened to me once. Still makes me smile years later.', mood: 'nostalgic' },
  { text: 'Celebrating with you from the other side of the world!', mood: 'excited' },
];
