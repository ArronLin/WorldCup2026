// ===== Group Standings View =====
import { t } from '../i18n.js';
import { getStandings } from '../store.js';
import { L, flagSVG } from '../utils.js';
import { SORT_METRICS, nextSortState, sortStandings } from '../standings-sort.js';

const rankStatuses = new Map([
  [1, 'first'],
  [2, 'second'],
  [3, 'third'],
  [4, 'fourth'],
]);

const groups = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L'];
const thirdPlaceSlots = 8;
const qualificationLabels = {
  'top-two': 'standings.qualificationTopTwo',
  'best-third': 'standings.qualificationBestThird',
};

function qualificationMark(kind) {
  return `<span class="standings-qualification" data-qualification="${kind}" aria-hidden="true"></span>`;
}

function bestThirdPlaces(standings) {
  let candidates = [];
  for (const group of groups) {
    const third = standings[group]?.filter(row => row.position === 3) ?? [];
    if (third.length !== 1) return null;
    candidates.push(third[0]);
  }

  const selected = [];
  // Only the teams tied across the cutoff need the next FIFA criterion.
  // The snapshot has no team conduct scores or applicable FIFA ranking.
  for (const metric of ['points', 'goalDifference', 'goalsFor']) {
    if (candidates.some(row => !Number.isFinite(row[metric]))) return null;
    candidates.sort((a, b) => b[metric] - a[metric]);
    const remaining = thirdPlaceSlots - selected.length;
    const cutoff = candidates[remaining][metric];
    selected.push(...candidates.filter(row => row[metric] > cutoff));
    if (selected.length === thirdPlaceSlots) return new Set(selected);
    candidates = candidates.filter(row => row[metric] === cutoff);
  }
  return null;
}

function pendingRankLabel() {
  const key = 'standings.rankingPending';
  const label = t(key);
  return label === key ? L({ zh: '排名待定', en: 'Ranking pending' }) : label;
}

function sortHeader(metric, label) {
  return `<th><button type="button" class="standings-sort-button" data-sort-metric="${metric}">${t(label)}<span aria-hidden="true" class="standings-sort-arrow"></span></button></th>`;
}

function statCell(metric, value, className = '') {
  const valid = Number.isFinite(value);
  const formatted = valid && metric === 'goalDifference' && value > 0 ? `+${value}` : value;
  return `<td class="${className}" data-stat="${metric}" ${valid ? `data-value="${value}"` : `title="${t('common.noData')}"`}>${valid ? formatted : '—'}</td>`;
}

class StandingsGroup extends HTMLElement {
  #initialRows;
  #state = null;

