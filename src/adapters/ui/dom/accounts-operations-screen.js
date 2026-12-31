/**
 * DOM adapters for account, operations, monthly history and recurring screens.
 * These functions still consume the legacy bootstrap bindings during migration.
 */
function accountMarkup(a,compact=false){
  const balance=accountOverviewBalance(a.id);
  const pledged=!!accountPledgeFor(a.id);
  if(compact)return '<div class="account-row'+(pledged?' is-pledged':'')+'" data-account-open="'+a.id+'">'+bankLogo(a)+'<div class="account-info"><strong>'+escapeHtml(a.name)+'</strong><small>'+kindLabel(a)+pledgeBadgeMarkup(a.id)+'</small></div><div class="account-balance">'+euro(balance)+'<small>'+state.transactions.filter(t=>t.accountId===a.id).length+' opération(s)</small></div></div>';
  const extra=a.id==='tiime'&&a.kind==='pro'?'<div class="account-card-label">Net estimé après provisions : <strong>'+euro(tiimeNetBalance(a))+'</strong></div>':'<div class="account-card-label">'+state.transactions.filter(t=>t.accountId===a.id).length+' opération(s) enregistrée(s)</div>';
  return '<article class="account-card'+(pledged?' is-pledged':'')+'" data-account-open="'+a.id+'"><div class="account-card-top">'+bankLogo(a)+'<div class="account-info"><strong>'+escapeHtml(a.name)+'</strong><small>'+kindLabel(a)+pledgeBadgeMarkup(a.id)+'</small></div><button class="edit-account" data-edit-account="'+a.id+'" aria-label="Configurer '+escapeHtml(a.name)+'" title="Configurer le compte">···</button></div><div class="account-card-balance">'+euro(balance)+'</div>'+extra+pledgeNoteMarkup(a.id)+'<div class="account-card-foot"><span>Solde actuel</span><button data-account-transactions="'+a.id+'">Historique →</button></div></article>';
}
function renderDashboard(){
  const total=totalAccountsBalance()+totalStockValue()+totalCryptoValue();
  const lombard=lombardAmount();
  const net=total-lombard;
  const bank=state.accounts.filter(a=>effectiveAccountType(a)!=='pro').reduce((sum,a)=>sum+accountOverviewBalance(a.id),0);
  const pro=state.accounts.filter(a=>effectiveAccountType(a)==='pro').reduce((sum,a)=>sum+accountOverviewBalance(a.id),0);
  $('net-balance').textContent=euro(net);
  $('total-balance').textContent=euro(total);
  $('crypto-balance').textContent=euro(totalCryptoValue());
  renderWealthViews();
  $('lombard-balance').textContent=euro(lombard);
  $('bank-balance').textContent=euro(bank);
  $('pro-balance').textContent=euro(pro);
  $('net-balance').classList.toggle('negative',net<0);
  $('net-detail').textContent=lombard>0?euro(total)+' − '+euro(lombard):'Aucune dette lombard enregistrée';
  $('lombard-label').textContent=state.lombardCredit?.label||'Aucun crédit enregistré';
  $('lombard-manage').textContent=state.lombardCredit?'Gérer':'Ajouter';
  $('accounts-count-pill').textContent=state.accounts.length+' compte'+(state.accounts.length>1?'s':'')+(pledgedAccountCount()?' · '+pledgedAccountCount()+' nanti'+(pledgedAccountCount()>1?'s':''):'');
  $('dashboard-accounts').innerHTML=state.accounts.map(a=>accountMarkup(a,true)).join('');
  const recent=[...state.transactions].filter(t=>!t.transferId||t.transferRole==='outgoing').sort((a,b)=>b.date.localeCompare(a.date)||b.createdAt-a.createdAt).slice(0,6);
  $('recent-transactions').innerHTML=recent.length?recent.map(t=>{
    const a=accountById(t.accountId)||{name:'Compte supprimé'};
    const peer=t.transferId?accountById(t.transferAccountId):null;
    const label=t.transferId?t.label+' · vers '+(peer?.name||'autre compte'):t.label;
    const amount=Number(t.amount);
    return '<div class="recent-row"><span class="movement-icon '+(amount>=0?'income':'expense')+'">'+(amount>=0?'↙':'↗')+'</span><div class="movement-main"><strong>'+escapeHtml(label)+'</strong><small>'+escapeHtml(a.name)+' · '+dateFormat(t.date)+'</small></div><span class="movement-amount '+(amount>=0?'positive':'negative')+'">'+(amount>0?'+':'')+euro(amount)+'</span></div>';
  }).join(''):'<div class="empty-state">Aucune opération pour le moment.<br>Ajoutez une opération pour commencer.</div>';
  $('account-count').textContent=state.accounts.length;
}
function renderAccounts(){
  const query=$('account-search').value.trim().toLocaleLowerCase('fr'),kind=$('account-kind-filter')?.value||'all',sort=$('account-sort')?.value||'name-asc';
  const accounts=AccountListRules.filterAndSort({
    accounts:state.accounts,query,kind,sort,
    effectiveType:effectiveAccountType,kindLabel,
    bankName:account=>bankByKey(bankKeyForAccount(account)).name,
    balance:accountOverviewBalance
  });
  $('all-accounts').innerHTML=accounts.length?accounts.map(a=>accountMarkup(a)).join(''):'<div class="empty-state">Aucun compte ne correspond aux filtres.</div>';
  const pledgedVisible=accounts.filter(a=>accountPledgeFor(a.id)).length;
  $('accounts-total-label').textContent=accounts.length+' / '+state.accounts.length+' comptes'+(pledgedVisible?' · '+pledgedVisible+' nanti'+(pledgedVisible>1?'s':''):'');
}
function isOperationalAccount(account){return !['av','pea','cto'].includes(effectiveAccountType(account));}
function fillAccountSelects(){
  const accountGroups=AccountListRules.selectGroups(state.accounts,{effectiveType:effectiveAccountType});
  const operationalAccounts=accountGroups.operational;
  const opts=operationalAccounts.map(a=>'<option value="'+a.id+'">'+escapeHtml(a.name)+'</option>').join('');
  const allOpts=state.accounts.map(a=>'<option value="'+a.id+'">'+escapeHtml(a.name)+'</option>').join('');
  $('transaction-account').innerHTML=opts;
  const transferSelect=$('transaction-transfer-account');
  if(transferSelect){
    const selectedTransfer=transferSelect.value;
    transferSelect.innerHTML=opts;
    transferSelect.value=operationalAccounts.some(a=>a.id===selectedTransfer)?selectedTransfer:'';
  }
  const personalAccounts=accountGroups.personal,personalOpts=personalAccounts.map(a=>'<option value="'+a.id+'">'+escapeHtml(a.name)+'</option>').join('');
  const current=$('transaction-account-filter').value;
  $('transaction-account-filter').innerHTML=personalOpts;
  const preferred=personalAccounts.some(a=>a.id===state.defaultTransactionAccountId)?state.defaultTransactionAccountId:'';
  $('transaction-account-filter').value=personalAccounts.some(a=>a.id===current)?current:(preferred||personalAccounts[0]?.id||'');
  const defaultSelect=$('default-transaction-account');
  if(defaultSelect){
    const saved=state.defaultTransactionAccountId||'';
    defaultSelect.innerHTML='<option value="">Premier compte disponible</option>'+personalOpts;
    defaultSelect.value=personalAccounts.some(a=>a.id===saved)?saved:'';
  }
  for(const id of ['history-account-filter','recurring-account-filter']){
    const filter=$(id); if(!filter) continue;
    const selected=filter.value;
    filter.innerHTML='<option value="all">Tous les comptes</option>'+opts;
    filter.value=selected==='all'||operationalAccounts.some(a=>a.id===selected)?selected:'all';
  }
  const stockFilter=$('stocks-account-filter');
  if(stockFilter){
    const selected=stockFilter.value;
    const investmentOpts=accountGroups.investment.map(a=>'<option value="'+a.id+'">'+escapeHtml(a.name)+'</option>').join('');
    stockFilter.innerHTML='<option value="all">Tous les comptes d’investissement</option>'+investmentOpts;
    stockFilter.value=selected==='all'||accountGroups.investment.some(a=>a.id===selected)?selected:'all';
  }
}
function renderTransactions(){
  const proView=$('pro-view')?.classList.contains('active')===true,prefix=proView?'pro-transaction-':'transaction-';
  const accountFilter=(proView?AccountListRules.selectGroups(state.accounts,{effectiveType:effectiveAccountType}).professional[0]?.id:$(prefix+'account-filter').value)||'',typeFilter=$(prefix+'type-filter').value,query=$(prefix+'search').value.trim().toLocaleLowerCase('fr'),sort=$(prefix+'sort')?.value||'date-desc';
  const account=accountById(accountFilter),isPro=account&&effectiveAccountType(account)==='pro',asOf=today(),currentBalance=balanceAt(accountFilter,asOf);
  const displayRows=transactionQueries.accountTransactionDisplayRows({accountId:accountFilter,typeFilter,query,sort});
  const professionalDisplayBalances=isPro?new Map(transactionQueries.professionalAdjustedTransactionDisplayRows({accountId:accountFilter,asOfDate:asOf,typeFilter,query,sort}).map(row=>[row.transaction.id,row.balance])):new Map();
  const head=$(prefix+'head'),rows=$(prefix+'rows'),footer=$(prefix+'footer');
  const projectionTarget=$(proView?'pro-transaction-projection':'transaction-projection');
  if(projectionTarget){
    if(!account) projectionTarget.innerHTML='<div class="projection-empty">Sélectionnez un compte pour afficher sa projection.</div>';
    else {
      const actual=transactionQueries.projectAccountBalance(account.id,asOf);
      const projectionCard=(label,value,detail)=>'<article class="projection-card"><span>'+label+'</span><strong class="'+(value<0?'negative':'')+'">'+euro(value)+'</strong><small>'+detail+'</small></article>';
      const lowDetail=actual.lowestDate?'Point bas le '+dateFormat(actual.lowestDate):'Aucun passage sous le solde actuel';
      let markup=projectionCard('Solde à terme',actual.endingBalance,actual.futureCount+' opération(s) future(s) incluse(s)')
        +projectionCard('Point bas prévisionnel',actual.lowestBalance,lowDetail);
      if(isPro){
        const adjusted=transactionQueries.projectProfessionalAdjustedBalance(account.id,asOf);
        const adjustedLowDetail=adjusted.lowestDate?'Point bas le '+dateFormat(adjusted.lowestDate):'Aucun passage sous le solde disponible actuel';
        markup+=projectionCard('Solde à terme après provisions',adjusted.endingBalance,adjusted.futureCount+' opération(s) future(s) incluse(s)')
          +projectionCard('Point bas après provisions',adjusted.lowestBalance,adjustedLowDetail);
      }
      projectionTarget.innerHTML=markup;
    }
  }
  head.innerHTML='<tr><th>POINTÉE</th><th>DATE</th><th>OPÉRATION</th><th>MONTANT</th><th>SOLDE À DATE</th>'+(isPro?'<th>MONTANT (AVEC TVA ET URSSAF)</th><th>SOLDE À DATE (AVEC TVA ET URSSAF)</th>':'')+'<th>ACTIONS</th></tr>';
  const balanceRow=account?'<tr class="transaction-current-balance"><td colspan="3"><strong>Solde à date</strong><span class="balance-date">Au '+dateFormat(asOf)+'</span></td><td class="table-amount">—</td><td class="table-balance"><strong>'+euro(currentBalance)+'</strong></td>'+(isPro?'<td>—</td><td class="table-balance"><strong>'+euro(transactionQueries.professionalAdjustedBalanceAt(account.id,asOf))+'</strong></td>':'')+'<td>—</td></tr>':'';
  rows.innerHTML=balanceRow+(displayRows.length?displayRows.map(({transaction:t,balance})=>{
      const recurringKind=isPro?proRecurringKind(t):null,actualAmount=Number(t.amount),adjusted=isPro?proAdjustedAmount(t):0;
      const adjustedBalance=isPro?(professionalDisplayBalances.get(t.id)??0):0;
      const transferPeer=t.transferId?accountById(t.transferAccountId):null;
      const displayLabel=t.transferId?t.label+' · '+(t.transferRole==='outgoing'?'vers ':'depuis ')+(transferPeer?.name||'autre compte'):t.label;
      const negativePendingBalance=!t.isPaid&&Number(balance)<0;
      const negativePendingAdjustedBalance=!t.isPaid&&isPro&&Number(adjustedBalance)<0;
      const invoice=ProRemunerationRules.isInvoice(t);
      const invoiceIndicator=invoice?'<span class="invoice-indicator" title="Facture '+(t.isPaid?'encaissée':'émise, en attente d’encaissement')+'"><span aria-hidden="true">🧾</span><span>Facture</span><span class="invoice-status '+(t.isPaid?'is-paid':'is-pending')+'">'+(t.isPaid?'Encaissée':'À encaisser')+'</span></span>':'';
    return '<tr class="'+(t.isPaid?'transaction-paid':'')+'"><td><label class="paid-check"><input type="checkbox" data-toggle-paid="'+t.id+'" '+(t.isPaid?'checked':'')+' aria-label="Marquer '+escapeHtml(displayLabel)+' comme débitée ou pointée"><span>'+(t.isPaid?'Pointée':'À pointer')+'</span></label></td><td>'+dateFormat(t.date)+'</td><td class="transaction-label">'+invoiceIndicator+escapeHtml(displayLabel)+'</td><td class="table-amount '+(actualAmount>=0?'positive':'negative')+'">'+(actualAmount>0?'+':'')+euro(actualAmount)+'</td><td class="table-balance'+(negativePendingBalance?' pending-negative-balance':'')+'">'+euro(balance)+'</td>'+(isPro?'<td class="table-amount '+(adjusted>=0?'positive':'negative')+'">'+(adjusted>0?'+':'')+euro(adjusted)+'</td><td class="table-balance'+(negativePendingAdjustedBalance?' pending-negative-balance':'')+'">'+euro(adjustedBalance)+'</td>':'')+'<td><div class="row-actions"><button data-edit-transaction="'+t.id+'">Modifier</button><button data-delete-transaction="'+t.id+'">Supprimer</button></div></td></tr>';
  }).join(''):'<tr><td colspan="'+(isPro?8:6)+'"><div class="empty-state">Aucune opération trouvée. Ajoutez une opération pour la voir ici.</div></td></tr>');
  footer.textContent=displayRows.length+' opération(s) affichée(s) · Le solde à date bancaire ne compte que les opérations pointées. Le solde avec TVA et charges intègre toutes les opérations jusqu’à aujourd’hui, y compris les provisions non pointées.';
}
function renderMonthlyHistory(){
  if(!$('history-rows'))return;
  const monthSelect=$('history-month');
  const availableMonths=[...new Set((state.transactions||[]).map(t=>String(t.date||'').slice(0,7)).filter(m=>/^\d{4}-\d{2}$/.test(m)))].sort((a,b)=>b.localeCompare(a));
  const previousMonth=monthSelect.value;
  monthSelect.innerHTML=availableMonths.length?availableMonths.map(m=>'<option value="'+m+'">'+escapeHtml(monthName(m))+'</option>').join(''):'<option value="">Aucun mois disponible</option>';
  monthSelect.disabled=!availableMonths.length;
  const selectedMonth=availableMonths.includes(previousMonth)?previousMonth:(availableMonths.includes(monthValueNow())?monthValueNow():(availableMonths[0]||''));
  monthSelect.value=selectedMonth;
  const month=selectedMonth,accountFilter=$('history-account-filter').value||'all',typeFilter=$('history-type-filter').value||'all',query=$('history-search').value.trim().toLocaleLowerCase('fr'),sort=$('history-sort').value||'date-asc';
  const history=transactionQueries.monthlyHistory({month,accountFilter,typeFilter,query,sort});
  const {rows,incoming,outgoing}=history;
  $('history-incoming').textContent=euro(incoming);$('history-outgoing').textContent=euro(Math.abs(outgoing));$('history-net').textContent=euro(incoming+outgoing);
  $('history-rows').innerHTML=rows.length?rows.map(t=>{const ac=accountById(t.accountId)||{name:'Compte supprimé'};const accountLabel=t.displayAccountName||ac.name;const label=t.displayLabel||t.label;return '<tr><td>'+dateFormat(t.date)+'</td><td class="transaction-label">'+escapeHtml(t.isTransfer?'Virement · '+label:label)+'</td><td>'+escapeHtml(accountLabel)+'</td><td class="table-amount '+(t.isTransfer?'':(Number(t.amount)>=0?'positive':'negative'))+'">'+(t.isTransfer?'':(Number(t.amount)>0?'+':''))+euro(t.amount)+'</td><td><span class="history-paid '+(t.isPaid?'is-paid':'')+'">'+(t.isPaid?'Pointée':'À pointer')+'</span></td></tr>';}).join(''):'<tr><td colspan="5"><div class="empty-state">Aucune opération pour ce mois avec les filtres choisis.</div></td></tr>';
  $('history-footer').textContent=rows.length+' opération(s) affichée(s) pour '+monthName(month)+'.';
}
function monthValueNow(){return today().slice(0,7);}
function nextMonthValue(){
  const d=new Date();
  d.setDate(1);
  d.setMonth(d.getMonth()+1);
  return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0');
}
function monthName(month){return new Intl.DateTimeFormat('fr-FR',{month:'long',year:'numeric'}).format(new Date(month+'-15T12:00:00'));}
function recurringFrequencyLabel(t){
  if(t.frequency==='monthly')return 'Tous les mois · le '+t.day;
  if(t.frequency==='quarterly')return 'Trimestriel · '+(t.months||[]).map(m=>['','janv.','févr.','mars','avr.','mai','juin','juil.','août','sept.','oct.','nov.','déc.'][m]).join(', ')+' · le '+t.day;
  if(t.frequency==='annual')return 'Annuel · '+(t.months||[]).map(m=>['','janv.','févr.','mars','avr.','mai','juin','juil.','août','sept.','oct.','nov.','déc.'][m]).join(', ')+' · le '+t.day;
  return 'Unique · '+t.date;
}
function renderRecurring(){
  if(!$('recurring-rows'))return;
  if(!$('recurring-month').value)$('recurring-month').value=nextMonthValue();
  const query=$('recurring-search')?.value.trim().toLocaleLowerCase('fr')||'',accountFilter=$('recurring-account-filter')?.value||'all',statusFilter=$('recurring-status-filter')?.value||'all',sort=$('recurring-sort')?.value||'label';
  const templates=[...(state.recurringTemplates||[])].filter(t=>{const ac=accountById(t.accountId);return (t.label+' '+(ac?.name||'')+' '+recurringFrequencyLabel(t)).toLocaleLowerCase('fr').includes(query)&&(accountFilter==='all'||t.accountId===accountFilter||t.transferAccountId===accountFilter)&&(statusFilter==='all'||(statusFilter==='enabled'?t.enabled!==false:t.enabled===false));});
  templates.sort((a,b)=>{if(sort==='account')return (accountById(a.accountId)?.name||'').localeCompare(accountById(b.accountId)?.name||'','fr')||a.label.localeCompare(b.label,'fr');if(sort==='amount-asc')return (Number(a.amount)||0)-(Number(b.amount)||0)||a.label.localeCompare(b.label,'fr');if(sort==='amount-desc')return (Number(b.amount)||0)-(Number(a.amount)||0)||a.label.localeCompare(b.label,'fr');if(sort==='enabled')return Number(b.enabled!==false)-Number(a.enabled!==false)||a.label.localeCompare(b.label,'fr');return a.label.localeCompare(b.label,'fr');});
  $('recurring-rows').innerHTML=templates.length?templates.map(t=>{
    const a=accountById(t.accountId)||{name:'Compte inconnu'};
    const value=t.amount===null||t.amount===undefined?'':String(t.amount);
    return '<tr><td><input class="recurring-enabled" type="checkbox" data-recurring-enabled="'+escapeHtml(t.id)+'" '+(t.enabled?'checked':'')+' aria-label="Activer '+escapeHtml(t.label)+'"></td><td><div class="recurring-account-cell">'+bankLogo(a)+'<span>'+escapeHtml(a.name)+'</span></div>'+(t.transferAccountId?'<div>→ '+escapeHtml(accountById(t.transferAccountId)?.name||'Compte inconnu')+'</div>':'')+'</td><td><div>'+escapeHtml(recurringFrequencyLabel(t))+'</div>'+(t.frequency==='once'?'':'<label class="recurring-day-label">Jour <input class="recurring-day" type="number" min="1" max="31" step="1" data-recurring-day="'+escapeHtml(t.id)+'" value="'+Number(t.day||1)+'" aria-label="Jour du mois"></label>')+'</td><td><input class="recurring-label" type="text" data-recurring-label="'+escapeHtml(t.id)+'" value="'+escapeHtml(t.label)+'" aria-label="Libellé"></td><td><input class="recurring-amount" type="text" inputmode="decimal" autocomplete="off" data-recurring-amount="'+escapeHtml(t.id)+'" value="'+escapeHtml(value)+'" placeholder="À renseigner" aria-label="Montant"></td><td class="recurring-actions"><button type="button" class="secondary-button" data-edit-recurring="'+escapeHtml(t.id)+'">Modifier</button><button type="button" class="secondary-button danger-button" data-delete-recurring="'+escapeHtml(t.id)+'">Supprimer</button></td></tr>';
  }).join(''):'<tr><td colspan="6" class="recurring-empty">Aucune récurrence pour le moment. Cliquez sur « Ajouter une récurrence » pour commencer.</td></tr>';
  const blank=templates.filter(t=>t.enabled&&(t.amount===null||t.amount===undefined||t.amount==='')).length;
  const month=nextMonthValue(),alreadyGenerated=monthAlreadyGenerated(month),button=$('recurring-add-month');
  if(button){button.disabled=generationInProgress.has(month);button.title=alreadyGenerated?'La génération est bloquée : les opérations de ce mois ont déjà été générées':'Générer les opérations du mois prochain';}
  $('recurring-summary').textContent=alreadyGenerated
    ?'Les opérations de '+monthName(month)+' ont déjà été générées. La génération est verrouillée pour éviter les doublons.'
    :templates.length+' modèle(s) affiché(s) · '+blank+' montant(s) à renseigner · les opérations déjà générées seront conservées si un modèle est modifié ou supprimé.';
}
function updateRecurringEditorFields(){
  const transfer=$('recurring-edit-kind').value==='transfer';
  const source=$('recurring-edit-account').value;
  $('recurring-account-label').textContent=transfer?'Compte source':'Compte';
  $('recurring-transfer-fields').hidden=!transfer;
  const destination=$('recurring-edit-destination'),selected=destination.value;
  destination.replaceChildren(...state.accounts.filter(a=>isOperationalAccount(a)&&a.id!==source).map(a=>new Option(a.name,a.id)));
  if([...destination.options].some(option=>option.value===selected))destination.value=selected;
  destination.required=transfer;
  $('recurring-classification').hidden=transfer||effectiveAccountType(accountById(source)||{kind:'bank'})!=='pro';
  const frequency=$('recurring-edit-frequency').value;
  $('recurring-months-field').hidden=!(frequency==='quarterly'||frequency==='annual');
  $('recurring-day-field').hidden=frequency==='once';
  $('recurring-once-field').hidden=frequency!=='once';
  $('recurring-range-fields').hidden=frequency!=='monthly';
  $('recurring-range-help').hidden=frequency!=='monthly';
}
function currentMonthPickerValue(){
  const now=new Date();
  return now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0');
}
function monthPickerLabel(value){
  if(!value)return '';
  const [year,month]=value.split('-').map(Number);
  return new Intl.DateTimeFormat('fr-FR',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(Date.UTC(year,month-1,1)));
}
function placeCalendarPopover(popover,anchor){
  const rect=anchor.getBoundingClientRect(),width=popover.offsetWidth,height=popover.offsetHeight;
  const left=Math.max(8,Math.min(rect.left,window.innerWidth-width-8));
  let top=rect.bottom+5;
  if(top+height>window.innerHeight-8&&rect.top-height-5>=8)top=rect.top-height-5;
  else top=Math.max(8,Math.min(top,window.innerHeight-height-8));
  popover.style.left=left+'px';popover.style.top=top+'px';
}
function renderMonthPicker(root){
  const currentMonth=currentMonthPickerValue(),currentYear=Number(currentMonth.slice(0,4));
  const yearSelect=root.querySelector('[data-month-year]'),year=Number(yearSelect.value)||currentYear;
  const previous=root.querySelector('[data-month-year-shift="-1"]'),next=root.querySelector('[data-month-year-shift="1"]');
  previous.disabled=year<=currentYear;next.disabled=year>=currentYear+30;
  const selected=$(root.dataset.monthPicker).value;
  const formatter=new Intl.DateTimeFormat('fr-FR',{month:'long',timeZone:'UTC'});
  root.querySelector('[data-month-options]').replaceChildren(...Array.from({length:12},(_,index)=>{
    const value=year+'-'+String(index+1).padStart(2,'0'),button=document.createElement('button');
    button.type='button';button.className='month-picker-option';button.dataset.monthChoice=value;
    button.textContent=formatter.format(new Date(Date.UTC(year,index,1)));
    button.disabled=value<currentMonth;button.setAttribute('aria-pressed',String(value===selected));
    button.setAttribute('aria-label',monthPickerLabel(value));
    return button;
  }));
}
function configureRecurringMonthPicker(id,selected=''){
  const input=$(id),root=document.querySelector('[data-month-picker="'+id+'"]');
  input.value=selected||'';
  root.querySelector('[data-month-picker-value]').textContent=selected?monthPickerLabel(selected):(id==='recurring-edit-start-month'?'Dès maintenant':'Sans date de fin');
  const yearSelect=root.querySelector('[data-month-year]'),currentYear=Number(currentMonthPickerValue().slice(0,4));
  yearSelect.replaceChildren(...Array.from({length:31},(_,offset)=>{
    const year=currentYear+offset,option=document.createElement('option');option.value=String(year);option.textContent=String(year);return option;
  }));
  yearSelect.value=String(currentYear);
  if(root.dataset.ready==='true')return;
  root.dataset.ready='true';
  const trigger=root.querySelector('[data-month-picker-trigger]'),popover=root.querySelector('.month-picker-popover');
  trigger.addEventListener('click',()=>{
    document.querySelectorAll('.month-picker-popover:not([hidden])').forEach(open=>{open.hidden=true;open.parentElement.querySelector('[data-month-picker-trigger]').setAttribute('aria-expanded','false');});
    popover.hidden=false;trigger.setAttribute('aria-expanded','true');yearSelect.value=String(currentYear);renderMonthPicker(root);placeCalendarPopover(popover,trigger);
  });
  root.querySelectorAll('[data-month-year-shift]').forEach(button=>button.addEventListener('click',()=>{
    const year=Number(yearSelect.value)+Number(button.dataset.monthYearShift);
    if(year>=currentYear&&year<=currentYear+30){yearSelect.value=String(year);renderMonthPicker(root);}
  }));
  yearSelect.addEventListener('change',()=>renderMonthPicker(root));
  root.querySelector('[data-month-options]').addEventListener('click',event=>{
    const option=event.target.closest('[data-month-choice]');if(!option||option.disabled)return;
    input.value=option.dataset.monthChoice;root.querySelector('[data-month-picker-value]').textContent=monthPickerLabel(input.value);
    popover.hidden=true;trigger.setAttribute('aria-expanded','false');trigger.focus();
  });
  document.addEventListener('pointerdown',event=>{
    if(!root.contains(event.target)&&!popover.hidden){popover.hidden=true;trigger.setAttribute('aria-expanded','false');}
  });
  document.addEventListener('keydown',event=>{
    if(event.key==='Escape'&&!popover.hidden){event.preventDefault();event.stopPropagation();popover.hidden=true;trigger.setAttribute('aria-expanded','false');trigger.focus();}
  });
  const reposition=()=>{if(!popover.hidden)placeCalendarPopover(popover,trigger);};
  window.addEventListener('resize',reposition);document.addEventListener('scroll',reposition,true);
}
function frenchDatePickerDisplay(value){
  const match=String(value||'').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return match?match[3]+'/'+match[2]+'/'+match[1]:'';
}
function setFrenchDatePickerValue(id,value){
  const input=$(id);if(input)input.value=frenchDatePickerDisplay(value);
}
function datePickerMonthOptions(root){
  const select=root.querySelector('[data-date-month]'),formatter=new Intl.DateTimeFormat('fr-FR',{month:'long',timeZone:'UTC'});
  select.replaceChildren(...Array.from({length:12},(_,index)=>{
    const option=document.createElement('option');option.value=String(index+1).padStart(2,'0');
    option.textContent=formatter.format(new Date(Date.UTC(2020,index,1)));return option;
  }));
}
function datePickerYearBounds(root){
  const currentYear=Number(today().slice(0,4));
  return {minimum:currentYear-100,maximum:root.dataset.dateMax==='today'?currentYear:currentYear+20};
}
function renderFrenchDatePicker(root){
  const yearSelect=root.querySelector('[data-date-year]'),monthSelect=root.querySelector('[data-date-month]');
  const year=Number(yearSelect.value),month=Number(monthSelect.value),{minimum,maximum}=datePickerYearBounds(root);
  const visibleDate=dateInputParse($(root.dataset.datePicker).value),maxDate=root.dataset.dateMax==='today'?today():'';
  const currentView=year+'-'+String(month).padStart(2,'0'),maxMonth=maxDate?maxDate.slice(0,7):'';
  root.querySelector('[data-date-shift="-1"]').disabled=currentView<=minimum+'-01';
  root.querySelector('[data-date-shift="1"]').disabled=currentView>=(maxDate?maxMonth:maximum+'-12');
  if(maxDate&&year===maximum){[...monthSelect.options].forEach(option=>{option.disabled=Number(option.value)>Number(maxDate.slice(5,7));});}
  else [...monthSelect.options].forEach(option=>{option.disabled=false;});
  const grid=root.querySelector('[data-date-days]'),firstWeekday=new Date(Date.UTC(year,month-1,1)).getUTCDay(),offset=(firstWeekday+6)%7;
  const daysInMonth=new Date(Date.UTC(year,month,0)).getUTCDate(),cells=[];
  for(let blank=0;blank<offset;blank++){const spacer=document.createElement('span');spacer.className='date-picker-spacer';spacer.setAttribute('aria-hidden','true');cells.push(spacer);}
  for(let day=1;day<=daysInMonth;day++){
    const value=year+'-'+String(month).padStart(2,'0')+'-'+String(day).padStart(2,'0'),button=document.createElement('button');
    button.type='button';button.className='date-picker-day';button.dataset.dateChoice=value;button.textContent=String(day);
    button.disabled=Boolean(maxDate&&value>maxDate);button.setAttribute('aria-pressed',String(value===visibleDate));
    button.setAttribute('aria-label',frenchDatePickerDisplay(value));
    if(value===today())button.classList.add('is-today');
    cells.push(button);
  }
  grid.replaceChildren(...cells);
}
function initializeFrenchDatePickers(){
  document.querySelectorAll('[data-date-picker]').forEach(root=>{
    if(root.dataset.ready==='true')return;
    root.dataset.ready='true';
    const input=$(root.dataset.datePicker),trigger=root.querySelector('[data-date-picker-trigger]'),popover=root.querySelector('.date-picker-popover');
    datePickerMonthOptions(root);
    const yearSelect=root.querySelector('[data-date-year]'),{minimum,maximum}=datePickerYearBounds(root),currentYear=Number(today().slice(0,4));
    yearSelect.replaceChildren(...Array.from({length:maximum-minimum+1},(_,index)=>{
      const year=minimum+index,option=document.createElement('option');option.value=String(year);option.textContent=String(year);return option;
    }));
    function openPicker(){
      document.querySelectorAll('.date-picker-popover:not([hidden])').forEach(open=>{open.hidden=true;open.parentElement.querySelector('[data-date-picker-trigger]').setAttribute('aria-expanded','false');});
      const selected=dateInputParse(input.value)||today();
      yearSelect.value=selected.slice(0,4);root.querySelector('[data-date-month]').value=selected.slice(5,7);
      popover.hidden=false;trigger.setAttribute('aria-expanded','true');renderFrenchDatePicker(root);placeCalendarPopover(popover,trigger);
    }
    input.addEventListener('click',openPicker);
    trigger.addEventListener('click',openPicker);
    root.querySelector('[data-date-month]').addEventListener('change',()=>{
      if(root.dataset.dateMax==='today'&&Number(yearSelect.value)===currentYear){
        const month=root.querySelector('[data-date-month]'),maxMonth=Number(today().slice(5,7));
        if(Number(month.value)>maxMonth)month.value=String(maxMonth).padStart(2,'0');
      }
      renderFrenchDatePicker(root);
    });
    yearSelect.addEventListener('change',()=>{
      if(root.dataset.dateMax==='today'&&Number(yearSelect.value)===currentYear){
        const month=root.querySelector('[data-date-month]'),maxMonth=Number(today().slice(5,7));
        if(Number(month.value)>maxMonth)month.value=String(maxMonth).padStart(2,'0');
      }
      renderFrenchDatePicker(root);
    });
    root.querySelectorAll('[data-date-shift]').forEach(button=>button.addEventListener('click',()=>{
      const date=new Date(Date.UTC(Number(yearSelect.value),Number(root.querySelector('[data-date-month]').value)-1+Number(button.dataset.dateShift),1));
      const nextYear=date.getUTCFullYear(),nextMonth=String(date.getUTCMonth()+1).padStart(2,'0'),view=nextYear+'-'+nextMonth;
      const maxView=root.dataset.dateMax==='today'?today().slice(0,7):maximum+'-12';
      if(view>=minimum+'-01'&&view<=maxView){yearSelect.value=String(nextYear);root.querySelector('[data-date-month]').value=nextMonth;renderFrenchDatePicker(root);}
    }));
    root.querySelector('[data-date-days]').addEventListener('click',event=>{
      const button=event.target.closest('[data-date-choice]');if(!button||button.disabled)return;
      input.value=frenchDatePickerDisplay(button.dataset.dateChoice);
      input.dispatchEvent(new Event('input',{bubbles:true}));input.dispatchEvent(new Event('change',{bubbles:true}));
      popover.hidden=true;trigger.setAttribute('aria-expanded','false');trigger.focus();
    });
    document.addEventListener('pointerdown',event=>{
      if(!root.contains(event.target)&&!popover.hidden){popover.hidden=true;trigger.setAttribute('aria-expanded','false');}
    });
    document.addEventListener('keydown',event=>{
      if(event.key==='Escape'&&!popover.hidden){event.preventDefault();event.stopPropagation();popover.hidden=true;trigger.setAttribute('aria-expanded','false');trigger.focus();}
    });
    const reposition=()=>{if(!popover.hidden)placeCalendarPopover(popover,trigger);};
    window.addEventListener('resize',reposition);document.addEventListener('scroll',reposition,true);
  });
}
function openRecurringEditor(id=null){
  const template=id?(state.recurringTemplates||[]).find(t=>t.id===id):null;
  if(id&&!template)return;
  const accountSelect=$('recurring-edit-account');
  accountSelect.replaceChildren();
  state.accounts.forEach(account=>accountSelect.add(new Option(account.name,account.id)));
  $('recurring-form').reset();
  $('recurring-edit-id').value=template?.id||'';
  $('recurring-edit-label').value=template?.label||'';
  $('recurring-edit-amount').value=template?.amount===null||template?.amount===undefined?'':String(template.amount);
  $('recurring-edit-account').value=template?.accountId||state.accounts[0]?.id||'';
  $('recurring-edit-kind').value=template?.transferAccountId?'transfer':'operation';
  $('recurring-edit-destination').replaceChildren(...state.accounts.map(a=>new Option(a.name,a.id)));
  $('recurring-edit-destination').value=template?.transferAccountId||'';
  $('recurring-provision').checked=template?.professionalCategory==='provision';
  $('recurring-vat').checked=template?.professionalCategory==='vat';
  $('recurring-social').checked=template?.professionalCategory==='social';
  document.querySelectorAll('input[name="recurring-vat-treatment"],input[name="recurring-social-treatment"]').forEach(input=>{input.checked=input.value===(template?.professionalTreatment||'');});
  $('recurring-classification').hidden=effectiveAccountType(accountById($('recurring-edit-account').value)||{kind:'bank'})!=='pro';
  $('recurring-vat-treatment-fields').hidden=!$('recurring-vat').checked;
  $('recurring-social-treatment-fields').hidden=!$('recurring-social').checked;
  $('recurring-edit-frequency').value=template?.frequency||'monthly';
  $('recurring-edit-day').value=String(template?.day||1);
  configureRecurringMonthPicker('recurring-edit-start-month',template?.startMonth||'');
  configureRecurringMonthPicker('recurring-edit-end-month',template?.endMonth||'');
  setFrenchDatePickerValue('recurring-edit-once-date',template?.date||today());
  $('recurring-edit-enabled').checked=template?template.enabled!==false:true;
  const selectedMonths=template?.months?.length?template.months:(template?.frequency==='quarterly'?[1,4,7,10]:[Number((template?.date||today()).slice(5,7))||1]);
  document.querySelectorAll('[name="recurring-month-option"]').forEach(input=>{input.checked=selectedMonths.includes(Number(input.value));});
  $('recurring-modal-title').textContent=template?'Modifier une récurrence':'Nouvelle récurrence';
  updateRecurringEditorFields();
  $('recurring-dialog').showModal();
}
function deleteRecurringTemplate(id){
  const template=recurringTemplateCommands.findById(id);
  if(!template)return;
  if(!window.confirm('Supprimer la récurrence « '+template.label+' » ? Les opérations déjà générées resteront dans l’historique.'))return;
  prepareUndo();
  if(cloud.user)cloud.pendingTemplateDeletes.add(template.id);
  recurringTemplateCommands.remove(id);
  renderAll();
  showToast('Récurrence supprimée. Les opérations déjà créées sont conservées.',true);
}
function dueDateForTemplate(template,month){return RecurringRules.dueDateForTemplate(template,month);}
function generatedMonths(){return generatedMonthsRepository.list();}
function monthAlreadyGenerated(month){
  return RecurringCommands.inspectMonth({
    templates:state.recurringTemplates||[],transactions:state.transactions, month, generatedMonthsRepository
  }).status==='already-generated';
}
function requestRecurringGeneration(month){
  if(!/^\d{4}-\d{2}$/.test(month)){showToast('Choisissez un mois valide.');return;}
  if(generationInProgress.has(month))return;
  if(monthAlreadyGenerated(month)){
    showToast('Les opérations prévues pour '+monthName(month)+' ont déjà toutes été générées.');
    return;
  }
  const dialog=$('recurring-generation-confirm');
  $('recurring-confirm-month').textContent=monthName(month);
  dialog.dataset.month=month;
  if(dialog.dataset.ready!=='true'){
    dialog.dataset.ready='true';
    $('recurring-confirm-cancel').addEventListener('click',()=>dialog.close());
    $('recurring-confirm-submit').addEventListener('click',()=>{
      const selectedMonth=dialog.dataset.month;
      dialog.close();
      generateRecurringForMonth(selectedMonth);
    });
  }
  dialog.showModal();
}
function generateRecurringForMonth(month){
  if(!/^\d{4}-\d{2}$/.test(month)){showToast('Choisissez un mois valide.');return;}
  if(generationInProgress.has(month))return;
  const result=RecurringCommands.prepareGeneration({
    templates:state.recurringTemplates||[], transactions:state.transactions,
    month, generatedMonthsRepository
  });
  if(result.status==='already-generated'){
    const message='Erreur : les opérations de '+monthName(month)+' ont déjà été générées. La génération est bloquée pour éviter les doublons.';
    if($('recurring-summary'))$('recurring-summary').textContent=message;
    showToast(message);renderRecurring();return;
  }
  if(result.status==='invalid-month'){showToast('Choisissez un mois valide.');return;}
  generationInProgress.add(month);
  const button=$('recurring-add-month');if(button)button.disabled=true;
  if(result.status==='no-additions'){
    generationInProgress.delete(month);
    if(button)button.disabled=false;
    const message='Aucune nouvelle opération à ajouter pour '+monthName(month)+'. Vérifiez les montants et les fréquences.';
    if($('recurring-summary'))$('recurring-summary').textContent=message;showToast(message);renderRecurring();return;
  }
  const additions=result.additions;
  RecurringCommands.commitGeneration({
    additions, transactions:state.transactions, month, generatedMonthsRepository,
    beforeMutation:prepareUndo
  });
  generationInProgress.delete(month);
  renderAll();
  const message=additions.length+' opération(s) ajoutée(s) pour '+monthName(month)+'. Cette génération est maintenant verrouillée.';
  if($('recurring-summary'))$('recurring-summary').textContent=message+' Les doublons ne pourront pas être générés une seconde fois.';
  showToast(message,true);
}

/* --- Positions actions et ETF --- */
