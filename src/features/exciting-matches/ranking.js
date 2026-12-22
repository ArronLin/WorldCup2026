function isValidScore(score) {
  return Number.isInteger(score) && score >= 0;
}

function compareMatchOrder(a, b) {
  if (a.date === b.date) return a.sourceIndex - b.sourceIndex;
  return a.date < b.date ? -1 : 1;
}

function rank(entries, stat, direction, compareOrder) {
  const sorted = entries.map(entry => ({ ...entry, value: entry[stat] }));
  sorted.sort((a, b) => direction * (a.value - b.value) || compareOrder(a, b));
  let rank = 0;
  let previousValue;
  return sorted.map((entry, index) => {
    if (entry.value !== previousValue) rank = index + 1;
    previousValue = entry.value;
    return { ...entry, rank };
  });
}

function addResult(team, goals, goalsConceded) {
  team.goals += goals;
  team.goalsConceded += goalsConceded;
  team.played += 1;
}

// Only an explicit finished status confirms completion. The legacy snapshot has no status.
export function buildExcitingMatchRankings(matches, teams) {
  if (!Array.isArray(matches) || !teams || typeof teams !== 'object' || Array.isArray(teams)) {
    throw new TypeError('Invalid tournament snapshot for exciting match rankings');
  }

  const totalsByCode = new Map();
  Object.keys(teams).forEach((code, sourceIndex) => {
    totalsByCode.set(code, { code, sourceIndex, goals: 0, goalsConceded: 0, played: 0 });
  });

  const validMatches = [];
  let excludedMatchCount = 0;
  for (const [sourceIndex, match] of matches.entries()) {
    if (!match || match.status === 'scheduled' || match.status === 'in_progress') continue;

    const { id, home, away, homeScore, awayScore, date, stage, penaltyShootout, status } = match;
    if (status !== 'finished') {
      if (homeScore != null || awayScore != null || penaltyShootout != null) excludedMatchCount++;
      continue;
    }

    const homeTeam = totalsByCode.get(home?.code);
    const awayTeam = totalsByCode.get(away?.code);
    // A shootout follows a tie. An unequal main score cannot confirm the pre-shootout result.
    if (!Number.isInteger(id) || !homeTeam || !awayTeam || homeTeam === awayTeam
      || !isValidScore(homeScore) || !isValidScore(awayScore)
      || (penaltyShootout != null && homeScore !== awayScore)) {
      excludedMatchCount++;
      continue;
    }

    validMatches.push({
      id, homeCode: homeTeam.code, awayCode: awayTeam.code, homeScore, awayScore,
      date, stage, sourceIndex, totalGoals: homeScore + awayScore, margin: Math.abs(homeScore - awayScore),
    });
    addResult(homeTeam, homeScore, awayScore);
    addResult(awayTeam, awayScore, homeScore);
  }

  const teamTotals = [...totalsByCode.values()].filter(team => team.played > 0);
  const compareTeamOrder = (a, b) => a.sourceIndex - b.sourceIndex;
  return {
    validMatches,
    teamTotals,
    matchesByGoals: rank(validMatches, 'totalGoals', -1, compareMatchOrder),
    matchesByMargin: rank(validMatches, 'margin', -1, compareMatchOrder),
    teamsByGoals: rank(teamTotals, 'goals', -1, compareTeamOrder),
    teamsByGoalsConceded: rank(teamTotals, 'goalsConceded', 1, compareTeamOrder),
    excludedMatchCount,
  };
}
