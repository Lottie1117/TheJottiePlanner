// ════════════════════════════════════════════════════════════════
//  SETTINGS
//  Filled in from the signed-in household (see _enterHousehold in
//  firebase.js): the two people's names and the pet. These are just
//  placeholders until the household has loaded.
// ════════════════════════════════════════════════════════════════

const SETTINGS = {
  user1Name: 'You',      // household owner
  user2Name: 'Partner',  // the person who joined
  petName:   '',
  petType:   '',
  petTag:    '',         // tag that gathers the pet's glimmers & notes, e.g. 'luna'
};

/** Person 1 (owner) and person 2 of this household. */
function U1() { return SETTINGS.user1Name; }
function U2() { return SETTINGS.user2Name; }
/** The other person in the household. */
function partnerOf(name) { return (name || me) === SETTINGS.user1Name ? SETTINGS.user2Name : SETTINGS.user1Name; }
function initialOf(name) { return String(name || '?').trim().charAt(0).toUpperCase() || '?'; }
