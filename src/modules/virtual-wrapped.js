import './virtual-wrapped.css';
import storage from './storage.js';
import * as ui from './ui.js';
import { renderSelectedPetIcon } from './pets.js';

const domain = ((location.hostname.includes('check') || location.hostname.includes('click') || location.hostname.includes('127')) ? `https://${location.hostname.includes('beta') ? 'beta.' : ''}api.check.vssfalcons.com` : `http://${document.domain}:5000`);
let opening = false;
let overlay = null;

async function request(markViewed = false) {
  const seatCode = storage.get('code');
  const password = storage.get('password');
  if (!seatCode || !password) throw new Error('Sign in with a seat code to view Virtual Wrapped.');
  const response = await fetch(domain + '/virtual_wrapped', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ seatCode, password, markViewed }),
  });
  if (!response.ok) throw new Error('Could not load Virtual Wrapped. Please try again.');
  const result = await response.json();
  if ((String(storage.get('code')) !== String(seatCode)) || storage.get('password') !== password) throw new Error('Your account changed. Please try again.');
  return result;
}

function nickname(stats) {
  const choices = [
    ['The Suggester', stats.suggestions / 3],
    ['The Problem Solver', stats.reports / 3],
    ['The Click Champion', stats.clicks / 100],
    ['The Homework Hero', stats.questions / 30],
    ['The Collector', (stats.themes + stats.pets) / 5],
    ['The Regular', (stats.attendanceDays >= 5) ? (stats.attendedDays / stats.attendanceDays) : 0],
    ['The Achiever', (stats.questions >= 5) ? (stats.correct / stats.questions) : 0],
  ];
  choices.sort((a, b) => b[1] - a[1]);
  return (choices[0][1] > 0) ? choices[0][0] : 'The Explorer';
}

