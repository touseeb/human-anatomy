import json, struct, re, collections, sys

# (name, kind, action, [source mesh names]) ; sources default to [name]
R = []
def add(kind, rows):
    for r in rows:
        name, action = r[0], r[1]
        src = r[2] if len(r) > 2 else [name]
        R.append((name, kind, action, src))

add('Face', [
 ('Epicranius', 'Frontalis raises the eyebrows and wrinkles the forehead; occipitalis pulls the scalp back.', ['frontalis', 'occipitalis', 'temporoparietalis', 'epicranial aponeurosis']),
 ('Corrugator supercilii', 'Draws the eyebrows together and down (frowning).'),
 ('Procerus', 'Pulls the skin between the eyebrows down, wrinkling the bridge of the nose.'),
 ('Nasalis', 'Flares the nostrils and compresses the nose.'),
 ('Depressor septi nasi', 'Pulls the nasal septum down and narrows the nostrils.'),
 ('Levator labii superioris', 'Raises the upper lip.'),
 ('Levator anguli oris', 'Raises the corner of the mouth (smiling).'),
 ('Levator nasolabialis', 'Lifts the upper lip and the wing of the nose.'),
 ('Zygomaticus major', 'Pulls the corner of the mouth up and back (smiling).'),
 ('Zygomaticus minor', 'Raises the upper lip.'),
 ('Risorius', 'Pulls the corner of the mouth sideways.'),
 ('Depressor anguli oris', 'Pulls the corner of the mouth down (frowning).'),
 ('Depressor labii inferioris', 'Pulls the lower lip down.'),
 ('Mentalis', 'Raises and pushes out the lower lip (pouting).'),
 ('Orbicularis oris', 'Closes and purses the lips.'),
 ('Buccinator', 'Presses the cheek against the teeth; helps chewing and blowing.', ['bucinator']),
 ('Masseter', 'Raises the mandible to close the jaw (chewing).', ['superficial part of masseter', 'deep part of masseter']),
 ('Temporalis', 'Raises and pulls back the mandible.'),
 ('Medial pterygoid', 'Raises the mandible and moves it sideways (grinding).'),
 ('Lateral pterygoid', 'Opens the mouth and moves the jaw forward and sideways.', ['inferior head of lateral pterygoid', 'superior head of lateral pterygoid']),
])
add('Eye', [
 ('Orbicularis oculi', 'Closes the eyelids (blinking, squinting).', ['orbital part of orbicularis oculi', 'palpebral part of orbicularis oculi']),
 ('Levator palpebrae superioris', 'Raises the upper eyelid.'),
 ('Superior rectus', 'Rolls the eyeball upwards.'),
 ('Inferior rectus', 'Rolls the eyeball downwards.'),
 ('Medial rectus', 'Turns the eyeball toward the nose.'),
 ('Lateral rectus', 'Turns the eyeball away from the nose. It is the only eye muscle supplied by the abducens nerve.'),
 ('Superior oblique', 'Rotates the eyeball down and out; its tendon passes through a loop, the trochlea.', ['superior oblique', 'trochlea of superior oblique']),
 ('Inferior oblique', 'Rotates the eyeball up and out.'),
 ('Tarsal muscles', 'Smooth muscle plates in the eyelids that help hold the eyelids open.', ['superior tarsus', 'inferior tarsus']),
 ('Common tendinous ring', 'Ring of tendon at the back of the orbit where the four rectus muscles begin.'),
])
add('Tongue and throat', [
 ('Genioglossus', 'Sticks the tongue out and pulls it down.'),
 ('Hyoglossus', 'Pulls the tongue down and back.'),
 ('Mylohyoid', 'Raises the floor of the mouth and the hyoid bone (swallowing).'),
 ('Geniohyoid', 'Pulls the hyoid bone forward and up.'),
 ('Stylohyoid', 'Pulls the hyoid bone up and back.'),
 ('Digastric', 'Opens the jaw and raises the hyoid bone.', ['anterior belly of digastric', 'posterior belly of digastric', 'intermediate tendon of digastric']),
 ('Superior pharyngeal constrictor', 'Squeezes the upper pharynx to push food down.'),
 ('Middle pharyngeal constrictor', 'Squeezes the middle pharynx to push food down.'),
 ('Inferior pharyngeal constrictor', 'Squeezes the lower pharynx to push food into the oesophagus.'),
 ('Palatopharyngeus', 'Raises the pharynx and larynx and closes the nose from the throat in swallowing.'),
 ('Stylopharyngeus', 'Raises the pharynx and larynx in swallowing.'),
 ('Cricothyroid', 'Tilts the thyroid cartilage and stretches the vocal cords, raising the pitch.', ['oblique part of cricothyroid', 'straight part of cricothyroid']),
 ('Posterior crico-arytenoid', 'Opens the vocal cords (the only muscle that does).'),
 ('Lateral crico-arytenoid', 'Closes the vocal cords.'),
 ('Transverse arytenoid', 'Closes the back part of the glottis.'),
 ('Oblique arytenoid', 'Closes the entrance to the larynx (with the ary-epiglottic fibres).', ['ary-epiglottic part of oblique arytenoid']),
 ('Thyro-arytenoid', 'Relaxes the vocal cords and helps close the laryngeal inlet.', ['external part of thyro-arytenoid', 'thyro-epiglottic part of thyro-arytenoid']),
])
add('Neck', [
 ('Platysma', 'Tenses the skin of the neck and pulls the corner of the mouth down.'),
 ('Sternocleidomastoid', 'One side turns the head to the opposite side; both sides together bend the neck forward.'),
 ('Sternohyoid', 'Pulls the hyoid bone down.'),
 ('Sternothyroid', 'Pulls the larynx down.'),
 ('Omohyoid', 'Pulls the hyoid bone down and back.'),
 ('Thyrohyoid', 'Lowers the hyoid bone or raises the larynx.'),
 ('Scalenus anterior', 'Raises the first rib and bends the neck sideways.'),
 ('Scalenus medius', 'Raises the first rib and bends the neck sideways.'),
 ('Scalenus posterior', 'Raises the second rib and bends the neck sideways.'),
 ('Longus capitis', 'Bends the head and upper neck forward.'),
 ('Longus colli', 'Bends the neck forward.'),
 ('Rectus anterior capitis', 'Nods the head forward.'),
 ('Rectus lateralis capitis', 'Bends the head to the side.'),
 ('Rectus posterior major capitis', 'Extends and turns the head.'),
 ('Rectus posterior minor capitis', 'Extends the head.'),
 ('Obliquus superior capitis', 'Extends and tilts the head.'),
 ('Obliquus inferior capitis', 'Turns the atlas, so the head turns.'),
 ('Splenius capitis', 'Extends the head and turns it to the same side.'),
 ('Splenius colli', 'Extends the neck and turns it to the same side.'),
 ('Levator scapulae', 'Raises the scapula and bends the neck sideways.'),
 ('Longissimus capitis', 'Extends the head and bends it sideways.'),
 ('Longissimus colli', 'Extends the neck and bends it sideways.'),
 ('Spinalis capitis', 'Extends the head.'),
 ('Spinalis colli', 'Extends the neck.'),
 ('Semispinalis colli', 'Extends and turns the neck.'),
 ('Iliocostalis colli', 'Extends the neck and bends it sideways.'),
 ('Multifidus colli', 'Stabilises and rotates the cervical spine.'),
 ('Interspinales colli', 'Extend the neck.', ['interspinales colli']),
])
add('Back', [
 ('Trapezius', 'Raises, pulls back and rotates the scapula; the upper fibres also extend the neck.', ['descending part of trapezius', 'transverse part of trapezius', 'ascending part of trapezius']),
 ('Latissimus dorsi', 'Extends the arm, pulls it toward the body and turns it inwards (climbing, swimming).'),
 ('Rhomboid major', 'Pulls the scapula toward the spine.'),
 ('Rhomboid minor', 'Pulls the scapula toward the spine.'),
 ('Serratus posterior superior', 'Raises the upper ribs (inspiration).'),
 ('Serratus posterior inferior', 'Lowers the lower ribs.'),
 ('Iliocostalis lumborum', 'Extends the spine and bends it sideways (erector spinae).'),
 ('Iliocostalis thoracis', 'Extends the spine and bends it sideways (erector spinae).'),
 ('Longissimus thoracis', 'Extends the spine and bends it sideways (erector spinae).'),
 ('Spinalis thoracis', 'Extends the spine (erector spinae).'),
 ('Semispinalis thoracis', 'Extends and turns the thoracic spine.'),
 ('Multifidus thoracis', 'Stabilises the thoracic spine.'),
 ('Multifidus lumborum', 'Stabilises the lower spine.'),
 ('Rotatores', 'Rotate and extend the vertebral column.'),
 ('Interspinales thoracis', 'Extend the thoracic spine.'),
 ('Interspinales lumborum', 'Extend the lumbar spine.'),
 ('Intertransversarii lumborum', 'Bend the lumbar spine sideways.', ['dorsal parts of lateral intertransversarii lumborum', 'ventral parts of lateral intertransversarii lumborum']),
 ('Levatores breves costarum', 'Raise the ribs and extend the spine.'),
 ('Levatores longi costarum', 'Raise the ribs and extend the spine.'),
])
add('Chest', [
 ('Pectoralis major', 'Pulls the arm toward the body, turns it inwards and swings it forward.', ['clavicular head of pectoralis major', 'sternocostal head of pectoralis major', 'abdominal part of pectoralis major']),
 ('Pectoralis minor', 'Pulls the scapula forward and down.'),
 ('Subclavius', 'Steadies the clavicle and pulls it down.'),
 ('Serratus anterior', 'Holds the scapula against the ribs and pulls it forward (punching).'),
 ('Transversus thoracis', 'Pulls the lower costal cartilages down in breathing out.'),
])
add('Abdomen', [
 ('Rectus abdominis', 'Bends the trunk forward and tenses the abdominal wall (the "six-pack").', ['rectus abdominis', 'linea alba']),
 ('Pyramidalis', 'Tenses the linea alba.'),
 ('External abdominal oblique', 'Twists and bends the trunk and squeezes the abdomen.'),
 ('Internal abdominal oblique', 'Twists and bends the trunk and squeezes the abdomen.'),
 ('Transversus abdominis', 'Squeezes the abdominal contents; the deepest layer of the wall.'),
 ('Quadratus lumborum', 'Bends the trunk sideways and steadies the 12th rib.'),
])
add('Shoulder', [
 ('Deltoid', 'Raises the arm away from the body; the front fibres swing it forward, the back fibres backward.', ['clavicular part of deltoid', 'acromial part of deltoid', 'scapular spinal part of deltoid']),
 ('Supraspinatus', 'Starts raising the arm; one of the rotator cuff muscles.'),
 ('Infraspinatus', 'Turns the arm outwards; rotator cuff.'),
 ('Teres minor', 'Turns the arm outwards; rotator cuff.'),
 ('Subscapularis', 'Turns the arm inwards; rotator cuff.'),
 ('Teres major', 'Extends the arm and turns it inwards.'),
 ('Coracobrachialis', 'Flexes the arm and pulls it toward the body.'),
])
add('Arm', [
 ('Biceps brachii', 'Bends the elbow and turns the forearm so the palm faces up (supination).', ['long head of biceps brachii', 'short head of biceps brachii']),
 ('Brachialis', 'The main muscle that bends the elbow.'),
 ('Triceps brachii', 'Straightens the elbow (the muscle opposing the biceps).', ['long head of triceps brachii', 'lateral head of triceps brachii', 'medial head of triceps brachii']),
 ('Anconeus', 'Helps straighten the elbow.'),
])
add('Forearm', [
 ('Brachioradialis', 'Bends the elbow, especially with the thumb up.'),
 ('Pronator teres', 'Turns the forearm so the palm faces down (pronation) and helps bend the elbow.', ['superficial head of pronator teres', 'deep head of pronator teres']),
 ('Pronator quadratus', 'Turns the forearm palm-down.'),
 ('Supinator', 'Turns the forearm palm-up.'),
 ('Flexor carpi radialis', 'Bends the wrist and tilts it toward the thumb side.'),
 ('Palmaris longus', 'Weakly bends the wrist and tenses the palm.'),
 ('Flexor carpi ulnaris', 'Bends the wrist and tilts it toward the little-finger side.', ['humeral head of flexor carpi ulnaris', 'ulnar head of flexor carpi ulnaris']),
 ('Flexor digitorum superficialis', 'Bends the middle joints of the fingers.', ['humero-ulnar head of flexor digitorum superficialis', 'radial head of flexor digitorum superficialis']),
 ('Flexor digitorum profundus', 'Bends the fingertips (the strongest finger flexor).'),
 ('Flexor pollicis longus', 'Bends the tip of the thumb.'),
 ('Extensor carpi radialis longus', 'Straightens the wrist and tilts it toward the thumb side.'),
 ('Extensor carpi radialis brevis', 'Straightens the wrist.'),
 ('Extensor carpi ulnaris', 'Straightens the wrist and tilts it toward the little-finger side.', ['humeral head of extensor carpi ulnaris', 'ulnar head of extensor carpi ulnaris']),
 ('Extensor digitorum', 'Straightens the fingers.'),
 ('Extensor digiti minimi', 'Straightens the little finger.'),
 ('Extensor indicis', 'Straightens the index finger.'),
 ('Extensor pollicis longus', 'Straightens the thumb.'),
 ('Extensor pollicis brevis', 'Straightens the base of the thumb.'),
 ('Abductor pollicis longus', 'Moves the thumb away from the palm and straightens it.'),
])
add('Hand', [
 ('Abductor pollicis brevis', 'Moves the thumb away from the palm.'),
 ('Flexor pollicis brevis', 'Bends the base of the thumb.', ['superficial head of flexor pollicis brevis', 'deep head of flexor pollicis brevis']),
 ('Opponens pollicis', 'Brings the thumb across the palm toward the fingers (opposition).'),
 ('Adductor pollicis', 'Pulls the thumb toward the palm (grip).', ['oblique head of adductor pollicis', 'transverse head of adductor pollicis']),
 ('Abductor digiti minimi of hand', 'Moves the little finger away from the others.'),
 ('Flexor digiti minimi of hand', 'Bends the little finger.'),
 ('Opponens digiti minimi', 'Draws the little finger toward the thumb.', ['opponens digiti minimi muscle of hand']),
 ('Lumbricals of hand', 'Bend the knuckles and straighten the finger tips.', ['lumbrical muscles of hand']),
 ('Dorsal interossei of hand', 'Spread the fingers apart.', ['dorsal interossei muscles of hand']),
 ('Palmar interossei', 'Bring the fingers together.', ['palmar interossei muscles']),
])
add('Hip and thigh', [
 ('Psoas major', 'Bends the hip and the lumbar spine (with iliacus, the iliopsoas).'),
 ('Iliacus', 'Bends the hip (with psoas, the iliopsoas).'),
 ('Gluteus maximus', 'Straightens the hip: the largest muscle of the body, used in standing up, climbing and running.'),
 ('Gluteus medius', 'Moves the thigh away from the body and keeps the pelvis level when walking.'),
 ('Gluteus minimus', 'Moves the thigh away from the body and turns it inwards.'),
 ('Piriformis', 'Turns the thigh outwards.'),
 ('Obturator internus', 'Turns the thigh outwards.'),
 ('Obturator externus', 'Turns the thigh outwards.'),
 ('Superior gemellus', 'Turns the thigh outwards.'),
 ('Inferior gemellus', 'Turns the thigh outwards.'),
 ('Quadratus femoris', 'Turns the thigh outwards.'),
 ('Pectineus', 'Bends the hip and pulls the thigh toward the midline.'),
 ('Adductor longus', 'Pulls the thigh toward the midline.'),
 ('Adductor brevis', 'Pulls the thigh toward the midline.'),
 ('Adductor magnus', 'Pulls the thigh toward the midline; its back part also straightens the hip.'),
 ('Gracilis', 'Pulls the thigh toward the midline and bends the knee.'),
 ('Sartorius', 'Bends the hip and knee and turns the thigh outwards ("tailor\'s muscle"): the longest muscle in the body.'),
 ('Rectus femoris', 'Bends the hip and straightens the knee (part of the quadriceps).'),
 ('Vastus lateralis', 'Straightens the knee (part of the quadriceps).'),
 ('Vastus medialis', 'Straightens the knee and keeps the kneecap in line (quadriceps).'),
 ('Vastus intermedius', 'Straightens the knee (part of the quadriceps).'),
 ('Biceps femoris', 'Bends the knee and straightens the hip (a hamstring).', ['long head of biceps femoris', 'short head of biceps femoris']),
 ('Semitendinosus', 'Bends the knee and straightens the hip (a hamstring).'),
 ('Semimembranosus', 'Bends the knee and straightens the hip (a hamstring).'),
])
add('Leg', [
 ('Tibialis anterior', 'Lifts the front of the foot (dorsiflexion) and turns the sole inwards.'),
 ('Extensor digitorum longus', 'Straightens the toes and lifts the foot.'),
 ('Extensor hallucis longus', 'Straightens the big toe and lifts the foot.'),
 ('Fibularis tertius', 'Lifts the foot and turns the sole outwards.'),
 ('Fibularis longus', 'Turns the sole outwards and presses the foot down.'),
 ('Fibularis brevis', 'Turns the sole outwards.'),
 ('Gastrocnemius', 'Points the foot down (tiptoe) and bends the knee (the calf).', ['lateral head of gastrocnemius', 'medial head of gastrocnemius']),
 ('Soleus', 'Points the foot down; keeps you standing upright.'),
 ('Plantaris', 'Weakly points the foot down and bends the knee.'),
 ('Popliteus', 'Unlocks the knee to start bending it.'),
 ('Tibialis posterior', 'Turns the sole inwards and supports the arch of the foot.'),
 ('Flexor digitorum longus', 'Bends the toes and points the foot down.'),
 ('Flexor hallucis longus', 'Bends the big toe and points the foot down.'),
])
add('Foot', [
 ('Flexor hallucis brevis', 'Bends the big toe.', ['lateral head of flexor hallucis brevis', 'medial head of flexor hallucis brevis']),
 ('Adductor hallucis', 'Pulls the big toe toward the other toes and supports the arch.', ['oblique head of adductor hallucis', 'transverse head of adductor hallucis']),
])
TEXT = [  # claimed by the lungs module: text cards only
 ('Diaphragm', 'Chest', 'The main muscle of breathing: it contracts and flattens on inspiration, enlarging the chest from top to bottom.', ['diaphragm'], ['diaphragm']),
 ('External intercostals', 'Chest', 'Raise the ribs in inspiration, so the chest widens and moves forward.', ['external intercostal muscles'], ['intercostals']),
 ('Internal intercostals', 'Chest', 'Lower the ribs in forced expiration.', ['internal intercostal muscles'], ['intercostals']),
 ('Innermost intercostals', 'Chest', 'Work with the internal intercostals in forced expiration.', ['innermost intercostal muscles'], ['intercostals']),
]
MAJOR = 'pectoralis-major deltoid biceps-brachii triceps-brachii rectus-abdominis external-abdominal-oblique trapezius latissimus-dorsi gluteus-maximus rectus-femoris sartorius tibialis-anterior gastrocnemius sternocleidomastoid masseter brachioradialis soleus biceps-femoris vastus-lateralis'.split()

