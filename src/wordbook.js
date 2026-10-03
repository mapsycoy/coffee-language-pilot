import { groupTermsByCategory } from './model.js';
export function createWordbook(dataset, helpers) {
const { $, escapeHTML, icon, say } = helpers;
const cards = { order: [...dataset.terms], flipped: new Set(), category: null, subcategory: null };
function demoNote() { return '<span class="demo-note">자유롭게 보는 단어장 · 기록하지 않음</span>'; }
function cardBackText(term) {
  return [term.everyday, term.conversational].filter(Boolean).join(', ');
}
function categoryName(name) {
  return dataset.categoryLabels?.[name] || name || '미분류';
}
function categoryLabel(name) {
  return `<span class="category-label"><span lang="en">${escapeHTML(name)}</span><span class="category-translation">(${escapeHTML(categoryName(name))})</span></span>`;
}
function cardLabel(term, flipped) {
  return `${categoryName(term.category)}, ${categoryName(term.subcategory)}, ${term.expertOriginal} (${term.expert}), ${flipped?`${cardBackText(term)}, 전문용어 보기`:'일상어와 구어체 보기'}`;
}
function cardTemplate(term) {
  const flipped = cards.flipped.has(term.id);
  return `<button class="flash-card ${flipped?'is-flipped':''}" data-action="flip" data-id="${term.id}" aria-label="${escapeHTML(cardLabel(term,flipped))}" aria-pressed="${flipped}">
    <span class="flash-inner">
      <span class="flash-face flash-front" aria-hidden="${flipped}"><span class="card-term"><span class="card-word" lang="en">${escapeHTML(term.expertOriginal)}</span><span class="card-translation">(${escapeHTML(term.expert)})</span></span><span class="card-hint">${icon('flip',14)}뒤집기</span></span>
      <span class="flash-face flash-back" aria-hidden="${!flipped}"><span class="card-side"><span lang="en">${escapeHTML(term.expertOriginal)}</span> <span class="card-translation">(${escapeHTML(term.expert)})</span></span><span class="card-copy"><span class="card-word">${escapeHTML(term.everyday)}</span>${term.conversational?`<span class="card-conversational">${escapeHTML(term.conversational)}</span>`:''}</span><span class="card-hint">${icon('flip',14)}뒤집기</span></span>
    </span>
  </button>`;
}
function visibleCardTerms() {
  return cards.order.filter(term => (!cards.category || term.category === cards.category) && (!cards.subcategory || term.subcategory === cards.subcategory));
}
function subcategoryOptionsTemplate() {
  const selectedGroup = groupTermsByCategory(cards.order).find(group => group.name === cards.category);
  return `<button class="category-filter" data-action="filter-subcategory" data-subcategory="" aria-pressed="${!cards.subcategory}" ${selectedGroup?'':'disabled'}>전체</button>
    ${selectedGroup?selectedGroup.subgroups.map(group=>`<button class="category-filter" data-action="filter-subcategory" data-subcategory="${escapeHTML(group.name)}" aria-pressed="${cards.subcategory===group.name}">${categoryLabel(group.name)}</button>`).join(''):'<span class="filter-placeholder">대분류를 선택해 주세요.</span>'}`;
}
function filterCards(button) {
  const major = button.dataset.action === 'filter-category';
  const value = (major ? button.dataset.category : button.dataset.subcategory) || null;
  if (value === (major ? cards.category : cards.subcategory)) return;
  const scroll = { left: window.scrollX, top: window.scrollY, behavior: 'instant' };
  const groups = $('.wordbook-groups');
  // Keep enough space below the controls to prevent short results clamping the scroll.
  groups.style.minHeight = `${Math.max(0, window.innerHeight - groups.getBoundingClientRect().top)}px`;
  if (major) {
    cards.category = value;
    cards.subcategory = null;
    $('#subcategory-options').innerHTML = subcategoryOptionsTemplate();
  } else cards.subcategory = value;
  document.querySelectorAll('[data-action="filter-category"]').forEach(option=>option.setAttribute('aria-pressed',String((option.dataset.category||null)===cards.category)));
  document.querySelectorAll('[data-action="filter-subcategory"]').forEach(option=>option.setAttribute('aria-pressed',String((option.dataset.subcategory||null)===cards.subcategory)));
  document.querySelectorAll('.wordbook-group').forEach(group=>{
    group.hidden = Boolean(cards.category && group.dataset.category !== cards.category);
    group.querySelectorAll('.wordbook-subgroup').forEach(subgroup=>{
      subgroup.hidden = Boolean(cards.subcategory && subgroup.dataset.subcategory !== cards.subcategory);
    });
  });
  const count = visibleCardTerms().length;
  $('#wordbook-count').textContent = `${count}개의 표현 · 카드를 눌러 뒤집어 보세요`;
  groups.setAttribute('aria-label',`단어 카드 ${count}장`);
  window.scrollTo(scroll);
  say(`${value?categoryName(value):major?'전체':'중분류 전체'}, 단어 카드 ${count}장`, false);
}
function cardsTemplate() {
  const allGroups = groupTermsByCategory(cards.order);
  const visibleTerms = visibleCardTerms();
  return `<main id="main" class="work-page cards-page" tabindex="-1">
    <div class="work-topline"><button class="text-back" data-action="home">${icon('back',17)}처음으로</button>${demoNote()}</div>
    <div class="work-heading"><p class="eyebrow">한 단어씩, 내 표현으로</p><h1>커피 단어장</h1><p>궁금한 카드를 눌러 일상어와 구어체 표현을 확인해 보세요.</p></div>
    <div class="wordbook-filters">
      <div class="category-filter-row"><span class="filter-label" id="major-filter-label">대분류</span><div class="category-options" role="group" aria-labelledby="major-filter-label">
        <button class="category-filter" data-action="filter-category" data-category="" aria-pressed="${!cards.category}">전체</button>
        ${allGroups.map(group=>`<button class="category-filter" data-action="filter-category" data-category="${escapeHTML(group.name)}" aria-pressed="${cards.category===group.name}">${categoryLabel(group.name)}</button>`).join('')}
      </div></div>
      <div class="category-filter-row"><span class="filter-label" id="minor-filter-label">중분류</span><div id="subcategory-options" class="category-options" role="group" aria-labelledby="minor-filter-label">${subcategoryOptionsTemplate()}</div></div>
    </div>
    <p class="wordbook-count" id="wordbook-count">${visibleTerms.length}개의 표현 · 카드를 눌러 뒤집어 보세요</p><div class="wordbook-groups" aria-label="단어 카드 ${visibleTerms.length}장">${allGroups.map((group,i)=>`
      <section class="wordbook-group" data-category="${escapeHTML(group.name)}" aria-labelledby="category-${i}" ${cards.category&&cards.category!==group.name?'hidden':''}>
        <h2 class="wordbook-group-title" id="category-${i}"><span class="classification-level">대분류</span>${categoryLabel(group.name)}</h2>
        ${group.subgroups.map((subgroup,j)=>`<section class="wordbook-subgroup" data-subcategory="${escapeHTML(subgroup.name)}" aria-labelledby="subcategory-${i}-${j}" ${cards.subcategory&&cards.subcategory!==subgroup.name?'hidden':''}>
          <h3 class="wordbook-subgroup-title" id="subcategory-${i}-${j}"><span class="classification-level">중분류</span>${categoryLabel(subgroup.name)}</h3>
          <div class="flash-grid">${subgroup.terms.map(cardTemplate).join('')}</div>
        </section>`).join('')}
      </section>`).join('')}</div>
  </main>`;
}

function flipCard(card) {
  const index = cards.order.findIndex(term => term.id === card.dataset.id);
  if (index < 0) return;
  const term = cards.order[index];
  const flipped = !cards.flipped.has(term.id);
  if (flipped) cards.flipped.add(term.id);
  else cards.flipped.delete(term.id);
  card.classList.toggle('is-flipped', flipped);
  card.setAttribute('aria-pressed', String(flipped));
  card.setAttribute('aria-label', cardLabel(term,flipped));
  $('.flash-front',card).setAttribute('aria-hidden',String(flipped));
  $('.flash-back',card).setAttribute('aria-hidden',String(!flipped));
  say(`${term.expertOriginal} (${term.expert}), ${flipped?cardBackText(term):'전문용어'}`, false);
}

return { template: cardsTemplate, flip: flipCard, filter: filterCards };
}
