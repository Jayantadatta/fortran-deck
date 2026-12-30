# Fortran Deck

Free Fortran practice for AMTH 250 that works on your phone. Write a program, run it with real gfortran, and check it against every assignment answer.

**Open it: https://fortran-deck.vercel.app**

- **Run real Fortran:** gfortran 14 on Compiler Explorer, with keyboard input, input files, and every file your program writes.
- **Check your answer:** compares your output with the sheet and accepts other correct methods. It also checks the code: the parts the question asks for, no typed-in answers, and a secret second input. Wrong lines are marked.
- **AI review (optional):** a free Gemini model says in one or two lines where the code is wrong.
- **Graph tab:** draws any table of numbers your program prints, so you can watch a method converge.
- **Learn each question:** the question, a picture of the idea, a YouTube video on the method, hints one at a time, and a line-by-line explanation in English and Bangla.
- **Playground:** a VS Code-style room for any program. Nine ready examples (a fractal, dice, pi, primes), projects with many files (modules and data), a terminal, a problems list that jumps to each error, saved versions, share links, a cheat sheet, and downloads: one file, the whole project as a .zip, or the code as a PDF.
- **Made for phones:** a key bar for Fortran symbols, and Run asks for keyboard input when the program needs it.
- **Keep your tries:** every Check is saved, you can save your own versions, and you can download a backup. No sign-up; work stays in your browser.

Keys on a computer: F9 run, F8 check, Ctrl+S save, Ctrl+/ comment.

## Develop

```sh
npm install
npm run dev        # local site
npm test           # compiler and checker tests against Compiler Explorer
npm run build
```

| Folder | What is in it |
| --- | --- |
| `src/` | the app: `main.js` (home), `bench.js` (workbench), `room.js` (playground), `compiler.js`, `judge.js` and `rules.js` (checker), `learn.js` (pictures and videos), `graph.js`, `examples.js` |
| `api/` | `review.js`: the AI review (needs `GEMINI_API_KEY` in Vercel) |
| `scripts/` | `sync-content.mjs` (pulls the questions), `make-hidden.mjs` (secret test inputs), `test-compiler.mjs` |
| `public/` | favicon |

Questions, solutions and explanations come from [fortran_ass](https://github.com/Jayantadatta/fortran_ass). After changing them there, run `npm run sync` (expects `../Assignments/fortran_ass`, or set `SRC`).

<img src="public/jayanta.jpg" width="40" height="40" align="left" alt="">

Made by [Jayanta Datta](https://github.com/Jayantadatta), Applied Mathematics, University of Dhaka.