function show(stats) {
  const percent = stats.questions ? `${Math.round((stats.correct / stats.questions) * 100)}%` : 'Not enough data';
  const attendance = stats.attendanceDays ? `${Math.round((stats.attendedDays / stats.attendanceDays) * 100)}%` : 'Not enough data';

  const slides = [
    ['Your year, wrapped', `${stats.year} - ${stats.year + 1}`, 'A look at the past school year on the Virtual Checker and Virtual Clicker.'],
    ['Clicks submitted', stats.clicks, 'Responses submitted on the Virtual Clicker.'],
    ['Homework questions', stats.questions, 'Questions answered on the Virtual Checker.'],
    ['Questions correct', percent, `${stats.correct} of ${stats.questions} answered questions were marked correct.`],
    ['Attendance', attendance, `You submitted Clicks on ${stats.attendedDays} of ${stats.attendanceDays} class days.`],
    ['Checks spent', `~${stats.estimatedChecksSpent}`, 'Estimated, excluding refunds.'],
    ['Your collection', `${stats.themes} themes,  ${stats.pets} pets`, 'Currently owned across your linked seat codes.'],
    ['Ideas shared', stats.suggestions, 'Suggestions you submitted.'],
    ['Problems reported', stats.reports, 'Bug reports you submitted.'],
    ['Nickname', nickname(stats), 'Thanks for using the Virtual Family suite this year!\n- Faisal, South alum'],
    ['Your year at a glance', '', ''],
  ];

  let index = 0;
  let timer;
  let transitionTimer;
  let transitioning = false;
  let progressAnimation;
  let paused = false;
  overlay = document.createElement('div');
  overlay.className = 'virtual-wrapped';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.innerHTML = '<div class="virtual-wrapped-content"><div class="virtual-wrapped-card"><div class="virtual-wrapped-progress" aria-hidden="true"><div class="virtual-wrapped-progress-fill"></div></div><div class="virtual-wrapped-slide"><p class="virtual-wrapped-count"></p><h2></h2><strong></strong><p class="virtual-wrapped-detail"></p><div class="virtual-wrapped-overview" hidden></div></div></div><div class="virtual-wrapped-actions"><button type="button" data-previous><i class="bi bi-arrow-left" aria-hidden="true"></i></button><button type="button" data-next><i class="bi bi-arrow-right" aria-hidden="true"></i></button><button type="button" data-pause><i class="bi bi-pause-fill" aria-hidden="true"></i></button><button type="button" data-skip><i class="bi bi-skip-end-fill" aria-hidden="true"></i></button><button type="button" data-close><i class="bi bi-x-lg" aria-hidden="true"></i></button></div></div>';
  document.body.append(overlay);
  const wrapped = overlay;
  requestAnimationFrame(() => requestAnimationFrame(() => {
    if (overlay === wrapped && !wrapped.inert) wrapped.classList.add('active');
  }));

  const close = () => {
    if (wrapped.inert) return;
    clearTimeout(timer);
    clearTimeout(transitionTimer);
    progressAnimation?.cancel();
    document.removeEventListener('keydown', keys, true);
    wrapped.inert = true;
    wrapped.classList.remove('active');
    setTimeout(() => {
      wrapped.remove();
      if (overlay === wrapped) overlay = null;
    }, 500);
  };

  function render() {
    clearTimeout(timer);
    progressAnimation?.cancel();
    const [title, value, detail] = slides[index];
    overlay.querySelector('.virtual-wrapped-count').textContent = `${index + 1} / ${slides.length}`;
    overlay.querySelector('h2').textContent = title;
    overlay.querySelector('strong').textContent = value;
    overlay.querySelector('.virtual-wrapped-detail').innerText = detail;
    const overview = overlay.querySelector('.virtual-wrapped-overview');
    const isOverview = index === (slides.length - 1);
    overview.hidden = !isOverview;
    overlay.querySelector('.virtual-wrapped-slide > strong').hidden = isOverview;
    overlay.querySelector('.virtual-wrapped-detail').hidden = isOverview;
    if (isOverview) {
      overview.replaceChildren();
      const icons = ['send', 'question-lg', 'check-lg', 'calendar-check', 'tag', 'bag-check', 'lightbulb', 'palette', 'exclamation-triangle'];
      const petIcon = stats.pets ? renderSelectedPetIcon() : null;
      [1, 2, 3, 4, 9, 5, 7, 6, 8].map(slide => slides[slide]).forEach(([label, result, description], index) => {
        const card = document.createElement('div');
        const backdrop = document.createElement('div');
        backdrop.className = 'virtual-wrapped-backdrop';
        backdrop.setAttribute('aria-hidden', 'true');
        for (let position = 0; position < 10; position++) {
          const item = document.createElement('span');
          if ((index === 7) && petIcon) {
            item.innerHTML = petIcon;
          } else {
            const icon = document.createElement('i');
            icon.className = `bi bi-${icons[index]}`;
            item.append(icon);
          }
          backdrop.append(item);
        }
        const heading = document.createElement('span');
        const value = document.createElement('strong');
        heading.textContent = label;
        value.textContent = result;
        card.append(backdrop, heading, value);
        if (label === 'Nickname') {
          const note = document.createElement('small');
          note.innerText = description;
          card.append(note);
        }
        overview.append(card);
      });
    }
    overlay.querySelector('[data-previous]').disabled = index === 0;
    overlay.querySelector('[data-next]').innerHTML = (index === (slides.length - 1)) ? '<i class="bi bi-check-lg" aria-hidden="true"></i>' : '<i class="bi bi-arrow-right" aria-hidden="true"></i>';
    overlay.querySelector('[data-skip]').hidden = isOverview;
    overlay.querySelector('[data-close]').hidden = isOverview;
    overlay.querySelector('[data-pause]').hidden = isOverview;
    const progress = wrapped.querySelector('.virtual-wrapped-progress');
    progress.hidden = isOverview;
    if (!isOverview) {
      progressAnimation = progress.firstElementChild.animate(
        [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }],
        { duration: 7500, easing: 'linear', fill: 'forwards' }
      );
      if (paused) progressAnimation.pause();
      else timer = setTimeout(() => navigate(index + 1), 7500);
    }
  }

  function navigate(next) {
    if (transitioning || (next < 0) || (next >= slides.length) || (next === index)) return;
    transitioning = true;
    clearTimeout(timer);
    progressAnimation?.cancel();
    const slide = wrapped.querySelector('.virtual-wrapped-card');
    wrapped.querySelector('[data-previous]').disabled = true;
    wrapped.querySelector('[data-next]').disabled = true;
    wrapped.querySelector('[data-skip]').disabled = true;
    wrapped.querySelector('[data-pause]').disabled = true;
    slide.classList.add('fading');
    transitionTimer = setTimeout(() => {
      index = next;
      render();
      slide.classList.remove('fading');
      wrapped.querySelector('[data-next]').disabled = false;
      wrapped.querySelector('[data-skip]').disabled = false;
      wrapped.querySelector('[data-pause]').disabled = false;
      transitioning = false;
    }, 1000);
  }

  function keys(event) {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopImmediatePropagation();
      close();
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      event.stopImmediatePropagation();
      navigate(index + 1);
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      event.stopImmediatePropagation();
      navigate(index - 1);
    }
  }

  overlay.querySelector('[data-previous]').addEventListener('click', () => {
    navigate(index - 1);
  });
  overlay.querySelector('[data-skip]').addEventListener('click', () => navigate(slides.length - 1));
  overlay.querySelector('[data-pause]').addEventListener('click', event => {
    paused = !paused;
    event.currentTarget.innerHTML = paused ? '<i class="bi bi-play-fill" aria-hidden="true"></i>' : '<i class="bi bi-pause-fill" aria-hidden="true"></i>';
    if (paused) {
      clearTimeout(timer);
      progressAnimation.pause();
    } else {
      const remaining = Math.max(0, 7500 - (Number(progressAnimation.currentTime) || 0));
      progressAnimation.play();
      timer = setTimeout(() => navigate(index + 1), remaining);
    }
  });
  overlay.querySelector('[data-next]').addEventListener('click', () => {
    if (index === (slides.length - 1)) {
      close();
    } else {
      navigate(index + 1);
    }
  });
  overlay.querySelector('[data-close]').addEventListener('click', close);
  document.addEventListener('keydown', keys, true);
  render();
  overlay.querySelector('[data-next]').focus();
}

