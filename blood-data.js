// The cells of the blood (NCERT Class 11 "Body Fluids and Circulation"). organ: 'vessel', level 2 = the "Blood cells" tab. levels: [] = text card.
const cell = (id, name, [specs, func, how, points], related) => ({ id, name, kind: 'Blood cell', levels: [2], card: false, dist: 17, specs, func, how, points, related });
const text = (id, name, kind, [specs, func, how, points], related) => ({ id, name, kind, levels: [], card: true, specs, func, how, points, related });
const WBC = ['bl-neutrophil', 'bl-eosinophil', 'bl-basophil', 'bl-lymphocyte', 'bl-monocyte'];
const others = id => WBC.filter(w => w !== id);

export const BLOOD_STRUCTURES = [
  cell('bl-rbc', 'Red blood cells (erythrocytes)', ['7.8 µm wide, dented on both sides · 5–5.5 million in each mm³ · live about 120 days',
    'Carry oxygen from the lungs to every tissue.', 'They are packed with haemoglobin, the red iron-containing protein that binds O₂. Without a nucleus, and thin in the middle, they hold more haemoglobin, let gases in and out quickly and bend through the narrowest capillaries.',
    ['Made in the red bone marrow of adults', 'No nucleus in most mammals', '12–16 g of haemoglobin in every 100 mL of blood', 'Worn-out cells are destroyed in the spleen, the graveyard of RBCs']], ['bl-platelets', 'spleen', 'blood-groups', 'capillaries']),
  cell('bl-platelets', 'Platelets (thrombocytes)', ['2–3 µm · 1.5–3.5 lakh in each mm³ · cell fragments, no nucleus',
    'Start the clotting of blood when a vessel is injured.', 'Platelets are pieces broken off from megakaryocytes, giant cells of the bone marrow. At a wound they stick together and release factors that begin coagulation.',
    ['Fragments of megakaryocytes', 'Too few platelets → clotting disorders and heavy bleeding']], ['blood-clotting', 'bl-rbc']),
  cell('bl-neutrophil', 'Neutrophil', ['12–15 µm · 60–65% of the white cells: the most common · nucleus of 3–5 joined lobes',
    'Eats bacteria and other invaders (phagocytosis).', 'It leaves the capillaries, crawls to the infection and swallows the microbes. Its granules are very fine and take up both acid and basic stains only weakly.',
    ['Granulocyte', 'Phagocyte, like the monocyte', 'First cell to arrive at an infection']], others('bl-neutrophil')),
  cell('bl-eosinophil', 'Eosinophil', ['12–17 µm · 2–3% of the white cells · nucleus of 2 lobes · large orange-red granules',
    'Resists infections, such as worms, and takes part in allergic reactions.', 'Its large granules stain orange-red with the acid dye eosin. They hold proteins that damage parasites too big to be swallowed.',
    ['Granulocyte', 'Number goes up in allergies and worm infections']], others('bl-eosinophil')),
  cell('bl-basophil', 'Basophil', ['10–14 µm · 0.5–1% of the white cells: the rarest · large dark blue granules',
    'Releases histamine, serotonin and heparin in inflammatory reactions.', 'Its granules stain dark blue with basic dyes and nearly hide the nucleus. Histamine widens the vessels so that more blood and defence cells reach the tissue; heparin stops clotting there.',
    ['Granulocyte', 'Histamine, serotonin, heparin']], others('bl-basophil')),
  cell('bl-lymphocyte', 'Lymphocyte', ['7–10 µm · 20–25% of the white cells · one round nucleus that nearly fills the cell',
    'Makes the immune responses of the body.', 'B lymphocytes make antibodies. T lymphocytes help the B cells and kill infected cells. Both remember a microbe, so the second attack is fought faster.',
    ['Agranulocyte', 'Two main types: B and T', 'Matures in the bone marrow (B) and the thymus (T)']], [...others('bl-lymphocyte').slice(0, 1), 'bl-monocyte', 'lymph-thymus', 'lymphoid-organs']),
  cell('bl-monocyte', 'Monocyte', ['15–20 µm: the largest blood cell · 6–8% of the white cells · kidney-shaped nucleus',
    'A phagocyte: swallows microbes and dead cells.', 'It stays in the blood for a day or so, then moves into the tissues and grows into a macrophage.',
    ['Agranulocyte', 'Becomes a macrophage in the tissues', 'Neutrophils and monocytes are the phagocytes of the blood']], others('bl-monocyte')),
  text('blood-plasma', 'Plasma', 'Part', ['About 55% of the blood · straw-coloured, thick fluid · 90–92% water, 6–8% proteins',
    'The liquid that carries the blood cells and everything dissolved in the blood.', 'Fibrinogen is needed for clotting, globulins mainly for defence, and albumins for osmotic balance. Plasma also carries minerals, glucose, amino acids and lipids. Plasma without the clotting factors is called serum.',
    ['Fibrinogen, globulins, albumins', 'Na⁺, Ca²⁺, Mg²⁺, HCO₃⁻, Cl⁻', 'Formed elements (the cells) are the other 45%']], ['bl-rbc', 'blood-clotting']),
  text('blood-groups', 'Blood groups: ABO and Rh', 'Process', ['ABO: antigens A and B on the RBCs, antibodies in the plasma · Rh antigen: in about 80% of people',
    'Decide whose blood can be given to whom.', 'Group A has antigen A and anti-B; B has antigen B and anti-A; AB has both antigens and no antibodies; O has no antigens and both antibodies. If they do not match, the donated cells clump. If an Rh-negative mother carries a second Rh-positive baby, her antibodies can destroy its RBCs: erythroblastosis foetalis.',
    ['O: universal donor', 'AB: universal recipient', 'Anti-Rh antibodies given to the mother after the first delivery prevent it']], ['bl-rbc', 'blood-plasma']),
  text('blood-clotting', 'Clotting of blood (coagulation)', 'Process', ['Prothrombin → thrombin; fibrinogen → fibrin threads · needs calcium ions',
    'Stops the loss of blood from an injury.', 'Injured tissue and platelets release factors that start a chain of enzyme reactions, a cascade. It forms thrombokinase, which turns prothrombin into thrombin. Thrombin turns fibrinogen into a net of fibrin threads, and the net traps the blood cells: the clot.',
    ['Clot: a dark reddish-brown scum of fibrin and trapped cells', 'Ca²⁺ has a very important role']], ['bl-platelets', 'blood-plasma']),
];