slug = lambda s: re.sub(r'[^a-z0-9]+', '-', s.lower()).strip('-')
def norm(s):
    s = s.lower().replace('_', ' ')
    s = re.sub(r'(\.\d{3}|\d{3})$', '', s)
    s = re.sub(r'[()]', '', s)
    return re.sub(r' muscles?$', '', s).strip()

keys = {}
for name, kind, action, src in R:
    for s in src:
        k = norm(s)
        assert k not in keys, ('dup key', k)
        keys[k] = slug(name)
text_keys = {}
for name, kind, action, src, rel in TEXT:
    for s in src: text_keys[norm(s)] = slug(name)

# coverage against the GLB
b = open('assets/body.glb', 'rb').read()
Ln = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + Ln])
mats = j['materials']; meshes = j['meshes']
def isMus(n):
    if (n.get('extras') or {}).get('type') == 'muscle': return True
    return any('Muscle' in mats[p['material']].get('name', '') for p in meshes[n['mesh']]['primitives'] if 'material' in p)
names = sorted({norm(n['name']) for n in j['nodes'] if 'mesh' in n and isMus(n) and not re.search(r'bursa|sheath', n['name'], re.I)})
miss = [n for n in names if n not in keys and n not in text_keys]
unused = [k for k in keys if k not in names]
print('muscle names', len(names), 'cards', len(R), 'text', len(TEXT), 'unmapped', miss, 'keys with no mesh', unused)
if miss or unused: sys.exit(1)

