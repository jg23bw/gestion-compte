/**
 * Application use cases for recurring transaction generation.
 * State mutation, undo, cloud synchronization and rendering remain at the UI boundary.
 */
(function exposeRecurringCommands(root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.RecurringCommands = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function generateTransactions({ templates, transactions, month }) {
    return RecurringRules.buildTransactionsForMonth(templates, transactions, month);
  }

  function inspectMonth({ templates, transactions, month, generatedMonthsRepository }) {
    if (!/^\d{4}-\d{2}$/.test(month)) return { status: 'invalid-month' };
    const existingKeys = new Set((transactions || []).filter(transaction =>
      transaction.recurringKey && String(transaction.date || '').slice(0, 7) === month
    ).map(transaction => transaction.recurringKey));
    const expectedKeys = Array.isArray(templates) ? new Set(templates.filter(template =>
      template.enabled && (!template.transferAccountId || (template.transferAccountId !== template.accountId && Number(template.amount) > 0)) && template.amount !== null && template.amount !== undefined
      && template.amount !== '' && Number.isFinite(Number(template.amount))
    ).flatMap(template => {
      const date = RecurringRules.dueDateForTemplate(template, month);
      return date ? RecurringRules.keysForTemplate(template, date) : [];
    }).filter(Boolean)) : null;
    const alreadyGenerated = expectedKeys
      ? (expectedKeys.size ? [...expectedKeys].every(key => existingKeys.has(key)) : existingKeys.size > 0)
      : existingKeys.size > 0;
    // A partial month is allowed through; generation adds only missing keys.
    if (alreadyGenerated) {
      generatedMonthsRepository.add(month);
      return { status: 'already-generated' };
    }
    generatedMonthsRepository.remove(month);
    return { status: 'not-generated' };
  }

  function prepareGeneration({ templates, transactions, month, generatedMonthsRepository }) {
    const inspection = inspectMonth({ templates, transactions, month, generatedMonthsRepository });
    if (inspection.status !== 'not-generated') return inspection;
    const additions = generateTransactions({ templates, transactions, month });
    if (!additions.length) return { status: 'no-additions', additions: [] };
    return { status: 'ready', additions };
  }

  function commitGeneration({ additions, transactions, month, generatedMonthsRepository, beforeMutation }) {
    if (!Array.isArray(additions) || additions.length === 0) {
      return { status: 'no-additions', count: 0 };
    }
    if (!Array.isArray(transactions) || !generatedMonthsRepository ||
        typeof generatedMonthsRepository.add !== 'function') {
      throw new TypeError('Transactions and a generated-months repository are required');
    }
    // Undo snapshot must be captured before either the transaction list or marker changes.
    if (typeof beforeMutation === 'function') beforeMutation();
    transactions.push(...additions);
    generatedMonthsRepository.add(month);
    return { status: 'committed', count: additions.length };
  }

  return Object.freeze({ generateTransactions, inspectMonth, prepareGeneration, commitGeneration });
});
