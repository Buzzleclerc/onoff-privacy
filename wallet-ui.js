import { createWallet, restoreWallet } from "./wallet-core.js";

const screens = {
  home: document.querySelector("#screen-home"),
  phrase: document.querySelector("#screen-phrase"),
  restore: document.querySelector("#screen-restore"),
  wallet: document.querySelector("#screen-wallet"),
};

const status = document.querySelector("#status");
let pendingWallet = null;
let activeWallet = null;

function showScreen(name) {
  for (const [screenName, element] of Object.entries(screens)) {
    element.hidden = screenName !== name;
  }
  status.textContent = "";
}

function setStatus(message, kind = "info") {
  status.textContent = message;
  status.dataset.kind = kind;
}

function clearWallet() {
  if (pendingWallet) pendingWallet.mnemonic = "";
  if (activeWallet) activeWallet.mnemonic = "";
  pendingWallet = null;
  activeWallet = null;

  document.querySelector("#phrase-words").replaceChildren();
  document.querySelector("#wallet-phrase").textContent = "";
  document.querySelector("#phrase-reveal").hidden = true;
  document.querySelector("#wallet-address-ethereum").textContent = "";
  document.querySelector("#wallet-address-tron").textContent = "";
  document.querySelector("#confirm-word-a").value = "";
  document.querySelector("#confirm-word-b").value = "";
  document.querySelector("#restore-mnemonic").value = "";
  showScreen("home");
}

function renderPhrase(mnemonic) {
  const list = document.querySelector("#phrase-words");
  list.replaceChildren();

  mnemonic.split(" ").forEach((word, index) => {
    const item = document.createElement("li");
    const number = document.createElement("span");
    const value = document.createElement("strong");
    number.className = "word-number";
    number.textContent = String(index + 1).padStart(2, "0");
    value.textContent = word;
    item.append(number, value);
    list.append(item);
  });

  // Two fixed positions require the user to verify that the phrase was copied.
  document.querySelector("#confirm-position-a").textContent = "4";
  document.querySelector("#confirm-position-b").textContent = "19";
  document.querySelector("#confirm-word-a").value = "";
  document.querySelector("#confirm-word-b").value = "";
  showScreen("phrase");
}

function renderWallet(wallet) {
  document.querySelector("#wallet-address-ethereum").textContent = wallet.ethereumAddress;
  document.querySelector("#wallet-address-tron").textContent = wallet.tronAddress;
  document.querySelector("#wallet-phrase").textContent = wallet.mnemonic;
  document.querySelector("#phrase-reveal").hidden = true;
  document.querySelector("#toggle-phrase").textContent = "Afficher la phrase";
  // Remove recovery-phrase copies from hidden screens after confirmation/restoration.
  document.querySelector("#phrase-words").replaceChildren();
  document.querySelector("#restore-mnemonic").value = "";
  showScreen("wallet");
}

async function copyAddress(selector) {
  const value = document.querySelector(selector).textContent.trim();
  if (!value) return;

  try {
    await navigator.clipboard.writeText(value);
    setStatus("Adresse copiée.", "success");
  } catch {
    setStatus("Copie impossible dans ce navigateur. Sélectionne l’adresse manuellement.", "error");
  }
}

document.querySelector("#create-wallet").addEventListener("click", async () => {
  const button = document.querySelector("#create-wallet");
  button.disabled = true;
  setStatus("Création et dérivation du portefeuille sur cet appareil…");
  try {
    pendingWallet = await createWallet();
    renderPhrase(pendingWallet.mnemonic);
  } catch {
    setStatus("Impossible de créer le portefeuille sur cet appareil.", "error");
  } finally {
    button.disabled = false;
  }
});

document.querySelector("#confirm-phrase").addEventListener("click", () => {
  if (!pendingWallet) {
    setStatus("La session a expiré. Recommence la création.", "error");
    showScreen("home");
    return;
  }

  const words = pendingWallet.mnemonic.split(" ");
  const first = document.querySelector("#confirm-word-a").value.trim().toLowerCase();
  const second = document.querySelector("#confirm-word-b").value.trim().toLowerCase();
  if (first !== words[3] || second !== words[18]) {
    setStatus("Les mots ne correspondent pas. Vérifie ta copie de la phrase.", "error");
    return;
  }

  activeWallet = pendingWallet;
  pendingWallet = null;
  renderWallet(activeWallet);
});

document.querySelector("#open-restore").addEventListener("click", () => {
  showScreen("restore");
  document.querySelector("#restore-mnemonic").focus();
});

document.querySelector("#restore-wallet").addEventListener("click", async () => {
  const button = document.querySelector("#restore-wallet");
  button.disabled = true;
  setStatus("Vérification de la phrase et dérivation des adresses…");
  try {
    const restored = await restoreWallet(document.querySelector("#restore-mnemonic").value);
    activeWallet = restored;
    renderWallet(activeWallet);
  } catch {
    setStatus("Phrase invalide ou portefeuille impossible à dériver. Vérifie les 24 mots.", "error");
  } finally {
    button.disabled = false;
  }
});

document.querySelector("#back-home").addEventListener("click", () => showScreen("home"));
document.querySelector("#copy-ethereum").addEventListener("click", () => copyAddress("#wallet-address-ethereum"));
document.querySelector("#copy-tron").addEventListener("click", () => copyAddress("#wallet-address-tron"));

document.querySelector("#toggle-phrase").addEventListener("click", () => {
  if (!activeWallet) return;
  const reveal = document.querySelector("#phrase-reveal");
  reveal.hidden = !reveal.hidden;
  document.querySelector("#toggle-phrase").textContent = reveal.hidden
    ? "Afficher la phrase"
    : "Masquer la phrase";
});

document.querySelector("#lock-wallet").addEventListener("click", () => {
  clearWallet();
  setStatus("Portefeuille verrouillé. La phrase n’est pas enregistrée par ONOFF.", "success");
});

window.addEventListener("pagehide", clearWallet);
