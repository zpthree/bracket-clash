// These previews never contact the game server. The room, ballots, and results live on this page.
const $ = (selector, root = document) => root.querySelector(selector);
const all = (selector, root = document) => [...root.querySelectorAll(selector)];
const icon = name => `<svg class="icon" aria-hidden="true"><use href="#${name}"/></svg>`;
const crowd = count => Array.from({ length: count }, (_, index) => icon('av' + index)).join('');
const stage = $('.stage');
const site = $('.site');
const dialog = $('dialog');
const content = $('.dialog-content');
const toggleButtons = (key, active) => {
  for (const button of all(`[data-${key}]`)) {
    button.setAttribute('aria-pressed', String(button.dataset[key] === active));
  }
};

function selectVersion(name) {
  toggleButtons('version', name);
  for (const page of all('main')) page.hidden = page.id !== name;
  site.dataset.current = name;
  $('.how').textContent = { guide: 'How it works', vote: 'How to play', tree: 'See a bracket' }[name];
}

for (const button of all('[data-version]')) {
  button.onclick = () => selectVersion(button.dataset.version);
}
$('.phone').onclick = event => {
  const isPhone = stage.classList.toggle('narrow');
  event.currentTarget.setAttribute('aria-pressed', String(isPhone));
};
$('.code-bar .crowd').innerHTML = crowd(3);

const howTo = {
  host: [
    ['Pick a topic', 'Name your tournament and add 2–64 contenders. Type them in or paste a list.'],
    ['Invite your group', 'Share the six-character code. When everyone’s in the room, start the first matchup.'],
    ['Run the vote', 'Vote along with your guests. Set a timer, close voting yourself, or end it when everyone has voted.']
  ],
  guest: [
    ['Join the room', 'Enter the code your host sent you. Choose a display name and an avatar. No account needed.'],
    ['Pick a favorite', 'Everyone sees the same two contenders. Tap one to lock in your vote for that matchup.'],
    ['Watch the reveal', 'Scores stay hidden until voting closes. Winners advance, and you vote again until there’s a champion.']
  ]
};
function showRole(role) {
  toggleButtons('role', role);
  $('.plays').innerHTML = howTo[role].map(([title, copy]) => `<li><h3>${title}</h3><p>${copy}</p></li>`).join('');
}
for (const button of all('[data-role]')) button.onclick = () => showRole(button.dataset.role);
showRole('host');

const snacks = ['Popcorn', 'Nachos', 'Fries', 'Pretzel'];
const examples = {
  snacks: { names: snacks, votes: [[8, 3], [7, 4], [5, 6]] },
  movies: { names: ['Comedy', 'Action', 'Horror', 'Sci-fi'], votes: [[7, 2], [4, 5], [6, 3]] },
  music: { names: ['Jazz', 'Pop', 'Rock', 'Hip-hop'], votes: [[4, 9], [8, 5], [6, 7]] }
};

function showBracket(topic) {
  toggleButtons('topic', topic);
  const { names, votes } = examples[topic];
  function winner(pair, scores) {
    return pair[scores[0] > scores[1] ? 0 : 1];
  }
  function scoreCard(pair, scores, title) {
    const rows = pair.map((name, index) => {
      const won = name === winner(pair, scores);
      const art = topic === 'snacks' ? name.toLowerCase() : 'av' + names.indexOf(name);
      return `<div class="score row ${title !== 'Final' && won ? 'lead' : ''}">
        ${title !== 'Final' ? icon(art) : won ? icon('tick') : '<span class="icon"></span>'}
        ${name} <b>${scores[index]}</b></div>`;
    });
    return `<div class="micro">${title} <span>Votes</span></div>${rows.join('')}`;
  }
  const first = names.slice(0, 2);
  const second = names.slice(2);
  const finalists = [winner(first, votes[0]), winner(second, votes[1])];
  const champ = winner(finalists, votes[2]);
  $('.matches').innerHTML = `
    <div class="semifinal score-card">${scoreCard(first, votes[0], 'Semifinal 1')}</div>
    <div class="semifinal score-card">${scoreCard(second, votes[1], 'Semifinal 2')}</div>
    <div class="final score-card">
      <div class="champion">${icon('cup')}<div><span class="micro">Champion</span><strong>${champ}</strong></div></div>
      ${scoreCard(finalists, votes[2], 'Final')}
    </div>`;
  const runnerUp = finalists.find(name => name !== champ);
  $('.summary').textContent = `The two winners meet in the final. ${champ} beat ${runnerUp} ${Math.max(...votes[2])}–${Math.min(...votes[2])}.`;
}
for (const button of all('[data-topic]')) button.onclick = () => showBracket(button.dataset.topic);
showBracket('snacks');

