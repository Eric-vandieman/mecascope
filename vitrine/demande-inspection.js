(() => {
  "use strict";
  const form = document.getElementById("inspection-intake-form");
  if (!(form instanceof HTMLFormElement)) return;
  const fields = form.elements;
  const fileInput = document.getElementById("inspection-files");
  const fileList = document.getElementById("inspection-file-list");
  const fileMessage = document.getElementById("inspection-file-message");
  const feedback = document.getElementById("inspection-feedback");
  const confirmation = document.getElementById("inspection-confirmation");
  const postalLabel = document.getElementById("inspection-postal-label");
  const button = form.querySelector('button[type="submit"]');
  const fieldsets = form.querySelectorAll("fieldset");
  const maxFiles = 8;
  const maxBytes = Math.floor(2.8 * 1024 * 1024);
  const supportedTypes = new Map([
    ["jpg", "image/jpeg"], ["jpeg", "image/jpeg"], ["png", "image/png"],
    ["webp", "image/webp"], ["pdf", "application/pdf"]
  ]);
  const dateParts = new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit"
  });
  const decimal = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 });
  const selectedFiles = [];
  let pending = false;
  let submissionId;

  function updateDates() {
    const parts = Object.fromEntries(dateParts.formatToParts(new Date()).map(({ type, value }) => [type, value]));
    const nextYear = Number(parts.year) + 1;
    const maxDay = Math.min(Number(parts.day), new Date(Date.UTC(nextYear, Number(parts.month), 0)).getUTCDate());
    for (const field of [fields.preferred_date, fields.alternate_date]) {
      field.min = [parts.year, parts.month, parts.day].join("-");
      field.max = [nextYear, parts.month, String(maxDay).padStart(2, "0")].join("-");
    }
  }

  function updatePostal() {
    const france = /^(?:france|fr)$/i.test(fields.country.value.trim());
    fields.postal.required = france;
    fields.postal.inputMode = france ? "numeric" : "text";
    if (france) fields.postal.pattern = "[0-9]{5}";
    else fields.postal.removeAttribute("pattern");
    postalLabel.textContent = france ? "Code postal du véhicule *" : "Code postal du véhicule";
  }

  function validateListing() {
    const value = fields.listing_url.value.trim();
    let valid = !value;
    if (value) {
      try {
        const url = new URL(value);
        valid = /^https?:$/.test(url.protocol) && !url.username && !url.password;
      } catch {
        valid = false;
      }
    }
    fields.listing_url.setCustomValidity(valid ? "" : "Indiquez un lien d’annonce qui commence par https:// ou http://, sans identifiant.");
  }

  function validateAlternate() {
    const duplicate = fields.alternate_date.value && fields.alternate_date.value === fields.preferred_date.value;
    fields.alternate_date.setCustomValidity(duplicate ? "Choisissez une date différente ou laissez ce champ vide." : "");
  }

  function showFileMessage(message, isError = false) {
    fileMessage.dataset.error = String(isError);
    fileMessage.textContent = message;
  }

  function totalBytes(files = selectedFiles) {
    return files.reduce((total, item) => total + item.size, 0);
  }

  function renderFiles() {
    fileList.replaceChildren();
    fileList.hidden = selectedFiles.length === 0;
    for (const [index, file] of selectedFiles.entries()) {
      const row = document.createElement("li");
      const name = document.createElement("span");
      name.textContent = file.name;
      const remove = document.createElement("button");
      remove.type = "button";
      remove.textContent = "Retirer";
      remove.setAttribute("aria-label", "Retirer " + file.name);
      remove.addEventListener("click", () => {
        selectedFiles.splice(index, 1);
        renderFiles();
        showFileMessage(selectedFiles.length ? fileSummary() : "Fichier retiré. Aucun fichier sélectionné.");
        const remainingButtons = fileList.querySelectorAll("button");
        (remainingButtons[Math.min(index, remainingButtons.length - 1)] || fileInput).focus();
      });
      row.append(name, remove);
      fileList.append(row);
    }
  }

  function fileSummary() {
    return selectedFiles.length + " / " + maxFiles + " fichiers · " + decimal.format(totalBytes() / 1024 / 1024) + " Mio au total";
  }

  function collectFiles() {
    const incoming = Array.from(fileInput.files || []);
    fileInput.value = "";
    if (!incoming.length) return;
    const combined = [...selectedFiles];
    for (const file of incoming) {
      const extension = file.name.split(".").pop().toLowerCase();
      const supported = supportedTypes.get(extension);
      if (!supported || (file.type && file.type !== supported) || !file.size) {
        showFileMessage("Ajout annulé : « " + file.name + " » doit être un fichier JPEG, PNG, WebP ou PDF non vide.", true);
        return;
      }
      if (!combined.some(other => other.name === file.name && other.size === file.size && other.lastModified === file.lastModified)) {
        combined.push(file);
      }
    }
    if (combined.length > maxFiles || totalBytes(combined) > maxBytes) {
      showFileMessage("Ajout annulé : la limite est de 8 fichiers et 2,8 Mio au total. Retirez ou compressez des fichiers avant de réessayer.", true);
      return;
    }
    selectedFiles.splice(0, selectedFiles.length, ...combined);
    renderFiles();
    showFileMessage(fileSummary());
  }

  function showFeedback(message, isOk = false) {
    feedback.hidden = false;
    feedback.dataset.ok = String(isOk);
    feedback.textContent = message;
    if (!isOk) feedback.focus();
  }

  function setPending(value) {
    pending = value;
    form.setAttribute("aria-busy", String(value));
    for (const fieldset of fieldsets) fieldset.disabled = value;
    button.disabled = value;
    button.textContent = value ? "Envoi de la demande…" : "Envoyer ma demande d’inspection";
  }

  for (const name of ["first_name", "last_name", "brand", "model", "country", "city"]) {
    fields[name].addEventListener("input", () => {
      fields[name].setCustomValidity(fields[name].value && !fields[name].value.trim() ? "Renseignez ce champ." : "");
    });
  }
  fileInput.addEventListener("change", collectFiles);
  fields.country.addEventListener("input", updatePostal);
  fields.listing_url.addEventListener("input", validateListing);
  for (const field of [fields.preferred_date, fields.alternate_date]) {
    field.addEventListener("change", validateAlternate);
    field.addEventListener("focus", updateDates);
  }
  updateDates();
  updatePostal();
  form.hidden = false;

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (pending) return;
    updateDates();
    updatePostal();
    validateListing();
    validateAlternate();
    if (!form.reportValidity()) return;

    const data = new FormData(form);
    for (const [name, value] of data) {
      if (typeof value === "string") data.set(name, value.trim());
    }
    data.delete("files");
    for (const file of selectedFiles) data.append("files", file, file.name);

    if (!submissionId) submissionId = globalThis.crypto.randomUUID();
    data.set("submission_id", submissionId);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 55_000);
    setPending(true);
    showFeedback("Envoi en cours…", true);
    try {
      const response = await fetch(form.action, {
        method: "POST",
        body: data,
        signal: controller.signal,
        headers: { Accept: "application/json" }
      });
      const result = await response.json().catch(() => null);
      if (!(response.ok && result?.ok === true)) {
        const status = response.status;
        const message = status === 413 ? "Les fichiers sont trop volumineux. Réduisez la taille totale puis réessayez."
          : status >= 400 && status < 500 && typeof result?.message === "string" && result.message.length <= 350 ? result.message
          : "La demande n’a pas pu être confirmée. Réessayez sans ressaisir vos informations.";
        return showFeedback(message);
      }
      const reference = document.getElementById("inspection-reference");
      if (typeof result.reference === "string" && /^[A-Z0-9-]{5,64}$/i.test(result.reference)) {
        reference.querySelector("strong").textContent = result.reference;
        reference.hidden = false;
      }
      selectedFiles.length = 0;
      renderFiles();
      form.reset();
      form.hidden = true;
      confirmation.hidden = false;
      confirmation.focus({ preventScroll: true });
      confirmation.scrollIntoView({ block: "start" });
    } catch {
      showFeedback("L’envoi n’a pas été confirmé. Vérifiez votre connexion, puis réessayez sans ressaisir votre demande.");
    } finally {
      clearTimeout(timeout);
      setPending(false);
    }
  });
})();
