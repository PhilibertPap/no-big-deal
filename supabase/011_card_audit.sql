-- 011: card audit (grid in the project doc "Règles des cartes"). Hides cards that fail it; nothing is deleted:
-- re-tick Active in admin › Cards to bring one back.
update public.cards set active = false where id in (
  -- no real reason / announces the dare
  's-cafe-on-the-house', 's-cafe-behind-the-counter', 's-street-one-euro', 's-street-sell-it',
  's-shop-backstage', 's-shop-shop-assistant', 's-shop-try-it-at-home', 's-transport-your-seat',
  's-shop-one-banana',
  -- performance / making a show of yourself
  's-street-busker', 's-transport-next-station', 's-party-the-mic', 's-gym-lead-the-warm-up',
  's-cafe-sung-order', 's-cafe-round-of-applause', 's-class-standing-ovation', 's-class-theme-day',
  's-street-rate-my-walk', 's-street-street-reporter', 's-street-camera-crew', 's-street-squad-photo',
  's-shop-the-announcement', 's-shop-mannequin', 's-shop-photoshoot', 's-transport-tour-guide',
  's-transport-good-morning-everyone', 's-party-palm-reading', 's-party-dance-off', 's-party-red-carpet',
  's-party-conga', 's-street-air-guitar', 's-street-award-ceremony', 's-home-random-birthday',
  's-gym-hype-man', 's-gym-cheer-squad', 's-gym-victory-pose', 's-cafe-cheers',
  -- gimmick imposed on a stranger (rate /10, games, props)
  's-class-rate-my-doodle', 's-cafe-rate-the-art', 's-shop-rate-the-shirt', 's-party-dance-battle',
  's-cafe-rate-our-order', 's-party-settle-our-debate', 's-street-guess-my-job', 's-class-trivia',
  's-class-autograph', 's-class-settle-it', 's-class-riddle', 's-class-better-title',
  's-library-book-oracle', 's-library-dragon-cookbook', 's-library-whisper-review', 's-library-shoe-based-advice',
  's-cafe-bad-joke', 's-cafe-foam-art', 's-cafe-name-a-drink', 's-cafe-pastry-judge',
  's-cafe-napkin-fortune', 's-cafe-tasting-notes', 's-street-rock-paper-scissors', 's-street-superhero-name',
  's-street-forecast', 's-street-movie-of-my-life', 's-street-high-five', 's-street-quick-poll',
  's-street-name-my-bag', 's-street-autograph-in-advance', 's-street-guess-the-song', 's-street-thumb-war',
  's-street-imaginary-dog', 's-street-count-to-ten', 's-shop-guess-the-total', 's-shop-style-check',
  's-shop-stylist-swap', 's-transport-lucky-numbers', 's-transport-guess-my-name', 's-transport-thirty-second-portrait',
  's-party-pass-it-on', 's-gym-count-my-reps', 's-gym-arm-wrestling', 's-gym-pep-talk',
  's-home-pizza-art'
);
