# Fortran Deck

Free Fortran practice in the browser: write a program, run it with real gfortran, and check it against the AMTH 250 (University of Dhaka) assignment answers.

Live: https://fortran-deck.vercel.app

- Runs on Compiler Explorer (godbolt.org), gfortran 14.2, with keyboard input and input files. Every file the program writes comes back.
- Check accepts any correct method, not only the sample layout.
- Each question has the sheet's text, the logic, and a line-by-line explanation in English and Bangla.
- Saves: every Check is kept, plus your own named versions. Backup to a file from the menu.
- Your code as punch cards (Deck tab), line-printer output, and machine-room sounds (toggle in the top bar).

Keys: F9 run, F8 check, Ctrl+S save, Ctrl+/ comment.

## Develop

```
npm install
npm run dev
```

Questions, solutions and explanations come from the [fortran_ass](https://github.com/Jayantadatta/fortran_ass) repo. After changing them there, run `npm run sync` (expects `../Assignments/fortran_ass`, or set `SRC`).

## Credit

Made by [Jayanta Datta](https://github.com/Jayantadatta).