BASE_POINTS = ['Skeletal muscle: striated, voluntary, with long multinucleate fibres', 'Attached to bones by tendons; the fixed end is the origin, the moving end the insertion', 'A muscle only pulls, so movements are undone by an antagonist muscle']
out = ['// Every individual muscle of the Z-Anatomy body (body.glb), generated by gen_muscles.py. Ids match anatomy-muscles.js.',
       '// MUSCLE_KEYS maps a cleaned mesh name (lower case, no .001 suffix, no "muscle" at the end) to its card id; heads and parts share one card.',
       '// organ: \'muscle\'. levels: 0 = body, 1 = muscles (solid). levels: [] = text card (muscle meshes owned by the lungs module).', '',
       'const BASE = ' + json.dumps(BASE_POINTS) + ';', '', "export const MUSCLE_STRUCTURES = ["]
def js(s): return json.dumps(s, ensure_ascii=False)
ids = [slug(r[0]) for r in R]
out.append("  {\n    id: 'muscular-system', name: 'Muscular system', kind: 'Organ', levels: [0], card: true,\n    specs: 'About 600 skeletal muscles · 40–50 % of body weight · muscle makes up the largest tissue mass',\n    func: 'Muscles move the body and its parts, hold posture and produce heat. This model shows ~160 named skeletal muscles on both sides of the body.',\n    how: 'Each skeletal muscle is a bundle of fascicles; each fascicle is a bundle of muscle fibres; each fibre is packed with myofibrils whose sarcomeres slide actin over myosin when the fibre is stimulated (sliding filament theory). The muscle pulls on a bone through its tendon.',\n    points: ['Three types of muscle: skeletal (striated, voluntary), visceral (smooth, involuntary) and cardiac (striated, involuntary)', 'Skeletal muscles are attached to the skeleton and give movement and posture', 'Tap any muscle: it is highlighted and the others fade (Isolate tool)', 'The muscle fibre and sarcomere are shown in the Bones & muscle organ'],\n    related: ['diaphragm', 'intercostals', 'biceps-brachii', 'gluteus-maximus', 'rectus-abdominis'],\n  },")
for i, (name, kind, action, src) in enumerate(R):
    sibs = [ids[k] for k in range(max(0, i - 2), min(len(R), i + 3)) if k != i and R[k][1] == kind][:4]
    heads = '' if len(src) < 2 or src == [name] else f' Heads and parts: {", ".join(s for s in src)}.'
    specs = f'{kind} · a pair (left and right)'
    out.append(f"  {{\n    id: {js(ids[i])}, name: {js(name)}, kind: {js(kind)}, levels: [1],{' major: true,' if ids[i] in MAJOR else ''}\n    specs: {js(specs)},\n    func: {js(action)},\n    how: {js('Contracts when its motor neurons fire: the fibres shorten, and the bone at its insertion moves toward its origin.' + heads)},\n    points: [...BASE, {js('Region: ' + kind.lower())}],\n    related: {js(sibs)},\n  }},")
for name, kind, action, src, rel in TEXT:
    out.append(f"  {{\n    id: {js('muscle-' + slug(name))}, name: {js(name)}, kind: {js(kind)}, levels: [], card: true,\n    specs: {js(kind + ' · a pair (left and right)')},\n    func: {js(action)},\n    how: 'Skeletal muscle. It is shown in the Lungs organ with the rib cage, where its movement is animated.',\n    points: BASE,\n    related: {js(rel)},\n  }},")
out.append('];\n')
out.append('export const MUSCLE_KEYS = ' + json.dumps(keys, ensure_ascii=False) + ';\n')
open('muscles-data.js', 'w').write('\n'.join(out))
print('written', len(out))