let muted = false;
let audio;
function cue(notes) {
  if (muted || !window.AudioContext) return;
  audio ??= new AudioContext();
  if (audio.state === 'suspended') audio.resume();
  notes.forEach((hz, i) => {
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    const time = audio.currentTime + .075 * i;
    osc.type = 'triangle';
    osc.frequency.value = hz;
    gain.gain.setValueAtTime(.06, time);
    gain.gain.exponentialRampToValueAtTime(.0001, time + .14);
    osc.connect(gain).connect(audio.destination);
    osc.start(time);
    osc.stop(time + .15);
  });
}

// Four sample voters plus the visitor. Show scores only after the visitor votes.
function startDemo(panel, names = snacks, title = 'Snack Showdown') {
  const rounds = [names.slice(0, 2), names.slice(2), []];
  const ballots = [[2, 2], [1, 3], [2, 2]];
  function round(index, pick) {
    const revealed = pick !== undefined;
    const final = index === 2;
    const pair = rounds[index];
    const counts = ballots[index].map((n, i) => n + Number(i === pick));
    const winner = counts[0] > counts[1] ? 0 : 1;
    if (revealed && !final) rounds[2].push(pair[winner]);
    const label = final ? 'Champion' : 'Finalist';
    const next = final ? 'Play again' : index === 0 ? 'Next matchup' : 'Vote in final';
    panel.innerHTML = `
      <div class="ballot-top micro row">
        <span class="tag">Demo</span><span class="game-name"></span><span>Match ${index + 1} of 3</span>
      </div>
      <h2 tabindex="-1" aria-live="polite"></h2>
      <div class="options">
        ${pair.map((name, i) => `
          <button class="choice ${revealed ? (i === winner ? 'won' : 'lost') : ''}" ${revealed ? 'disabled' : ''}>
            ${icon(snacks.includes(name) ? name.toLowerCase() : 'av' + names.indexOf(name))}
            <span class="choice-name"></span>
            <span class="micro">${revealed ? counts[i] + (counts[i] === 1 ? ' vote' : ' votes') : 'Tap to vote'}</span>
          </button>`).join('')}
        <div class="vs">VS</div>
      </div>
      <div class="roll-call row">
        ${revealed
          ? `<span>5 of 5 voted</span><button class="small-button micro">${next} ${icon('arrow')}</button>`
          : `<div class="row"><div class="crowd">${crowd(5)}</div>4 of 5 voted</div><span class="micro">Your turn</span>`}
      </div>`;
    $('.game-name', panel).textContent = title;
    $('h2', panel).textContent = revealed ? `${label} • ${pair[winner]}` : 'Pick your favorite';
    all('.choice', panel).forEach((button, i) => {
      $('.choice-name', button).textContent = pair[i];
      button.onclick = () => {
        round(index, i);
        cue(final ? [523, 659, 784, 1046] : [587, 880]);
      };
    });
    if (revealed) {
      const advance = $('.roll-call button', panel);
      advance.onclick = () => {
        if (final) startDemo(panel, names, title);
        else round(index + 1);
        $('.choice', panel).focus({ preventScroll: true });
      };
      advance.focus({ preventScroll: true });
    }
  }
  round(0);
}
startDemo($('.demo-back .ballot'));

