// Which cards are in the official NEET (UG) 2026 biology syllabus (NMC list, 22 Dec 2025), by topic. Everything else is "Extra".
// Digestion, eye, ear and reflex action are not in the list; single muscles, nerves and most named vessels are beyond it.
// shortcut: made for the 2026 list, check it again when the next list comes out.
const words = s => new Set(s.trim().split(/\s+/));
const OUT = new Set(['digestive', 'eyes', 'ear']); // whole organs beyond the list
const ONLY = { // organs where only these cards are in the list
  muscle: words('muscular-system muscle-diaphragm muscle-external-intercostals muscle-internal-intercostals'),
  nerves: words('nerves-system cranial-nerves spinal-roots pns-divisions sympathetic-parasympathetic nerve-fibres sympathetic-trunk'),
};
const VESSEL_IN = words('vascular-system descending-aorta v-ivc hepatic-portal-vein');
const EXTRA = words(`reflex-arc receptor afferent-neuron efferent-neuron effector cauda-equina ventricles
  cord-grey-matter cord-white-matter cord-central-canal cord-dorsal-root cord-ventral-root cord-dorsal-ganglion
  rep-uterine-ligament rep-peripheral-zone rep-central-zone rep-transition-zone rep-ejaculatory-duct
  right-upper-lobe right-middle-lobe right-lower-lobe left-upper-lobe left-lower-lobe type-ii-cells phrenic-nerve
  papillary-muscles neck-nodes axillary-nodes chest-nodes abdominal-nodes inguinal-nodes node-capsule node-follicles node-paracortex node-medulla node-vessels node-afferent node-efferent thoracic-duct right-lymphatic-duct
  varicose-veins perimysium endomysium t-tubule mitochondria`);

export function inNeet(s) {
  if (OUT.has(s.organ) || EXTRA.has(s.id) || s.kneeDetail) return false;
  if (ONLY[s.organ]) return ONLY[s.organ].has(s.id);
  if (s.organ === 'vessel') return s.levels[0] !== 1 || VESSEL_IN.has(s.id);
  return true;
}
