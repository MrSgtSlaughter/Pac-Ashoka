# Pac-Ashoka

Browser-based Pac-Man remix for classroom use.

## Gameplay
- You play as **Ashoka** (Pac-Man sprite replaced with `ashoka.png`).
- Ghosts are represented by `karana.png`.
- **Only the 4 big pellets (power pellets)** trigger a Topic 4 Lesson 6 question.
  - Correct answer: **invincibility for 10 seconds** (ghosts turn “scared”).
  - Incorrect answer: game continues normally.
- Beat the level by clearing all pellets.
- A local **leaderboard** (saved in your browser) is shown on the right.

## Stages
There are **5 stages**. By default they reuse the same maze, but ghosts get faster each stage.

## Sound effects
- `pellets.ogg` plays when Ashoka eats a pellet.
- `you_lose.ogg` plays when a ghost catches Ashoka.
- `you_win.ogg` plays when you clear a level.


To create new boards, add additional 784-tile layout arrays in `app.js` and map them to stages.

## Run it
Open `index.html` in a browser.

Note: some browsers block audio until you click **Start** (this is normal).

---

## Credits / License
This project started from a vanilla JS Pac-Man tutorial codebase. See the MIT License below.

### MIT Licence

Copyright (c) 2020 Ania Kubow

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
