// What the creatures say. Each has a few lines for firing, getting hurt and going down.
export const QUIPS = {
  bowyer: { fire: ['Sparkle time!', 'Dust you later!', 'Tinkerboom!'], hurt: ['My wings!', 'Rude!'], down: ['Clap… to revive me'] },
  cannoneer: { fire: ['BROM SMASH!', 'Big boom!', 'Catch!'], hurt: ['Ow. Again.', 'Brom felt that'], down: ['Brom nap now…'] },
  mason: { fire: ['Mind your heads!', 'Fresh mortar!', 'Gnome delivery!'], hurt: ['My hat!', 'Watch the beard!'], down: ['Tell my garden…'] },
  sharpshooter: { fire: ['Eyes on you!', 'Zap!', 'For justice!'], hurt: ['Not the cape!', 'Tis a scratch'], down: ['Sequel… pending'] },
  bombardier: { fire: ['Hee hee HEE!', 'Short fuse!', 'Catch, quick!'], hurt: ['Again! No, wait'], down: ['Worth it!'] },
  tinker: { fire: ['Digging in!', 'Which way is up?'], hurt: ['Too bright!', 'My goggles!'], down: ['Back underground…'] },
  alchemist: { fire: ['Ribbit reaction!', 'Do not drink!', 'Science!'], hurt: ['Croak!', 'My hat!'], down: ['Fascinating…'] },
  druid: { fire: ['Grow up!', 'Bloom!'], hurt: ['My leaves!', 'I felt a twig'], down: ['Compost me…'] },
  pyromancer: { fire: ['Toasty!', 'Feel the sizzle!'], hurt: ['Hot! Wait, no'], down: ['Fizzle…'] },
  frostweaver: { fire: ['Chill out!', 'Snow problem!'], hurt: ['Brr-utal', 'Yeti-ouch!'], down: ['Melting…'] },
  gale: { fire: ['Whoosh!', 'Your wish: WIND'], hurt: ['Poof!', 'Careful, smoke'], down: ['Back in the lamp…'] },
  drakekeeper: { fire: ['Rawr-r!', 'Egg away!'], hurt: ['Muuum!', 'Scale scratch'], down: ['Five more minutes…'] },
  stormcaller: { fire: ['Behold!', 'Thunder, darling!'], hurt: ['Not the mane!'], down: ['Still fabulous…'] },
  penguin: { fire: ['Roll with it!', 'Chill out!'], hurt: ['Brr-ouch!', 'My tummy!'], down: ['Slid off…'] },
  beekeeper: { fire: ['Buzz off!', 'Go on, girls'], hurt: ['Sticky!', 'Oof, my honey'], down: ['Hibernating…'] },
  starcaller: { fire: ['Make a wish!', 'Meow-teor!'], hurt: ['Hisss!', 'Rude.'], down: ['Eight lives left…'] },
  phoenix: { fire: ['Flame on!', 'Cheep cheep!'], hurt: ['Singed?!'], down: ['Back in a bit…'] },
};

export function quip(type, moment) {
  const lines = QUIPS[type]?.[moment];
  return lines ? lines[Math.floor(Math.random() * lines.length)] : null;
}
