# 3D human anatomy explorer

A free, real-scale (170 cm) human body in the browser, for Class 11 and 12 biology and NEET.
Open it: https://touseeb.github.io/human-anatomy/

- 15 organs and systems, each with zoom levels from the whole body down to a nephron, villus or neuron
- A card for every part: function, how it works, key points, and whether it is in the NEET 2026 syllabus
- 141 four-answer questions, each linked to its part in the model
- Search, quiz, Hindi names, voice control, animations (heartbeat, breathing, food path, urine flow, nerve impulses)
- Works without internet after the first visit, for the parts you have opened
- No account, ads, cookies or tracking

Not connected to NCERT, CBSE, NTA or NMC, and not medical advice.

## Run it

There is no build step. Any web server works:

```bash
python3 serve.py 5173
```

Then open http://localhost:5173 (add `?check` to run the built-in self-check, result in the browser console). `node tools/check.mjs` tests the cards, Hindi names and questions.

## Mistakes

Please report wrong facts, labels or shapes in [Issues](https://github.com/touseeb/human-anatomy/issues).

## Credits and licences

The 3D models come from Z-Anatomy (CC BY-SA 4.0), BodyParts3D © DBCLS (CC BY 4.0), HuBMAP Human Reference Atlas (CC BY 4.0), NIH 3D (CC BY 4.0), the SPL Knee Atlas (3D Slicer licence) and NeuroMorpho.Org (CC BY 4.0).
Details: [about.html](about.html) and [assets/CREDITS.txt](assets/CREDITS.txt). three.js is under the MIT licence ([vendor/three/LICENSE](vendor/three/LICENSE)).

For how the code is laid out, see [ORGAN_GUIDE.md](ORGAN_GUIDE.md).
