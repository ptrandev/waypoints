// brief.js — the short form of a long fact, for a list. The place details hold the whole text.
//
// `allergies` comes from trip.json, for example ["mussels"]. A trip with none shows no flag at all.

const LEVEL = /^(low to medium|medium to high|medium|high)\b/i;
const CLEAR = /^(none|no [a-z -]*risk|low|safe|[a-z]+-safe)\b/i;
// A note can start with "None" and still name a risk further on.
const CAUTION = /confirm|unverified|not read|avoid|skip|declare|\bask\b|\bsay\b|\bbut\b|\bif\b|includes|watch|\bmay\b|rotat/i;

const capital = text => text.charAt(0).toUpperCase() + text.slice(1);

// "Mussels" for one allergy. A place holds one note, so with several the label covers them all.
export function allergyLabel(allergies = []) {
  return allergies.length === 1 ? capital(allergies[0]) : 'Allergies';
}

// What a list must say about the allergies, or null when the note is clear. It never says that a
// place is safe, and any wording that it does not know sends the reader to the note.
export function allergyFlag({ category, allergy }, allergies = []) {
  if (!allergies.length) return null;
  const label = allergyLabel(allergies);
  if (!allergy) return category === 'food' ? `${label} not checked` : null;
  const level = LEVEL.exec(allergy);
  if (level) return `${label}: ${level[1].toLowerCase()} risk`;
  return CLEAR.test(allergy) && !CAUTION.test(allergy) ? null : `${label}: read the note`;
}

// The full line for the details. Silence would read as "safe", so a food place always gets one.
export function allergyNote({ category, allergy }, allergies = []) {
  if (!allergies.length) return null;
  return allergy || (category === 'food' ? 'Not checked. Ask before you order.' : null);
}

// A cost only helps a comparison when it holds a price. "Varies" does not.
export function costBrief(cost) {
  return /\d|\bfree\b/i.test(cost ?? '') ? String(cost) : null;
}