function openDialog(title, markup) {
  $('.dialog-bar span').textContent = title;
  content.innerHTML = markup;
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}
function previewGame(names, title) {
  openDialog('Practice bracket', '<div class="ballot"></div>');
  startDemo($('.ballot', content), names, title);
}
function createRoom() {
  openDialog('Host preview', `
    <h2>Build a bracket</h2>
    <p>Try a four-contender tournament with simulated voters. This preview stays on your device.</p>
    <form>
      <label class="micro" for="topic">Tournament name</label>
      <input id="topic" name="title" required maxlength="22" value="Snack Showdown">
      <div class="contenders">
        ${snacks.map((snack,i) => `<div><label class="micro" for="item${i}">Contender 0${i+1}</label>
          <input id="item${i}" name="contender" value="${snack}" maxlength="14" required></div>`).join('')}
      </div>
      <p class="note" role="status"></p>
      <button class="launch">Preview room ${icon('arrow')}</button>
    </form>`);
  $('form', content).onsubmit = event => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const entries = form.getAll('contender').map(name => name.trim());
    const title = form.get('title').trim();
    if (!title || entries.includes('')) {
      $('.note', content).textContent = 'Enter a tournament name and all four contenders.';
      return;
    }
    if (new Set(entries.map(name => name.toLowerCase())).size !== entries.length) {
      $('.note', content).textContent = 'Use a different name for each contender.';
      return;
    }
    openDialog('Host preview', `<h2></h2><p>In a live room, share this code with friends. Start when everyone’s in the lineup.</p>
      <div class="code-preview"><span class="micro">Sample code</span><b>K7MX4P</b></div>
      <div class="row"><div class="crowd">${crowd(5)}</div><b>5 in the room</b></div>
      <button class="launch">Start practice round ${icon('arrow')}</button>`);
    $('h2', content).textContent = title;
    $('.launch', content).onclick = () => previewGame(entries, title);
  };
}
function joinRoom(code = '') {
  openDialog('Guest preview', `
    <h2>Join a room</h2>
    <p>In a live game, your host shares a six-character code. Use K7MX4P to try Snack Showdown here.</p>
    <form>
      <label class="micro" for="roomcode">Room code</label>
      <input id="roomcode" name="code" required maxlength="6" pattern="[a-zA-Z0-9]{6}" autocomplete="off">
      <label class="micro" for="guest">Display name</label>
      <input id="guest" name="guest" required maxlength="24" placeholder="Your name">
      <div class="avatars" role="group" aria-label="Choose an avatar">${[0,1,2,3,4].map((i) =>
        `<button type="button" data-avatar="${i}" aria-label="${['Star','Ghost','Arch','Cloud','Triangle'][i]}" aria-pressed="${i===0}">${icon('av'+i)}</button>`).join('')}</div>
      <p class="note" role="status"></p>
      <button class="launch">Join demo ${icon('arrow')}</button>
    </form>`);
  $('#roomcode').value = code || 'K7MX4P';
  for (const button of all('[data-avatar]')) button.onclick = () => toggleButtons('avatar', button.dataset.avatar);
  $('form', content).onsubmit = event => {
    event.preventDefault();
    if ($('#roomcode').value.toUpperCase() !== 'K7MX4P') {
      $('.note', content).textContent = 'This preview only has one room. Enter K7MX4P to try it.';
      $('#roomcode').select();
      return;
    }
    const guest = $('#guest').value.trim() || 'Guest';
    const avatar = $('[data-avatar][aria-pressed=true]').dataset.avatar;
    openDialog('Guest preview', `<h2>Snack Showdown</h2><div class="welcome">${icon('av'+avatar)}<b></b></div>
      <p>In a live room, the host starts the tournament. Play a practice round here with four simulated voters.</p>
      <button class="launch">Start practice round ${icon('arrow')}</button>`);
    $('.welcome b').textContent = `${guest}, you’re in!`;
    $('.launch', content).onclick = () => previewGame();
  };
}
$('.code-form').onsubmit = event => {
  event.preventDefault();
  joinRoom($('input', event.currentTarget).value.toUpperCase());
};

function showFAQ() {
  const questions = [
    ['What can we put in a bracket?', 'Pick a topic and add 2–64 contenders. Try favorite snacks, songs for a road trip, or movies for tonight. The app pairs them up and handles any first-round byes.'],
    ['Does anyone need an account?', 'No. The host shares the room code. Guests enter it, choose a name and an avatar, and join the lineup.'],
    ['Who can vote?', 'Everyone in the room, including the host, can vote once per matchup. You can see how many people voted, but the scores stay hidden until voting closes.'],
    ['When does voting close?', 'The host can close voting, set a time limit, or have voting end when everyone has voted. Each winner advances until the final decides the champion.']
  ];
  openDialog('FAQ', `<h2>Common questions</h2>${questions.map(([q,a], i) =>
    `<details ${i ? '' : 'open'}><summary>${q}</summary><p>${a}</p></details>`).join('')}`);
}

const actions = {
  top: () => window.scrollTo({ top: 0 }),
  how: () => $('main:not([hidden]) .learn').scrollIntoView({ block: 'start' }),
  audio: () => {
    muted = !muted;
    $('.audio').innerHTML = icon(muted ? 'mute' : 'volume');
    $('.audio').setAttribute('aria-label', muted ? 'Turn on sounds' : 'Mute sounds');
    if (!muted) cue([520]);
  },
  demo: () => previewGame(),
  create: createRoom,
  join: () => joinRoom(),
  close: () => dialog.close(),
  faq: showFAQ
};
for (const button of all('[data-action]')) button.onclick = actions[button.dataset.action];
