import * as ui from "./ui.js";

export function isAdminPage() {
  return /^\/(admin|ta)(?:\/|$)/.test(window.location.pathname);
}

export function initializeAdminCosmetics(renderThemeStore) {
  let controls = document.querySelector('.controls-container');
  if (!controls) {
    controls = document.createElement('div');
    controls.className = 'controls-container pill';
    document.body.append(controls);
  }

  const themeDialog = document.createElement('dialog');
  themeDialog.dataset.modalPage = 'store';
  themeDialog.dataset.pageTitle = 'Theme Store';
  themeDialog.classList = 'large';
  document.body.append(themeDialog);

  const petDialog = document.createElement('dialog');
  petDialog.dataset.modalPage = 'pets';
  petDialog.dataset.pageTitle = 'Pet Store';
  const petStore = document.createElement('div');
  petStore.id = 'pet-store';
  petDialog.append(petStore);
  document.body.append(petDialog);

  const petButton = document.createElement('button');
  petButton.className = 'icon';
  petButton.dataset.petStore = '';
  petButton.setAttribute('tooltip', 'Pet Store');
  petButton.setAttribute('aria-label', 'Pet Store');
  petButton.innerHTML = '<i class="bi bi-emoji-smile"></i>';
  controls.prepend(petButton);

  const themeButton = document.createElement('button');
  themeButton.className = 'icon';
  themeButton.setAttribute('tooltip', 'Theme Store');
  themeButton.setAttribute('aria-label', 'Theme Store');
  themeButton.innerHTML = '<i class="bi bi-shop-window"></i>';
  themeButton.addEventListener('click', async () => {
    await renderThemeStore();
    ui.view('store');
  });
  controls.prepend(themeButton);

  import('./pets.js').then(({ initializePets }) => initializePets()).catch(console.error);
}
