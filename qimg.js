/* Pictures for MCQs that refer to an image ("shown above", "the diagram", ...).
   Each entry is matched by a piece of the question text (k), so it works for the free
   questions in questions.js and for the same questions in the paid banks.
   cut / cp: text to hide from the question / case text once the picture is shown; np: hide the case text. */
window.QIMG=[
{
"k": "spirometry flow-volume loop of an asthmatic child",
"src": "/img/q/spirometry-loop.svg",
"alt": "Flow-volume loop of the child compared with a normal loop",
"w": 640,
"h": 320,
"cut": "\\s*Flow Scooped out Vol\\s*$"
},
{
"k": "inheritance pattern of Hemophilia A",
"src": "/img/q/haemophilia-pedigree.svg",
"alt": "Pedigree: affected father, unaffected mother, children unknown",
"w": 640,
"h": 320,
"cut": "\\s+C C\\s*$"
},
{
"k": "X-ray of the lateral neck of a 3-year-old",
"src": "/img/q/lateral-neck-xray-thumb-sign.svg",
"alt": "Schematic lateral neck X-ray with a thumb-like shadow",
"w": 640,
"h": 370
},
{
"k": "rescued from an enclosed garage with a running vehicle",
"src": "/img/q/pulse-oximeter-100.svg",
"alt": "Pulse oximeter: SpO2 100%, pulse 110/min",
"w": 640,
"h": 320,
"cut": "^Pulse: 110 SpO2: 100%\\s*"
},
{
"k": "continuous intravenous infusion develops the lab findings",
"src": "/img/q/lab-aptt-140.svg",
"alt": "Lab report: aPTT 140 s (high); bleeding gums",
"w": 640,
"h": 320,
"cut": "^aPTT: 140s Bleeding Gums\\s*"
},
{
"k": "old banked PRBCs develops the ECG rhythm shown above",
"src": "/img/q/ecg-peaked-t-waves.svg",
"alt": "ECG lead II with tall, peaked T waves",
"w": 640,
"h": 300
},
{
"k": "ARTERIAL BLOOD GAS pH: 7.21",
"src": "/img/q/abg-sepsis.svg",
"alt": "ABG: pH 7.21, pCO2 65, pO2 55, HCO3 15, BE -9",
"w": 360,
"h": 330,
"cp": "^\\[Image shows:[^\\]]*\\]\\s*"
},
{
"k": "LAB RESULTS - ABG pH : 7.42",
"src": "/img/q/abg-copd.svg",
"alt": "ABG: pH 7.42, pCO2 55, HCO3 35",
"w": 360,
"h": 330,
"cp": "^\\[Image shows:[^\\]]*\\]\\s*"
},
{
"k": "injects 1.5 mL of air into the balloon port",
"src": "/img/q/pa-catheter-balloon.svg",
"alt": "PA catheter trace that flattens after balloon inflation",
"w": 640,
"h": 300,
"np": 1
},
{
"k": "titrating a Norepinephrine drip on a septic shock patient",
"src": "/img/q/monitor-nibp-map65.svg",
"alt": "Monitor: NIBP 85/55 mmHg, MAP 65, target MAP at least 65",
"w": 640,
"h": 310,
"np": 1
},
{
"k": "red-shaded areas in the diagram above",
"src": "/img/q/rule-of-nines-anterior.svg",
"alt": "Rule of nines, anterior view, trunk and both legs shaded",
"w": 640,
"h": 460,
"np": 1
},
{
"k": "dark red/brown urine depicted above",
"src": "/img/q/urine-bag-dark-red-brown.svg",
"alt": "Urine bag with dark red-brown urine",
"w": 640,
"h": 330,
"np": 1
},
{
"k": "ventilator screen shows a Flow-Time waveform",
"src": "/img/q/flow-time-waveform.svg",
"alt": "Flow-time waveform; expiratory flow does not return to zero",
"w": 640,
"h": 310,
"cut": "\\s*📸 Graphic/Image Description:.*$"
},
{
"k": "does the dicrotic notch",
"src": "/img/q/arterial-waveform.svg",
"alt": "Normal arterial waveform with the dicrotic notch labelled",
"w": 640,
"h": 300
},
{
"k": "fast-flush test yields 4 oscillations",
"src": "/img/q/arterial-fast-flush.svg",
"alt": "Arterial waveform with sharp peaks and a fast-flush test",
"w": 640,
"h": 300
},
{
"k": "normal CVP waveform, what physiological event",
"src": "/img/q/cvp-waveform.svg",
"alt": "CVP waveform with a, c, x, v and y waves",
"w": 640,
"h": 300
},
{
"k": "The diagram represents the Natural History of Disease",
"src": "/img/q/natural-history-of-disease.svg",
"alt": "Natural history of disease: period Y, then pathogenesis",
"w": 640,
"h": 290,
"cut": "\\s*Period Y Pathogenesis\\s*$"
},
{
"k": "standard reading of a Mantoux test",
"src": "/img/q/mantoux-12mm.svg",
"alt": "Mantoux test on the forearm: 12 mm induration",
"w": 640,
"h": 300,
"cut": "\\s*12 ?mm Induration\\s*$"
},
{
"k": "The CTG shown above is from a woman on an oxytocin infusion",
"src": "/img/q/ctg-recurrent-late-decelerations.svg",
"alt": "CTG with recurrent late decelerations after each contraction",
"w": 605,
"h": 240
},
{
"k": "The partograph shown above was started at 4 cm",
"src": "/img/q/obg4-partograph.svg",
"alt": "Partograph: cervical dilatation plotted to the right of the alert line",
"w": 624,
"h": 374
},
{
"k": "The swelling shown in picture B",
"src": "/img/q/newborn-scalp-swellings.svg",
"alt": "Two newborn scalp swellings: A crosses the suture, B stops at the suture",
"w": 630,
"h": 230
},
{
"k": "The lab report shown above belongs to a patient on lithium",
"src": "/img/q/lab-lithium-1-9.svg",
"alt": "Lab report: serum lithium 1.9 mmol/L, sodium 131",
"w": 361,
"h": 211
},
{
"k": "Look at the bins shown above",
"src": "/img/q/bmw-colour-bins.svg",
"alt": "Biomedical waste bins: A yellow, B red, C white translucent, D blue",
"w": 555,
"h": 241
},
{
"k": "Picture 3 above shows an ulcer",
"src": "/img/q/pressure-injury-depths.svg",
"alt": "Four skin cross-sections showing wounds of increasing depth",
"w": 702,
"h": 211
}
];
