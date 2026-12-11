#!/bin/bash
# usage: bz-try.sh '<CL_X json>' key1,key2 [seeds]  -> prints the view
CL_X="$1" CL_KEYS="$2" CL_SEEDS="${3:-10}" CL_TAG=-try npx vitest run tests/cls-live.sim.test.ts >/dev/null 2>&1
python3 scripts/bz-view.py balance-results/cls-live-current-try.json | rg -v "^ *$" | sed 's/ | stk.*|/ |/' | cut -c1-140