export async function openWrapped(automatic = false) {
  if (opening || overlay) return;
  opening = true;
  try {
    const stats = await request();
    if (automatic && stats.viewed) return;
    const marked = await request(true);
    if (automatic && marked.previouslyViewed) return;
    ui.view();
    show(stats);
  } catch (error) {
    if (!automatic) ui.toast(error.message, 5000, 'error');
    else console.error(error);
  } finally {
    opening = false;
  }
}

function wrappedAvailable(now = new Date()) {
  return (now.getMonth() === 5) && (now.getDate() >= 8) && (now.getDate() <= 14);
}

export function maybeShowWrapped() {
  if (!wrappedAvailable()) return;
  const code = storage.get('code');
  const wait = () => {
    if (storage.get('code') !== code) return;
    if (document.querySelector('.welcome-container, dialog[open], .loader.active')) {
      setTimeout(wait, 1000);
      return;
    }
    openWrapped(true);
  };
  setTimeout(wait, 1000);
}

export function initializeWrapped() {
  const buttons = document.querySelectorAll('[data-virtual-wrapped]');
  buttons.forEach(button => button.addEventListener('click', () => openWrapped()));
  function updateAvailability() {
    const now = new Date();
    buttons.forEach(button => { button.hidden = !wrappedAvailable(now); });
    const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    setTimeout(updateAvailability, tomorrow - now + 50);
  }
  updateAvailability();
}
