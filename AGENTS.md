# Finance Tracker

Design and verify UI changes for a mobile-first PWA, with iOS as the primary target.

Before pushing code changes, run `npm run test:coverage` with the Node.js version used by CI. Compare changed source lines against `coverage/lcov.info` and review any uncovered lines.

After opening a PR and after each push to it, wait for the Codecov report for the latest commit. Check the Codecov comment and patch status for uncovered changed lines. Add tests for gaps that affect behavior and recheck the report after pushing the fix.

For UI changes, capture screenshots of the running application in a browser and embed them in a PR comment. Show the states affected by the change and include a mobile viewport.