  connectedCallback() {
    this.addEventListener('click', this.#sort);
  }

  disconnectedCallback() {
    this.removeEventListener('click', this.#sort);
  }

  #sort = (event) => {
    const button = event.target.closest('button[data-sort-metric]');
    if (!button || !this.contains(button)) return;
    const metric = button.dataset.sortMetric;
    const next = nextSortState(this.#state, metric);
    if (!next) return;
    this.#state = next;
    const tbody = this.querySelector('tbody');
    this.#initialRows ??= Array.from(tbody.rows, node => {
      const record = { node };
      for (const key of SORT_METRICS) {
        const cell = node.querySelector(`[data-stat="${key}"]`);
        record[key] = cell.hasAttribute('data-value') ? Number(cell.dataset.value) : undefined;
      }
      return record;
    });
    for (const { node } of sortStandings(this.#initialRows, this.#state)) tbody.append(node);
    for (const control of this.querySelectorAll('button[data-sort-metric]')) {
      const header = control.closest('th');
      const arrow = control.querySelector('.standings-sort-arrow');
      if (control === button) {
        header.setAttribute('aria-sort', this.#state.direction);
        arrow.textContent = this.#state.direction === 'ascending' ? '↑' : '↓';
      } else {
        header.removeAttribute('aria-sort');
        arrow.textContent = '';
      }
    }
  };
}

if (!customElements.get('standings-group')) customElements.define('standings-group', StandingsGroup);

export default async function standingsView() {
  const standingsData = await getStandings();

  const bestThird = bestThirdPlaces(standingsData);
  const legend = `<div class="standings-legend">
    <ul role="list">
      <li><span class="standings-swatch" data-standing-status="first" aria-hidden="true"></span>${t('standings.statusFirst')}</li>
      <li><span class="standings-swatch" data-standing-status="second" aria-hidden="true"></span>${t('standings.statusSecond')}</li>
      <li><span class="standings-swatch" data-standing-status="third" aria-hidden="true"></span>${t('standings.statusThird')}</li>
      <li><span class="standings-swatch" data-standing-status="fourth" aria-hidden="true"></span>${t('standings.statusFourth')}</li>
    </ul>
    <p>${t('standings.statusDisclaimer')}</p>
  </div>`;

  let html = `<div class="standings-page">`;
  html += `<h1 class="page-title">${t('nav.groups')}</h1>`;
  html += `<p class="page-subtitle">${t('groups.subtitle')}</p>`;
  html += `<div class="standings-qualification-legend">
    <p id="standings-qualification-title">${t('standings.qualificationLegend')}</p>
    <ul role="list" aria-labelledby="standings-qualification-title">
      <li>${qualificationMark('top-two')}${t('standings.qualificationTopTwoShort')}</li>
      <li>${qualificationMark('best-third')}${t('standings.qualificationBestThirdShort')}</li>
    </ul>
  </div>`;
  if (!bestThird) html += `<p class="standings-qualification-pending">${t('standings.qualificationPending')}</p>`;

  html += `<div class="group-grid">`;

  for (const g of groups) {
    const groupData = standingsData[g];
    if (!groupData || !groupData.length) continue;

    html += `<standings-group class="group-card">`;
    html += `<h3>${t('common.group')} ${g}</h3>`;
    html += `<div class="table-wrap"><table class="standings-table">`;
    html += `<thead><tr>
      <th>#</th>
      <th>${t('standings.team')}</th>
      <th>${t('standings.played')}</th>
      <th>${t('standings.win')}</th>
      <th>${t('standings.draw')}</th>
      <th>${t('standings.loss')}</th>
      ${sortHeader('goalsFor', 'standings.gf')}
      ${sortHeader('goalsAgainst', 'standings.ga')}
      ${sortHeader('goalDifference', 'standings.gd')}
      ${sortHeader('points', 'standings.pts')}
    </tr></thead><tbody>`;

    groupData.forEach((row) => {
      const status = rankStatuses.get(row.position);
      const statusAttribute = status ? `data-standing-status="${status}"` : '';
      const qualification = status === 'first' || status === 'second' ? 'top-two'
        : bestThird?.has(row) ? 'best-third' : null;
      const mark = qualification ? qualificationMark(qualification) : '';
      const qualificationText = qualification
        ? `<span class="visually-hidden">${t(qualificationLabels[qualification])}</span>` : '';
      html += `<tr ${statusAttribute} data-route="/team/${row.code}" style="cursor:pointer">
        <td>${status ? row.position : pendingRankLabel()}${mark}</td>
        <td><div class="team-cell">${flagSVG(row.code, 'sm')} ${L(row.name)}</div>${qualificationText}</td>
        <td>${row.played ?? 0}</td>
        <td>${row.won ?? 0}</td>
        <td>${row.drawn ?? 0}</td>
        <td>${row.lost ?? 0}</td>
        ${statCell('goalsFor', row.goalsFor)}
        ${statCell('goalsAgainst', row.goalsAgainst)}
        ${statCell('goalDifference', row.goalDifference)}
        ${statCell('points', row.points, 'pts')}
      </tr>`;
    });

    html += `</tbody></table></div>${legend}</standings-group>`;
  }

  html += `</div>`;
  html += `</div>`;
  return html;
}
