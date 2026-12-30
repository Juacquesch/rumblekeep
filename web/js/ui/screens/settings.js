// Sound, comfort, updates and resetting.
import { h, clear, bar } from '../dom.js';
import { app, register, header, rerender, save, toast, confirmBox, flushSave } from '../app.js';
import { appInfo, checkUpdate, installUpdate, toggleFullScreen, isNative } from '../../platform.js';
import { setVolumes, play } from '../../audio/sound.js';
import { defaultProfile } from '../../core/profile.js';
import { refreshCalendar } from '../app.js';
import { howToPlay } from './help.js';

export async function lookForUpdate(quiet = false) {
  const res = await checkUpdate();
  if (res && !res.error && !res.unsupported) app.update = res;
  if (!quiet && res?.error) toast(res.error, 'bad');
  return res;
}

function updatePanel() {
  const box = h('section', { class: 'panel grow' });
  const notes = h('pre', { class: 'notes scroll' });
  const status = h('p', null);
  const actions = h('div', { class: 'row' });
  const progress = h('div', null);
  let version = '';

  const draw = () => {
    const u = app.update;
    clear(actions);
    clear(progress);
    notes.style.display = u?.notes ? '' : 'none';
    notes.textContent = u?.notes || '';
    if (!isNative) status.textContent = 'You are running in a browser. Updates are installed from inside the Mac app.';
    else if (!u) status.textContent = `You have version ${version}.`;
    else if (u.available) status.textContent = `Version ${u.latest} is available. You have ${u.current}.`;
    else status.textContent = `You have the newest version (${u.current}).`;
    if (!isNative) return;
    actions.append(h('button', {
      class: 'btn small plain',
      onclick: async () => {
        status.textContent = 'Checking…';
        const res = await lookForUpdate();
        draw();
        if (res?.error) status.textContent = res.error;
      },
    }, 'Check for updates'));
    if (u?.available) {
      actions.append(h('button', {
        class: 'btn gold',
        onclick: async () => {
          clear(actions);
          flushSave();
          const show = (stage, fraction) => {
            clear(progress);
            progress.append(bar(fraction, stage));
          };
          show('Starting…', 0);
          const res = await installUpdate(show);
          if (res?.error) {
            toast(res.error, 'bad');
            draw();
            status.textContent = res.error;
          } else {
            show('Restarting…', 1);
          }
        },
      }, `Download and install ${u.latest}`));
    }
  };

  box.append(h('h2', null, 'Updates'), status, progress, actions, notes);
  appInfo().then((info) => {
    version = info.version;
    draw();
  });
  draw();
  return box;
}

register('settings', (root, params) => {
  const p = app.profile;
  const s = p.settings;
  const slider = (label, key) => h('label', null, label, h('input', {
    type: 'range', min: '0', max: '1', step: '0.05', value: String(s[key]),
    oninput: (e) => {
      s[key] = Number(e.target.value);
      setVolumes(s.sfx, s.music);
      save();
    },
    onchange: () => play('coin'),
  }));
  const toggle = (label, key) => h('label', { class: 'check' }, h('input', {
    type: 'checkbox', checked: s[key],
    onchange: (e) => {
      s[key] = e.target.checked;
      save();
    },
  }), label);

  root.append(
    header('Settings', params.back),
    h('div', { class: 'columns' },
      h('section', { class: 'panel narrow' },
        h('h2', null, 'Comfort'),
        slider('Sound effects', 'sfx'),
        slider('Music', 'music'),
        toggle('Screen shake', 'shake'),
        h('div', { class: 'row wrap' },
          h('button', { class: 'btn small plain', onclick: toggleFullScreen }, 'Full screen'),
          h('button', { class: 'btn small plain', onclick: howToPlay }, 'How to play'),
          h('button', {
            class: 'btn small plain',
            onclick: () => {
              s.tutorialDone = false;
              save();
              toast('Battle tips will show again.');
            },
          }, 'Replay tips')),
        h('h2', null, 'Danger zone'),
        h('button', {
          class: 'btn small danger',
          onclick: async () => {
            if (!await confirmBox('Reset all progress?', 'Your castle, heroes, currencies and records will be erased.', 'Continue', 'danger')) return;
            if (!await confirmBox('Really erase everything?', 'This cannot be undone.', 'Erase', 'danger')) return;
            const keep = app.profile.settings;
            app.profile = defaultProfile();
            app.profile.settings = keep;
            refreshCalendar();
            save();
            rerender();
            toast('A fresh start.');
          },
        }, 'Reset progress')),
      updatePanel()),
  );
});
