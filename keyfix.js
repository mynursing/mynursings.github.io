/* Corrected answer keys for questions whose key was wrong in the source PDFs (checked Dec 2026 against
   the national immunization schedule, the NTEP regimen and the DMPA manual).
   questions.js is already corrected; this file also corrects the same questions in the paid banks when they load.
   After the paid banks themselves are corrected and uploaded again, this file does no harm. */
(function () {
  'use strict';
  var RX = [   // [question contains..., correct option starts with..., explanation]
    ['route of administration for the PCV', 'Intramuscular', 'PCV is given IM in the thigh.'],
    ['route of administration for the Pentavalent', 'Intramuscular', 'Pentavalent is given IM in the left mid-thigh.'],
    ['route of administration for the DPT Booster', 'Intramuscular', 'DPT is given IM.'],
    ['route of administration for the Rotavirus', 'Oral', 'Rotavirus vaccine is always given by mouth.'],
    ['route of administration for the MR', 'Subcutaneous', 'MR is given subcutaneously in the right upper arm.'],
    ['associated with the Pentavalent vaccine', 'Hypotonic-hyporesponsive', 'HHE is linked to the whole-cell pertussis part.'],
    ['associated with the OPV vaccine', 'Vaccine-Associated Paralytic', 'VAPP is a very rare effect of live oral polio vaccine.'],
    ['associated with the Rotavirus vaccine', 'Intussusception', 'Intussusception is a rare effect of rotavirus vaccine.'],
    ['associated with the BCG vaccine', 'Suppurative lymphadenitis', 'BCG can cause suppurative lymphadenitis, usually in the left armpit.'],
    ['For the OPV vaccine, what is the maximum', '5 years', 'OPV can be given up to 5 years of age.'],
    ['For the Rotavirus vaccine, what is the maximum', '1 year', 'Rotavirus vaccine can be given up to 1 year of age.'],
    ['For the BCG vaccine, what is the maximum', '1 year', 'BCG can be given up to 1 year of age.'],
    ['For the Hepatitis B vaccine, what is the maximum', 'Within 24 hours', 'The birth dose is given within 24 hours.'],
    ['at age Birth.', 'BCG, OPV-0', 'BCG, OPV-0 and hepatitis B are the birth doses.'],
    ['at age 6 weeks.', 'Pentavalent-1', 'These are the 6-week vaccines.'],
    ['at age 10 weeks.', 'Pentavalent-2', 'The 10-week visit has pentavalent-2, OPV-2 and rotavirus-2.'],
    ['at age 9 months.', 'MR-1', 'MR-1, JE-1 (where used), PCV booster, fIPV-3 and vitamin A start at 9 months.'],
    ['at age 5-6 years.', 'DPT Booster-2', 'DPT booster-2 is given at 5-6 years.'],
    ['at age 10 years.', 'Td', 'Td is given at 10 and 16 years.'],
    ['at age 16 years.', 'Td', 'Td is given at 10 and 16 years.'],
    ['A client using DMPA (Antara) complains', 'Irregular bleeding', 'Menstrual change is the commonest side effect of DMPA.'],
    ['appropriate initial regimen?', '2HRZE / 4HRE', 'NTEP uses 2HRZE/4HRE daily for drug-sensitive TB.']
  ];
  var FREEZE = ['Hepatitis B', 'DPT', 'Td', 'Pentavalent', 'PCV', 'IPV', 'fIPV'];
  window.MNKEY = function (row) {   // row = [topic, case, question, options, answer, explanation, dep]
    if (!/^chn-/.test(row[0]) || typeof row[2] !== 'string' || !Array.isArray(row[3])) return row;
    var q = row[2], o = row[3], want = -1, why = '';
    if (q.indexOf('ILR drops to -2') >= 0) {
      var hit = o.map(function (x, i) {return FREEZE.indexOf(x) >= 0 ? i : -1}).filter(function (i) {return i >= 0});
      if (hit.length === 1) {want = hit[0]; why = 'Adsorbed (alum) vaccines such as ' + o[want] + ' are destroyed by freezing; live vaccines tolerate cold better.'}
    } else for (var i = 0; i < RX.length && want < 0; i++) {
      if (q.indexOf(RX[i][0]) < 0) continue;
      for (var j = 0; j < o.length; j++) if (typeof o[j] === 'string' && o[j].indexOf(RX[i][1]) === 0) {want = j; why = RX[i][2]; break}
    }
    if (want < 0) return row;
    row = row.slice(); if (row[4] !== want || !row[5]) row[5] = why; row[4] = want;
    return row;
  };
})();
