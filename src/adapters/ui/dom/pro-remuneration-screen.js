/**
 * DOM adapter for the monthly professional remuneration simulator.
 * Reads existing professional-account operations and stores immutable snapshots
 * in the authenticated user's private Auth metadata.
 */
(function exposeProRemunerationScreen(root) {
  'use strict';
  let selectedAccountId = '';
  let bound = false;
  let openChargePeriods = new Set();

  const moneyInput = value => Number(value || 0).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const detailList = (items, emptyLabel) => items.length
    ? '<ul class="pro-remuneration-details">' + items.map(item => '<li><span>' + escapeHtml(item.date) + ' · ' + escapeHtml(item.label) + '</span><strong>' + euro(item.amount) + '</strong></li>').join('') + '</ul>'
    : '<p class="pro-remuneration-empty">' + emptyLabel + '</p>';
  function rememberChargeDetails() {
    const details = document.querySelectorAll('[data-charge-period]');
    if (details.length) openChargePeriods = new Set([...details].filter(item => item.open).map(item => item.dataset.chargePeriod));
  }

  function chargeCard(period, label, items, total) {
    return '<article class="pro-charge-card"><span>' + label + '</span><strong>' + euro(total) + '</strong>'
      + (items.length ? '<details data-charge-period="' + period + '"' + (openChargePeriods.has(period) ? ' open' : '') + '>'
        + '<summary>Voir le détail · ' + items.length + (items.length > 1 ? ' charges' : ' charge') + '</summary>'
        + detailList(items, 'Aucune charge retenue.') + '</details>' : '<small>Aucune charge retenue</small>') + '</article>';
  }

  function professionalAccounts() {
    return (state.accounts || []).filter(account => effectiveAccountType(account) === 'pro');
  }

  function latestSimulation(accountId) {
    return ProRemunerationRules.normalizeSimulations(state.proRemunerationSimulations)
      .filter(item => item.accountId === accountId)
      .sort((a, b) => b.invoiceDate.localeCompare(a.invoiceDate))[0] || null;
  }

  function latestInvoicePair(accountId) {
    return ProRemunerationRules.findLatestInvoicePair(
      state.transactions || [], accountId, $('pro-transaction-sort')?.value || 'date-desc'
    );
  }

  function readForm() {
    const accountId = $('pro-remuneration-account')?.value || '';
    const pair = latestInvoicePair(accountId);
    if (!pair?.currentInvoice || !pair?.previousInvoice) {
      throw new Error('Identifiez au moins deux factures dans les opérations du compte professionnel pour lancer la simulation.');
    }
    const previousInvoiceDate = pair.previousInvoice.date;
    const invoiceDate = pair.currentInvoice.date;
    const caHt = pair.caHt;
    const socialRate = parseFrenchNumber($('pro-remuneration-rate')?.value || '45');
    const account = accountById(accountId);
    const cashBalance = account ? balanceAt(accountId, invoiceDate) : null;
    const professionalAdjustedBalance = account
      ? transactionQueries.projectProfessionalAdjustedBalance(accountId, today()).endingBalance : null;
    return ProRemunerationRules.calculate({
      transactions: state.transactions || [], accountId, previousInvoiceDate, invoiceDate,
      previousInvoiceId: pair.previousInvoice.id, invoiceId: pair.currentInvoice.id,
      caHt, invoiceTtc: pair.invoiceTtc, currentInvoicePaid: pair.currentInvoicePaid,
      socialRate, cashBalance, professionalAdjustedBalance, displaySort: $('pro-transaction-sort')?.value || 'date-desc'
    });
  }

  const normalizeLabel = label => String(label || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
  const reportLabel = (label, kind) => kind === 'social'
    ? String(label || '').replace(/charges sociales|cotisations sociales/gi, 'URSSAF') : String(label || '');

  function reportTarget(result, kind) {
    // Restrict reports to the current invoice cycle and never alter a posted row.
    const ordered = ProRemunerationRules.chronologicalOrder(
      (state.transactions || []).filter(item => item.accountId === result.accountId),
      $('pro-transaction-sort')?.value || 'date-desc'
    );
    const invoiceIndex = ordered.findIndex(item => item.id === latestInvoicePair(result.accountId)?.currentInvoice?.id);
    if (invoiceIndex < 0) return { count: 0 };
    const nextInvoice = ordered.findIndex((item, index) => index > invoiceIndex && ProRemunerationRules.isInvoice(item));
    const candidates = ordered.slice(invoiceIndex + 1, nextInvoice < 0 ? undefined : nextInvoice).filter(item => {
      if (item.accountId !== result.accountId || item.isPaid || item.transferId || item.transferRole
        || item.date > result.futurePeriodEndDate) return false;
      const label = normalizeLabel(item.label);
      if (kind === 'vat') {
        return (item.professionalCategory === 'vat' && item.professionalTreatment === 'provision')
          || ((!item.professionalCategory || item.professionalCategory === 'provision')
            && /^provision\s+tva\b/.test(label));
      }
      if (kind === 'social') {
        return (item.professionalCategory === 'social' && item.professionalTreatment === 'provision')
          || ((!item.professionalCategory || item.professionalCategory === 'provision')
            && /^provision\s+(?:charges\s+sociales|urssaf)\b/.test(label));
      }
      return /^vers\s+fortuneo\b/.test(label)
        && (!item.professionalCategory || item.professionalCategory === 'personal-transfer') && Number(item.amount) <= 0;
    });
    return candidates.length === 1 ? { item: candidates[0] } : { count: candidates.length };
  }

  function reportCard(result, kind) {
    const social = kind === 'social', vat = kind === 'vat';
    const amount = vat ? result.vatProvision : social ? result.totalSocialProvision : result.transferAmount;
    const target = reportTarget(result, kind);
    const item = target.item;
    const current = item ? Math.abs(Number(item.professionalAmount ?? item.amount) || 0) : null;
    const matches = item && Math.round(current * 100) === Math.round(amount * 100)
      && (social || vat ? item.professionalCategory === (vat ? 'vat' : 'social') && item.professionalTreatment === 'provision' && Number(item.amount) === 0
        : Math.round(Number(item.amount) * 100) === -Math.round(amount * 100));
    const status = item
      ? escapeHtml(reportLabel(item.label, kind)) + ' · ' + dateFormat(item.date) + (matches ? ' · Montant déjà à jour' : ' · Montant actuel ' + euro(current))
      : target.count > 1 ? 'Plusieurs lignes possibles. Modifiez la ligne souhaitée dans le tableau.'
        : 'Aucune ligne non pointée trouvée pour cette période.';
    return '<article class="pro-report-card ' + (vat ? 'is-vat' : social ? 'is-social' : 'is-transfer') + '">'
      + '<span>' + (vat ? 'À reporter · Provision TVA' : social ? 'À reporter · Provision URSSAF' : 'À reporter · Vers Fortuneo') + '</span>'
      + '<strong>' + euro(amount) + '</strong><small>' + status + '</small>'
      + '<button type="button" data-pro-report="' + kind + '"' + (!item || matches ? ' disabled' : '') + '>'
      + (matches ? 'Déjà reporté' : 'Reporter dans le tableau') + '</button></article>';
  }

  function applyReport(kind) {
    try {
      const result = readForm();
      const target = reportTarget(result, kind).item;
      if (!target) { showToast('Ligne de destination introuvable ou ambiguë.'); renderPreview(); return; }
      const amount = kind === 'vat' ? result.vatProvision : kind === 'social' ? result.totalSocialProvision : result.transferAmount;
      if (!window.confirm('Reporter ' + euro(amount) + ' dans « ' + reportLabel(target.label, kind) + ' » du ' + dateFormat(target.date) + ' ?')) return;
      prepareUndo();
      const changes = kind === 'social' || kind === 'vat'
        ? { amount: 0, professionalAmount: -amount, professionalCategory: kind, professionalTreatment: 'provision' }
        : { amount: -amount, professionalAmount: -amount };
      transactionCommands.save({ ...target, ...changes });
      saveState();
      renderAll();
      showToast('Montant reporté dans « ' + reportLabel(target.label, kind) + ' ».', true);
    } catch (error) {
      showToast('Report impossible : ' + (error.message || 'vérifiez les données.'));
    }
  }

  function renderPreview() {
    const target = $('pro-remuneration-preview');
    if (!target) return;
    rememberChargeDetails();
    const pair = latestInvoicePair($('pro-remuneration-account')?.value || '');
    if (!pair?.currentInvoice || !pair?.previousInvoice) {
      target.innerHTML = '<p class="pro-remuneration-empty">Identifiez au moins deux factures dans les opérations du compte professionnel. Le montant saisi doit être TTC ; le CA HT est calculé automatiquement à 20 % de TVA.</p>';
      target.dataset.result = 'invalid';
      return;
    }
    try {
      const result = readForm();
      target.innerHTML = '<section class="pro-remuneration-group"><h3>Montants à reporter</h3><p class="pro-report-help">Vérifiez les montants puis reportez-les dans les lignes non pointées du tableau.</p><div class="pro-report-grid">'
        + reportCard(result, 'social') + reportCard(result, 'vat') + reportCard(result, 'transfer') + '</div>'
        + '<div class="pro-report-equation"><h4>Calcul de la provision URSSAF à reporter</h4><div class="pro-cost-equation">'
        + '<article class="is-social"><span>URSSAF de base</span><strong>' + euro(result.theoreticalSocialProvision) + '</strong></article><b aria-hidden="true">+</b>'
        + '<article class="is-social"><span>URSSAF supplémentaire</span><strong>' + euro(result.socialProvision) + '</strong></article><b aria-hidden="true">=</b>'
        + '<article class="is-social"><span>Provision URSSAF totale</span><strong>' + euro(result.totalSocialProvision) + '</strong></article></div>'
        + '<p class="pro-report-help">TVA à reporter = facture TTC − CA HT (TVA à 20 %), soit ' + euro(result.invoiceTtc) + ' − ' + euro(result.caHt) + ' = ' + euro(result.vatProvision) + '.</p>'
        + '<p class="pro-report-help">Après les charges à venir, le montant disponible finance le virement de base et son URSSAF. Le complément de trésorerie entraîne une URSSAF supplémentaire au même taux.</p></div></section>'
        + '<section class="pro-remuneration-group"><h3>Chiffre d’affaires et résultat</h3><div class="pro-remuneration-result-grid">'
        + '<article><span>Facture ' + (result.currentInvoicePaid ? 'encaissée' : 'à encaisser') + ' · TTC / CA HT</span><strong>' + euro(result.invoiceTtc) + ' / ' + euro(result.caHt) + '</strong></article>'
        + '<article><span>Résultat disponible</span><strong class="' + (result.availableResult < 0 ? 'negative' : '') + '">' + euro(result.availableResult) + '</strong></article>'
        + chargeCard('before', 'Charges avant la facture', result.pastChargeItems, result.pastCharges)
        + chargeCard('after', 'Charges après la facture', result.futureChargeItems, result.futureCharges)
        + '</div><p class="pro-report-help">Charges retenues hors URSSAF, TVA, marge et virements.</p>'
        + '</section>'
        + '<section class="pro-remuneration-group"><h3>Rémunération optimisée</h3><div class="pro-remuneration-result-grid">'
        + '<article><span>Virement de base après charges à venir</span><strong>' + euro(result.theoreticalTransfer) + '</strong></article>'
        + '<article><span>Complément autorisé par la trésorerie</span><strong>' + euro(result.additionalTransferAmount) + '</strong></article>'
        + '<article class="highlight"><span>Virement personnel maximal optimisé</span><strong>' + euro(result.transferAmount) + '</strong></article>'
        + '</div></section>'
        + '<section class="pro-remuneration-group"><h3>Provisions et trésorerie</h3><div class="pro-remuneration-result-grid">'
        + '<article><span>Provision URSSAF de base (' + moneyInput(result.socialRate) + ' %)</span><strong>' + euro(result.theoreticalSocialProvision) + '</strong></article>'
        + '<article><span>Provision URSSAF supplémentaire</span><strong>' + euro(result.socialProvision) + '</strong></article>'
        + '<article><span>Provision URSSAF totale estimée</span><strong>' + euro(result.totalSocialProvision) + '</strong></article>'
        + '<article><span>Provision TVA estimée</span><strong>' + euro(result.vatProvision) + '</strong></article>'
        + '</div></section>'
        + '<section class="pro-remuneration-group pro-cost-breakdown"><h3>Coût du complément</h3><div class="pro-cost-equation">'
        + '<article class="is-transfer"><span>Complément vers Fortuneo</span><strong>' + euro(result.additionalTransferAmount) + '</strong></article><b aria-hidden="true">+</b>'
        + '<article class="is-social"><span>URSSAF supplémentaire</span><strong>' + euro(result.socialProvision) + '</strong></article><b aria-hidden="true">=</b>'
        + '<article><span>Coût supplémentaire total</span><strong>' + euro(result.remuneration) + '</strong></article></div>'
        + '<p class="pro-report-help">Le coût supplémentaire additionne le complément de virement et l’URSSAF supplémentaire.</p></section>'
        + (!result.currentInvoicePaid ? '<p class="pro-remuneration-warning">Cette facture n’est pas encore pointée comme encaissée. La rémunération est estimative ; vérifiez la trésorerie avant tout virement.</p>' : '')
        + (result.resultIsNegative ? '<p class="pro-remuneration-warning">Les charges passées dépassent le chiffre d’affaires HT : aucune rémunération n’est proposée.</p>' : '')
        + (result.futureChargesExceedRemuneration ? '<p class="pro-remuneration-warning">Les charges futures dépassent le résultat disponible de ' + euro(result.futureShortfall) + '. Le virement de base est ramené à zéro.</p>' : '')
        + (result.cashRemaining !== null ? '<p class="pro-remuneration-cash">SOLDE À DATE (AVEC TVA ET URSSAF) après virement et recalcul URSSAF : <strong>' + euro(result.cashRemaining) + '</strong></p><small>Le calcul part de la projection réelle. Il neutralise les virements personnels et provisions URSSAF futurs déjà prévus pour les remplacer par les montants optimisés, sans modifier les autres opérations ni recompter les charges futures.</small>' : '')
        + (result.cashRemaining !== null && result.cashRemaining < 0 ? '<p class="pro-remuneration-warning">La projection actuelle est déjà négative : aucun virement supplémentaire possible.</p>' : '');
      target.dataset.result = 'valid';
    } catch (error) {
      target.innerHTML = '<p class="pro-remuneration-empty">' + escapeHtml(error.message || 'Renseignez les paramètres pour afficher la simulation.') + '</p>';
      target.dataset.result = 'invalid';
    }
  }

  function renderHistory(accountId) {
    const target = $('pro-remuneration-history');
    if (!target) return;
    const rows = ProRemunerationRules.normalizeSimulations(state.proRemunerationSimulations)
      .filter(item => item.accountId === accountId)
      .sort((a, b) => b.invoiceDate.localeCompare(a.invoiceDate));
    target.innerHTML = rows.length ? rows.map(item => '<article class="pro-remuneration-history-item">'
      + '<div><strong>Facture du ' + dateFormat(item.invoiceDate) + '</strong><small>Période depuis le ' + dateFormat(item.previousInvoiceDate) + '</small></div>'
      + '<div><span>CA HT</span><strong>' + euro(item.caHt) + '</strong></div>'
      + '<div><span>Rémunération</span><strong>' + euro(item.remuneration) + '</strong></div>'
      + '<div><span>Provision URSSAF</span><strong>' + euro(item.socialProvision) + '</strong></div>'
      + '<div><span>Virement estimé</span><strong class="positive">' + euro(item.transferAmount) + '</strong></div>'
      + '<details><summary>Détail des charges retenues</summary><h4>Charges avant la facture</h4>' + detailList(item.pastChargeItems, 'Aucune charge avant la facture.')
      + '<h4>Charges après la facture</h4>' + detailList(item.futureChargeItems, 'Aucune charge après la facture.') + '</details>'
      + '</article>').join('') : '<div class="pro-remuneration-empty">Aucune simulation enregistrée pour ce compte.</div>';
  }

  function renderProRemunerationScreen() {
    const container = $('pro-remuneration');
    if (!container) return;
    rememberChargeDetails();
    const accounts = professionalAccounts();
    if (!accounts.length) {
      container.innerHTML = '<div class="pro-remuneration-empty">Ajoutez d’abord un compte professionnel pour calculer votre rémunération.</div>';
      return;
    }
    if (!accounts.some(account => account.id === selectedAccountId)) selectedAccountId = accounts[0].id;
    const previous = latestSimulation(selectedAccountId);
    const selected = accounts.find(account => account.id === selectedAccountId);
    const pair = latestInvoicePair(selectedAccountId);
    const currentInvoiceDate = pair?.currentInvoice?.date || '';
    const currentCa = pair ? moneyInput(pair.caHt) : '';
    const currentRate = $('pro-remuneration-rate')?.value || '45';
    const currentPreviousDate = pair?.previousInvoice?.date || previous?.invoiceDate || '';
    container.innerHTML = '<section class="panel pro-remuneration-panel">'
      + '<div class="panel-heading"><div><h2>Calcul de rémunération</h2><p>Simulation EURL à l’IS à partir des deux dernières factures et des opérations du compte professionnel</p></div><span class="pro-remuneration-tag">Simulation</span></div>'
      + '<form id="pro-remuneration-form" class="pro-remuneration-form">'
      + '<label>Compte professionnel<select id="pro-remuneration-account">' + accounts.map(account => '<option value="' + escapeHtml(account.id) + '"' + (account.id === selectedAccountId ? ' selected' : '') + '>' + escapeHtml(account.name) + '</option>').join('') + '</select></label>'
      + '<div class="pro-remuneration-input-grid">'
      + '<label>Dernière facture<input id="pro-remuneration-invoice-date" type="text" readonly value="' + escapeHtml(frenchDatePickerDisplay(currentInvoiceDate)) + '"></label>'
      + '<label>Facture précédente<input id="pro-remuneration-previous-date" type="text" readonly value="' + escapeHtml(frenchDatePickerDisplay(currentPreviousDate)) + '"></label>'
      + '<label>CA HT calculé automatiquement (€)<input id="pro-remuneration-ca" inputmode="decimal" readonly value="' + escapeHtml(currentCa) + '"></label>'
      + '<label>Taux URSSAF estimé (%)<input id="pro-remuneration-rate" inputmode="decimal" value="' + escapeHtml(currentRate) + '" required></label>'
      + '</div><p class="pro-remuneration-help">Saisissez chaque facture TTC dans les opérations du compte professionnel et sélectionnez « Facture (émise) ». La simulation utilise automatiquement les deux dernières factures ; le CA HT est calculé en divisant le TTC par 1,20. Les factures non encaissées restent des repères de période et sont intégrées au solde bancaire une fois pointées. Les charges sont comptées qu’elles soient pointées ou non. Les virements entre comptes, les virements personnels identifiés et les paiements URSSAF / TVA déjà provisionnés sont exclus.</p>'
      + '<p class="pro-remuneration-help">Les charges sont reprises pour leur montant saisi. La TVA récupérable et l’impôt sur les sociétés ne sont pas calculés séparément. Prévoyez une réserve pour l’IS si nécessaire. Le taux URSSAF est estimatif.</p>'
      + '<div id="pro-remuneration-preview" class="pro-remuneration-preview" aria-live="polite"></div>'
      + '</form></section><section class="panel pro-remuneration-history-panel"><div class="panel-heading"><div><h2>Historique des rémunérations</h2><p>Les simulations enregistrées restent consultables ici.</p></div></div><div id="pro-remuneration-history" class="pro-remuneration-history"></div></section>';
    $('pro-remuneration-form').addEventListener('input', renderPreview);
    $('pro-remuneration-preview').addEventListener('click', event => {
      const button = event.target.closest('[data-pro-report]');
      if (button && !button.disabled) applyReport(button.dataset.proReport);
    });
    $('pro-remuneration-account').addEventListener('change', event => {
      selectedAccountId = event.currentTarget.value;
      const nextPreviousDate = latestSimulation(selectedAccountId)?.invoiceDate || '';
      $('pro-remuneration-previous-date').value = frenchDatePickerDisplay(nextPreviousDate);
      renderProRemunerationScreen();
    });
    renderPreview();
    renderHistory(selected.id);
  }

  async function saveSimulation(event) {
    event.preventDefault();
    const button = $('pro-remuneration-form')?.querySelector('button[type="submit"]');
    if (button) button.disabled = true;
    try {
      const result = readForm();
      const existing = ProRemunerationRules.normalizeSimulations(state.proRemunerationSimulations);
      if (existing.some(item => item.accountId === result.accountId && item.invoiceDate === result.invoiceDate)) {
        throw new Error('Une simulation existe déjà pour cette date de facture. Modifiez la date ou consultez l’historique.');
      }
      const record = {
        ...result,
        id: crypto.randomUUID(),
        createdAt: new Date().toISOString()
      };
      const next = ProRemunerationRules.normalizeSimulations([...existing, record]);
      if (!cloud.user) throw new Error('Connectez-vous pour enregistrer vos simulations.');
      await authMetadataRepository().update({ proRemunerationSimulations: next });
      state.proRemunerationSimulations = next;
      renderProRemunerationScreen();
      showToast('Simulation de rémunération enregistrée.');
    } catch (error) {
      showToast('Enregistrement impossible : ' + (error.message || 'vérifiez les données.'));
    } finally {
      if (button) button.disabled = false;
    }
  }

  function initializeProRemunerationScreen() {
    if (bound) return;
    bound = true;
    renderProRemunerationScreen();
  }

  root.renderProRemunerationScreen = renderProRemunerationScreen;
  root.initializeProRemunerationScreen = initializeProRemunerationScreen;
})(typeof globalThis !== 'undefined' ? globalThis : this);
