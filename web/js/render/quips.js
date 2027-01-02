// What the creatures say. Each has a few lines for firing, getting hurt and going down.
export const QUIPS = {
  bowyer: { fire: ['Sparkle time!', 'Dust you later!', 'Tinkerboom!'], hurt: ['My wings!', 'Rude!'], down: ['Clap… to revive me'] },
  porcupine: { fire: ['Point taken!', 'Stick around!', 'In a row!'], hurt: ['Ow, my good side!', 'Prickly!'], down: ['Gone all soft…'] },
  cannoneer: { fire: ['BROM SMASH!', 'Big boom!', 'Catch!'], hurt: ['Ow. Again.', 'Brom felt that'], down: ['Brom nap now…'] },
  fox: { fire: ['Got you in my sights!', 'Straight and true!'], hurt: ['Not the tail!'], down: ['Missed one…'] },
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
  joey: { fire: ["G'day!", 'Comes right back!'], hurt: ['Crikey!'], down: ['Back to the pouch…'] },
  bunny: { fire: ['Hop to it!', 'Eat your carrots!'], hurt: ['My ears!', 'Eep!'], down: ['Down the hole…'] },
  raccoon: { fire: ['Found it!', 'Ooh, shiny!'], hurt: ['I was framed!'], down: ['Tell the bins…'] },
  puffer: { fire: ['Puff puff!', 'Personal space!'], hurt: ['Blub!', 'Deflating!'], down: ['Gone flat…'] },
  squirrel: { fire: ['Hold this!', 'Save it for later!'], hurt: ['Nuts!'], down: ['Buried it… where?'] },
  crab: { fire: ['Anchors away!', 'Come here, you!'], hurt: ['Mind the shell!'], down: ['Abandon castle…'] },
  bat: { fire: ['Bite-sized!', 'Night night!'], hurt: ['Too sunny!', 'Eek!'], down: ['Just hanging on…'] },
  worm: { fire: ['Under you!', 'Dig this!'], hurt: ['I only have one end!'], down: ['Back to the soil…'] },
  ghost: { fire: ['Boo!', 'Coming in!'], hurt: ['I felt that?!'], down: ['Again?'] },
  eel: { fire: ['Shocking!', 'Zzzap!'], hurt: ['Static cling!'], down: ['Flat battery…'] },
  turtle: { fire: ['Stay safe!', 'Bubble up!'], hurt: ['Right in the shell'], down: ['Slowly… going…'] },
  beaver: { fire: ['Timberrr!', 'Coming through!'], hurt: ['Mind the teeth!'], down: ['Dam it…'] },
  myconid: { fire: ['Deep breaths!', 'Spore-ly not!'], hurt: ['Bruised my cap!'], down: ['Gone to mulch…'] },
  stargazer: { fire: ['The stars say: duck', 'Hoo-rah!'], hurt: ['My lenses!'], down: ['Didn’t see that coming'] },
  voidjelly: { fire: ['Blorp.', 'Down you go.'], hurt: ['Wibble!'], down: ['…blip'] },
};

export function quip(type, moment) {
  const lines = QUIPS[type]?.[moment];
  return lines ? lines[Math.floor(Math.random() * lines.length)] : null;
}
